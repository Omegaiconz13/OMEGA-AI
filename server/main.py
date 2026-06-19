"""
Omega AI - Backend FastAPI Server
MCP-Powered AI Trading Assistant
"""
import os
import sys
import json
import asyncio
import logging
from pathlib import Path
from contextlib import asynccontextmanager

import MetaTrader5 as mt5
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("omega_ai")

sys.path.insert(0, str(Path(__file__).parent))
from trading import (
    place_trade, close_position, update_sltp, apply_trailing_stop,
    get_positions
)
from scanner import scan_top_gainers, scan_top_losers, scan_bollinger_squeeze, scan_volume_breakout, scan_crypto_movers
from backtest import backtest_ma_crossover, backtest_rsi_strategy, fetch_history, get_indicators
from smc_analysis import run_smc_analysis, fetch_ohlc_data, HAS_SMC
from analysis import wyckoff, support_resistance, harmonic_patterns, elliott_wave, volume_profile
from confluence import analyze_symbol
from ai_agent import ai_agent
from strategy_engine import strategy_engine
from ai_settings import load_settings, save_settings, get_public_settings, PROVIDERS

# ─── MCP Hub ───────────────────────────────────────────────────
from mcp_hub import mcp_hub

# Load .env
env_path = Path(__file__).parent.parent / '.env'
if env_path.exists():
    load_dotenv(env_path)

# Config
LOGIN = int(os.getenv('LOGIN', 0))
PASSWORD = os.getenv('PASSWORD', '')
SERVER = os.getenv('SERVER', '')

if not LOGIN or not PASSWORD or not SERVER:
    logger.warning("MT5 credentials not set. Set LOGIN, PASSWORD, and SERVER in .env file.")


# ─── Lifecycle ─────────────────────────────────────────────────

@asynccontextmanager
async def app_lifespan(app: FastAPI):
    """Startup: initialize MT5, MCP Hub, and auto-trade loop. Shutdown: clean up."""
    # Startup
    logger.info("Starting Omega AI backend...")
    mt5_initialized = mt5.initialize(login=LOGIN, password=PASSWORD, server=SERVER)
    if mt5_initialized:
        logger.info(f"MT5 connected: {mt5.account_info()}")
    else:
        logger.error(f"MT5 init failed: {mt5.last_error()}")

    # Start MCP Hub (async, non-blocking)
    asyncio.create_task(mcp_hub.start())

    # Start Freebuff Bridge server (async subprocess)
    try:
        import subprocess
        bridge_path = Path(__file__).parent.parent / 'server' / 'freebuff-bridge'
        bridge_proc = subprocess.Popen(
            ['node', 'dist/bridge_server.js'],
            cwd=str(bridge_path),
            stdout=subprocess.PIPE, stderr=subprocess.PIPE
        )
        logger.info('Freebuff bridge server started (pid: %d)', bridge_proc.pid)
    except Exception as e:
        logger.warning('Failed to start Freebuff bridge: %s', e)
        bridge_proc = None

    # Start background auto-trade loop (runs every 5 minutes)
    auto_trade_task = asyncio.create_task(auto_trade_background_loop())

    yield

    # Shutdown
    if bridge_proc:
        bridge_proc.terminate()
        logger.info('Freebuff bridge stopped')
    auto_trade_task.cancel()
    try:
        await auto_trade_task
    except asyncio.CancelledError:
        pass
    await mcp_hub.stop()
    mt5.shutdown()
    logger.info("Omega AI backend stopped")


