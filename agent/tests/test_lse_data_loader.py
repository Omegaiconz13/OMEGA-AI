"""Tests for the LSE Data loader.

The vendor client is mocked at the loader seam (module-level _client and
cached_loader_fetch), so no test opens a socket or needs LSE_API_KEY.
"""

from __future__ import annotations

import os

import pandas as pd
import pytest

from backtest.loaders import lse_data_loader as mod
from backtest.loaders.lse_data_loader import (
    DataLoader,
    _frame_to_ohlcv,
    _lse_timeframe,
    _to_lse_symbol,
)
from backtest.loaders.registry import (
    FALLBACK_CHAINS,
    PRICE_CALIBER_BY_SOURCE,
    VALID_SOURCES,
)
from tests.loader_contract import assert_loader_contract

KEY_ENV = "LSE_API_KEY"
UK_ENV = "VIBE_TRADING_LSE_DATA_UK_CURRENCY"


class _Refusal(Exception):
    """Stand-in for lse.LSEError with the fields the loader inspects."""

    def __init__(self, status: int, code: str = "request-failed", message: str = "refused"):
        super().__init__(message)
        self.status = status
        self.code = code
        self.message = message


class _FakeClient:
    """Records calls and replays canned candles/factors/estimate payloads."""

    def __init__(
        self,
        rows=None,
        *,
        candles_by_symbol=None,
        factors=None,
        estimate=None,
        export_rows=None,
    ):
        self.rows = rows or []
        self.candles_by_symbol = candles_by_symbol or {}
        self.factors_data = factors
        self.estimate_data = estimate
        self.export_rows = export_rows or []
        self.calls: list[tuple] = []

    def candles(self, symbol, timeframe, **kwargs):
        self.calls.append(("candles", symbol, timeframe, kwargs))
        value = self.candles_by_symbol.get(symbol, self.rows)
        if isinstance(value, Exception):
            raise value
        return value

    def factors(self, market, symbol):
        self.calls.append(("factors", market, symbol))
        if isinstance(self.factors_data, Exception):
            raise self.factors_data
        return self.factors_data or {}

    def estimate(self, market, symbol, timeframe, start, end):
        self.calls.append(("estimate", market, symbol, timeframe, start, end))
        return self.estimate_data or {}

    def export(self, market, symbol, timeframe, start, end, *, dest, timeout):
        self.calls.append(("export", market, symbol, dest, timeout))
        path = os.path.join(dest, f"{symbol}_{timeframe}.parquet")
        pd.DataFrame(self.export_rows).to_parquet(path)
        return path


def _daily_rows() -> list[dict]:
    return [
        {
            "timestamp": "2024-01-02T14:30:00Z",
            "date": "2024-01-02",
            "symbol": "AAPL",
            "open": 187.15,
            "high": 188.44,
            "low": 183.89,
            "close": 185.14,
            "volume": 82488700,
            "trades": 500000,
        },
        {
            "timestamp": "2024-01-03T14:30:00Z",
            "date": "2024-01-03",
            "symbol": "AAPL",
            "open": 184.22,
            "high": 185.88,
            "low": 183.43,
            "close": 184.25,
            "volume": 58414500,
            "trades": 400000,
        },
    ]


@pytest.fixture(autouse=True)
def _isolated(monkeypatch: pytest.MonkeyPatch) -> None:
    """Reset key, currency override, probe cache and the frame cache per test."""
    monkeypatch.delenv(KEY_ENV, raising=False)
    monkeypatch.delenv(UK_ENV, raising=False)
    monkeypatch.setattr(mod, "_UK_PROBE", {})
    monkeypatch.setattr(mod, "cached_loader_fetch", lambda *, fetch, **kwargs: fetch())


def _use(monkeypatch: pytest.MonkeyPatch, client: _FakeClient) -> _FakeClient:
    monkeypatch.setenv(KEY_ENV, "test-key-123")
    monkeypatch.setattr(mod, "_client", lambda: client)
    return client


