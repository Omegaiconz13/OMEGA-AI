"""Price-chart HTTP routes for the Web UI Charts page.

Mounted by ``agent/api_server.py`` via ``register_charts_routes(app, ...)``.

Routes:

- ``GET /charts/meta``  - supported intervals and data sources for the toolbar
- ``GET /charts/bars``  - normalized OHLCV for one symbol, newest bars last

Both delegate to :func:`src.market_data.fetch_market_data`, the same gateway
used by ``get_market_data`` and the backtest loaders, so routing (``auto``),
fallback chains, provenance and interval resampling cannot drift from the
analysis surfaces. Provider keys stay on the server; the browser never talks
to a vendor directly.

``/charts/bars`` returns ``time`` in epoch milliseconds because that is the
unit the Vela chart renderer consumes. Bars are sorted ascending and
de-duplicated by timestamp before the newest ``max_bars`` are kept, so a
deep intraday window never ships an unbounded payload.
"""

from __future__ import annotations

import logging
import math
import re
import sys
from datetime import date, datetime, time as dt_time, timedelta, timezone
from typing import Annotated, Any, Awaitable, Callable
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, FastAPI, HTTPException, Query

AuthDep = Callable[..., Awaitable[Any] | Any]

logger = logging.getLogger(__name__)

#: Intervals the chart page offers. Mirrors ``_VALID_INTERVALS`` in
#: ``src.tools.market_data_tool``; a test pins the two together.
CHART_INTERVALS: tuple[str, ...] = (
    "1m",
    "5m",
    "15m",
    "30m",
    "1H",
    "4H",
    "1D",
    "1W",
    "1M",
)

MAX_BARS = 5000
DEFAULT_BARS = 1500
MAX_LOOKBACK_DAYS = 366 * 20

_ISO_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_DATE_ONLY_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_SYMBOL_RE = re.compile(r"^[A-Za-z0-9^][A-Za-z0-9.^=:_\-]{0,63}$")


