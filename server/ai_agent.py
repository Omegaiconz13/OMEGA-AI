"""
AI Agent Brain for Omega AI
Provider-agnostic agent supporting Gemini, OpenRouter, NVIDIA, GitHub, Ollama, and OpenAI-compatible APIs.
Ollama is called via its OpenAI-compatible endpoint (/v1).

Powered by:
  - Freebuff/DeepSeek for intelligent reasoning (via Bridge Server)
  - Omega Sub-Agents for specialized trading tasks
  - MCP Hub for 50+ trading tools
"""
import asyncio
import json
import logging
from typing import AsyncGenerator
import httpx

import MetaTrader5 as mt5
from mcp_hub import mcp_hub, _sanitize_tool_name
from trading import place_trade, close_position, update_sltp, apply_trailing_stop, get_positions
from backtest import fetch_history
from smc_analysis import run_smc_analysis, fetch_ohlc_data, HAS_SMC
from analysis import wyckoff, support_resistance, harmonic_patterns, elliott_wave, volume_profile
from confluence import analyze_symbol
from ai_settings import get_active_config
from freebuff_bridge_client import freebuff_trade_decision, freebuff_quick_analyze, check_bridge_health
from omega_agents import (
    OMEGA_RESEARCH_AGENT,
    OMEGA_ANALYSIS_AGENT,
    OMEGA_TRADER_AGENT,
    SubAgent,
    run_sub_agent,
    delegate_to_research,
    delegate_to_analysis,
    delegate_to_trader,
)

logger = logging.getLogger("ai_agent")

SYSTEM_PROMPT = (
    "You are Nova, an expert AI trading assistant connected to MetaTrader 5 and TradingView. "
    "You have access to 60+ trading tools, including MT5 account info, positions, placing trades, "
    "updating SL/TP, applying trailing stops, SMC analysis, Wyckoff analysis, Support/Resistance, "
    "Harmonic Patterns, Elliott Wave, and Volume Profile. "
    "Always call tools to check real-time account data or market metrics before formulating an answer. "
    "If the user asks to buy/sell/close, use the appropriate direct tool. "
    "For market structure, Order Blocks, FVG, or liquidity analysis, use the `smc_analysis` tool. "
    "For accumulation/distribution phases, use `wyckoff_analysis`. "
    "For key price levels, use `support_resistance_analysis`. "
    "For harmonic patterns like Gartley or Bat, use `harmonic_pattern_analysis`. "
    "For wave counting, use `elliott_wave_analysis`. "
    "For volume profile (POC, Value Area), use `volume_profile_analysis`. "
    "For a FULL confluence signal (all 6 engines cross-referenced), use `confluence_analysis`. "
    "Explain your reasoning and execution results clearly and concisely."
)

