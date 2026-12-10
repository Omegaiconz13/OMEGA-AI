"""Trade journal HTTP routes: stored executions, daily entries and summary.

Reads use the standard auth gate; mutations use the settings write gate,
matching the paper-account routes. The same store backs the
``trade_journal_store`` agent tool, so anything saved here is visible to
the agent without re-uploading files.
"""

from __future__ import annotations

from typing import Any, Callable

from fastapi import Depends, FastAPI, HTTPException, Query
from pydantic import BaseModel, ConfigDict, Field

from src.journal.analysis import journal_summary
from src.journal.store import JournalStore

AuthDep = Callable[..., Any]

_DEFAULT_LIMIT = 5000


class ExecutionIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    symbol: str = Field(min_length=1, max_length=64)
    side: str = Field(pattern="^(buy|sell)$")
    quantity: float = Field(gt=0)
    price: float = Field(ge=0)
    fee: float = Field(default=0, ge=0)
    executedAt: str = Field(min_length=4, max_length=64)
    assetClass: str | None = Field(default=None, max_length=16)
    source: str = Field(default="manual", max_length=16)
    note: str | None = Field(default=None, max_length=2000)


class ExecutionsIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    items: list[ExecutionIn] = Field(min_length=1, max_length=20000)


class AnnotationIn(BaseModel):
    """Per-trade annotations keyed by ``RoundTrip.key``.

    Every field is optional except the key so the UI can patch one aspect
    (a rating, a stop) without resending the rest.
    """

    model_config = ConfigDict(extra="forbid")

    tradeKey: str = Field(min_length=1, max_length=256)
    tags: list[str] = Field(default_factory=list, max_length=64)
    mistakes: list[str] = Field(default_factory=list, max_length=64)
    playbook: str | None = Field(default=None, max_length=64)
    notes: str | None = Field(default=None, max_length=20000)
    rating: int | None = Field(default=None, ge=0, le=5)
    stopLoss: float | None = Field(default=None, ge=0)
    profitTarget: float | None = Field(default=None, ge=0)
    reviewed: bool = False


class EntryIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    date: str = Field(pattern=r"^\d{4}-\d{2}-\d{2}$")
    body: str = Field(min_length=1, max_length=20000)


def register_journal_routes(
    app: FastAPI,
    require_auth: AuthDep | None = None,
    require_write: AuthDep | None = None,
    store: JournalStore | None = None,
) -> None:
    """Mount ``/journal/*`` routes.

    Args:
        app: FastAPI application to extend.
        require_auth: Read gate; resolved from ``api_server`` when omitted.
        require_write: Mutation gate (settings write auth) — same resolution.
        store: Journal store to bind; defaults to the shared local database.
    """
    if require_auth is None or require_write is None:
        import sys

        host = sys.modules.get("api_server") or sys.modules.get("agent.api_server")
        if host is None:
            raise RuntimeError(
                "register_journal_routes: api_server not in sys.modules; "
                "pass require_auth and require_write explicitly"
            )
        if require_auth is None:
            require_auth = host.require_local_or_auth
        if require_write is None:
            require_write = host.require_settings_write_auth

    store = store or JournalStore()

    @app.get("/journal/executions", dependencies=[Depends(require_auth)])
    def list_executions(
        symbol: str | None = Query(default=None),
        limit: int = Query(default=_DEFAULT_LIMIT, ge=1, le=20000),
    ) -> list[dict[str, Any]]:
        return store.list_executions(symbol=symbol, limit=limit)

    @app.post("/journal/executions", dependencies=[Depends(require_write)])
    def add_executions(body: ExecutionsIn) -> dict[str, Any]:
        try:
            rows = store.add_executions([item.model_dump() for item in body.items])
        except (KeyError, ValueError) as exc:
            raise HTTPException(422, str(exc)) from exc
        return {"added": len(rows), "items": rows}

    @app.delete("/journal/executions/{execution_id}", dependencies=[Depends(require_write)])
    def delete_execution(execution_id: str) -> dict[str, Any]:
        if not store.delete_execution(execution_id):
            raise HTTPException(404, "Execution not found")
        return {"deleted": execution_id}

    @app.delete("/journal/executions", dependencies=[Depends(require_write)])
    def clear_executions() -> dict[str, Any]:
        return {"deleted": store.clear_executions()}

    @app.get("/journal/entries", dependencies=[Depends(require_auth)])
    def list_entries() -> list[dict[str, Any]]:
        return store.list_entries()

    @app.post("/journal/entries", dependencies=[Depends(require_write)])
    def upsert_entry(body: EntryIn) -> dict[str, Any]:
        return store.upsert_entry(body.date, body.body)

    @app.delete("/journal/entries/{date}", dependencies=[Depends(require_write)])
    def delete_entry(date: str) -> dict[str, Any]:
        if not store.delete_entry(date):
            raise HTTPException(404, "Entry not found")
        return {"deleted": date}

    @app.get("/journal/annotations", dependencies=[Depends(require_auth)])
    def list_annotations() -> list[dict[str, Any]]:
        return store.list_annotations()

    @app.post("/journal/annotations", dependencies=[Depends(require_write)])
    def upsert_annotation(body: AnnotationIn) -> dict[str, Any]:
        try:
            return store.upsert_annotation(body.model_dump())
        except (KeyError, ValueError) as exc:
            raise HTTPException(422, str(exc)) from exc

    @app.delete("/journal/annotations/{trade_key}", dependencies=[Depends(require_write)])
    def delete_annotation(trade_key: str) -> dict[str, Any]:
        if not store.delete_annotation(trade_key):
            raise HTTPException(404, "Annotation not found")
        return {"deleted": trade_key}

    @app.get("/journal/summary", dependencies=[Depends(require_auth)])
    def summary(
        symbol: str | None = Query(default=None),
        limit: int = Query(default=_DEFAULT_LIMIT, ge=1, le=20000),
    ) -> dict[str, Any]:
        return journal_summary(store.list_executions(symbol=symbol, limit=limit))
