"""Journal analytics computed server-side from stored executions.

Reuses the FIFO round-trip pairing from the trade-journal analyzer so the
stored journal, ad-hoc file imports and agent answers all agree on how
P&L is attributed.
"""

from __future__ import annotations

from collections import defaultdict
from typing import Any

import pandas as pd

from src.tools.trade_journal_tool import pair_trades_fifo

#: Cap on equity-curve points; a long journal keeps its recent shape only.
_EQUITY_POINTS = 2000


def _frame_from_rows(rows: list[dict[str, Any]]) -> pd.DataFrame:
    if not rows:
        return pd.DataFrame(columns=["symbol", "side", "quantity", "price", "fee", "datetime"])
    frame = pd.DataFrame(
        [
            {
                "symbol": r["symbol"],
                "side": r["side"],
                "quantity": float(r["quantity"]),
                "price": float(r["price"]),
                "fee": float(r["fee"] or 0.0),
                "datetime": r["executed_at"],
            }
            for r in rows
        ]
    )
    frame["datetime"] = pd.to_datetime(frame["datetime"], errors="coerce", utc=True)
    return frame.sort_values("datetime").reset_index(drop=True)


def journal_summary(
    rows: list[dict[str, Any]], round_trip_limit: int = 200
) -> dict[str, Any]:
    """Pair stored fills into round trips and aggregate the profile.

    Currency mixing: ``pair_trades_fifo`` tags each trip with the symbol's
    settlement currency; sums here are per-currency and the headline net
    P&L is reported per currency, never added across denominations.
    """
    frame = _frame_from_rows(rows)
    trips = pair_trades_fifo(frame) if not frame.empty else []

    by_currency: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for trip in trips:
        by_currency[trip.get("currency") or "USD"].append(trip)

    currencies: dict[str, Any] = {}
    for currency, cur_trips in by_currency.items():
        pnls = [float(t["pnl"]) for t in cur_trips]
        wins = [p for p in pnls if p > 0]
        losses = [p for p in pnls if p < 0]
        net = sum(pnls)
        gross_profit = sum(wins)
        gross_loss = -sum(losses)
        equity, peak, max_dd = 0.0, 0.0, 0.0
        ordered = sorted(cur_trips, key=lambda t: str(t["sell_dt"]))
        for trip in ordered:
            equity += float(trip["pnl"])
            peak = max(peak, equity)
            max_dd = max(max_dd, peak - equity)
        currencies[currency] = {
            "closedTrades": len(cur_trips),
            "netPnl": round(net, 2),
            "expectancy": round(net / len(cur_trips), 2) if cur_trips else None,
            "wins": len(wins),
            "losses": len(losses),
            "breakevens": sum(1 for p in pnls if p == 0),
            "winRate": round(len(wins) / len(cur_trips), 4) if cur_trips else None,
            # Unbounded profit factor (profits, zero losses) is reported as
            # null with an explicit flag, matching the frontend's core engine.
            "profitFactorIsInfinite": bool(gross_profit > 0 and gross_loss == 0),
            "profitFactor": (
                round(gross_profit / gross_loss, 4) if gross_loss > 0 and gross_profit > 0 else None
            ),
            "avgWin": round(sum(wins) / len(wins), 2) if wins else None,
            "avgLoss": round(sum(losses) / len(losses), 2) if losses else None,
            "largestWin": round(max(wins), 2) if wins else None,
            "largestLoss": round(min(losses), 2) if losses else None,
            "avgHoldDays": round(sum(float(t["hold_days"]) for t in cur_trips) / len(cur_trips), 2) if cur_trips else None,
            "maxDrawdown": round(max_dd, 2),
        }

    symbols: dict[str, Any] = {}
    sym_stats: dict[str, dict[str, float]] = defaultdict(lambda: {"n": 0.0, "pnl": 0.0, "wins": 0.0})
    for trip in trips:
        key = f"{trip['symbol']}::{trip.get('currency') or 'USD'}"
        st = sym_stats[key]
        st["n"] += 1
        st["pnl"] += float(trip["pnl"])
        if float(trip["pnl"]) > 0:
            st["wins"] += 1
    for key, st in sym_stats.items():
        symbol, currency = key.split("::")
        symbols[key] = {
            "symbol": symbol,
            "currency": currency,
            "trades": int(st["n"]),
            "netPnl": round(st["pnl"], 2),
            "winRate": round(st["wins"] / st["n"], 4) if st["n"] else None,
        }

    # Open exposure: net signed quantity per symbol that pairing left unmatched.
    signed: dict[str, float] = defaultdict(float)
    for r in rows:
        signed[f"{r['symbol']}"] += float(r["quantity"]) * (1 if r["side"] == "buy" else -1)
    open_positions = [
        {"symbol": sym, "netQuantity": round(qty, 6)}
        for sym, qty in sorted(signed.items())
        if abs(qty) > 1e-9
    ]

    # The cumulative curve is derived here from the same paired trips, so the
    # browser draws a stored result instead of re-pairing fills of its own.
    running = 0.0
    equity: list[dict[str, Any]] = []
    for trip in sorted(trips, key=lambda t: str(t["sell_dt"])):
        running += float(trip["pnl"])
        equity.append({"t": str(trip["sell_dt"]), "cumNetPnl": round(running, 2)})

    return {
        "executions": len(rows),
        "closedTrades": len(trips),
        "currencies": currencies,
        "symbols": dict(sorted(symbols.items(), key=lambda kv: -abs(kv[1]["netPnl"]))[:round_trip_limit]),
        "openPositions": open_positions,
        "equity": equity[-_EQUITY_POINTS:],
        "roundTrips": [
            {
                "symbol": t["symbol"],
                "side": t["side"],
                "qty": t["qty"],
                "buyPrice": t["buy_price"],
                "sellPrice": t["sell_price"],
                "buyAt": str(t["buy_dt"]),
                "sellAt": str(t["sell_dt"]),
                "holdDays": t["hold_days"],
                "pnl": t["pnl"],
                "pnlPct": t["pnl_pct"],
                "currency": t.get("currency"),
            }
            for t in sorted(trips, key=lambda t: str(t["sell_dt"]), reverse=True)[:round_trip_limit]
        ],
    }
