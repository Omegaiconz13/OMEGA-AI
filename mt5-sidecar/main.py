"""
MT5 Sidecar — Python FastAPI server that wraps the MetaTrader5 SDK
+ Smart Money Concepts analysis (via smartmoneyconcepts library).

Runs on the user's Windows PC alongside MT5 Terminal.
The Next.js app talks to this over HTTP (localhost:8001).

Phase 2 additions:
- /mt5/symbol_info  → tick_value, tick_size, volume min/max/step, digits
- /mt5/news         → high-impact economic calendar events
- /mt5/closes       → historical close prices (for correlation)
- /smc/analyze      → full SMC analysis (FVG, OB, BOS/CHoCH, liquidity, sessions, swings, retracements)
"""
import asyncio
import logging
import os
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from typing import Optional, List

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

# Try to import MetaTrader5 — if it fails, we run in MOCK mode
try:
    import MetaTrader5 as mt5
    MT5_AVAILABLE = True
except ImportError:
    MT5_AVAILABLE = False
    print("⚠ MetaTrader5 package not available — running in MOCK mode", file=sys.stderr)

# Try to import smartmoneyconcepts — falls back to None
try:
    # Add the vendored smart-money-concepts package to path
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "smart-money-concepts"))
    from smartmoneyconcepts import smc as smc_lib
    SMC_AVAILABLE = True
except ImportError:
    SMC_AVAILABLE = False
    print("⚠ smartmoneyconcepts not available — SMC analysis will return mock data", file=sys.stderr)

# ────────────────────────────────────────────────────────────────────────────
# Config
# ────────────────────────────────────────────────────────────────────────────
LOGIN = int(os.environ.get("MT5_LOGIN", "0") or "0")
PASSWORD = os.environ.get("MT5_PASSWORD", "")
SERVER = os.environ.get("MT5_SERVER", "")
TERMINAL_PATH = os.environ.get("MT5_PATH", "")
HOST = os.environ.get("SIDECAR_HOST", "0.0.0.0")
PORT = int(os.environ.get("SIDECAR_PORT", "8001"))

VERSION = "0.2.0"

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
    log.info(f"MT5 sidecar v{VERSION} starting on {HOST}:{PORT} (SMC: {SMC_AVAILABLE})")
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
        "smc_available": SMC_AVAILABLE,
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
# Symbol info (Phase 2)
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/symbol_info")
async def get_symbol_info(symbol: str = Query(...)):
    """Return tick_value, tick_size, volume min/max/step, digits — for lot sizing."""
    if not conn.ensure():
        return _mock_symbol_info(symbol)
    info = mt5.symbol_info(symbol)
    if info is None:
        return _mock_symbol_info(symbol)
    return {
        "symbol": symbol,
        "digits": info.digits,
        "point": info.point,
        "tickSize": info.trade_tick_size,
        "tickValue": info.trade_tick_value,
        "volumeMin": info.volume_min,
        "volumeMax": info.volume_max,
        "volumeStep": info.volume_step,
        "spread": info.spread,
        "stopsLevel": info.trade_stops_level,
        "bid": info.bid,
        "ask": info.ask,
        "visible": info.visible,
        "connected": True,
    }


def _mock_symbol_info(symbol: str):
    # Reasonable defaults for the 6 default symbols
    defaults = {
        "EURUSD": dict(digits=5, point=0.00001, tickSize=0.00001, tickValue=1.0, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=12, stopsLevel=0),
        "GBPUSD": dict(digits=5, point=0.00001, tickSize=0.00001, tickValue=1.0, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=15, stopsLevel=0),
        "USDJPY": dict(digits=3, point=0.001, tickSize=0.001, tickValue=0.65, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=12, stopsLevel=0),
        "XAUUSD": dict(digits=2, point=0.01, tickSize=0.01, tickValue=1.0, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=20, stopsLevel=0),
        "BTCUSD": dict(digits=2, point=0.01, tickSize=0.01, tickValue=1.0, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=50, stopsLevel=0),
        "ETHUSD": dict(digits=2, point=0.01, tickSize=0.01, tickValue=1.0, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=50, stopsLevel=0),
    }
    d = defaults.get(symbol.upper(), dict(digits=5, point=0.00001, tickSize=0.00001, tickValue=1.0, volumeMin=0.01, volumeMax=100.0, volumeStep=0.01, spread=20, stopsLevel=0))
    return {
        "symbol": symbol,
        "connected": False,
        **d,
        "bid": 0.0,
        "ask": 0.0,
        "visible": True,
    }