# ---------------------------------------------------------------------------
# Symbol mapping
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "code, expected",
    [
        ("AAPL.US", ("us_stocks", "AAPL")),
        ("AAPL", ("us_stocks", "AAPL")),
        ("msft", ("us_stocks", "MSFT")),
        ("BRK.B.US", ("us_stocks", "BRK.B")),
        ("ULVR.L", ("uk_stocks", "ULVR")),
        ("VOD.L", ("uk_stocks", "VOD")),
        ("TD.TO", ("ca_stocks", "TD")),
        ("ABC.V", ("ca_stocks", "ABC")),
        ("EURUSD.FX", ("forex", "EUR_USD")),
        ("EUR/USD", ("forex", "EUR_USD")),
        ("XAUUSD", ("forex", "XAU_USD")),
        ("BTC-USDT", ("crypto", "BTCUSDT")),
        ("BTC/USDT", ("crypto", "BTCUSDT")),
        ("BTCUSDT", ("crypto", "BTCUSDT")),
        ("ETHBTC", ("crypto", "ETHBTC")),
        ("BTC-USD", ("crypto", "BTCUSDT")),
    ],
)
def test_symbols_map_to_vendor_pairs(code: str, expected) -> None:
    assert _to_lse_symbol(code) == expected


@pytest.mark.parametrize(
    "code",
    ["", "00700.HK", "600519.SH", "000001.SZ", "7203.T", "ES.CME", "^SPX", "000001"],
)
def test_other_markets_are_not_served(code: str) -> None:
    assert _to_lse_symbol(code) is None


# ---------------------------------------------------------------------------
# Intervals
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "interval, expected",
    [
        ("1m", "1m"),
        ("5m", "5m"),
        ("15m", "15m"),
        ("30m", "30m"),
        ("1H", "1h"),
        ("4H", "4h"),
        ("1D", "1d"),
        ("1W", "1w"),
        ("1M", "1mo"),
        ("2H", None),
        ("1s", None),
        ("", None),
    ],
)
def test_intervals_map_verbatim(interval: str, expected) -> None:
    assert _lse_timeframe(interval) == expected


def test_fetch_rejects_unknown_interval(monkeypatch: pytest.MonkeyPatch) -> None:
    built = []

    def _explode() -> None:
        built.append(True)
        raise AssertionError("the client must not be built for a bad interval")

    monkeypatch.setattr(mod, "_client", _explode)
    assert DataLoader().fetch(["AAPL.US"], "2024-01-01", "2024-01-31", interval="2H") == {}
    assert built == []


def test_fetch_validates_dates(monkeypatch: pytest.MonkeyPatch) -> None:
    _use(monkeypatch, _FakeClient(rows=_daily_rows()))
    with pytest.raises(ValueError):
        DataLoader().fetch(["AAPL.US"], "2024-02-01", "2024-01-01")


# ---------------------------------------------------------------------------
# Frame normalization
# ---------------------------------------------------------------------------


def test_daily_rows_use_the_session_date() -> None:
    frame = _frame_to_ohlcv(_daily_rows(), "1d")
    assert frame is not None
    assert list(frame.index) == [
        pd.Timestamp("2024-01-02"),
        pd.Timestamp("2024-01-03"),
    ]
    assert frame.index.tz is None
    assert frame.attrs["timestamp_basis"] == "session_date"
    assert frame.attrs["timezone"] == "UTC"
    assert frame.attrs["adjustment"] == "split"
    assert float(frame["close"].iloc[0]) == pytest.approx(185.14)
    assert_loader_contract(frame, context="lse_data daily")


def test_intraday_rows_keep_the_bar_timestamp() -> None:
    rows = [
        {
            "timestamp": "2024-01-02T14:31:00Z",
            "symbol": "AAPL",
            "open": 187.15,
            "high": 187.40,
            "low": 187.10,
            "close": 187.35,
            "volume": 1200,
        }
    ]
    frame = _frame_to_ohlcv(rows, "1h")
    assert frame is not None
    assert list(frame.index) == [pd.Timestamp("2024-01-02 14:31:00")]
    assert frame.attrs["timestamp_basis"] == "bar_open"
    assert_loader_contract(frame, context="lse_data intraday")