app = FastAPI(title="Omega AI API", version="2.0.0", lifespan=app_lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8765",
        "http://127.0.0.1:8765",
        "file://",
        "null",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Pydantic Models ───────────────────────────────────────────

class TradeRequest(BaseModel):
    symbol: str
    action: str  # "buy" or "sell"
    risk_pct: float | None = None
    num_positions: int = 1

class SltpRequest(BaseModel):
    ticket: int
    sl: float | None = None
    tp: float | None = None

class AnalysisRequest(BaseModel):
    symbol: str

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default"
    model: str = ""

class SettingsRequest(BaseModel):
    ai_provider: str = ""
    ai_model: str = ""
    ai_api_key: str = ""
    ai_base_url: str = ""
    ai_temperature: float = 0.3
    ai_max_tokens: int = 4096

class BacktestRequest(BaseModel):
    symbol: str = "BTCUSDm"
    strategy: str = "ma_crossover"
    fast: int = 10
    slow: int = 30
    oversold: int = 30
    overbought: int = 70

class DeployRequest(BaseModel):
    filename: str
    source_path: str

class SourceRequest(BaseModel):
    source_path: str

class DeleteRequest(BaseModel):
    filename: str

class StrategyStartRequest(BaseModel):
    strategy_type: str
    params: dict = {}


# ─── Health ─────────────────────────────────────────────────────

@app.get("/api/health")
def api_health():
    connected = mt5.account_info() is not None
    mcp_status = {}
    for name, server in mcp_hub.servers.items():
        mcp_status[name] = {
            "connected": server.connected,
            "tools": len(server.tools)
        }
    return {
        "status": "ok",
        "mt5_connected": connected,
        "mcp_servers": mcp_status,
        "version": "2.0.0"
    }


# ─── Account ───────────────────────────────────────────────────

@app.get("/api/account")
def api_account():
    info = mt5.account_info()
    if info is None:
        raise HTTPException(400, "MT5 not connected")
    return {
        "balance": info.balance,
        "equity": info.equity,
        "margin": info.margin,
        "margin_free": info.margin_free,
        "margin_level": info.margin_level,
        "profit": info.profit,
        "leverage": info.leverage,
        "name": info.name,
        "server": info.server,
        "currency": info.currency
    }


# ─── Positions ─────────────────────────────────────────────────

@app.get("/api/positions")
def api_positions(symbol: str = ""):
    positions = get_positions(symbol if symbol else None)
    return {"positions": positions, "count": len(positions)}

@app.post("/api/positions/close")
def api_close_position(data: SltpRequest):
    result = close_position(data.ticket)
    if "error" not in result:
        asyncio.create_task(broadcast_update("trade", result))
        return {"success": True, "message": f"Position {data.ticket} closed"}
    raise HTTPException(400, result["error"])

@app.post("/api/positions/sltp")
def api_update_sltp(data: SltpRequest):
    result = update_sltp(data.ticket, sl=data.sl, tp=data.tp)
    if result:
        return {"success": True}
    raise HTTPException(400, "Failed to update SL/TP")


# ─── Trading ───────────────────────────────────────────────────

@app.post("/api/trade")
async def api_trade(data: TradeRequest):
    try:
        result = place_trade(
            symbol=data.symbol,
            order_type=data.action.upper() if data.action else "BUY",
            risk_pct=data.risk_pct,
            num_positions=data.num_positions
        )
        if result and "error" not in result:
            await broadcast_update("trade", result)
        return result
    except Exception as e:
        raise HTTPException(400, str(e))

@app.post("/api/trade/close_all")
def api_close_all(symbol: str = ""):
    positions = get_positions(symbol if symbol else None)
    closed = 0
    for pos in positions:
        res = close_position(pos["ticket"])
        if "error" not in res:
            closed += 1
    result = {"success": True, "closed": closed, "total": len(positions)}
    asyncio.create_task(broadcast_update("trade", result))
    return result


# ─── Trailing Stop ─────────────────────────────────────────────

@app.post("/api/trailing")
def api_trailing(symbol: str = "BTCUSDm", atr_period: int = 14, multiplier: float = 2.0):
    result = apply_trailing_stop(symbol, atr_period, multiplier)
    return result


# ─── Analysis ──────────────────────────────────────────────────

@app.post("/api/analysis")
def api_analysis(data: AnalysisRequest):
    try:
        from tradingview_ta import get_multiple_analysis, Interval, TA_Handler
        symbol = data.symbol.upper()

        # Determine exchange
        if "USD" in symbol or symbol in ["EURUSD", "GBPUSD", "AUDUSD", "NZDUSD", "USDCAD", "USDCHF", "USDJPY"]:
            exchange = "FX_IDC"
        elif "BTC" in symbol or "ETH" in symbol or symbol in ["XRP", "ADA", "DOT", "LINK", "SOL", "MATIC"]:
            exchange = "BINANCE"
        else:
            exchange = "NASDAQ"

        intervals = [Interval.INTERVAL_15_MINUTES, Interval.INTERVAL_1_HOUR, Interval.INTERVAL_4_HOURS, Interval.INTERVAL_1_DAY]
        interval_map = {"15m": "15m", "1h": "1h", "4h": "4h", "1d": "1d"}

        results = {}
        for interval, label in zip(intervals, interval_map.keys()):
            handler = TA_Handler(symbol=symbol, exchange=exchange, screener="america", interval=interval)
            try:
                analysis = handler.get_analysis()
                indicators = analysis.indicators
                results[label] = {
                    "RSI": round(indicators.get("RSI", 0), 2) if indicators.get("RSI") else None,
                    "MACD": round(indicators.get("MACD.macd", 0), 4) if indicators.get("MACD.macd") else None,
                    "MACD_Signal": round(indicators.get("MACD.signal", 0), 4) if indicators.get("MACD.signal") else None,
                    "SMA_20": round(indicators.get("SMA20", 0), 2) if indicators.get("SMA20") else None,
                    "SMA_50": round(indicators.get("SMA50", 0), 2) if indicators.get("SMA50") else None,
                    "BB_Upper": round(indicators.get("BB.upper", 0), 2) if indicators.get("BB.upper") else None,
                    "BB_Lower": round(indicators.get("BB.lower", 0), 2) if indicators.get("BB.lower") else None,
                    "Price": round(indicators.get("close", 0), 2) if indicators.get("close") else None,
                    "Summary": analysis.summary,
                }
            except Exception as e:
                results[label] = {"error": str(e)}

        return {"symbol": symbol, "exchange": exchange, "analysis": results}
    except ImportError:
        raise HTTPException(400, "tradingview_ta not available")


@app.post("/api/analysis/smc")
def api_smc_analysis(data: AnalysisRequest):
    """Smart Money Concepts analysis: Order Blocks, FVG, Liquidity, Market Structure."""
    symbol = data.symbol.upper()
    if not HAS_SMC:
        raise HTTPException(400, "smart-money-concepts library not available")
    result = run_smc_analysis(symbol)
    if "error" in result:
        raise HTTPException(400, result["error"])
    return result


@app.post("/api/analysis/wyckoff")
def api_wyckoff_analysis(data: AnalysisRequest):
    """Wyckoff Method analysis: Accumulation, Markup, Distribution, Markdown phases."""
    symbol = data.symbol.upper()
    ohlc = fetch_ohlc_data(symbol, "H1", 200)
    if ohlc is None:
        raise HTTPException(400, f"No data for {symbol}")
    result = wyckoff.analyze_phases(ohlc)
    if "error" in result:
        raise HTTPException(400, result["error"])
    result["symbol"] = symbol
    return result


@app.post("/api/analysis/levels")
def api_sr_analysis(data: AnalysisRequest):
    """Support & Resistance level detection using clustering + pivot points."""
    symbol = data.symbol.upper()
    ohlc = fetch_ohlc_data(symbol, "H1", 200)
    if ohlc is None:
        raise HTTPException(400, f"No data for {symbol}")
    result = support_resistance.find_levels(ohlc)
    if "error" in result:
        raise HTTPException(400, result["error"])
    result["symbol"] = symbol
    return result


@app.post("/api/analysis/harmonic")
def api_harmonic_analysis(data: AnalysisRequest):
    """Harmonic pattern detection: Gartley, Bat, Butterfly, Crab, Cypher, Shark."""
    symbol = data.symbol.upper()
    ohlc = fetch_ohlc_data(symbol, "H1", 200)
    if ohlc is None:
        raise HTTPException(400, f"No data for {symbol}")
    result = harmonic_patterns.find_patterns(ohlc)
    if "error" in result:
        raise HTTPException(400, result["error"])
    result["symbol"] = symbol
    return result


@app.post("/api/analysis/elliott-wave")
def api_elliott_wave_analysis(data: AnalysisRequest):
    """Elliott Wave counting: impulse waves (1-2-3-4-5) and corrective waves."""
    symbol = data.symbol.upper()
    ohlc = fetch_ohlc_data(symbol, "H1", 300)
    if ohlc is None:
        raise HTTPException(400, f"No data for {symbol}")
    result = elliott_wave.count_waves(ohlc)
    if "error" in result:
        raise HTTPException(400, result["error"])
    result["symbol"] = symbol
    return result


@app.post("/api/analysis/volume-profile")
def api_volume_profile_analysis(data: AnalysisRequest):
    """Volume Profile analysis: Point of Control, Value Area High/Low, High Volume Nodes."""
    symbol = data.symbol.upper()
    ohlc = fetch_ohlc_data(symbol, "H1", 200)
    if ohlc is None:
        raise HTTPException(400, f"No data for {symbol}")
    result = volume_profile.analyze(ohlc)
    if "error" in result:
        raise HTTPException(400, result["error"])
    result["symbol"] = symbol
    return result


@app.post("/api/confluence")
def api_confluence(data: AnalysisRequest):
    """Multi-strategy confluence analysis — cross-references all 6 engines into a unified BUY/SELL/NEUTRAL signal."""
    symbol = data.symbol.upper()
    result = analyze_symbol(symbol)
    if result.get("_status") == "error":
        raise HTTPException(400, result.get("_error", "Confluence analysis failed"))
    return result


# ─── Scanner ───────────────────────────────────────────────────

@app.get("/api/scanner/top_gainers")
def api_scanner_gainers(exchange: str = "NASDAQ", limit: int = 10):
    try:
        return scan_top_gainers(exchange, limit)
    except Exception as e:
        raise HTTPException(400, f"Scanner failed: {e}")

@app.get("/api/scanner/top_losers")
def api_scanner_losers(exchange: str = "NASDAQ", limit: int = 10):
    try:
        return scan_top_losers(exchange, limit)
    except Exception as e:
        raise HTTPException(400, f"Scanner failed: {e}")

@app.get("/api/scanner/bollinger")
def api_scanner_bollinger(exchange: str = "NASDAQ", limit: int = 10):
    try:
        return scan_bollinger_squeeze(exchange, limit)
    except Exception as e:
        raise HTTPException(400, f"Scanner failed: {e}")

@app.get("/api/scanner/volume")
def api_scanner_volume(exchange: str = "NASDAQ", limit: int = 10):
    try:
        return scan_volume_breakout(exchange, limit)
    except Exception as e:
        raise HTTPException(400, f"Scanner failed: {e}")

@app.get("/api/scanner/crypto")
def api_scanner_crypto(limit: int = 10):
    try:
        return scan_crypto_movers(limit)
    except Exception as e:
        raise HTTPException(400, f"Scanner failed: {e}")


# ─── Backtest ──────────────────────────────────────────────────

@app.get("/api/chart/{symbol}")
def api_chart(symbol: str, timeframe: str = "H1", bars: int = 200):
    data = fetch_history(symbol, timeframe, bars)
    if data is None:
        raise HTTPException(400, f"No data for {symbol} on {timeframe}")
    
    close_prices = [c["close"] for c in data]
    
    def calc_sma(prices, period):
        if len(prices) < period: return []
        return [round(sum(prices[i-period:i])/period, 2) for i in range(period, len(prices)+1)]
    
    sma20 = calc_sma(close_prices, 20)
    sma50 = calc_sma(close_prices, 50)
    
    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "bars": len(data),
        "data": data[-100:],
        "sma20": sma20[-100:] if len(sma20) >= 100 else sma20,
        "sma50": sma50[-100:] if len(sma50) >= 100 else sma50,
    }