# ────────────────────────────────────────────────────────────────────────────
# News calendar (Phase 2)
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/news")
async def get_news(
    symbol: str = Query(...),
    minutes: int = Query(30, ge=1, le=1440),
):
    """
    Check for high-impact economic news within ±minutes around now
    for the currencies in the symbol (e.g. EURUSD → EUR, USD).
    Returns events found in the window.
    """
    if not conn.ensure():
        return {"symbol": symbol, "events": [], "blocked": False, "mock": True}
    # Extract currencies from symbol (3-letter ISO)
    # EURUSD → [EUR, USD]; XAUUSD → [USD]; BTCUSD → [USD]
    base = symbol[:3].upper() if len(symbol) >= 3 else ""
    quote = symbol[3:6].upper() if len(symbol) >= 6 else ""
    currencies = list({c for c in [base, quote] if c and c in {
        "USD","EUR","GBP","JPY","AUD","NZD","CAD","CHF","CNY","CZK","DKK","HKD","HUF","INR","KRW","MXN","NOK","PLN","RUB","SEK","SGD","TRY","ZAR"
    }})
    if not currencies:
        return {"symbol": symbol, "events": [], "blocked": False, "currencies": []}

    now = datetime.now(timezone.utc)
    start = now - timedelta(minutes=minutes)
    end = now + timedelta(minutes=minutes)
    # MT5 calendar uses server time, no tz — convert
    try:
        events = mt5.calendar_value_history(start, end)
    except Exception as e:
        log.warning(f"calendar fetch failed: {e}")
        events = None
    if events is None:
        events = []
    # Filter by currency + importance
    out = []
    for ev in events:
        # Need to fetch the country code via calendar_event_by_id
        try:
            ev_meta = mt5.calendar_event_by_id(ev.event_id)
            country = ev_meta.country_code if ev_meta else ""
            importance = ev_meta.importance if ev_meta else 0
        except Exception:
            country = ""
            importance = 0
        if country not in currencies:
            continue
        if importance < 2:  # 0=None, 1=Low, 2=Medium, 3=High
            continue
        out.append({
            "event_id": ev.event_id,
            "time": ev.time.isoformat() if hasattr(ev.time, 'isoformat') else str(ev.time),
            "country": country,
            "importance": importance,
            "impact": {0: "none", 1: "low", 2: "medium", 3: "high"}.get(importance, "unknown"),
        })
    return {
        "symbol": symbol,
        "currencies": currencies,
        "window_minutes": minutes,
        "events": out,
        "blocked": len(out) > 0,
        "mock": False,
    }


# ────────────────────────────────────────────────────────────────────────────
# Historical closes (Phase 2 — for correlation)
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/closes")
async def get_closes(
    symbol: str = Query(...),
    timeframe: str = Query("D1"),
    count: int = Query(30, ge=5, le=500),
):
    """Return list of {time, close} for the last N candles — used for correlation."""
    if not conn.ensure():
        return []
    tf = TF_MAP.get(timeframe.upper(), mt5.TIMEFRAME_D1)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, min(max(count, 5), 500))
    if rates is None:
        return []
    return [
        {"time": int(r["time"]), "close": float(r["close"])}
        for r in rates
    ]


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
        spread = (tick.ask - tick.bid)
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
} if MT5_AVAILABLE else {
    "M1": 1, "M5": 5, "M15": 15, "M30": 30,
    "H1": 60, "H4": 240, "D1": 1440, "W1": 10080,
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
    return {"ok": True, "ticket": p.ticket, "profit": p.profit, "symbol": p.symbol,
            "volume": p.volume, "openPrice": p.price_open, "closePrice": price,
            "direction": "buy" if p.type == mt5.POSITION_TYPE_BUY else "sell"}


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


# ────────────────────────────────────────────────────────────────────────────
# Smart Money Concepts analysis (Phase 2)
# ────────────────────────────────────────────────────────────────────────────
@app.get("/smc/analyze")
async def smc_analyze(
    symbol: str = Query(...),
    timeframe: str = Query("H4"),
    count: int = Query(200, ge=50, le=1000),
    swing_length: int = Query(10, ge=2, le=100),
):
    """
    Full SMC analysis for a symbol/timeframe.
    Returns: swings, BOS/CHoCH, FVGs, Order Blocks, Liquidity, Retracements.
    Each is a list of dicts with time + level + direction.
    """
    # Fetch candles
    if not conn.ensure():
        return _mock_smc(symbol, timeframe, count)
    tf = TF_MAP.get(timeframe.upper(), mt5.TIMEFRAME_H4)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, min(max(count, 50), 1000))
    if rates is None or len(rates) < 30:
        return _mock_smc(symbol, timeframe, count)

    if not SMC_AVAILABLE:
        return _mock_smc(symbol, timeframe, count)

    # Build OHLCV DataFrame
    df = pd.DataFrame(rates)
    df["time"] = pd.to_datetime(df["time"], unit="s")
    df = df.rename(columns={
        "open": "Open", "high": "High", "low": "Low",
        "close": "Close", "tick_volume": "Volume",
    })
    df = df[["time", "Open", "High", "Low", "Close", "Volume"]].set_index("time")

    try:
        # 1. Swings
        swings = smc_lib.swing_highs_lows(df, swing_length=swing_length)
        # 2. BOS / CHoCH
        bos_choch = smc_lib.bos_choch(df, swings, close_break=True)
        # 3. FVG
        fvg = smc_lib.fvg(df, join_consecutive=False)
        # 4. Order Blocks
        ob = smc_lib.ob(df, swings, close_mitigation=False)
        # 5. Liquidity
        liq = smc_lib.liquidity(df, swings, range_percent=0.01)
        # 6. Retracements
        retr = smc_lib.retracements(df, swings)

        # Format results — return only the non-NaN rows, with timestamps
        recent_swings = _format_swings(swings, df)
        recent_bos = _format_bos_choch(bos_choch, df)
        recent_fvg = _format_fvg(fvg, df)
        recent_ob = _format_ob(ob, df)
        recent_liq = _format_liq(liq, df)
        latest_retr = _format_retracement(retr, df)

        # Get last close + current bias
        last_close = float(df["Close"].iloc[-1])
        last_time = df.index[-1].isoformat()

        return {
            "symbol": symbol,
            "timeframe": timeframe,
            "count": len(df),
            "lastTime": last_time,
            "lastClose": last_close,
            "swings": recent_swings,
            "bos_choch": recent_bos,
            "fvg": recent_fvg,
            "order_blocks": recent_ob,
            "liquidity": recent_liq,
            "retracement": latest_retr,
            "mock": False,
        }
    except Exception as e:
        log.exception(f"SMC analysis error: {e}")
        return {"error": str(e), "mock": False, "symbol": symbol, "timeframe": timeframe}


