"""
MT5 Sidecar — Python FastAPI server that wraps the MetaTrader5 SDK.

Runs on the user's Windows PC alongside MT5 Terminal.
The Next.js app talks to this over HTTP (localhost:8001).

INSTALL
-------
1. Install Python 3.10+ on Windows (https://python.org)
2. Install MetaTrader 5 terminal (https://www.metatrader5.com/en/download)
3. Open MT5, log in to your broker account
4. In this folder:
   pip install -r requirements.txt
5. Run:
   python main.py
6. The sidecar will start on http://localhost:8001
7. Start the Next.js app (separate terminal):
   bun run dev
8. Open http://localhost:81 (through the gateway) or http://localhost:3000 directly
"""
import asyncio
import logging
import os
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Try to import MetaTrader5 — if it fails (e.g. on Linux/Mac), we run in MOCK mode
try:
    import MetaTrader5 as mt5
    MT5_AVAILABLE = True
except ImportError:
    MT5_AVAILABLE = False
    print("⚠ MetaTrader5 package not available — running in MOCK mode", file=sys.stderr)

# ────────────────────────────────────────────────────────────────────────────
# Config
# ────────────────────────────────────────────────────────────────────────────
LOGIN = int(os.environ.get("MT5_LOGIN", "0") or "0")
PASSWORD = os.environ.get("MT5_PASSWORD", "")
SERVER = os.environ.get("MT5_SERVER", "")
TERMINAL_PATH = os.environ.get("MT5_PATH", "")
HOST = os.environ.get("SIDECAR_HOST", "0.0.0.0")
PORT = int(os.environ.get("SIDECAR_PORT", "8001"))

VERSION = "0.1.0"

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("mt5-sidecar")


# ────────────────────────────────────────────────────────────────────────────
# Connection management
# ────────────────────────────────────────────────────────────────────────────
class MT5Connection:
    def __init__(self):
        self.connected = False
        self.last_error: Optional[str] = None

    def connect(self):
        if not MT5_AVAILABLE:
            self.connected = False
            self.last_error = "MetaTrader5 package not installed"
            return False
        try:
            kwargs = {}
            if TERMINAL_PATH:
                kwargs["path"] = TERMINAL_PATH
            if LOGIN and PASSWORD and SERVER:
                kwargs["login"] = LOGIN
                kwargs["password"] = PASSWORD
                kwargs["server"] = SERVER
            if not mt5.initialize(**kwargs):
                err = mt5.last_error()
                self.last_error = f"initialize() failed: {err}"
                log.error(self.last_error)
                self.connected = False
                return False
            self.connected = True
            self.last_error = None
            log.info(f"✓ Connected to MT5 — login={LOGIN}, server={SERVER}")
            return True
        except Exception as e:
            self.last_error = str(e)
            log.exception("MT5 connect error")
            self.connected = False
            return False

    def ensure(self):
        if not self.connected:
            return self.connect()
        return True

    def disconnect(self):
        if MT5_AVAILABLE and self.connected:
            mt5.shutdown()
        self.connected = False


conn = MT5Connection()


# ────────────────────────────────────────────────────────────────────────────
# FastAPI app
# ────────────────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info(f"MT5 sidecar v{VERSION} starting on {HOST}:{PORT}")
    conn.connect()
    yield
    conn.disconnect()