@app.post("/api/backtest")
def api_backtest(data: BacktestRequest):
    mt5.symbol_select(data.symbol, True)
    if data.strategy == "ma_crossover":
        result = backtest_ma_crossover(data.symbol, fast_period=data.fast, slow_period=data.slow)
    elif data.strategy == "rsi":
        result = backtest_rsi_strategy(data.symbol, oversold=data.oversold, overbought=data.overbought)
    else:
        raise HTTPException(400, f"Unknown strategy: {data.strategy}")
    if result is None:
        raise HTTPException(400, f"Backtest failed for {data.symbol}")
    return result


# ═══════════════════════════════════════════════════════════════
# ─── MCP Endpoints ────────────────────────────────────────────
# ═══════════════════════════════════════════════════════════════

@app.get("/api/mcp/servers")
async def api_mcp_servers():
    """List all connected MCP servers and their tools."""
    tools = await mcp_hub.list_all_tools()
    return {"servers": tools}


class McpCallRequest(BaseModel):
    server: str
    tool: str
    arguments: dict = {}

@app.post("/api/mcp/call")
async def api_mcp_call(data: McpCallRequest):
    """Call a tool on an MCP server."""
    result = await mcp_hub.call_tool(data.server, data.tool, data.arguments)
    return result


# ═══════════════════════════════════════════════════════════════
# ─── AI Chat (Ollama Powered) ─────────────────────────────────
# ═══════════════════════════════════════════════════════════════

