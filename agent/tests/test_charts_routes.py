"""Tests for the Charts page HTTP routes (``/charts/meta``, ``/charts/bars``).

The market-data gateway is patched at ``charts_routes._fetch_market_payload``;
no test performs vendor I/O.
"""

from __future__ import annotations

from datetime import datetime, timezone

import pytest
from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

from src.api import charts_routes

EPOCH_2025_01_02 = int(datetime(2025, 1, 2, tzinfo=timezone.utc).timestamp() * 1000)


def _row(day: int, close: float = 100.0) -> dict:
    return {
        "trade_date": f"2025-01-{day:02d}T00:00:00",
        "open": close - 1,
        "high": close + 2,
        "low": close - 3,
        "close": close,
        "volume": 1000 + day,
    }


@pytest.fixture()
def client() -> TestClient:
    app = FastAPI()
    charts_routes.register_charts_routes(app, require_auth=lambda: None)
    return TestClient(app)


@pytest.fixture()
def fake_fetch(monkeypatch):
    calls = {}
    state = {"payload": {"AAPL": [_row(2)]}}

    def fetch(**kwargs):
        calls.update(kwargs)
        return state["payload"]

    monkeypatch.setattr(charts_routes, "_fetch_market_payload", fetch)
    return state, calls


def test_meta_lists_intervals_and_registered_sources(client):
    response = client.get("/charts/meta")
    assert response.status_code == 200
    body = response.json()
    assert body["intervals"] == list(charts_routes.CHART_INTERVALS)
    names = [source["name"] for source in body["sources"]]
    assert names[0] == "auto"
    assert "lse_data" in names
    assert "yahoo" in names
    assert names == ["auto"] + sorted(names[1:])
    auto = body["sources"][0]
    assert "us_equity" in auto["markets"]
    assert body["limits"]["max_bars"] == charts_routes.MAX_BARS


def test_chart_intervals_match_the_market_data_tool():
    from src.tools.market_data_tool import _VALID_INTERVALS

    assert set(charts_routes.CHART_INTERVALS) == set(_VALID_INTERVALS)


def test_bars_maps_rows_to_epoch_milliseconds(client, fake_fetch):
    state, calls = fake_fetch
    state["payload"] = {
        "AAPL": [_row(2, 101.0), _row(3, 102.0)],
        "_provenance": {"AAPL": {"source": "yahoo", "adjustment": "split_dividend"}},
    }

    response = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31", "interval": "1d"},
    )

    assert response.status_code == 200
    body = response.json()
    assert [bar["time"] for bar in body["bars"]] == [
        EPOCH_2025_01_02,
        int(datetime(2025, 1, 3, tzinfo=timezone.utc).timestamp() * 1000),
    ]
    assert body["bars"][0]["volume"] == 1002
    assert body["bars"][0]["close"] == 101.0
    assert body["provenance"] == {"source": "yahoo", "adjustment": "split_dividend"}
    assert body["truncated"] is False
    assert body["interval"] == "1D"
    assert body["source_requested"] == "auto"
    assert calls["codes"] == ["AAPL"]
    assert calls["start_date"] == "2025-01-01"
    assert calls["end_date"] == "2025-01-31"
    assert calls["interval"] == "1D"
    assert calls["max_rows"] == 0
    assert calls["include_provenance"] is True


def test_bars_keeps_newest_and_reports_truncation(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {"AAPL": [_row(2), _row(3), _row(4)]}

    body = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31", "max_bars": 2},
    ).json()

    assert len(body["bars"]) == 2
    assert body["bars"][-1]["time"] == int(datetime(2025, 1, 4, tzinfo=timezone.utc).timestamp() * 1000)
    assert body["truncated"] is True


def test_bars_skips_malformed_rows(client, fake_fetch):
    state, _ = fake_fetch
    bad = dict(_row(3), close="not-a-number")
    state["payload"] = {"AAPL": [_row(2), bad]}

    body = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
    ).json()

    assert len(body["bars"]) == 1
    assert body["skipped_rows"] == 1