app = FastAPI(title="MT5 Sidecar", version=VERSION, lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {
        "ok": True,
        "version": VERSION,
        "mt5_available": MT5_AVAILABLE,
        "mt5_connected": conn.connected,
        "message": (
            "MT5 connected"
            if conn.connected
            else ("MT5 package missing — mock mode" if not MT5_AVAILABLE else "MT5 not connected")
        ),
    }


# ────────────────────────────────────────────────────────────────────────────
# Account
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/account")
async def get_account():
    if not conn.ensure():
        return _mock_account()
    info = mt5.account_info()
    if info is None:
        return _mock_account()
    return {
        "login": info.login,
        "server": info.server,
        "currency": info.currency,
        "balance": info.balance,
        "equity": info.equity,
        "margin": info.margin,
        "marginFree": info.margin_free,
        "marginLevel": info.margin_level,
        "leverage": info.leverage,
        "name": info.name,
        "company": info.company,
        "profit": info.profit,
        "isDemo": "demo" in info.server.lower() or "practice" in info.server.lower(),
        "connected": True,
    }


def _mock_account():
    return {
        "login": LOGIN or 0,
        "server": SERVER or "(not configured)",
        "currency": "USD",
        "balance": 0.0,
        "equity": 0.0,
        "margin": 0.0,
        "marginFree": 0.0,
        "marginLevel": None,
        "leverage": 100,
        "name": "",
        "company": "",
        "profit": 0.0,
        "isDemo": True,
        "connected": False,
    }


# ────────────────────────────────────────────────────────────────────────────
# Ticks
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/ticks")
async def get_ticks(symbols: str = Query("")):
    sym_list = [s.strip() for s in symbols.split(",") if s.strip()] if symbols else []
    if not conn.ensure():
        return []
    out = []
    for sym in sym_list:
        tick = mt5.symbol_info_tick(sym)
        if tick is None:
            continue
        info = mt5.symbol_info(sym)
        spread = (tick.ask - tick.bid) if info is None else (tick.ask - tick.bid)
        out.append({
            "symbol": sym,
            "bid": tick.bid,
            "ask": tick.ask,
            "spread": spread,
            "time": tick.time,
            "change": 0.0,
            "changePct": 0.0,
            "last": tick.last if tick.last else tick.bid,
        })
    return out


# ────────────────────────────────────────────────────────────────────────────
# Candles
# ────────────────────────────────────────────────────────────────────────────
TF_MAP = {
    "M1": mt5.TIMEFRAME_M1,
    "M5": mt5.TIMEFRAME_M5,
    "M15": mt5.TIMEFRAME_M15,
    "M30": mt5.TIMEFRAME_M30,
    "H1": mt5.TIMEFRAME_H1,
    "H4": mt5.TIMEFRAME_H4,
    "D1": mt5.TIMEFRAME_D1,
    "W1": mt5.TIMEFRAME_W1,
}


@app.get("/mt5/candles")
async def get_candles(symbol: str, timeframe: str = "H1", count: int = 100):
    if not conn.ensure():
        return []
    tf = TF_MAP.get(timeframe.upper(), mt5.TIMEFRAME_H1)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, min(max(count, 10), 1000))
    if rates is None:
        return []
    return [
        {
            "time": int(r["time"]),
            "open": float(r["open"]),
            "high": float(r["high"]),
            "low": float(r["low"]),
            "close": float(r["close"]),
            "volume": int(r["tick_volume"]),
        }
        for r in rates
    ]


# ────────────────────────────────────────────────────────────────────────────
# Positions
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/positions")
async def get_positions():
    if not conn.ensure():
        return []
    positions = mt5.positions_get()
    if positions is None:
        return []
    out = []
    for p in positions:
        tick = mt5.symbol_info_tick(p.symbol)
        current = tick.bid if tick else p.price_open
        out.append({
            "ticket": p.ticket,
            "symbol": p.symbol,
            "type": "buy" if p.type == mt5.POSITION_TYPE_BUY else "sell",
            "volume": p.volume,
            "openPrice": p.price_open,
            "currentPrice": current,
            "sl": p.sl if p.sl else None,
            "tp": p.tp if p.tp else None,
            "profit": p.profit,
            "swap": p.swap,
            "openTime": int(p.time),
            "comment": p.comment,
            "magic": p.magic,
        })
    return out


# ────────────────────────────────────────────────────────────────────────────
# Trade placement
# ────────────────────────────────────────────────────────────────────────────
class TradeRequest(BaseModel):
    symbol: str
    direction: str  # "buy" or "sell"
    volume: float
    sl: Optional[float] = None
    tp: Optional[float] = None
    deviation: int = 20
    magic: int = 100001
    comment: str = "AI trade"


@app.post("/mt5/place_trade")
async def place_trade(req: TradeRequest):
    if not conn.ensure():
        return {"ok": False, "error": "MT5 not connected"}
    info = mt5.symbol_info(req.symbol)
    if info is None:
        return {"ok": False, "error": f"Symbol {req.symbol} not found"}
    if not info.visible:
        if not mt5.symbol_select(req.symbol, True):
            return {"ok": False, "error": f"Cannot select {req.symbol}"}
    tick = mt5.symbol_info_tick(req.symbol)
    if tick is None:
        return {"ok": False, "error": "No tick"}
    price = tick.ask if req.direction == "buy" else tick.bid
    order_type = mt5.ORDER_TYPE_BUY if req.direction == "buy" else mt5.ORDER_TYPE_SELL
    request = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": req.symbol,
        "volume": float(req.volume),
        "type": order_type,
        "price": price,
        "deviation": req.deviation,
        "magic": req.magic,
        "comment": req.comment[:31],
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    if req.sl:
        request["sl"] = float(req.sl)
    if req.tp:
        request["tp"] = float(req.tp)
    result = mt5.order_send(request)
    if result is None:
        return {"ok": False, "error": "order_send returned None"}
    if result.retcode != mt5.TRADE_RETCODE_DONE:
        return {"ok": False, "error": result.comment, "retcode": result.retcode}
    return {"ok": True, "ticket": result.order}