@app.post("/api/chat")
async def api_chat(data: ChatRequest):
    """Process a natural language chat message through the Ollama AI Agent (streaming SSE)."""
    return StreamingResponse(
        ai_agent.chat_stream(
            message=data.message,
            session_id=data.session_id,
            model_preference=data.model
        ),
        media_type="text/event-stream"
    )


@app.get("/api/ai/status")
async def api_ai_status():
    """Get the status of AI connection, available models, and MCP tools."""
    ai_online = await ai_agent.check_ollama()
    best_model = ""
    available_models = []
    if ai_online:
        best_model = await ai_agent.get_best_model()
        available_models = await ai_agent.list_models()
    
    mcp_status = {}
    for name, server in mcp_hub.servers.items():
        mcp_status[name] = {
            "connected": server.connected,
            "tools": len(server.tools)
        }
        
    return {
        "ollama": ai_online,
        "ai_online": ai_online,
        "model": best_model,
        "available_models": available_models,
        "mcp_servers": mcp_status
    }


# ═══════════════════════════════════════════════════════════════
# ─── AI Provider Settings ─────────────────────────────────────
# ═══════════════════════════════════════════════════════════════

@app.get("/api/settings")
def api_get_settings():
    """Get current AI provider settings (API key masked)."""
    return get_public_settings()