def test_bars_localizes_naive_intraday_timestamps_in_the_exchange_zone(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {
        "AAPL": [dict(_row(2), trade_date="2025-01-02T09:30:00")],
        "_provenance": {
            "AAPL": {"timezone": "America/New_York", "timestamp_basis": "bar_open"},
        },
    }

    body = client.get(
        "/charts/bars",
        params={
            "symbol": "AAPL",
            "start": "2025-01-01",
            "end": "2025-01-31",
            "interval": "1H",
        },
    ).json()

    expected = int(datetime(2025, 1, 2, 14, 30, tzinfo=timezone.utc).timestamp() * 1000)
    assert body["bars"][0]["time"] == expected


def test_bars_keeps_daily_session_dates_at_utc_midnight(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {
        "AAPL": [_row(2)],
        "_provenance": {
            "AAPL": {"timezone": "America/New_York", "timestamp_basis": "session_date"},
        },
    }

    body = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
    ).json()

    assert body["bars"][0]["time"] == EPOCH_2025_01_02


def test_bars_does_not_zone_shift_daily_bars(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {
        "AAPL": [_row(2)],
        "_provenance": {
            "AAPL": {"timezone": "America/New_York", "timestamp_basis": "bar_open"},
        },
    }

    body = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
    ).json()

    assert body["bars"][0]["time"] == EPOCH_2025_01_02


def test_bars_falls_back_to_utc_for_an_unknown_exchange_zone(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {
        "AAPL": [dict(_row(2), trade_date="2025-01-02T09:30:00")],
        "_provenance": {
            "AAPL": {"timezone": "Mars/Olympus", "timestamp_basis": "bar_open"},
        },
    }

    body = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31", "interval": "1H"},
    ).json()

    expected = int(datetime(2025, 1, 2, 9, 30, tzinfo=timezone.utc).timestamp() * 1000)
    assert body["bars"][0]["time"] == expected


def test_bars_normalizes_timezone_aware_timestamps(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {"AAPL": [dict(_row(2), trade_date="2025-01-02T02:00:00+02:00")]}

    body = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
    ).json()

    assert body["bars"][0]["time"] == EPOCH_2025_01_02


@pytest.mark.parametrize(
    ("params", "detail"),
    [
        ({"symbol": "AAPL", "interval": "2H"}, "interval must be one of"),
        ({"symbol": "AAPL", "source": "not-a-source"}, "source must be one of"),
        ({"symbol": "AAPL", "end": "2025-13-01"}, "end must be a valid"),
        ({"symbol": "AAPL", "start": "2025-02-01", "end": "2025-01-01"}, "start must not be after end"),
        ({"symbol": "AAPL", "max_bars": 0}, "max_bars must be between"),
        ({"symbol": "../../etc/passwd"}, "symbol must be a ticker"),
        ({"symbol": "AAPL", "start": "1990-01-01"}, "date range must be at most"),
    ],
)
def test_bars_rejects_invalid_requests(client, params, detail):
    response = client.get("/charts/bars", params=params)
    assert response.status_code == 400
    assert detail in response.json()["detail"]


def test_bars_404_lists_attempted_sources(client, fake_fetch):
    state, _ = fake_fetch
    state["payload"] = {
        "_unresolved": ["AAPL"],
        "_diagnostics": {"AAPL": {"attempts": [{"source": "yahoo", "reason": "no_data"}]}},
    }

    response = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
    )

    assert response.status_code == 404
    assert "yahoo:no_data" in response.json()["detail"]


def test_bars_maps_fetch_value_error_to_400(client, monkeypatch):
    def fetch(**kwargs):
        raise ValueError("bad symbol")

    monkeypatch.setattr(charts_routes, "_fetch_market_payload", fetch)
    response = client.get(
        "/charts/bars",
        params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
    )
    assert response.status_code == 400
    assert "bad symbol" in response.json()["detail"]


def test_routes_require_the_injected_gate():
    app = FastAPI()

    def deny() -> None:
        raise HTTPException(status_code=403, detail="denied")

    charts_routes.register_charts_routes(app, require_auth=deny)
    client = TestClient(app)

    with patch_fetch(charts_routes, lambda **kwargs: {"AAPL": [_row(2)]}):
        assert client.get("/charts/meta").status_code == 403
        assert (
            client.get(
                "/charts/bars",
                params={"symbol": "AAPL", "start": "2025-01-01", "end": "2025-01-31"},
            ).status_code
            == 403
        )


class patch_fetch:
    """Tiny context manager to swap the gateway fetch without pytest fixtures."""

    def __init__(self, module, replacement):
        self.module = module
        self.replacement = replacement
        self.original = None

    def __enter__(self):
        self.original = self.module._fetch_market_payload
        self.module._fetch_market_payload = self.replacement
        return self.replacement

    def __exit__(self, *exc_info):
        self.module._fetch_market_payload = self.original
        return False
