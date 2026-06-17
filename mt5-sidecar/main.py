"""
MT5 Sidecar — Python FastAPI server that wraps the MetaTrader5 SDK
+ Smart Money Concepts analysis (via smartmoneyconcepts library).

Runs on the user's Windows PC alongside MT5 Terminal.
The Next.js app talks to this over HTTP (localhost:8001).

NO MOCK DATA. If MT5 is not connected, endpoints return proper errors.
Follows the metatrader-mcp-server return envelope pattern:
  {"error": bool, "message": str, "data": Any}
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

# Try to import MetaTrader5 — required, no fallback
try:
    import MetaTrader5 as mt5
    MT5_AVAILABLE = True
except ImportError:
    MT5_AVAILABLE = False
    print("FATAL: MetaTrader5 package not installed. Install with: pip install MetaTrader5", file=sys.stderr)
    sys.exit(1)

# Try to import smartmoneyconcepts — required for /smc/* endpoints
try:
    sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "smart-money-concepts"))
    from smartmoneyconcepts import smc as smc_lib
    SMC_AVAILABLE = True
except ImportError:
    SMC_AVAILABLE = False
    print("WARNING: smartmoneyconcepts not available. /smc/* endpoints will return errors.", file=sys.stderr)

# ────────────────────────────────────────────────────────────────────────────
# Config
# ────────────────────────────────────────────────────────────────────────────
LOGIN = int(os.environ.get("MT5_LOGIN", "0") or "0")
PASSWORD = os.environ.get("MT5_PASSWORD", "")
SERVER = os.environ.get("MT5_SERVER", "")
TERMINAL_PATH = os.environ.get("MT5_PATH", "")
HOST = os.environ.get("SIDECAR_HOST", "0.0.0.0")
PORT = int(os.environ.get("SIDECAR_PORT", "8001"))

VERSION = "0.5.0"  # No-mock version

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
log = logging.getLogger("mt5-sidecar")


# ────────────────────────────────────────────────────────────────────────────
# Connection management — following metatrader-mcp-server pattern
# ────────────────────────────────────────────────────────────────────────────
class MT5Connection:
    def __init__(self):
        self.connected = False
        self.last_error: Optional[str] = None
        self.login = LOGIN
        self.password = PASSWORD
        self.server = SERVER
        self.path = TERMINAL_PATH or None
        self.max_retries = 3
        self.backoff_factor = 2.0
        self.cooldown_time = 5.0

    def connect(self) -> dict:
        """Initialize MT5 terminal + login. Returns success/error envelope."""
        try:
            kwargs = {}
            if self.path:
                kwargs["path"] = self.path
            if self.login and self.password and self.server:
                kwargs["login"] = self.login
                kwargs["password"] = self.password
                kwargs["server"] = self.server
            if not mt5.initialize(**kwargs):
                err = mt5.last_error()
                self.last_error = f"initialize() failed: {err}"
                log.error(self.last_error)
                self.connected = False
                return {"error": True, "message": self.last_error, "data": None}
            self.connected = True
            self.last_error = None
            log.info(f"Connected to MT5 — login={self.login}, server={self.server}")
            return {"error": False, "message": "Connected", "data": {"login": self.login, "server": self.server}}
        except Exception as e:
            self.last_error = str(e)
            log.exception("MT5 connect error")
            self.connected = False
            return {"error": True, "message": str(e), "data": None}

    def ensure(self) -> bool:
        """Returns True if connected, False otherwise. Does NOT auto-reconnect silently."""
        if not self.connected:
            return False
        # Verify connection is still alive
        try:
            info = mt5.account_info()
            if info is None:
                self.connected = False
                return False
            return True
        except Exception:
            self.connected = False
            return False

    def require(self):
        """Raise HTTPException if not connected. Use at the start of every data endpoint."""
        if not MT5_AVAILABLE:
            raise HTTPException(status_code=503, detail="MetaTrader5 package not available on sidecar host")
        if not self.ensure():
            # Try one reconnect
            r = self.connect()
            if r["error"]:
                raise HTTPException(
                    status_code=503,
                    detail=f"MT5 not connected: {self.last_error or 'unknown error'}. Configure credentials in mt5-sidecar/.env"
                )

    def disconnect(self):
        if self.connected:
            try:
                mt5.shutdown()
            except Exception:
                pass
        self.connected = False


conn = MT5Connection()


# ────────────────────────────────────────────────────────────────────────────
# FastAPI app
# ────────────────────────────────────────────────────────────────────────────
@asynccontextmanager
async def lifespan(app: FastAPI):
    log.info(f"MT5 sidecar v{VERSION} starting on {HOST}:{PORT} (SMC: {SMC_AVAILABLE})")
    # Try initial connection
    r = conn.connect()
    if r["error"]:
        log.warning(f"Initial MT5 connection failed: {r['message']}. Endpoints will return 503 until connected.")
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
        "login": conn.login if conn.login else None,
        "server": conn.server if conn.server else None,
        "last_error": conn.last_error,
        "message": (
            "MT5 connected"
            if conn.connected
            else "MT5 not connected — configure credentials and ensure terminal is running"
        ),
    }


@app.post("/mt5/connect")
async def connect_mt5(payload: dict = None):
    """Manually trigger a (re)connect. Body: {login, password, server, path?}"""
    if payload:
        if "login" in payload:
            conn.login = int(payload["login"])
        if "password" in payload:
            conn.password = payload["password"]
        if "server" in payload:
            conn.server = payload["server"]
        if "path" in payload and payload["path"]:
            conn.path = payload["path"]
    return conn.connect()


# ────────────────────────────────────────────────────────────────────────────
# Account
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/account")
async def get_account():
    conn.require()
    info = mt5.account_info()
    if info is None:
        return {"error": True, "message": "account_info() returned None", "data": None}
    return {
        "error": False,
        "message": "OK",
        "data": {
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
            "isDemo": "demo" in info.server.lower() or "practice" in info.server.lower() or "metaquotes-demo" in info.server.lower(),
            "connected": True,
        },
    }


# ────────────────────────────────────────────────────────────────────────────
# Symbol info
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/symbol_info")
async def get_symbol_info(symbol: str = Query(...)):
    conn.require()
    info = mt5.symbol_info(symbol)
    if info is None:
        return {"error": True, "message": f"Symbol {symbol} not found", "data": None}
    return {
        "error": False,
        "message": "OK",
        "data": {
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
        },
    }


# ────────────────────────────────────────────────────────────────────────────
# News calendar
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/news")
async def get_news(
    symbol: str = Query(...),
    minutes: int = Query(30, ge=1, le=1440),
):
    conn.require()
    base = symbol[:3].upper() if len(symbol) >= 3 else ""
    quote = symbol[3:6].upper() if len(symbol) >= 6 else ""
    currencies = list({c for c in [base, quote] if c and c in {
        "USD","EUR","GBP","JPY","AUD","NZD","CAD","CHF","CNY","CZK","DKK","HKD","HUF","INR","KRW","MXN","NOK","PLN","RUB","SEK","SGD","TRY","ZAR"
    }})
    if not currencies:
        return {"error": False, "message": "No recognized currencies", "data": {"symbol": symbol, "events": [], "blocked": False}}

    now = datetime.now(timezone.utc)
    start = now - timedelta(minutes=minutes)
    end = now + timedelta(minutes=minutes)
    try:
        events = mt5.calendar_value_history(start, end)
    except Exception as e:
        return {"error": True, "message": f"calendar_value_history failed: {e}", "data": None}
    if events is None:
        events = []
    out = []
    for ev in events:
        try:
            ev_meta = mt5.calendar_event_by_id(ev.event_id)
            country = ev_meta.country_code if ev_meta else ""
            importance = ev_meta.importance if ev_meta else 0
        except Exception:
            country = ""
            importance = 0
        if country not in currencies:
            continue
        if importance < 2:
            continue
        out.append({
            "event_id": ev.event_id,
            "time": ev.time.isoformat() if hasattr(ev.time, 'isoformat') else str(ev.time),
            "country": country,
            "importance": importance,
            "impact": {0: "none", 1: "low", 2: "medium", 3: "high"}.get(importance, "unknown"),
        })
    return {
        "error": False,
        "message": "OK",
        "data": {
            "symbol": symbol,
            "currencies": currencies,
            "window_minutes": minutes,
            "events": out,
            "blocked": len(out) > 0,
        },
    }


# ────────────────────────────────────────────────────────────────────────────
# Historical closes (for correlation)
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/closes")
async def get_closes(
    symbol: str = Query(...),
    timeframe: str = Query("D1"),
    count: int = Query(30, ge=5, le=500),
):
    conn.require()
    tf = TF_MAP.get(timeframe.upper(), mt5.TIMEFRAME_D1)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, min(max(count, 5), 500))
    if rates is None:
        return {"error": True, "message": f"copy_rates_from_pos returned None for {symbol}", "data": None}
    return {
        "error": False,
        "message": "OK",
        "data": [
            {"time": int(r["time"]), "close": float(r["close"])}
            for r in rates
        ],
    }


# ────────────────────────────────────────────────────────────────────────────
# Ticks
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/ticks")
async def get_ticks(symbols: str = Query("")):
    conn.require()
    sym_list = [s.strip() for s in symbols.split(",") if s.strip()] if symbols else []
    if not sym_list:
        return {"error": True, "message": "No symbols provided", "data": None}
    out = []
    for sym in sym_list:
        tick = mt5.symbol_info_tick(sym)
        if tick is None:
            log.warning(f"No tick for {sym}")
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
    return {"error": False, "message": "OK", "data": out}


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
    conn.require()
    tf = TF_MAP.get(timeframe.upper(), mt5.TIMEFRAME_H1)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, min(max(count, 10), 1000))
    if rates is None:
        return {"error": True, "message": f"copy_rates_from_pos returned None for {symbol} {timeframe}", "data": None}
    return {
        "error": False,
        "message": "OK",
        "data": [
            {
                "time": int(r["time"]),
                "open": float(r["open"]),
                "high": float(r["high"]),
                "low": float(r["low"]),
                "close": float(r["close"]),
                "volume": int(r["tick_volume"]),
            }
            for r in rates
        ],
    }


# ────────────────────────────────────────────────────────────────────────────
# Positions
# ────────────────────────────────────────────────────────────────────────────
@app.get("/mt5/positions")
async def get_positions():
    conn.require()
    positions = mt5.positions_get()
    if positions is None:
        return {"error": False, "message": "OK", "data": []}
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
    return {"error": False, "message": "OK", "data": out}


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
    conn.require()
    info = mt5.symbol_info(req.symbol)
    if info is None:
        return {"error": True, "message": f"Symbol {req.symbol} not found", "data": None}
    if not info.visible:
        if not mt5.symbol_select(req.symbol, True):
            return {"error": True, "message": f"Cannot select {req.symbol}", "data": None}
    tick = mt5.symbol_info_tick(req.symbol)
    if tick is None:
        return {"error": True, "message": "No tick", "data": None}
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
        return {"error": True, "message": "order_send returned None", "data": None}
    if result.retcode != mt5.TRADE_RETCODE_DONE:
        return {"error": True, "message": result.comment, "data": {"retcode": result.retcode}}
    return {"error": False, "message": "OK", "data": {"ok": True, "ticket": result.order, "price": price}}


@app.post("/mt5/close_position")
async def close_position(ticket: int = Query(...)):
    conn.require()
    positions = mt5.positions_get(ticket=ticket)
    if not positions:
        return {"error": True, "message": f"Position {ticket} not found", "data": None}
    p = positions[0]
    tick = mt5.symbol_info_tick(p.symbol)
    if tick is None:
        return {"error": True, "message": "No tick", "data": None}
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
        return {"error": True, "message": "order_send returned None", "data": None}
    if result.retcode != mt5.TRADE_RETCODE_DONE:
        return {"error": True, "message": result.comment, "data": {"retcode": result.retcode}}
    return {"error": False, "message": "OK", "data": {
        "ok": True, "ticket": p.ticket, "profit": p.profit, "symbol": p.symbol,
        "volume": p.volume, "openPrice": p.price_open, "closePrice": price,
        "direction": "buy" if p.type == mt5.POSITION_TYPE_BUY else "sell",
    }}


class ModifyRequest(BaseModel):
    ticket: int
    sl: Optional[float] = None
    tp: Optional[float] = None


@app.post("/mt5/modify_position")
async def modify_position(req: ModifyRequest):
    conn.require()
    positions = mt5.positions_get(ticket=req.ticket)
    if not positions:
        return {"error": True, "message": f"Position {req.ticket} not found", "data": None}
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
        return {"error": True, "message": "order_send returned None", "data": None}
    if result.retcode != mt5.TRADE_RETCODE_DONE:
        return {"error": True, "message": result.comment, "data": {"retcode": result.retcode}}
    return {"error": False, "message": "OK", "data": {"ok": True, "ticket": p.ticket}}


@app.post("/mt5/close_all")
async def close_all():
    conn.require()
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
    return {"error": False, "message": "OK", "data": {"ok": True, "closed": closed}}


# ────────────────────────────────────────────────────────────────────────────
# Smart Money Concepts analysis — uses real smartmoneyconcepts library
# ────────────────────────────────────────────────────────────────────────────
@app.get("/smc/analyze")
async def smc_analyze(
    symbol: str = Query(...),
    timeframe: str = Query("H4"),
    count: int = Query(200, ge=50, le=1000),
    swing_length: int = Query(10, ge=2, le=100),
):
    conn.require()
    if not SMC_AVAILABLE:
        return {"error": True, "message": "smartmoneyconcepts library not available on sidecar host", "data": None}

    tf = TF_MAP.get(timeframe.upper(), mt5.TIMEFRAME_H4)
    rates = mt5.copy_rates_from_pos(symbol, tf, 0, min(max(count, 50), 1000))
    if rates is None or len(rates) < 30:
        return {"error": True, "message": f"Insufficient data for {symbol} {timeframe}: got {len(rates) if rates else 0} bars", "data": None}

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

        recent_swings = _format_swings(swings, df)
        recent_bos = _format_bos_choch(bos_choch, df)
        recent_fvg = _format_fvg(fvg, df)
        recent_ob = _format_ob(ob, df)
        recent_liq = _format_liq(liq, df)
        latest_retr = _format_retracement(retr, df)

        last_close = float(df["Close"].iloc[-1])
        last_time = df.index[-1].isoformat()

        return {
            "error": False,
            "message": "OK",
            "data": {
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
            },
        }
    except Exception as e:
        log.exception(f"SMC analysis error: {e}")
        return {"error": True, "message": f"SMC analysis failed: {e}", "data": None}


def _format_swings(swings_df, ohlc_df):
    out = []
    df = swings_df.dropna(subset=["HighLow"])
    if len(df) == 0:
        return out
    df = df.tail(10)
    for idx, row in df.iterrows():
        out.append({
            "time": idx.isoformat() if hasattr(idx, 'isoformat') else str(idx),
            "type": "high" if row["HighLow"] == 1 else "low",
            "direction": "bullish" if row["HighLow"] == 1 else "bearish",
            "level": float(row["Level"]),
        })
    return out


def _format_bos_choch(bc_df, ohlc_df):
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
    out = []
    df = fvg_df.dropna(subset=["FVG"])
    if len(df) == 0:
        return out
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
    if len(retr_df) == 0:
        return None
    last = retr_df.iloc[-1]
    return {
        "direction": "bullish" if last.get("Direction", 0) == 1 else "bearish" if last.get("Direction", 0) == -1 else "none",
        "current_pct": float(last.get("CurrentRetracement%", 0)) if not pd.isna(last.get("CurrentRetracement%")) else 0,
        "deepest_pct": float(last.get("DeepestRetracement%", 0)) if not pd.isna(last.get("DeepestRetracement%")) else 0,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host=HOST, port=PORT, log_level="info")
