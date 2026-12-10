"""SQLite-backed trade journal store.

One local database (``~/.vibe-trading/journal.db``, WAL mode) holds the
journal's two fact types:

- ``executions``: atomic fills — the same shape the Journal page edits and
  the agent tool reads. Rows are never mutated by analytics.
- ``entries``: dated free-text journal notes the user writes and the agent
  can read back for reflection.
- ``trade_annotations``: per-round-trip review data (tags, mistakes,
  playbook, notes, rating, stop/target, reviewed flag). The key is the
  paired trade's stable ``RoundTrip.key`` so annotations survive reloads
  and stay anchored to the same fill history.

Storage only; pairing and metrics live in :mod:`src.journal.analysis`.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import uuid
from pathlib import Path
from typing import Any

_DEFAULT_DB_PATH = Path.home() / ".vibe-trading" / "journal.db"

_SCHEMA = """
CREATE TABLE IF NOT EXISTS executions (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL DEFAULT 'default',
    symbol TEXT NOT NULL,
    side TEXT NOT NULL CHECK (side IN ('buy', 'sell')),
    quantity REAL NOT NULL CHECK (quantity > 0),
    price REAL NOT NULL CHECK (price >= 0),
    fee REAL NOT NULL DEFAULT 0 CHECK (fee >= 0),
    executed_at TEXT NOT NULL,
    asset_class TEXT,
    source TEXT NOT NULL DEFAULT 'manual',
    note TEXT,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_executions_symbol ON executions (symbol);
CREATE INDEX IF NOT EXISTS idx_executions_time ON executions (executed_at);
CREATE TABLE IF NOT EXISTS entries (
    date TEXT PRIMARY KEY,
    body TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS trade_annotations (
    trade_key TEXT PRIMARY KEY,
    tags TEXT NOT NULL DEFAULT '[]',
    mistakes TEXT NOT NULL DEFAULT '[]',
    playbook TEXT,
    notes TEXT,
    rating INTEGER,
    stop_loss REAL,
    profit_target REAL,
    reviewed INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
);
"""

_EXECUTION_COLUMNS = (
    "id", "account_id", "symbol", "side", "quantity", "price", "fee",
    "executed_at", "asset_class", "source", "note", "created_at",
)


class JournalStore:
    """Thread-safe access to the journal database."""

    def __init__(self, db_path: Path | None = None) -> None:
        self._path = Path(db_path) if db_path else _DEFAULT_DB_PATH
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(str(self._path), check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        self._conn.execute("PRAGMA journal_mode=WAL")
        self._conn.executescript(_SCHEMA)
        self._conn.commit()

    # -- executions -------------------------------------------------------

    def add_executions(self, items: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Insert fills; missing ids/timestamps get generated server-side."""
        rows: list[dict[str, Any]] = []
        with self._lock:
            cur = self._conn.cursor()
            for item in items:
                row = {
                    "id": str(item.get("id") or uuid.uuid4().hex),
                    "account_id": str(item.get("accountId") or item.get("account_id") or "default"),
                    "symbol": str(item["symbol"]).strip(),
                    "side": str(item["side"]).strip().lower(),
                    "quantity": float(item["quantity"]),
                    "price": float(item["price"]),
                    "fee": float(item.get("fee") or 0.0),
                    "executed_at": str(item["executedAt"] if item.get("executedAt") is not None else item.get("executed_at")),
                    "asset_class": item.get("assetClass") or item.get("asset_class"),
                    "source": str(item.get("source") or "manual"),
                    "note": item.get("note"),
                    "created_at": item.get("createdAt") or item.get("created_at") or _utcnow(),
                }
                if row["side"] not in ("buy", "sell"):
                    raise ValueError(f"side must be buy or sell, got {row['side']!r}")
                if row["quantity"] <= 0:
                    raise ValueError(f"quantity must be positive, got {row['quantity']}")
                if row["price"] < 0 or row["fee"] < 0:
                    raise ValueError("price and fee must be non-negative")
                cur.execute(
                    f"INSERT INTO executions ({', '.join(_EXECUTION_COLUMNS)}) "
                    f"VALUES ({', '.join('?' * len(_EXECUTION_COLUMNS))})",
                    tuple(row[c] for c in _EXECUTION_COLUMNS),
                )
                rows.append(row)
            self._conn.commit()
        return rows

    def list_executions(
        self, symbol: str | None = None, limit: int = 5000
    ) -> list[dict[str, Any]]:
        """Chronological fills, oldest first (pairing order)."""
        with self._lock:
            if symbol:
                cur = self._conn.execute(
                    "SELECT * FROM executions WHERE symbol = ? ORDER BY executed_at, id LIMIT ?",
                    (symbol, int(limit)),
                )
            else:
                cur = self._conn.execute(
                    "SELECT * FROM executions ORDER BY executed_at, id LIMIT ?", (int(limit),)
                )
            return [dict(r) for r in cur.fetchall()]

    def delete_execution(self, execution_id: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM executions WHERE id = ?", (execution_id,))
            self._conn.commit()
            return cur.rowcount > 0

    def clear_executions(self) -> int:
        with self._lock:
            cur = self._conn.execute("DELETE FROM executions")
            self._conn.commit()
            return cur.rowcount

    # -- entries ----------------------------------------------------------

    def upsert_entry(self, date: str, body: str) -> dict[str, Any]:
        with self._lock:
            self._conn.execute(
                "INSERT INTO entries (date, body, updated_at) VALUES (?, ?, ?) "
                "ON CONFLICT (date) DO UPDATE SET body = excluded.body, updated_at = excluded.updated_at",
                (date, body, _utcnow()),
            )
            self._conn.commit()
        return {"date": date, "body": body, "updatedAt": _utcnow()}

    def list_entries(self) -> list[dict[str, Any]]:
        with self._lock:
            cur = self._conn.execute("SELECT * FROM entries ORDER BY date DESC")
            return [
                {"date": r["date"], "body": r["body"], "updatedAt": r["updated_at"]}
                for r in cur.fetchall()
            ]

    def delete_entry(self, date: str) -> bool:
        with self._lock:
            cur = self._conn.execute("DELETE FROM entries WHERE date = ?", (date,))
            self._conn.commit()
            return cur.rowcount > 0

    # -- annotations ------------------------------------------------------

    def list_annotations(self) -> list[dict[str, Any]]:
        """Every stored annotation, newest update first."""
        with self._lock:
            cur = self._conn.execute(
                "SELECT * FROM trade_annotations ORDER BY updated_at DESC"
            )
            return [_annotation_row(r) for r in cur.fetchall()]

    def upsert_annotation(self, item: dict[str, Any]) -> dict[str, Any]:
        """Create or replace one round trip's annotation.

        Validation mirrors the HTTP layer but stays authoritative here so the
        agent tool cannot persist out-of-range values either.
        """
        trade_key = str(item.get("tradeKey") or item.get("trade_key") or "").strip()
        if not trade_key:
            raise ValueError("tradeKey must be non-empty")
        tags = _string_list(item.get("tags"))
        mistakes = _string_list(item.get("mistakes"))
        rating = item.get("rating")
        if rating is not None:
            rating = int(rating)
            if rating < 0 or rating > 5:
                raise ValueError("rating must be between 0 and 5")
        stop_loss = item.get("stopLoss", item.get("stop_loss"))
        profit_target = item.get("profitTarget", item.get("profit_target"))
        for label, value in (("stopLoss", stop_loss), ("profitTarget", profit_target)):
            if value is not None and float(value) < 0:
                raise ValueError(f"{label} must be non-negative")
        playbook = item.get("playbook")
        notes = item.get("notes")
        reviewed = 1 if item.get("reviewed") else 0
        updated_at = _utcnow()
        with self._lock:
            self._conn.execute(
                "INSERT INTO trade_annotations (trade_key, tags, mistakes, playbook, "
                "notes, rating, stop_loss, profit_target, reviewed, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) "
                "ON CONFLICT (trade_key) DO UPDATE SET tags = excluded.tags, "
                "mistakes = excluded.mistakes, playbook = excluded.playbook, "
                "notes = excluded.notes, rating = excluded.rating, "
                "stop_loss = excluded.stop_loss, profit_target = excluded.profit_target, "
                "reviewed = excluded.reviewed, updated_at = excluded.updated_at",
                (
                    trade_key,
                    json.dumps(tags),
                    json.dumps(mistakes),
                    playbook,
                    notes,
                    rating,
                    stop_loss,
                    profit_target,
                    reviewed,
                    updated_at,
                ),
            )
            self._conn.commit()
        return {
            "tradeKey": trade_key,
            "tags": tags,
            "mistakes": mistakes,
            "playbook": playbook,
            "notes": notes,
            "rating": rating,
            "stopLoss": stop_loss,
            "profitTarget": profit_target,
            "reviewed": bool(reviewed),
            "updatedAt": updated_at,
        }

    def delete_annotation(self, trade_key: str) -> bool:
        with self._lock:
            cur = self._conn.execute(
                "DELETE FROM trade_annotations WHERE trade_key = ?", (trade_key,)
            )
            self._conn.commit()
            return cur.rowcount > 0


def _string_list(value: Any) -> list[str]:
    """Coerce a list of labels to trimmed, non-empty, de-duplicated strings."""
    if value is None:
        return []
    if isinstance(value, str):
        value = [value]
    out: list[str] = []
    for raw in value:
        text = str(raw).strip()
        if text and text not in out:
            out.append(text)
    return out


def _annotation_row(row: sqlite3.Row) -> dict[str, Any]:
    """Decode one stored annotation into the wire shape the UI expects."""

    def _list(raw: Any) -> list[str]:
        try:
            decoded = json.loads(raw) if raw else []
        except (TypeError, ValueError):
            return []
        return [str(v) for v in decoded] if isinstance(decoded, list) else []

    return {
        "tradeKey": row["trade_key"],
        "tags": _list(row["tags"]),
        "mistakes": _list(row["mistakes"]),
        "playbook": row["playbook"],
        "notes": row["notes"],
        "rating": row["rating"],
        "stopLoss": row["stop_loss"],
        "profitTarget": row["profit_target"],
        "reviewed": bool(row["reviewed"]),
        "updatedAt": row["updated_at"],
    }


def _utcnow() -> str:
    from datetime import datetime, timezone

    return datetime.now(timezone.utc).isoformat()