@app.get("/api/settings/providers")
def api_get_providers():
    """Get list of available AI providers."""
    return PROVIDERS


@app.post("/api/settings")
def api_save_settings(data: SettingsRequest):
    """Save AI provider settings."""
    settings = {k: v for k, v in data.model_dump().items() if v is not None}
    if save_settings(settings):
        return {"success": True, "message": "Settings saved"}
    raise HTTPException(400, "Failed to save settings")


# ═══════════════════════════════════════════════════════════════
# ─── EA Runner Endpoints ──────────────────────────────────────
# ═══════════════════════════════════════════════════════════════

from ea_runner import list_repo_eas, list_installed_eas, deploy_ea, get_ea_source, delete_ea, get_repo_stats

@app.get("/api/ea/stats")
def api_ea_stats():
    """Get EA repo statistics."""
    return get_repo_stats()

@app.get("/api/ea/repo")
def api_ea_repo():
    """List all EAs from cloned repos."""
    return list_repo_eas()

@app.get("/api/ea/installed")
def api_ea_installed():
    """List EAs installed in MT5 terminal."""
    return list_installed_eas()

@app.post("/api/ea/deploy")
def api_ea_deploy(data: DeployRequest):
    """Deploy an EA to MT5 terminal."""
    return deploy_ea(data.filename, data.source_path)