def _valid_iso_date(value: str) -> bool:
    """True only for a strict ``YYYY-MM-DD`` calendar date."""
    if not _ISO_DATE_RE.match(value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def _canonical_interval(raw: str) -> str | None:
    """Resolve a case variant (``1d``, ``4h``) to the canonical loader token."""
    from src.tools.market_data_tool import _canonicalize_interval

    return _canonicalize_interval(raw)


def _fetch_market_payload(**kwargs: Any) -> dict[str, Any]:
    """Fetch through the shared market-data gateway (patch point for tests)."""
    from src.market_data import fetch_market_data

    return fetch_market_data(**kwargs)


def _intraday_zone(provenance: Any) -> ZoneInfo | None:
    """Resolve the exchange zone for naive intraday bars, if trustworthy.

    Daily rows carry a session date (`timestamp_basis="session_date"`) and
    stay at UTC midnight so the date never drifts. Intraday rows are stamped
    in the source exchange's wall clock; the gateway reports that zone in
    provenance. Unknown or unverified zones fall back to UTC rather than
    guessing an offset.
    """
    if not isinstance(provenance, dict):
        return None
    if provenance.get("timestamp_basis") not in {"bar_open", "bar_end"}:
        return None
    name = str(provenance.get("timezone") or "").strip()
    if not name or name in {"UTC", "source_timezone_unverified"}:
        return None
    try:
        return ZoneInfo(name)
    except (ZoneInfoNotFoundError, ValueError):
        return None


def _to_epoch_ms(value: Any, local_zone: ZoneInfo | None = None) -> int | None:
    """Convert a loader timestamp to a UTC epoch millisecond.

    Naive intraday timestamps are localized in the exchange zone before the
    conversion; naive daily dates remain UTC midnight session markers.
    """
    if value is None:
        return None
    if isinstance(value, datetime):
        moment = value
    elif isinstance(value, date):
        moment = datetime.combine(value, dt_time.min)
    else:
        text = str(value).strip()
        if not text:
            return None
        try:
            if _DATE_ONLY_RE.match(text):
                moment = datetime.combine(date.fromisoformat(text), dt_time.min)
            else:
                moment = datetime.fromisoformat(text.replace("Z", "+00:00"))
        except ValueError:
            return None
    if moment.tzinfo is None:
        moment = moment.replace(tzinfo=local_zone or timezone.utc)
    return int(moment.timestamp() * 1000)


_INTRADAY_INTERVALS = {"1m", "5m", "15m", "30m", "1H", "4H"}


def _rows_to_bars(
    rows: Any,
    provenance: Any = None,
    interval: str = "1D",
) -> tuple[list[dict[str, Any]], int]:
    """Map loader rows to Vela OHLCV bars; returns ``(bars, skipped)``."""
    if not isinstance(rows, list):
        return [], 0
    local_zone = _intraday_zone(provenance) if interval in _INTRADAY_INTERVALS else None
    by_time: dict[int, dict[str, Any]] = {}
    skipped = 0
    for row in rows:
        if not isinstance(row, dict):
            skipped += 1
            continue
        moment = _to_epoch_ms(
            row.get("trade_date") or row.get("time") or row.get("date"),
            local_zone,
        )
        try:
            opening = float(row["open"])
            high = float(row["high"])
            low = float(row["low"])
            close = float(row["close"])
        except (KeyError, TypeError, ValueError):
            skipped += 1
            continue
        if moment is None or not all(math.isfinite(v) for v in (opening, high, low, close)):
            skipped += 1
            continue
        raw_volume = row.get("volume")
        try:
            volume = float(raw_volume) if raw_volume is not None else 0.0
            if not math.isfinite(volume) or volume < 0:
                volume = 0.0
        except (TypeError, ValueError):
            volume = 0.0
        by_time[moment] = {
            "time": moment,
            "open": opening,
            "high": high,
            "low": low,
            "close": close,
            "volume": volume,
        }
    bars = [by_time[key] for key in sorted(by_time)]
    return bars, skipped


def _attempts_text(diagnostics: Any, symbol: str) -> str:
    """Render attempted sources for an unresolved-symbol error message."""
    if not isinstance(diagnostics, dict):
        return ""
    entry = diagnostics.get(symbol)
    if not isinstance(entry, dict):
        return ""
    parts: list[str] = []
    for attempt in entry.get("attempts") or []:
        if not isinstance(attempt, dict):
            continue
        source = str(attempt.get("source") or "").strip()
        reason = str(attempt.get("reason") or "").strip()
        if source:
            parts.append(f"{source}:{reason}" if reason else source)
    return ", ".join(parts[:8])


def _source_catalog() -> list[dict[str, Any]]:
    """Describe the registered sources and the markets their chains serve."""
    from backtest.loaders.registry import (
        FALLBACK_CHAINS,
        PRICE_CALIBER_BY_SOURCE,
        VALID_SOURCES,
    )

    markets_by_source: dict[str, set[str]] = {}
    for market, chain in FALLBACK_CHAINS.items():
        for source in chain:
            markets_by_source.setdefault(source, set()).add(market)

    sources: list[dict[str, Any]] = [
        {
            "name": "auto",
            "markets": sorted(FALLBACK_CHAINS),
            "price_caliber": "mixed",
        }
    ]
    for name in sorted(VALID_SOURCES - {"auto"}):
        sources.append(
            {
                "name": name,
                "markets": sorted(markets_by_source.get(name, set())),
                "price_caliber": PRICE_CALIBER_BY_SOURCE.get(name, "unknown"),
            }
        )
    return sources


def register_charts_routes(app: FastAPI, require_auth: AuthDep | None = None) -> None:
    """Mount the Charts page routes onto ``app``.

    Args:
        app: The host FastAPI app.
        require_auth: Read gate (loopback or API key) for both endpoints.

    When the dependency is omitted it is resolved from the host
    ``api_server`` module, matching the other route slices.
    """
    if require_auth is None:
        host = sys.modules.get("api_server") or sys.modules.get("agent.api_server")
        if host is None:  # pragma: no cover - only on unusual import setups
            raise RuntimeError(
                "register_charts_routes: api_server not in sys.modules; pass require_auth explicitly",
            )
        require_auth = host.require_local_or_auth
    auth = [Depends(require_auth)]

    @app.get("/charts/meta", dependencies=auth)
    def charts_meta() -> dict[str, Any]:
        """Return the toolbar catalog: intervals, sources and defaults."""
        return {
            "intervals": list(CHART_INTERVALS),
            "sources": _source_catalog(),
            "defaults": {
                "symbol": "AAPL",
                "interval": "1D",
                "source": "auto",
                "max_bars": DEFAULT_BARS,
            },
            "limits": {"max_bars": MAX_BARS, "max_lookback_days": MAX_LOOKBACK_DAYS},
        }

    @app.get("/charts/bars", dependencies=auth)
    def charts_bars(
        symbol: Annotated[str, Query(description="Ticker or vendor code, e.g. AAPL, BTCUSDT, 600519.SH")],
        start: Annotated[str | None, Query(description="YYYY-MM-DD, default 1 year before end")] = None,
        end: Annotated[str | None, Query(description="YYYY-MM-DD, default today")] = None,
        interval: Annotated[str, Query(description="1m, 5m, 15m, 30m, 1H, 4H, 1D, 1W or 1M")] = "1D",
        source: Annotated[str, Query(description="auto or a registered loader name")] = "auto",
        max_bars: Annotated[int, Query(description="Newest bars to return")] = DEFAULT_BARS,
    ) -> dict[str, Any]:
        """Return normalized bars plus provenance for one symbol."""
        clean_symbol = symbol.strip()
        if not clean_symbol or not _SYMBOL_RE.match(clean_symbol):
            raise HTTPException(
                status_code=400,
                detail="symbol must be a ticker such as AAPL, BTCUSDT or 600519.SH",
            )

        canonical = _canonical_interval(interval)
        if canonical is None:
            raise HTTPException(
                status_code=400,
                detail=f"interval must be one of {list(CHART_INTERVALS)}; got {interval!r}",
            )

        from backtest.loaders.registry import VALID_SOURCES

        if source not in VALID_SOURCES:
            raise HTTPException(
                status_code=400,
                detail=f"source must be one of {sorted(VALID_SOURCES)}; got {source!r}",
            )

        end_date = (end or date.today().isoformat()).strip()
        if not _valid_iso_date(end_date):
            raise HTTPException(status_code=400, detail="end must be a valid YYYY-MM-DD date")
        start_date = (start or (date.fromisoformat(end_date) - timedelta(days=365)).isoformat()).strip()
        if not _valid_iso_date(start_date):
            raise HTTPException(status_code=400, detail="start must be a valid YYYY-MM-DD date")
        if start_date > end_date:
            raise HTTPException(status_code=400, detail="start must not be after end")
        span = (date.fromisoformat(end_date) - date.fromisoformat(start_date)).days
        if span > MAX_LOOKBACK_DAYS:
            raise HTTPException(
                status_code=400,
                detail=f"date range must be at most {MAX_LOOKBACK_DAYS} days",
            )

        if isinstance(max_bars, bool) or not isinstance(max_bars, int) or not 1 <= max_bars <= MAX_BARS:
            raise HTTPException(status_code=400, detail=f"max_bars must be between 1 and {MAX_BARS}")

        try:
            payload = _fetch_market_payload(
                codes=[clean_symbol],
                start_date=start_date,
                end_date=end_date,
                source=source,
                interval=canonical,
                max_rows=0,
                include_provenance=True,
            )
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:  # pragma: no cover - transport/vendor failure
            logger.exception("charts/bars fetch failed for %s", clean_symbol)
            raise HTTPException(
                status_code=502,
                detail=f"market data fetch failed: {exc.__class__.__name__}",
            ) from exc

        if not isinstance(payload, dict):  # pragma: no cover - defensive
            raise HTTPException(status_code=502, detail="market data gateway returned no payload")

        provenance = payload.get("_provenance")
        provenance = provenance if isinstance(provenance, dict) else {}
        rows = payload.get(clean_symbol)
        bars, skipped = _rows_to_bars(rows, provenance.get(clean_symbol), interval)
        if not bars:
            attempted = _attempts_text(payload.get("_diagnostics"), clean_symbol)
            detail = (
                f"No bars for {clean_symbol} between {start_date} and {end_date} "
                f"(source={source}, interval={canonical})."
            )
            if attempted:
                detail += f" Attempted sources: {attempted}."
            detail += " Check the symbol suffix, the date range, or try another source."
            raise HTTPException(status_code=404, detail=detail)

        truncated = len(bars) > max_bars
        if truncated:
            bars = bars[-max_bars:]

        return {
            "symbol": clean_symbol,
            "interval": canonical,
            "source_requested": source,
            "start": start_date,
            "end": end_date,
            "bars": bars,
            "truncated": truncated,
            "skipped_rows": skipped,
            "provenance": provenance.get(clean_symbol, {}),
        }