@app.post("/mt5/close_position")
async def close_position(ticket: int = Query(...)):
    if not conn.ensure():
        return {"ok": False, "error": "MT5 not connected"}
    positions = mt5.positions_get(ticket=ticket)
    if not positions:
        return {"ok": False, "error": f"Position {ticket} not found"}
    p = positions[0]
    tick = mt5.symbol_info_tick(p.symbol)
    if tick is None:
        return {"ok": False, "error": "No tick"}
    # Close by opposite
    if p.type == mt5.POSITION_TYPE_BUY:
        order_type = mt5.ORDER_TYPE_SELL
        price = tick.bid
    else:
        order_type = mt5.ORDER_TYPE_BUY
        price = tick.ask
    request = {
        "action": mt5.TRADE_ACTION_DEAL,
        "symbol": p.symbol,
        "volume": p.volume,
        "type": order_type,
        "position": p.ticket,
        "price": price,
        "deviation": 20,
        "magic": p.magic,
        "comment": "close",
        "type_time": mt5.ORDER_TIME_GTC,
        "type_filling": mt5.ORDER_FILLING_IOC,
    }
    result = mt5.order_send(request)
    if result is None:
        return {"ok": False, "error": "order_send returned None"}
    if result.retcode != mt5.TRADE_RETCODE_DONE:
        return {"ok": False, "error": result.comment, "retcode": result.retcode}
    return {"ok": True, "ticket": p.ticket}


class ModifyRequest(BaseModel):
    ticket: int
    sl: Optional[float] = None
    tp: Optional[float] = None


@app.post("/mt5/modify_position")
async def modify_position(req: ModifyRequest):
    if not conn.ensure():
        return {"ok": False, "error": "MT5 not connected"}
    positions = mt5.positions_get(ticket=req.ticket)
    if not positions:
        return {"ok": False, "error": f"Position {req.ticket} not found"}
    p = positions[0]
    sl = req.sl if req.sl is not None else p.sl
    tp = req.tp if req.tp is not None else p.tp
    request = {
        "action": mt5.TRADE_ACTION_SLTP,
        "symbol": p.symbol,
        "position": p.ticket,
        "sl": float(sl) if sl else 0.0,
        "tp": float(tp) if tp else 0.0,
    }
    result = mt5.order_send(request)
    if result is None:
        return {"ok": False, "error": "order_send returned None"}
    if result.retcode != mt5.TRADE_RETCODE_DONE:
        return {"ok": False, "error": result.comment, "retcode": result.retcode}
    return {"ok": True, "ticket": p.ticket}


@app.post("/mt5/close_all")
async def close_all():
    if not conn.ensure():
        return {"ok": False, "closed": 0}
    positions = mt5.positions_get() or []
    closed = 0
    for p in positions:
        tick = mt5.symbol_info_tick(p.symbol)
        if tick is None:
            continue
        order_type = mt5.ORDER_TYPE_SELL if p.type == mt5.POSITION_TYPE_BUY else mt5.ORDER_TYPE_BUY
        price = tick.bid if p.type == mt5.POSITION_TYPE_BUY else tick.ask
        request = {
            "action": mt5.TRADE_ACTION_DEAL,
            "symbol": p.symbol,
            "volume": p.volume,
            "type": order_type,
            "position": p.ticket,
            "price": price,
            "deviation": 50,
            "magic": p.magic,
            "comment": "close_all",
            "type_time": mt5.ORDER_TIME_GTC,
            "type_filling": mt5.ORDER_FILLING_IOC,
        }
        result = mt5.order_send(request)
        if result and result.retcode == mt5.TRADE_RETCODE_DONE:
            closed += 1
    return {"ok": True, "closed": closed}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT, log_level="info")