@app.post("/api/ea/source")
def api_ea_source(data: SourceRequest):
    """Get source code of an MQL file."""
    return get_ea_source(data.source_path)

@app.delete("/api/ea/delete")
def api_ea_delete(filename: str):
    """Delete an EA from MT5 terminal."""
    return delete_ea(filename)


# ═══════════════════════════════════════════════════════════════
# ─── Strategy Engine Endpoints ────────────────────────────────
# ═══════════════════════════════════════════════════════════════

@app.get("/api/strategies")
def api_list_strategies():
    """List available strategy types."""
    return {"strategies": strategy_engine.list_available()}

@app.get("/api/strategies/running")
def api_running_strategies():
    """List running strategies."""
    return {"running": strategy_engine.list_running()}

@app.post("/api/strategies/start")
async def api_start_strategy(data: StrategyStartRequest):
    """Start a strategy."""
    return await strategy_engine.start(data.strategy_type, data.params)

@app.post("/api/strategies/stop")
async def api_stop_strategy(strategy_id: str):
    """Stop a running strategy."""
    return await strategy_engine.stop(strategy_id)


# ═══════════════════════════════════════════════════════════════
# ─── WebSocket Live Updates ──────────────────────────────────
# ═══════════════════════════════════════════════════════════════

connected_ws_clients: set[WebSocket] = set()


@app.websocket("/api/ws")
async def api_websocket(ws: WebSocket):
    await ws.accept()
    connected_ws_clients.add(ws)
    try:
        # Push initial account + positions
        if mt5.account_info():
            info = mt5.account_info()
            acc = {
                "balance": info.balance, "equity": info.equity,
                "margin": info.margin, "margin_free": info.margin_free,
                "margin_level": info.margin_level, "profit": info.profit,
                "leverage": info.leverage, "name": info.name,
                "server": info.server, "currency": info.currency,
            }
            await ws.send_text(json.dumps({"type": "account", "data": acc}))
            pos_list = []
            for p in (mt5.positions_get() or []):
                pos_list.append({
                    "ticket": p.ticket, "symbol": p.symbol,
                    "type": "BUY" if p.type == mt5.ORDER_TYPE_BUY else "SELL",
                    "volume": p.volume, "open_price": p.price_open,
                    "current_price": p.price_current, "sl": p.sl, "tp": p.tp,
                    "profit": p.profit, "swap": p.swap,
                })
            await ws.send_text(json.dumps({"type": "positions", "data": pos_list}))

        # Keep connection alive and handle incoming messages
        async for msg in ws.iter_text():
            if msg == "ping":
                await ws.send_text(json.dumps({"type": "pong"}))
    except WebSocketDisconnect:
        pass
    finally:
        connected_ws_clients.discard(ws)


async def broadcast_update(update_type: str, data: dict):
    """Broadcast a message to all connected WebSocket clients."""
    global connected_ws_clients
    msg = json.dumps({"type": update_type, "data": data})
    dead = set()
    for ws in connected_ws_clients:
        try:
            await ws.send_text(msg)
        except Exception:
            dead.add(ws)
    connected_ws_clients -= dead


# ═══════════════════════════════════════════════════════════════
# ─── Static Files (Production) ───────────────────────────────
# ═══════════════════════════════════════════════════════════════

STATIC_DIR = Path(__file__).parent / "static"
if STATIC_DIR.exists():
    app.mount("/", StaticFiles(directory=str(STATIC_DIR), html=True), name="static")


# ═══════════════════════════════════════════════════════════════
# ─── Auto-Trade Background Loop ──────────────────────────────
# ═══════════════════════════════════════════════════════════════

