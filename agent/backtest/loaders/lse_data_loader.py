"""LSE Data loader: multi-market OHLCV via the LSE Data 3 client (key-gated).

LSE Data (London Strategic Edge) publishes a versioned HTTP API behind an API
key and ships it as the optional "lse-data" package (import lse). It is the
only source in this package that serves deep intraday history (1m bars going
back years) for US, UK and Canadian equities at once, plus forex and crypto.
The client is imported lazily so a base install without the "lse-data" extra
keeps working: install it with ``pip install "vibe-trading-ai[lse_data]"`` and
add a key of any plan tier under Settings -> Data sources (or set
``LSE_API_KEY``); the vendor's own client reads the same variable.

Two calling modes, picked per symbol:

* candles() holds at most 5,000 rows in memory - one fast call for the common
  daily window. A page that comes back full means the window is wider than the
  page, and the loader switches to the file path.
* export() writes the whole selection to Parquet (up to 2,500,000 rows an
  export). The loader estimates the selection first and refuses a window above
  the cap with a warning instead of paging years of 1m bars - each export
  costs plan quota and an export slot.

Adjustment is split-only at the source (adjusted=1 adjusts prices and split
volumes, never dividends), so frames carry attrs["adjustment"] = "split" and
PRICE_CALIBER_BY_SOURCE says "split". UK cash equities are quoted in pence at
the exchange; the loader declares GBp and lets
backtest.loaders.base.normalize_lse_quote_currency scale to GBP, because the
API carries no currency field per pair. The declared unit is probed from the
dividend unit in factors() (GBX is pence) when the plan opens it, and can be
pinned with VIBE_TRADING_LSE_DATA_UK_CURRENCY.

US and Canadian equity candles arrive on the vendor's extended session, not
the 09:30-16:00 ET regular session other loaders default to: 1m/5m bars run
from 04:00 to 20:00 ET, and a daily bar opens on the first extended trade,
closes on the last one, and spans the whole window in high/low. Volume is the
vendor's tape rather than the consolidated total (about 45% of it on a liquid
US name in testing). Expect small differences from a regular-session source
such as yahoo for the same day; this is the vendor's definition, not a filter
the loader applies.

Requests are not routed through backtest.loaders._http: the SDK owns its own
transport, retries and server-side pacing (one download at a time, 429s with
Retry-After). The loader builds one client per fetch call, never retries a
quota refusal, and treats any refusal as an empty result for that symbol so
the fallback chain can serve it.
"""

from __future__ import annotations

import importlib.util
import logging
import math
import os
import re
import tempfile
from typing import Any, Dict, List, Mapping, Optional, Sequence, Tuple

import pandas as pd

from backtest.loaders.base import cached_loader_fetch, validate_date_range
from backtest.loaders.registry import register

logger = logging.getLogger(__name__)

#: Environment variable the vendor documents for the key (its own client reads
#: the same name; the loader passes it explicitly instead of relying on that).
_AUTH_ENV = "LSE_API_KEY"

#: Values that must not count as a configured key.
_KEY_PLACEHOLDERS = {
    "",
    "your-lse-api-key",
    "your_lse_api_key",
    "your-lse-key",
    "changeme",
    "xxx",
}

#: Per-request timeout in seconds (export and download included).
_TIMEOUT_ENV = "VIBE_TRADING_LSE_DATA_TIMEOUT"
_DEFAULT_TIMEOUT = 120.0

#: Pins the UK quote unit when the plan cannot read dividend units, or when a
#: user needs to correct it without a release. "GBp" or "GBP".
_UK_CURRENCY_ENV = "VIBE_TRADING_LSE_DATA_UK_CURRENCY"
_UK_DEFAULT_CURRENCY = "GBp"

#: The in-memory page size of candles().
_MAX_CANDLE_ROWS = 5000

#: One export reads at most this many rows; above it the server refuses 413.
_MAX_EXPORT_ROWS = 2_500_000

_OHLCV_COLUMNS = ["open", "high", "low", "close", "volume"]

#: Intervals that name an exchange session rather than a wall-clock bucket.
_SESSION_TIMEFRAMES = {"1d", "1w", "1mo"}

#: Project interval -> LSE Data timeframe. Case matters: "1m" is a minute and
#: "1M" a month, so this table is consulted verbatim before any alias.
_INTERVAL_MAP = {
    "1m": "1m",
    "5m": "5m",
    "15m": "15m",
    "30m": "30m",
    "1H": "1h",
    "4H": "4h",
    "1D": "1d",
    "1W": "1w",
    "1M": "1mo",
    # Lower-case spellings some callers pass for the same buckets.
    "1h": "1h",
    "4h": "4h",
    "1d": "1d",
    "1w": "1w",
}