def _format_swings(swings_df, ohlc_df):
    """Return last 10 swings as list of dicts."""
    out = []
    df = swings_df.dropna(subset=["HighLow"])
    if len(df) == 0:
        return out
    # Take last 10
    df = df.tail(10)
    for idx, row in df.iterrows():
        out.append({
            "time": idx.isoformat() if hasattr(idx, 'isoformat') else str(idx),
            "type": "high" if row["HighLow"] == 1 else "low",
            "level": float(row["Level"]),
        })
    return out


def _format_bos_choch(bc_df, ohlc_df):
    """Return last 5 BOS/CHoCH events."""
    out = []
    df = bc_df.dropna(subset=["BOS", "CHOCH"], how="all")
    if len(df) == 0:
        return out
    df = df.tail(5)
    for idx, row in df.iterrows():
        if not pd.isna(row.get("BOS")):
            kind = "BOS"
            direction = "bullish" if row["BOS"] == 1 else "bearish"
        else:
            kind = "CHoCH"
            direction = "bullish" if row["CHOCH"] == 1 else "bearish"
        out.append({
            "time": idx.isoformat() if hasattr(idx, 'isoformat') else str(idx),
            "kind": kind,
            "direction": direction,
            "level": float(row["Level"]) if not pd.isna(row.get("Level")) else None,
        })
    return out


def _format_fvg(fvg_df, ohlc_df):
    """Return active (unmitigated) FVGs."""
    out = []
    df = fvg_df.dropna(subset=["FVG"])
    if len(df) == 0:
        return out
    # Last 10 FVGs
    df = df.tail(10)
    for idx, row in df.iterrows():
        mitigated = not pd.isna(row.get("MitigatedIndex"))
        out.append({
            "time": idx.isoformat() if hasattr(idx, 'isoformat') else str(idx),
            "direction": "bullish" if row["FVG"] == 1 else "bearish",
            "top": float(row["Top"]),
            "bottom": float(row["Bottom"]),
            "mitigated": mitigated,
        })
    return out


def _format_ob(ob_df, ohlc_df):
    """Return last 10 order blocks."""
    out = []
    df = ob_df.dropna(subset=["OB"])
    if len(df) == 0:
        return out
    df = df.tail(10)
    for idx, row in df.iterrows():
        mitigated = not pd.isna(row.get("MitigatedIndex"))
        out.append({
            "time": idx.isoformat() if hasattr(idx, 'isoformat') else str(idx),
            "direction": "bullish" if row["OB"] == 1 else "bearish",
            "top": float(row["Top"]),
            "bottom": float(row["Bottom"]),
            "volume": float(row["OBVolume"]) if not pd.isna(row.get("OBVolume")) else 0,
            "percentage": float(row["Percentage"]) if not pd.isna(row.get("Percentage")) else 0,
            "mitigated": mitigated,
        })
    return out