AUTO_TRADE_INTERVAL_SEC = 300  # 5 minutes

auto_trade_last_run: float = 0
auto_trade_enabled: bool = True
auto_trade_status: dict = {"running": False, "last_scan": None, "last_result": None}


async def auto_trade_background_loop():
    """
    Persistent background task that triggers the Next.js auto-trade scan
    every 5 minutes. Runs even when the browser is closed.
    Uses asyncio-compatible HTTP call (aiohttp) to call the frontend's
    /api/cron/tick endpoint which processes all due cron jobs.
    """
    global auto_trade_last_run, auto_trade_status
    logger.info(f"Auto-trade background loop started (interval={AUTO_TRADE_INTERVAL_SEC}s)")

    # Use urllib in a thread pool to avoid extra dependencies
    import urllib.request
    import json as _json

    # Wait for MT5 + frontend to be ready on first run
    await asyncio.sleep(15)

    while True:
        try:
            if not auto_trade_enabled:
                await asyncio.sleep(AUTO_TRADE_INTERVAL_SEC)
                continue

            # Check MT5 is connected
            if mt5.account_info() is None:
                logger.warning("Auto-trade: MT5 not connected, skipping scan")
                await asyncio.sleep(AUTO_TRADE_INTERVAL_SEC)
                continue

            # Make HTTP request in thread pool to not block event loop
            def _call_cron_tick():
                req = urllib.request.Request(
                    "http://localhost:3000/api/cron/tick",
                    data=b"{}",
                    headers={"Content-Type": "application/json"},
                    method="POST"
                )
                try:
                    resp = urllib.request.urlopen(req, timeout=25)
                    if resp.status == 200:
                        return _json.loads(resp.read())
                    else:
                        return {"error": f"HTTP {resp.status}"}
                except Exception as e:
                    return {"error": str(e)}

            data = await asyncio.get_event_loop().run_in_executor(None, _call_cron_tick)

            if "error" not in data:
                auto_trade_status = {
                    "running": True,
                    "last_scan": data.get("ran", []),
                    "last_result": "success",
                    "timestamp": asyncio.get_event_loop().time()
                }
                ran_count = len(data.get("ran", []))
                skipped_count = len(data.get("skipped", []))
                logger.info(f"Auto-trade: scan complete — {ran_count} jobs ran, {skipped_count} skipped")
                for job in data.get("ran", []):
                    if job.get("outcome") == "error":
                        logger.error(f"Auto-trade job error: {job.get('name')} — {job.get('error')}")
            else:
                logger.warning(f"Auto-trade: cron/tick failed — {data['error']}")
                auto_trade_status["last_result"] = data["error"]

            auto_trade_last_run = asyncio.get_event_loop().time()

        except Exception as e:
            logger.error(f"Auto-trade background loop error: {e}")
            auto_trade_status["last_result"] = str(e)
            await asyncio.sleep(60)

        await asyncio.sleep(AUTO_TRADE_INTERVAL_SEC)


@app.get("/api/auto-trade/status")
def api_auto_trade_status():
    """Get the status of the auto-trade background loop."""
    return {
        "enabled": auto_trade_enabled,
        "interval_sec": AUTO_TRADE_INTERVAL_SEC,
        "last_run_ago_sec": round(asyncio.get_event_loop().time() - auto_trade_last_run, 1) if auto_trade_last_run else None,
        "status": auto_trade_status,
    }


@app.post("/api/auto-trade/enable")
def api_auto_trade_enable():
    """Enable or disable the auto-trade background loop."""
    global auto_trade_enabled
    auto_trade_enabled = True
    logger.info("Auto-trade enabled")
    return {"success": True, "enabled": True}


@app.post("/api/auto-trade/disable")
def api_auto_trade_disable():
    """Disable the auto-trade background loop."""
    global auto_trade_enabled
    auto_trade_enabled = False
    logger.info("Auto-trade disabled")
    return {"success": True, "enabled": False}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="127.0.0.1", port=8765)