def test_rows_without_prices_are_rejected() -> None:
    assert _frame_to_ohlcv([{"timestamp": "2024-01-02T14:31:00Z", "open": 1.0}], "1h") is None
    assert _frame_to_ohlcv([], "1d") is None


def test_duplicate_bars_keep_the_last_row() -> None:
    rows = _daily_rows() + [dict(_daily_rows()[0], close=999.0)]
    frame = _frame_to_ohlcv(rows, "1d")
    assert frame is not None
    assert len(frame) == 2
    assert float(frame["close"].iloc[0]) == pytest.approx(999.0)


# ---------------------------------------------------------------------------
# Availability
# ---------------------------------------------------------------------------


def test_unavailable_without_key() -> None:
    assert DataLoader().is_available() is False


def test_placeholder_key_is_not_a_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(KEY_ENV, "your-lse-api-key")
    assert DataLoader().is_available() is False


def test_available_with_key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(KEY_ENV, "test-key-123")
    assert DataLoader().is_available() is True


def test_fetch_without_key_returns_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(mod, "_client", lambda: pytest.fail("no client without a key"))
    assert DataLoader().fetch(["AAPL.US"], "2024-01-01", "2024-01-31") == {}


# ---------------------------------------------------------------------------
# Fetch
# ---------------------------------------------------------------------------


def test_fetch_returns_normalized_frames(monkeypatch: pytest.MonkeyPatch) -> None:
    client = _use(monkeypatch, _FakeClient(rows=_daily_rows()))
    out = DataLoader().fetch(["AAPL.US", "MSFT.US"], "2024-01-01", "2024-01-31")

    assert set(out) == {"AAPL.US", "MSFT.US"}
    for frame in out.values():
        assert frame.attrs["adjustment"] == "split"
        assert len(frame) == 2
        assert_loader_contract(frame, context="lse_data fetch")
    candle_calls = [call for call in client.calls if call[0] == "candles"]
    assert [call[1] for call in candle_calls] == ["AAPL", "MSFT"]
    assert candle_calls[0][2] == "1d"
    assert candle_calls[0][3]["market"] == "us_stocks"
    assert candle_calls[0][3]["adjusted"] is True
    assert candle_calls[0][3]["limit"] == 5000


def test_uk_lines_are_scaled_from_pence(monkeypatch: pytest.MonkeyPatch) -> None:
    rows = [
        {
            "timestamp": "2024-01-02T08:00:00Z",
            "date": "2024-01-02",
            "symbol": "ULVR",
            "open": 3800.0,
            "high": 3830.0,
            "low": 3790.0,
            "close": 3825.0,
            "volume": 5000000,
        }
    ]
    client = _use(monkeypatch, _FakeClient(rows=rows, factors={"dividends": {"unit": "GBX"}}))
    out = DataLoader().fetch(["ULVR.L", "VOD.L"], "2024-01-01", "2024-01-31")

    frame = out["ULVR.L"]
    assert float(frame["close"].iloc[0]) == pytest.approx(38.25)
    assert frame.attrs["quote_currency"] == "GBP"
    assert frame.attrs["currency_conversion"].startswith("GBp")
    factors = [call for call in client.calls if call[0] == "factors"]
    assert len(factors) == 1  # one market-level probe, reused for the batch
    assert factors[0][1] == "uk_stocks"