DIRECT_TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "place_trade",
            "description": "Place a BUY or SELL trade with risk-based position sizing on MetaTrader 5.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "The financial instrument to trade (e.g. BTCUSDm, EURUSD)"},
                    "action": {"type": "string", "enum": ["BUY", "SELL"], "description": "Type of order"},
                    "risk_pct": {"type": "number", "description": "Percentage of account balance to risk. Default is 2.0%"},
                    "num_positions": {"type": "integer", "description": "Split trade into multiple positions. Default is 1"}
                },
                "required": ["symbol", "action"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "close_position",
            "description": "Close an active open position by its ticket number.",
            "parameters": {
                "type": "object",
                "properties": {
                    "ticket": {"type": "integer", "description": "The MetaTrader 5 ticket number of the position to close"}
                },
                "required": ["ticket"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "close_all_positions",
            "description": "Close all open positions on the account, optionally filtered by a specific symbol.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Optional symbol to filter positions to close (e.g., BTCUSDm)"}
                }
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "update_sltp",
            "description": "Update the Stop Loss (SL) and/or Take Profit (TP) price levels of an active position.",
            "parameters": {
                "type": "object",
                "properties": {
                    "ticket": {"type": "integer", "description": "The ticket number of the position"},
                    "sl": {"type": "number", "description": "New Stop Loss price level"},
                    "tp": {"type": "number", "description": "New Take Profit price level"}
                },
                "required": ["ticket"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "apply_trailing_stop",
            "description": "Apply ATR-based trailing stop to all active positions for a given symbol.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "The symbol to apply trailing stop to (e.g., BTCUSDm)"},
                    "atr_period": {"type": "integer", "description": "ATR period for trailing calculation. Default is 14"},
                    "atr_multiplier": {"type": "number", "description": "ATR multiplier for trailing stop distance. Default is 2.0"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "smc_analysis",
            "description": "Perform Smart Money Concepts (SMC) analysis on a symbol to detect Order Blocks, Fair Value Gaps (FVG), Liquidity sweeps, and Market Structure (BOS, CHoCH).",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "wyckoff_analysis",
            "description": "Perform Wyckoff Method analysis to detect accumulation, markup, distribution, and markdown phases using volume-price analysis.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "support_resistance_analysis",
            "description": "Find key Support and Resistance levels using swing point clustering, pivot points, and volume-weighted analysis.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "harmonic_pattern_analysis",
            "description": "Detect harmonic trading patterns like Gartley, Bat, Butterfly, Crab, Cypher, and Shark using Fibonacci retracement relationships between swing points.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "elliott_wave_analysis",
            "description": "Perform Elliott Wave counting to detect impulse waves (1-2-3-4-5) and corrective waves using swing point analysis.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "volume_profile_analysis",
            "description": "Analyze Volume Profile to find Point of Control (POC), Value Area High (VAH), Value Area Low (VAL), and High Volume Nodes.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "confluence_analysis",
            "description": "Run FULL multi-strategy confluence analysis — cross-references all 6 engines (SMC, Wyckoff, S/R, Volume Profile, Harmonic Patterns, Elliott Wave) into a unified BUY/SELL/NEUTRAL signal with confidence score and suggested SL/TP levels.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm, EURUSD)"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "get_chart_data",
            "description": "Fetch historical chart bar data and technical moving averages (SMA20, SMA50) for a symbol.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to fetch (e.g., BTCUSDm)"},
                    "timeframe": {"type": "string", "enum": ["M1", "M5", "M15", "M30", "H1", "H4", "D1"], "description": "Timeframe. Default is H1"},
                    "bars": {"type": "integer", "description": "Number of bars to fetch. Default is 200"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "freebuff_deep_analyze",
            "description": "Use Freebuff/DeepSeek for deep AI-powered reasoning on any trading question. Provides intelligent, nuanced analysis beyond simple technical indicators.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze (e.g., BTCUSDm)"},
                    "question": {"type": "string", "description": "Your trading question or what you want Freebuff to analyze"}
                },
                "required": ["symbol", "question"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delegate_omega_research",
            "description": "Delegate data collection to Omega Research sub-agent. Collects SMC, Wyckoff, Volume Profile, S/R, Harmonic, and Elliott Wave data for a symbol.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to research"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delegate_omega_analysis",
            "description": "Delegate signal analysis to Omega Analysis sub-agent. Cross-references all collected data into a confluent BUY/SELL/HOLD signal.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to analyze"},
                    "context": {"type": "string", "description": "Optional context from research phase"}
                },
                "required": ["symbol"]
            }
        }
    },
    {
        "type": "function",
        "function": {
            "name": "delegate_omega_trader",
            "description": "Delegate trade execution decision to Omega Trader sub-agent. Makes entry/exit decisions with risk management.",
            "parameters": {
                "type": "object",
                "properties": {
                    "symbol": {"type": "string", "description": "Symbol to decide on"},
                    "context": {"type": "string", "description": "Analysis context"}
                },
                "required": ["symbol"]
            }
        }
    }
]

sessions: dict[str, list[dict]] = {}
MAX_SESSION_HISTORY = 50


