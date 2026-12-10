"""Tests for the stored trade journal: store, routes and summary analysis.

No market data and no LLM — the store is pointed at a tmp_path database and
the routes are mounted with stub auth gates.
"""

from __future__ import annotations

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from urllib.parse import quote

from src.api.journal_routes import register_journal_routes
from src.journal.store import JournalStore


@pytest.fixture()
def store(tmp_path):
    return JournalStore(db_path=tmp_path / "journal.db")


@pytest.fixture()
def client(store):
    app = FastAPI()
    register_journal_routes(
        app,
        require_auth=lambda: None,
        require_write=lambda: None,
        store=store,
    )
    return TestClient(app)


_FILL = {
    "symbol": "AAPL",
    "side": "buy",
    "quantity": 10,
    "price": 100.0,
    "fee": 1.0,
    "executedAt": "2026-01-05T14:30:00Z",
}


def _post_fill(client, **overrides):
    return client.post("/journal/executions", json={"items": [{**_FILL, **overrides}]})


def test_execution_roundtrip_crud(client):
    added = _post_fill(client)
    assert added.status_code == 200, added.text
    assert added.json()["added"] == 1

    listed = client.get("/journal/executions").json()
    assert len(listed) == 1
    assert listed[0]["symbol"] == "AAPL"
    assert listed[0]["source"] == "manual"
    exec_id = listed[0]["id"]

    assert client.delete(f"/journal/executions/{exec_id}").status_code == 200
    assert client.get("/journal/executions").json() == []
    assert client.delete(f"/journal/executions/{exec_id}").status_code == 404


def test_execution_validation(client):
    bad = _post_fill(client, side="hold")
    assert bad.status_code == 422
    bad = _post_fill(client, quantity=0)
    assert bad.status_code == 422
    bad = client.post("/journal/executions", json={"items": []})
    assert bad.status_code == 422


def test_clear_executions(client):
    _post_fill(client)
    _post_fill(client, symbol="MSFT", side="sell")
    assert client.get("/journal/executions").json().__len__() == 2
    assert client.delete("/journal/executions").json()["deleted"] == 2
    assert client.get("/journal/executions").json() == []


def test_entry_upsert_and_delete(client):
    first = client.post("/journal/entries", json={"date": "2026-01-05", "body": "Chased momentum; noted."})
    assert first.status_code == 200
    second = client.post("/journal/entries", json={"date": "2026-01-05", "body": "Revised: waited for the retest."})
    assert second.status_code == 200
    entries = client.get("/journal/entries").json()
    assert len(entries) == 1
    assert entries[0]["body"].startswith("Revised")
    assert client.delete("/journal/entries/2026-01-05").status_code == 200
    assert client.delete("/journal/entries/2026-01-05").status_code == 404
    bad_date = client.post("/journal/entries", json={"date": "Jan 5", "body": "x"})
    assert bad_date.status_code == 422


def test_summary_pairs_fifo_roundtrip(client):
    _post_fill(client)  # buy 10 @ 100, fee 1
    _post_fill(
        client,
        side="sell",
        quantity=10,
        price=110.0,
        fee=1.0,
        executedAt="2026-01-07T15:00:00Z",
    )
    summary = client.get("/journal/summary").json()
    assert summary["executions"] == 2
    currency = summary["currencies"]["USD"]
    assert currency["closedTrades"] == 1
    # (110 - 100) * 10 - 2 fees
    assert currency["netPnl"] == 98.0
    assert currency["wins"] == 1
    assert currency["winRate"] == 1.0
    trip = summary["roundTrips"][0]
    assert trip["symbol"] == "AAPL"
    assert trip["pnl"] == 98.0
    assert trip["holdDays"] == pytest.approx(2.02, abs=0.05)
    # The page's headline numbers come from this payload, not a second engine.
    assert summary["closedTrades"] == 1
    assert currency["expectancy"] == 98.0
    assert summary["equity"] == [{"t": trip["sellAt"], "cumNetPnl": 98.0}]


def test_summary_reports_open_position(client):
    _post_fill(client)  # buy 10, never closed
    summary = client.get("/journal/summary").json()
    assert summary["currencies"] == {}
    assert summary["openPositions"] == [{"symbol": "AAPL", "netQuantity": 10}]


def test_annotation_roundtrip_crud(client):
    from urllib.parse import quote

    key = "acct|AAPL|long|2026-01-05T14:30:00Z"
    payload = {
        "tradeKey": key,
        "tags": ["breakout", "a-plus"],
        "mistakes": ["entry"],
        "playbook": "Opening range",
        "notes": "Waited for the retest.",
        "rating": 4,
        "stopLoss": 95.5,
        "profitTarget": 120,
        "reviewed": True,
    }
    saved = client.post("/journal/annotations", json=payload)
    assert saved.status_code == 200, saved.text
    body = saved.json()
    assert body["tradeKey"] == key
    assert body["tags"] == ["breakout", "a-plus"]
    assert body["rating"] == 4
    assert body["reviewed"] is True

    listed = client.get("/journal/annotations").json()
    assert len(listed) == 1
    assert listed[0]["tradeKey"] == key

    again = client.post("/journal/annotations", json={**payload, "rating": 2})
    assert again.status_code == 200
    assert again.json()["rating"] == 2
    assert len(client.get("/journal/annotations").json()) == 1

    path = f"/journal/annotations/{quote(key, safe='')}"
    assert client.delete(path).status_code == 200
    assert client.get("/journal/annotations").json() == []
    assert client.delete(path).status_code == 404


def test_annotation_validation(client):
    key = "acct|AAPL|long|2026-01-05T14:30:00Z"
    assert client.post("/journal/annotations", json={"tradeKey": key, "rating": 9}).status_code == 422
    assert client.post("/journal/annotations", json={"tradeKey": key, "rating": -1}).status_code == 422
    assert client.post("/journal/annotations", json={"tradeKey": ""}).status_code == 422
    assert client.post("/journal/annotations", json={"tradeKey": key, "tags": ["x"] * 65}).status_code == 422
    assert client.post("/journal/annotations", json={"tradeKey": key, "unknown": 1}).status_code == 422
    assert client.post("/journal/annotations", json={"tradeKey": key, "stopLoss": -1}).status_code == 422


def test_store_rejects_bad_side(store):
    import pytest as _pytest

    with _pytest.raises(ValueError):
        store.add_executions([{**_FILL, "side": "long"}])
