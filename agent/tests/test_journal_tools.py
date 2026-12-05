"""Contract tests for the stored-journal agent tool.

The stored journal and the file-import analyzer are different capabilities and
must stay separately addressable in the agent registry. The tool also accepts
an injected store so its output can be checked against the HTTP summary without
touching the user's real database.
"""

from __future__ import annotations

import json

from src.config.accessor import get_env_config
from src.journal.store import JournalStore
from src.product.tool_policy import ToolPolicy
from src.tools import build_registry
from src.tools.journal_store_tool import TradeJournalStoreTool
from src.tools.trade_journal_tool import TradeJournalTool


def test_registry_separates_stored_journal_from_file_import():
    registry = build_registry(policy=ToolPolicy.from_config(get_env_config()))

    assert isinstance(registry.get("trade_journal_store"), TradeJournalStoreTool)
    assert isinstance(registry.get("analyze_trade_journal"), TradeJournalTool)
    assert "trade_journal" not in registry.tool_names


def test_store_tool_reads_an_injected_journal(tmp_path):
    store = JournalStore(db_path=tmp_path / "journal.db")
    store.add_executions(
        [
            {
                "symbol": "AAPL",
                "side": "buy",
                "quantity": 10,
                "price": 100.0,
                "fee": 1.0,
                "executedAt": "2026-01-05T14:30:00Z",
            },
            {
                "symbol": "AAPL",
                "side": "sell",
                "quantity": 10,
                "price": 110.0,
                "fee": 1.0,
                "executedAt": "2026-01-07T15:00:00Z",
            },
        ]
    )

    payload = json.loads(TradeJournalStoreTool(store=store).execute(scope="summary"))

    assert payload["executions"] == 2
    assert payload["currencies"]["USD"]["netPnl"] == 98.0
    assert payload["roundTrips"][0]["pnl"] == 98.0
    assert payload["entriesCount"] == 0