def test_uk_currency_override_skips_the_probe(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(UK_ENV, "GBP")
    rows = [
        {
            "timestamp": "2024-01-02T08:00:00Z",
            "date": "2024-01-02",
            "symbol": "ULVR",
            "open": 38.0,
            "high": 38.3,
            "low": 37.9,
            "close": 38.25,
            "volume": 5000000,
        }
    ]
    client = _use(monkeypatch, _FakeClient(rows=rows))
    out = DataLoader().fetch(["ULVR.L"], "2024-01-01", "2024-01-31")

    assert float(out["ULVR.L"]["close"].iloc[0]) == pytest.approx(38.25)
    assert out["ULVR.L"].attrs["currency_conversion"] == "none"
    assert [call for call in client.calls if call[0] == "factors"] == []


def test_one_bad_symbol_does_not_sink_the_batch(monkeypatch: pytest.MonkeyPatch) -> None:
    client = _FakeClient(rows=_daily_rows(), candles_by_symbol={"BAD": ValueError("boom")})
    _use(monkeypatch, client)
    out = DataLoader().fetch(["BAD.US", "AAPL.US"], "2024-01-01", "2024-01-31")
    assert set(out) == {"AAPL.US"}


def test_unknown_symbol_404_falls_through(monkeypatch: pytest.MonkeyPatch) -> None:
    client = _FakeClient(
        rows=_daily_rows(),
        candles_by_symbol={"ZZZZ": _Refusal(404, "symbol-not-found")},
    )
    _use(monkeypatch, client)
    out = DataLoader().fetch(["ZZZZ.US", "AAPL.US"], "2024-01-01", "2024-01-31")
    assert set(out) == {"AAPL.US"}


def test_plan_refusal_stops_the_rest_of_the_batch(monkeypatch: pytest.MonkeyPatch) -> None:
    client = _FakeClient(
        rows=_daily_rows(),
        candles_by_symbol={"AAPL": _Refusal(403, "market-not-in-plan")},
    )
    _use(monkeypatch, client)
    out = DataLoader().fetch(["AAPL.US", "MSFT.US"], "2024-01-01", "2024-01-31")
    assert out == {}
    candles = [call for call in client.calls if call[0] == "candles"]
    assert len(candles) == 1


# ---------------------------------------------------------------------------
# Export path
# ---------------------------------------------------------------------------


def test_full_page_switches_to_the_export(monkeypatch: pytest.MonkeyPatch) -> None:
    page = [
        {
            "timestamp": f"2024-01-02T{index // 60:02d}:{index % 60:02d}:00Z",
            "open": 100.0,
            "high": 101.0,
            "low": 99.0,
            "close": 100.5,
            "volume": 10,
        }
        for index in range(5000)
    ]
    export_rows = [
        {
            "timestamp": "2024-01-02T14:30:00Z",
            "open": 1.0,
            "high": 2.0,
            "low": 0.5,
            "close": 1.5,
            "volume": 3,
        },
        {
            "timestamp": "2024-01-03T14:30:00Z",
            "open": 1.5,
            "high": 2.5,
            "low": 1.0,
            "close": 2.0,
            "volume": 4,
        },
    ]
    client = _FakeClient(rows=page, estimate={"rows": 6000}, export_rows=export_rows)
    _use(monkeypatch, client)
    out = DataLoader().fetch(["AAPL.US"], "2000-01-01", "2024-01-31", interval="1m")

    assert len(out["AAPL.US"]) == 2
    exports = [call for call in client.calls if call[0] == "export"]
    assert len(exports) == 1
    dest = exports[0][3]
    assert not os.path.exists(dest)  # the temporary directory is cleaned up
    assert exports[0][4] > 0


def test_window_above_the_export_cap_is_refused(monkeypatch: pytest.MonkeyPatch) -> None:
    page = [
        {
            "timestamp": "2024-01-02T14:30:00Z",
            "open": 1.0,
            "high": 2.0,
            "low": 0.5,
            "close": 1.5,
            "volume": 3,
        }
    ] * 5000
    client = _FakeClient(rows=page, estimate={"rows": 2_500_001})
    _use(monkeypatch, client)
    out = DataLoader().fetch(["AAPL.US"], "2000-01-01", "2024-01-31", interval="1m")
    assert out == {}
    assert [call for call in client.calls if call[0] == "export"] == []


# ---------------------------------------------------------------------------
# Registry wiring
# ---------------------------------------------------------------------------


def test_registry_lists_the_source() -> None:
    assert "lse_data" in VALID_SOURCES
    assert PRICE_CALIBER_BY_SOURCE["lse_data"] == "split"
    for market in ("us_equity", "uk_equity", "ca_equity", "forex", "crypto"):
        assert "lse_data" in FALLBACK_CHAINS[market]
        assert FALLBACK_CHAINS[market][-1] == "local"