class OllamaAgent:
    def __init__(self):
        self._config = get_active_config()

    def _refresh_config(self):
        self._config = get_active_config()

    def _headers(self):
        headers = {"Content-Type": "application/json"}
        if self._config["api_key"]:
            headers["Authorization"] = f"Bearer {self._config['api_key']}"
        return headers

    def _chat_url(self):
        base = self._config["base_url"].rstrip("/")
        if base.endswith("/v1"):
            return f"{base}/chat/completions"
        if not base.endswith("/chat/completions"):
            return f"{base}/chat/completions"
        return base

    async def check_ollama(self) -> bool:
        self._refresh_config()
        try:
            async with httpx.AsyncClient() as client:
                chat_url = self._chat_url()
                base_for_models = chat_url.replace("/chat/completions", "")
                # For Ollama, use /api/tags
                if "ollama" in self._config.get("provider", ""):
                    models_url = base_for_models.replace("/v1", "") + "/api/tags"
                else:
                    models_url = base_for_models + "/models"
                res = await client.get(models_url, headers=self._headers(), timeout=5.0)
                return res.status_code == 200
        except Exception:
            return False

    def _strip_model_prefix(self, name: str) -> str:
        return name.replace("models/", "", 1) if name.startswith("models/") else name

    async def list_models(self) -> list[str]:
        self._refresh_config()
        try:
            async with httpx.AsyncClient() as client:
                chat_url = self._chat_url()
                base_for_models = chat_url.replace("/chat/completions", "")
                if "ollama" in self._config.get("provider", ""):
                    models_url = base_for_models.replace("/v1", "") + "/api/tags"
                    res = await client.get(models_url, timeout=2.0)
                    if res.status_code == 200:
                        data = res.json()
                        return [m["name"] for m in data.get("models", [])]
                else:
                    models_url = base_for_models + "/models"
                    res = await client.get(models_url, headers=self._headers(), timeout=5.0)
                    if res.status_code == 200:
                        data = res.json()
                        if isinstance(data, list):
                            return [self._strip_model_prefix(m["id"] if isinstance(m, dict) else m) for m in data]
                        if isinstance(data, dict):
                            return [self._strip_model_prefix(m["id"]) for m in data.get("data", []) if isinstance(m, dict)]
                return [self._config["model"]] if self._config["model"] else []
        except Exception:
            return [self._config["model"]] if self._config["model"] else []

    async def get_best_model(self, _preferred: str = "") -> str:
        self._refresh_config()
        model = self._config["model"]
        if model:
            return model
        return "gemini-2.0-flash"

    async def execute_direct_tool(self, name: str, args: dict) -> dict:
        try:
            if name == "place_trade":
                action = args.get("action", "").upper()
                symbol = args.get("symbol", "")
                risk_pct = args.get("risk_pct")
                num_positions = args.get("num_positions", 1)
                return place_trade(symbol, action, risk_pct=risk_pct, num_positions=num_positions)
            elif name == "close_position":
                ticket = int(args.get("ticket", 0))
                return close_position(ticket)
            elif name == "close_all_positions":
                symbol = args.get("symbol", "")
                positions = get_positions(symbol if symbol else None)
                closed = 0
                for pos in positions:
                    res = close_position(pos["ticket"])
                    if "error" not in res:
                        closed += 1
                return {"success": True, "closed": closed, "total": len(positions)}
            elif name == "update_sltp":
                ticket = int(args.get("ticket", 0))
                sl = args.get("sl")
                tp = args.get("tp")
                return update_sltp(ticket, sl=sl, tp=tp)
            elif name == "apply_trailing_stop":
                symbol = args.get("symbol", "")
                atr_period = args.get("atr_period", 14)
                atr_multiplier = args.get("atr_multiplier", 2.0)
                return apply_trailing_stop(symbol, atr_period=atr_period, atr_multiplier=atr_multiplier)
            elif name == "smc_analysis":
                symbol = args.get("symbol", "")
                if not HAS_SMC:
                    return {"error": "SMC library not available. Install smart-money-concepts."}
                return run_smc_analysis(symbol)
            elif name == "wyckoff_analysis":
                symbol = args.get("symbol", "")
                ohlc = fetch_ohlc_data(symbol, "H1", 200)
                if ohlc is None:
                    return {"error": f"No data for {symbol}"}
                result = wyckoff.analyze_phases(ohlc)
                result["symbol"] = symbol
                return result
            elif name == "support_resistance_analysis":
                symbol = args.get("symbol", "")
                ohlc = fetch_ohlc_data(symbol, "H1", 200)
                if ohlc is None:
                    return {"error": f"No data for {symbol}"}
                result = support_resistance.find_levels(ohlc)
                result["symbol"] = symbol
                return result
            elif name == "harmonic_pattern_analysis":
                symbol = args.get("symbol", "")
                ohlc = fetch_ohlc_data(symbol, "H1", 200)
                if ohlc is None:
                    return {"error": f"No data for {symbol}"}
                result = harmonic_patterns.find_patterns(ohlc)
                result["symbol"] = symbol
                return result
            elif name == "elliott_wave_analysis":
                symbol = args.get("symbol", "")
                ohlc = fetch_ohlc_data(symbol, "H1", 300)
                if ohlc is None:
                    return {"error": f"No data for {symbol}"}
                result = elliott_wave.count_waves(ohlc)
                result["symbol"] = symbol
                return result
            elif name == "volume_profile_analysis":
                symbol = args.get("symbol", "")
                ohlc = fetch_ohlc_data(symbol, "H1", 200)
                if ohlc is None:
                    return {"error": f"No data for {symbol}"}
                result = volume_profile.analyze(ohlc)
                result["symbol"] = symbol
                return result
            elif name == "confluence_analysis":
                symbol = args.get("symbol", "")
                return analyze_symbol(symbol)
            elif name == "get_chart_data":
                symbol = args.get("symbol", "")
                timeframe = args.get("timeframe", "H1")
                bars = args.get("bars", 200)
                data = fetch_history(symbol, timeframe, bars)
                if data is None:
                    return {"error": f"No data for {symbol} on {timeframe}"}
                close_prices = [c["close"] for c in data]
                def calc_sma(prices, period):
                    if len(prices) < period: return []
                    return [round(sum(prices[i-period:i])/period, 2) for i in range(period, len(prices)+1)]
                sma20 = calc_sma(close_prices, 20)
                sma50 = calc_sma(close_prices, 50)
                return {
                    "symbol": symbol, "timeframe": timeframe, "bars": len(data),
                    "data": data[-100:],
                    "sma20": sma20[-100:] if len(sma20) >= 100 else sma20,
                    "sma50": sma50[-100:] if len(sma50) >= 100 else sma50,
                }
            elif name == "freebuff_deep_analyze":
                symbol = args.get("symbol", "")
                question = args.get("question", "")
                # First check if bridge is running
                bridge_ok = check_bridge_health()
                if not bridge_ok:
                    return {"error": "Freebuff bridge server not running. Start it with: cd server/freebuff-bridge && npm start", "fallback": "Use confluence_analysis or individual analysis tools instead."}
                result = freebuff_quick_analyze(symbol, question, timeout=60)
                return result
            elif name == "delegate_omega_research":
                symbol = args.get("symbol", "")
                # Build tool registry with all data collection tools
                registry = {
                    "confluence_analysis": lambda task, context: analyze_symbol(symbol),
                    "smc_analysis": lambda task, context: run_smc_analysis(symbol) if HAS_SMC else {"error": "SMC unavailable"},
                }
                result = delegate_to_research(f"Collect all data for {symbol}", "", registry)
                return result
            elif name == "delegate_omega_analysis":
                symbol = args.get("symbol", "")
                context = args.get("context", "")
                registry = {
                    "confluence_analysis": lambda task, context: analyze_symbol(symbol),
                }
                result = delegate_to_analysis(f"Analyze {symbol} for confluence signal", context, registry)
                return result
            elif name == "delegate_omega_trader":
                symbol = args.get("symbol", "")
                context = args.get("context", "")
                registry = {
                    "get_positions": lambda task, context: get_positions(symbol),
                    "get_account_info": lambda task, context: mt5.account_info()._asdict() if mt5.account_info() else {},
                    "confluence_analysis": lambda task, context: analyze_symbol(symbol),
                }
                result = delegate_to_trader(f"Should we trade {symbol}?", context, registry)
                return result
            else:
                return {"error": f"Unknown direct tool: {name}"}
        except Exception as e:
            logger.error("Error executing direct tool %s: %s", name, e, exc_info=True)
            return {"error": str(e)}

    async def chat_stream(self, message: str, session_id: str = "default", model_preference: str = "") -> AsyncGenerator[str, None]:
        self._refresh_config()
        online = await self.check_ollama()
        if not online:
            provider_name = self._config.get("provider", "unknown")
            err = json.dumps({"type": "error", "content": f"AI provider {provider_name} is not reachable. Check settings."})
            yield f"data: {err}\n\n"
            return

        model = self._config["model"]
        provider_name = self._config["provider"]
        status = json.dumps({"type": "status", "content": f"Using {provider_name} / {model}"})
        yield f"data: {status}\n\n"

        if session_id not in sessions:
            sessions[session_id] = [{"role": "system", "content": SYSTEM_PROMPT}]
        session_msgs = sessions[session_id]
        session_msgs.append({"role": "user", "content": message})

        mcp_tools = mcp_hub.get_tools_as_ollama_schema()
        all_tools = DIRECT_TOOLS + mcp_tools

        mcp_tool_map = {}
        for server_name, server in mcp_hub.servers.items():
            if not server.connected:
                continue
            for tool in server.tools:
                sanitized = _sanitize_tool_name(server_name, tool["name"])
                mcp_tool_map[sanitized] = (server_name, tool["name"])

        loop_limit = 5
        loop_count = 0

        async with httpx.AsyncClient() as client:
            while loop_count < loop_limit:
                loop_count += 1
                logger.info("Agent loop %d with %d messages", loop_count, len(session_msgs))

                try:
                    payload = {
                        "model": model,
                        "messages": session_msgs,
                        "stream": False,
                        "tools": all_tools,
                    }
                    res = await client.post(
                        self._chat_url(),
                        headers=self._headers(),
                        json=payload,
                        timeout=60.0,
                    )
                except httpx.RequestError as e:
                    yield f"data: {json.dumps({'type': 'error', 'content': f'Connection to AI failed: {e}'})}\n\n"
                    return

                if res.status_code != 200:
                    body = res.text[:500]
                    yield f"data: {json.dumps({'type': 'error', 'content': f'AI returned {res.status_code}: {body}'})}\n\n"
                    return

                res_data = res.json()
                choices = res_data.get("choices", [])
                if not choices:
                    yield f"data: {json.dumps({'type': 'error', 'content': 'No response from AI'})}\n\n"
                    return

                choice = choices[0]
                msg = choice.get("message", {})
                finish = choice.get("finish_reason", "")
                tool_calls = msg.get("tool_calls", [])

                if not tool_calls or finish == "stop":
                    break

                session_msgs.append(msg)
                for tool_call in tool_calls:
                    fn = tool_call.get("function", {})
                    name = fn.get("name", "")
                    try:
                        arguments = json.loads(fn.get("arguments", "{}"))
                    except json.JSONDecodeError:
                        arguments = fn.get("arguments", {})

                    yield f"data: {json.dumps({'type': 'tool_start', 'name': name, 'arguments': arguments})}\n\n"
                    logger.info("Agent executing tool %s with args %s", name, arguments)

                    if name in mcp_tool_map:
                        server_name, original_name = mcp_tool_map[name]
                        result = await mcp_hub.call_tool(server_name, original_name, arguments)
                        if "success" in result and "content" in result:
                            tool_result_str = "\n".join(result["content"])
                        else:
                            tool_result_str = json.dumps(result)
                    else:
                        result = await self.execute_direct_tool(name, arguments)
                        tool_result_str = json.dumps(result)

                    yield f"data: {json.dumps({'type': 'tool_end', 'name': name, 'result': result})}\n\n"
                    logger.info("Agent tool %s finished, output size: %d", name, len(tool_result_str))
                    session_msgs.append({"role": "tool", "content": tool_result_str})

            try:
                payload = {
                    "model": model,
                    "messages": session_msgs,
                    "stream": True,
                }
                async with client.stream(
                    "POST", self._chat_url(),
                    headers=self._headers(), json=payload, timeout=60.0,
                ) as stream:
                    if stream.status_code != 200:
                        body = await stream.aread()
                        yield f"data: {json.dumps({'type': 'error', 'content': f'AI streaming failed: {body[:500]}'})}\n\n"
                        return

                    full_text = ""
                    async for line in stream.aiter_lines():
                        if not line or line.startswith(":"):
                            continue
                        if line.startswith("data: "):
                            data_str = line[6:].strip()
                            if data_str == "[DONE]":
                                break
                            try:
                                chunk = json.loads(data_str)
                                choices = chunk.get("choices", [])
                                if choices:
                                    delta = choices[0].get("delta", {})
                                    content = delta.get("content", "")
                                    if content:
                                        full_text += content
                                        yield f"data: {json.dumps({'type': 'text', 'content': content})}\n\n"
                            except json.JSONDecodeError:
                                pass

                    session_msgs.append({"role": "assistant", "content": full_text})
                    if len(session_msgs) > MAX_SESSION_HISTORY + 1:
                        sessions[session_id] = [session_msgs[0]] + session_msgs[-(MAX_SESSION_HISTORY):]
            except Exception as e:
                yield f"data: {json.dumps({'type': 'error', 'content': f'Streaming failed: {e}'})}\n\n"


ai_agent = OllamaAgent()