#: Venue suffixes this loader does not serve (other markets' conventions).
_UNSUPPORTED_SUFFIXES = (
    ".HK", ".SZ", ".SH", ".BJ", ".SS", ".NS", ".BO", ".KS", ".KQ",
    ".SA", ".T", ".TW", ".TWO", ".DE", ".PA", ".AS", ".MI", ".SW",
    ".WA", ".BA", ".VN", ".CME", ".CBOT", ".NYM", ".COMEX", ".LME",
)

#: ISO currency codes and the metals LSE Data lists as forex pairs.
_FIAT = {
    "EUR", "USD", "GBP", "JPY", "CHF", "CAD", "AUD", "NZD", "CNH", "CNY",
    "HKD", "SGD", "SEK", "NOK", "DKK", "MXN", "ZAR", "TRY", "PLN", "INR",
    "KRW", "BRL", "RUB", "XAU", "XAG", "XPT", "XPD",
}

#: Quote assets a crypto pair may name after a separator.
_CRYPTO_QUOTES = {"USDT", "USDC", "USD", "BTC", "ETH", "BNB"}

#: Crypto settlements the vendor lists against Tether; a USD pair is BTCUSDT.
_TETHER_ALIASES = {"USD": "USDT"}


def _resolve_key() -> str:
    """Return the configured LSE Data key, or an empty string when unset."""
    from src.config.accessor import get_env_config

    key = str(get_env_config().data.lse_api_key or "").strip()
    return "" if key.lower() in _KEY_PLACEHOLDERS else key


def _sdk_installed() -> bool:
    """Return whether the optional lse-data package is importable."""
    try:
        return importlib.util.find_spec("lse") is not None
    except (ImportError, ValueError):
        return False


def _positive_env_float(name: str, default: float) -> float:
    """Read a positive float from the environment, falling back on junk."""
    try:
        value = float(os.environ.get(name, ""))
    except (TypeError, ValueError):
        return default
    return value if math.isfinite(value) and value > 0 else default


def _timeout() -> float:
    """Return the per-request timeout in seconds."""
    return _positive_env_float(_TIMEOUT_ENV, _DEFAULT_TIMEOUT)


def _lse_timeframe(interval: str) -> Optional[str]:
    """Map a project interval onto an LSE Data timeframe, or None."""
    return _INTERVAL_MAP.get(str(interval or "").strip())


def _fx_pair(token: str) -> str:
    """Normalize an FX pair to the vendor's EUR_USD spelling."""
    cleaned = str(token or "").strip().upper().replace("/", "_").replace("-", "_")
    if "_" in cleaned:
        return cleaned
    if len(cleaned) == 6 and cleaned.isalpha():
        return f"{cleaned[:3]}_{cleaned[3:]}"
    return cleaned


def _to_lse_symbol(code: str) -> Optional[Tuple[str, str]]:
    """Map a project symbol onto (vendor market, vendor symbol), or None.

    Args:
        code: Project symbol such as AAPL.US, ULVR.L, TD.TO, EUR/USD,
            EURUSD.FX or BTC-USDT.

    Returns:
        The vendor market folder and the symbol as /v3/pairs spells it, or None
        for symbols this loader does not serve (A-share, HK, futures, indices,
        options). Passing market= to every call is what keeps the client from a
        per-symbol catalogue lookup.
    """
    upper = str(code or "").strip().upper()
    if not upper:
        return None

    if upper.endswith(".L"):
        base = upper[:-2]
        return ("uk_stocks", base) if base else None
    if upper.endswith(".TO") or upper.endswith(".V"):
        base = upper.rsplit(".", 1)[0]
        return ("ca_stocks", base) if base else None
    if upper.endswith(".FX"):
        pair = _fx_pair(upper[:-3])
        return ("forex", pair) if pair else None
    if upper.endswith(".US"):
        base = upper[:-3]
        if not base or not re.fullmatch(r"[A-Z][A-Z0-9.\-]{0,9}", base):
            return None
        return "us_stocks", base
    if any(upper.endswith(suffix) for suffix in _UNSUPPORTED_SUFFIXES):
        return None

    separated = upper.replace("-", "/")
    if "/" in separated:
        base, _, quote = separated.partition("/")
        if not base:
            return None
        # EUR/USD is a currency pair and BTC/USD a crypto pair; only the
        # fiat check separates them, so it runs first.
        if base in _FIAT and quote in _FIAT:
            return "forex", f"{base}_{quote}"
        if quote in _CRYPTO_QUOTES:
            return "crypto", base + _TETHER_ALIASES.get(quote, quote)
        return None

    for quote in ("USDT", "USDC", "BTC", "ETH", "BNB"):
        if upper.endswith(quote) and len(upper) > len(quote):
            base = upper[: -len(quote)]
            if base.isalnum() and not base.isdigit():
                return "crypto", upper
    if len(upper) == 6 and upper.isalpha() and upper[:3] in _FIAT and upper[3:] in _FIAT:
        return "forex", f"{upper[:3]}_{upper[3:]}"
    # A bare ticker is a US listing only when it reads like one; a numeric
    # code is an A-share and must not reach the US market.
    if re.fullmatch(r"[A-Z][A-Z0-9]{0,9}", upper):
        return "us_stocks", upper
    return None


