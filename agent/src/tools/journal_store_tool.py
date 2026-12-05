"""Agent tool for the stored in-app trade journal.

The Journal page saves fills and daily notes to the local store over
``/journal/*`` routes; this tool reads that same store so the agent can
answer questions about the user's actual recorded trades — round-trip
P&L, win rate, behavior per symbol and the written journal entries —
without asking for a file upload every session.
"""

from __future__ import annotations

import json
from typing import Any

from src.agent.tools import BaseTool
from src.journal.analysis import journal_summary
from src.journal.store import JournalStore


class TradeJournalStoreTool(BaseTool):
    name = "trade_journal_store"
    description = (
        "Read the user's stored trade journal (the fills and daily notes saved on the "
        "Journal page). Use this instead of `analyze_trade_journal` when the trades "
        "are already recorded in-app. scope=summary returns paired round trips and metrics "
        "(net P&L per currency, win rate, profit factor, max drawdown, per-symbol "
        "stats, open positions); scope=executions lists raw fills; scope=entries "
        "lists the dated journal notes. Use this before analyzing recorded trading "
        "behavior — do not ask the user to re-export a file that is already here."
    )
    parameters = {
        "type": "object",
        "properties": {
            "scope": {
                "type": "string",
                "enum": ["summary", "executions", "entries"],
                "description": "What to read: summary (default, paired trades + metrics), raw executions, or journal entries.",
            },
            "symbol": {
                "type": "string",
                "description": "Optional symbol filter (e.g. AAPL).",
            },
            "limit": {
                "type": "integer",
                "description": "Max rows to return for executions (default 100, max 1000).",
            },
        },
        "required": [],
    }
    is_readonly = True

    def __init__(self, store: JournalStore | None = None) -> None:
        # Injection is for tests and hosts that already own a store; the
        # default keeps the tool pointed at the same local database as
        # /journal/* routes.
        self._store = store

    def execute(self, **kwargs: Any) -> str:
        scope = kwargs.get("scope") or "summary"
        symbol = kwargs.get("symbol")
        store = self._store or JournalStore()
        if scope == "executions":
            try:
                limit = int(kwargs.get("limit") or 100)
            except (TypeError, ValueError):
                limit = 100
            limit = max(1, min(limit, 1000))
            rows = store.list_executions(symbol=symbol, limit=limit)
            return json.dumps({"count": len(rows), "executions": rows}, default=str)
        if scope == "entries":
            return _entries(store)
        if scope != "summary":
            return json.dumps({"status": "error", "error": f"unknown scope {scope!r}"})
        rows = store.list_executions(symbol=symbol)
        summary = journal_summary(rows)
        summary["entriesCount"] = len(store.list_entries())
        return json.dumps(summary, default=str)


def _entries(store: JournalStore) -> str:
    entries = store.list_entries()
    return json.dumps({"count": len(entries), "entries": entries}, default=str)