def _format_liq(liq_df, ohlc_df):
    out = []
    df = liq_df.dropna(subset=["Liquidity"])
    if len(df) == 0:
        return out
    df = df.tail(10)
    for idx, row in df.iterrows():
        swept = not pd.isna(row.get("Swept"))
        out.append({
            "time": idx.isoformat() if hasattr(idx, 'isoformat') else str(idx),
            "direction": "bullish" if row["Liquidity"] == 1 else "bearish",
            "level": float(row["Level"]),
            "swept": swept,
        })
    return out


def _format_retracement(retr_df, ohlc_df):
    """Return latest retracement state."""
    if len(retr_df) == 0:
        return None
    last = retr_df.iloc[-1]
    return {
        "direction": "bullish" if last.get("Direction", 0) == 1 else "bearish" if last.get("Direction", 0) == -1 else "none",
        "current_pct": float(last.get("CurrentRetracement%", 0)) if not pd.isna(last.get("CurrentRetracement%")) else 0,
        "deepest_pct": float(last.get("DeepestRetracement%", 0)) if not pd.isna(last.get("DeepestRetracement%")) else 0,
    }


def _mock_smc(symbol: str, timeframe: str, count: int):
    """Generate realistic mock SMC data for sandbox/preview."""
    import random
    random.seed(symbol + timeframe)
    # Generate a fake price for the symbol
    base_prices = {
        "EURUSD": 1.085, "GBPUSD": 1.268, "USDJPY": 156.4,
        "XAUUSD": 2348.5, "BTCUSD": 67250, "ETHUSD": 3520,
    }
    base = base_prices.get(symbol.upper(), 1.0)
    digits = 5 if symbol.upper() not in ("USDJPY", "XAUUSD", "BTCUSD", "ETHUSD") else 2

    # Generate swings
    swings = []
    now = datetime.now(timezone.utc)
    for i in range(8):
        t = now - timedelta(hours=8 * (8 - i))
        swings.append({
            "time": t.isoformat(),
            "type": "high" if i % 2 == 0 else "low",
            "level": round(base * (1 + (random.random() - 0.5) * 0.01), digits),
        })

    # Generate BOS/CHoCH
    bos_choch = [
        {
            "time": (now - timedelta(hours=2)).isoformat(),
            "kind": "BOS",
            "direction": "bullish" if random.random() > 0.5 else "bearish",
            "level": round(base, digits),
        }
    ]

    # Generate FVGs
    fvg = []
    for i in range(3):
        t = now - timedelta(hours=12 * (3 - i))
        top = round(base * (1 + (random.random() - 0.3) * 0.005), digits)
        bottom = round(top - base * 0.002, digits)
        fvg.append({
            "time": t.isoformat(),
            "direction": "bullish" if random.random() > 0.5 else "bearish",
            "top": top,
            "bottom": bottom,
            "mitigated": random.random() > 0.5,
        })

    # Generate Order Blocks
    order_blocks = []
    for i in range(3):
        t = now - timedelta(hours=8 * (3 - i))
        top = round(base * (1 + (random.random() - 0.5) * 0.005), digits)
        bottom = round(top - base * 0.003, digits)
        order_blocks.append({
            "time": t.isoformat(),
            "direction": "bullish" if random.random() > 0.5 else "bearish",
            "top": top,
            "bottom": bottom,
            "volume": random.randint(100, 5000),
            "percentage": round(random.uniform(50, 95), 1),
            "mitigated": random.random() > 0.6,
        })

    # Generate liquidity
    liquidity = [
        {
            "time": (now - timedelta(hours=4)).isoformat(),
            "direction": "bullish",
            "level": round(base * 1.005, digits),
            "swept": False,
        },
        {
            "time": (now - timedelta(hours=8)).isoformat(),
            "direction": "bearish",
            "level": round(base * 0.995, digits),
            "swept": True,
        },
    ]

    retracement = {
        "direction": "bullish" if random.random() > 0.5 else "bearish",
        "current_pct": round(random.uniform(20, 70), 1),
        "deepest_pct": round(random.uniform(40, 80), 1),
    }

    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "count": count,
        "lastTime": now.isoformat(),
        "lastClose": round(base, digits),
        "swings": swings,
        "bos_choch": bos_choch,
        "fvg": fvg,
        "order_blocks": order_blocks,
        "liquidity": liquidity,
        "retracement": retracement,
        "mock": True,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT, log_level="info")