def _to_datetime_index(values: Sequence[Any], *, normalize: bool) -> pd.DatetimeIndex:
    """Parse ISO dates or timestamps into a tz-naive UTC index."""
    parsed = pd.to_datetime(list(values), format="mixed", utc=True, errors="coerce")
    index = pd.DatetimeIndex(parsed)
    if getattr(index, "tz", None) is not None:
        index = index.tz_convert(None)
    return index.normalize() if normalize else index


def _frame_to_ohlcv(
    rows: Sequence[Mapping[str, Any]], timeframe: str
) -> Optional[pd.DataFrame]:
    """Convert vendor rows into the normalized OHLCV frame.

    Args:
        rows: Rows as candles() returns them or as the export file holds them:
            time/timestamp, date for sessions, and the OHLCV columns.
        timeframe: The vendor timeframe, used to pick the session date column
            and the timestamp basis.

    Returns:
        A tz-naive UTC-indexed frame with float OHLCV columns, or None when no
        usable bar is present.
    """
    if not rows:
        return None
    frame = pd.DataFrame(list(rows))
    if frame.empty:
        return None

    session_based = timeframe in _SESSION_TIMEFRAMES
    # A daily/weekly/monthly candle's "time" is the first traded minute of the
    # session (AAPL's 1 October 2026 candle reads 04:02), so the session's own
    # "date" column is the index; normalizing "time" would be a guess.
    if session_based and "date" in frame.columns:
        index = _to_datetime_index(frame["date"], normalize=True)
        basis = "session_date"
    elif "timestamp" in frame.columns:
        index = _to_datetime_index(frame["timestamp"], normalize=session_based)
        basis = "session_date" if session_based else "bar_open"
    elif "time" in frame.columns:
        index = _to_datetime_index(frame["time"], normalize=session_based)
        basis = "session_date" if session_based else "bar_open"
    elif "date" in frame.columns:
        index = _to_datetime_index(frame["date"], normalize=True)
        basis = "session_date"
    else:
        return None

    missing = [column for column in _OHLCV_COLUMNS if column not in frame.columns]
    if missing:
        logger.warning("lse_data: dropping a selection without %s", ", ".join(missing))
        return None

    frame = frame.loc[:, _OHLCV_COLUMNS].copy()
    frame.index = index
    frame.index.name = "trade_date"
    frame = frame.loc[frame.index.notna()]
    frame = frame.apply(pd.to_numeric, errors="coerce")
    frame = frame.astype("float64")
    frame["volume"] = frame["volume"].fillna(0.0)
    frame = frame.dropna(subset=["open", "high", "low", "close"])
    prices = frame[["open", "high", "low", "close"]]
    frame = frame.loc[((prices > 0) & (prices < float("inf"))).all(axis=1)]
    frame = frame.sort_index()
    frame = frame[~frame.index.duplicated(keep="last")]
    if frame.empty:
        return None
    frame.attrs.update(adjustment="split", timezone="UTC", timestamp_basis=basis)
    return frame


_UK_PROBE: Dict[str, str] = {}


def _uk_currency_from_factors(client: Any, symbol: str) -> str:
    """Read the UK cash-equity quote unit from the pair's dividend unit.

    Returns:
        "GBp" when dividends are quoted in GBX (pence), "GBP" when in pounds,
        or "" when the plan cannot read the unit.
    """
    try:
        factors = client.factors("uk_stocks", symbol)
    except Exception as exc:  # noqa: BLE001 - a probe must never fail a fetch
        logger.debug("lse_data: UK currency probe failed for %s: %s", symbol, exc)
        return ""
    unit = str((factors.get("dividends") or {}).get("unit") or "").strip().upper()
    if unit in {"GBX", "GBPENCE", "PENCE"}:
        return "GBp"
    if unit == "GBP":
        return "GBP"
    return ""


def _uk_quote_currency(client: Any, symbol: str) -> str:
    """Resolve the UK quote unit: env override, dividend-unit probe, GBp default."""
    override = str(os.environ.get(_UK_CURRENCY_ENV, "") or "").strip()
    if override:
        return override
    if "uk_stocks" in _UK_PROBE:
        return _UK_PROBE["uk_stocks"] or _UK_DEFAULT_CURRENCY
    declared = _uk_currency_from_factors(client, symbol)
    _UK_PROBE["uk_stocks"] = declared
    if declared:
        logger.info("lse_data: UK cash equities declared in %s", declared)
    return declared or _UK_DEFAULT_CURRENCY


def _apply_quote_currency(
    frame: pd.DataFrame, market: str, client: Any, symbol: str
) -> pd.DataFrame:
    """Apply the market's quote-currency contract to a normalized frame.

    UK lines must declare GBP/GBp because the LSE settles in pounds while
    quoting pence; the helper fails closed on anything else. Forex and crypto
    carry no quote currency - their quote asset is provenance, not a
    settlement currency - and US/CA pools are pinned by the static market
    accounting.
    """
    if market != "uk_stocks":
        return frame
    from backtest.loaders.base import normalize_lse_quote_currency

    return normalize_lse_quote_currency(frame, _uk_quote_currency(client, symbol))


def _client() -> Any:
    """Build one LSE Data client per fetch call.

    Raises:
        ImportError: When the optional lse-data extra is not installed.
    """
    from lse import LSE  # lazy: optional dependency

    return LSE(
        api_key=_resolve_key(),
        timeout=_timeout(),
        retries=2,
        # A quota refusal must surface as an empty result now, not block a
        # backtest until the daily window resets.
        wait_for_limit=False,
        poll_seconds=0.5,
    )


class LSEAccessError(Exception):
    """A plan/tier refusal that will not clear within this run."""


@register
class DataLoader:
    """Fetch OHLCV across US/UK/CA equities, forex and crypto from LSE Data."""

    name = "lse_data"
    markets = {"us_equity", "uk_equity", "ca_equity", "forex", "crypto"}
    requires_auth = True

    def __init__(self) -> None:
        """Initialize the loader (no network or SDK touched at construction)."""
        pass

    def is_available(self) -> bool:
        """Return whether the key is configured and the SDK is installed."""
        return bool(_resolve_key()) and _sdk_installed()

    def fetch(
        self,
        codes: List[str],
        start_date: str,
        end_date: str,
        *,
        interval: str = "1D",
        fields: Optional[List[str]] = None,
    ) -> Dict[str, pd.DataFrame]:
        """Fetch OHLCV history keyed by the original project symbols.

        Each symbol is fetched independently so one failing ticker (unknown
        symbol, plan refusal, transient network error) never aborts the batch.

        Args:
            codes: Project symbols such as AAPL.US, ULVR.L or BTC-USDT.
            start_date: Inclusive start date in YYYY-MM-DD format.
            end_date: Inclusive end date in YYYY-MM-DD format.
            interval: One of 1m/5m/15m/30m/1H/4H/1D/1W/1M.
            fields: Ignored; included for interface compatibility.

        Returns:
            Mapping of input symbol to a normalized OHLCV DataFrame. Symbols
            with no usable data are omitted so the chain can fall through.

        Raises:
            ValueError: If start_date > end_date or the dates are unparseable.
        """
        del fields
        validate_date_range(start_date, end_date)

        timeframe = _lse_timeframe(interval)
        if timeframe is None:
            logger.warning(
                "lse_data supports %s; rejecting interval=%r",
                ", ".join(sorted(_INTERVAL_MAP)),
                interval,
            )
            return {}

        if not self.is_available():
            if not _resolve_key():
                logger.warning("lse_data skipped: %s not configured", _AUTH_ENV)
            else:
                logger.warning(
                    "lse_data skipped: install the optional extra with "
                    "pip install -e \"[lse_data]\""
                )
            return {}

        try:
            client = _client()
        except Exception as exc:  # noqa: BLE001 - a missing SDK is not a crash
            logger.warning("lse_data skipped: %s", exc)
            return {}

        result: Dict[str, pd.DataFrame] = {}
        refused: Optional[str] = None
        for code in codes:
            mapped = _to_lse_symbol(code)
            if mapped is None:
                logger.debug("lse_data: %s is not served by this source", code)
                continue
            market, symbol = mapped
            if refused is not None:
                # The plan refused a market once; every further symbol of it
                # would burn a call to answer the same refusal.
                continue
            try:
                frame = cached_loader_fetch(
                    source=self.name,
                    symbol=code,
                    timeframe=interval,
                    start_date=start_date,
                    end_date=end_date,
                    fields=None,
                    fetch=lambda market=market, symbol=symbol: self._fetch_one(
                        client, market, symbol, code, timeframe, start_date, end_date
                    ),
                )
                if frame is not None and not frame.empty:
                    result[code] = frame
            except LSEAccessError as exc:
                refused = str(exc)
                logger.warning("lse_data: %s; not trying further symbols", refused)
            except Exception as exc:  # noqa: BLE001 - one symbol must not kill the batch
                logger.warning("lse_data failed for %s: %s", code, exc)
        return result

    def _fetch_one(
        self,
        client: Any,
        market: str,
        symbol: str,
        code: str,
        timeframe: str,
        start_date: str,
        end_date: str,
    ) -> Optional[pd.DataFrame]:
        """Fetch and normalize one symbol's bars.

        Args:
            client: The LSE Data client for this batch.
            market: Vendor market folder (us_stocks and friends).
            symbol: Vendor symbol spelling.
            code: Original project symbol, kept for the currency contract.
            timeframe: Vendor timeframe.
            start_date: Inclusive start date.
            end_date: Inclusive end date.

        Returns:
            Normalized OHLCV DataFrame, or None when the selection is empty or
            wider than one export.
        """
        try:
            rows = client.candles(
                symbol,
                timeframe,
                start=start_date,
                end=end_date,
                limit=_MAX_CANDLE_ROWS,
                market=market,
                adjusted=True,
            )
        except Exception as exc:
            self._raise_if_access_refusal(exc, market, symbol)
            raise

        if len(rows) < _MAX_CANDLE_ROWS:
            frame = _frame_to_ohlcv(rows, timeframe)
        else:
            frame = self._fetch_export(client, market, symbol, timeframe, start_date, end_date)
        if frame is None:
            return None
        return _apply_quote_currency(frame, market, client, symbol)

    def _fetch_export(
        self,
        client: Any,
        market: str,
        symbol: str,
        timeframe: str,
        start_date: str,
        end_date: str,
    ) -> Optional[pd.DataFrame]:
        """Download a window wider than one candle page as a Parquet export."""
        try:
            estimate = client.estimate(market, symbol, timeframe, start_date, end_date) or {}
        except Exception as exc:
            self._raise_if_access_refusal(exc, market, symbol)
            raise
        rows = int(estimate.get("rows") or 0)
        if rows <= 0:
            return None
        if rows > _MAX_EXPORT_ROWS:
            logger.warning(
                "lse_data: %s %s holds %s rows, above the %s-row export cap; "
                "ask for a shorter window",
                symbol,
                timeframe,
                f"{rows:,}",
                f"{_MAX_EXPORT_ROWS:,}",
            )
            return None

        with tempfile.TemporaryDirectory(prefix="lse-data-") as directory:
            try:
                path = client.export(
                    market,
                    symbol,
                    timeframe,
                    start_date,
                    end_date,
                    dest=directory,
                    timeout=_timeout(),
                )
            except Exception as exc:
                self._raise_if_access_refusal(exc, market, symbol)
                raise
            if str(path).endswith(".parquet"):
                exported = pd.read_parquet(path)
            else:
                exported = pd.read_csv(path)
        return _frame_to_ohlcv(exported.to_dict("records"), timeframe)

    @staticmethod
    def _raise_if_access_refusal(exc: Exception, market: str, symbol: str) -> None:
        """Turn a plan/tier refusal into LSEAccessError, and leave the rest.

        A refusal that names the plan (403 plan-required, market-not-in-plan,
        level-required, history-limit, plan-ended, key-withheld, or a 429
        allowance) will not clear by asking again for another symbol in this
        run.
        """
        status = int(getattr(exc, "status", 0) or 0)
        error_code = str(getattr(exc, "code", "") or "")
        refusal = {
            "plan-required",
            "market-not-in-plan",
            "level-required",
            "history-limit",
            "plan-ended",
            "key-withheld",
            "account-required",
            "rows-exhausted",
            "allowance-exhausted",
            "connections-exhausted",
        }
        if status not in {401, 403, 429} and error_code not in refusal:
            return
        message = str(getattr(exc, "message", "") or exc)
        raise LSEAccessError(
            f"{market}/{symbol} refused with [{status}] {error_code or 'refused'}: {message}"
        ) from exc

