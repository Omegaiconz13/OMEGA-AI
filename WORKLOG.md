# TradeHub — Complete Development Worklog

> **Generated:** June 16, 2026  
> **Project Path:** `C:\Users\OMEGA ICONZ\TradeHub`  
> **Total Code:** 3,438+ lines across 24 source files  
> **MCP Servers Integrated:** metatrader-mcp-server, tradingview-mcp

---

## Table of Contents

1. [Project Vision](#1-project-vision)
2. [External Resources Used](#2-external-resources-used)
3. [Architecture Overview](#3-architecture-overview)
4. [Phase 1: Core Shell + AI Chat + MT5](#4-phase-1-core-shell--ai-chat--mt5)
5. [Phase 2: Dashboard & Analysis Tools](#5-phase-2-dashboard--analysis-tools)
6. [Phase 3: MCP Integration Hub](#6-phase-3-mcp-integration-hub)
7. [File Inventory](#7-file-inventory)
8. [All Endpoints (Backend API)](#8-all-endpoints-backend-api)
9. [All MCP Tools Available](#9-all-mcp-tools-available)
10. [Key Decisions & Architecture Notes](#10-key-decisions--architecture-notes)
11. [How to Run](#11-how-to-run)
12. [Future Work (Phase 4+)](#12-future-work-phase-4)

---

## 1. Project Vision

TradeHub is a **double-click-and-run desktop trading application** that connects three core components:

- **MetaTrader 5 (MT5)** — The trading engine, connected to an Exness demo account ($494 balance)
- **MCP Servers** — Two pre-built Model Context Protocol servers providing 50+ trading/analysis tools
- **AI Chat (Buffy)** — An intelligent assistant that routes natural language commands to MCP tools or direct MT5 functions

The goal: **Make complex trading accessible through AI-powered natural language**, with every tool at your fingertips through a beautiful desktop UI.

### Core Motto

> "The app connects to the MCP servers and MT5, powered by you (Buffy)."

---

## 2. External Resources Used

### Cloned Repositories (referenced, not directly integrated into source)

| Repository | Source | Purpose |
|-----------|--------|---------|
| **RoffildLibrary** | `github.com/Roffild/RoffildLibrary` | MQL5 ML library — neural networks, TensorFlow/PyTorch via PythonDLL, Apache Spark, Log4MQL |
| **Metatrader-Strategies** | `github.com/DillonGrech/Metatrader-Strategies` | Battle-tested MT5 strategies with indicators & money management |
| **metatrader5 (geraked)** | `github.com/geraked/metatrader5` | Python MT5 utilities layer |
| **Argus** | `github.com/logiccrafterdz/Argus` | EA/analysis tools |
| **MT4-MT5-EA-Collections** | `github.com/nkanven/MT4-MT5-Trading-EA-Collections` | Ready-made EAs |
| **MQL5 Code Base** | `mql5.com/en/code/mt5/libraries/best` | 1000s of indicators, EAs, scripts |

### MCP Servers (directly integrated)

| Server | Path | Description |
|--------|------|-------------|
| **metatrader-mcp-server** | `C:\Users\OMEGA ICONZ\metatrader-mcp-server` | MCP server exposing 20+ MT5 tools: positions, orders, account, market data, history |
| **tradingview-mcp** | `C:\Users\OMEGA ICONZ\tradingview-mcp` | MCP server exposing 30+ analysis tools: screeners, sentiment, backtesting, Yahoo Finance, candle patterns |

### Python Dependencies

All available in the hermes-agent virtual environment:

- `fastapi>=0.115.0` — REST API framework
- `uvicorn>=0.34.0` — ASGI server
- `MetaTrader5>=5.0.45` — MT5 bridge
- `numpy>=2.0.0` — Numerical computing
- `pandas>=2.0.0` — Data analysis
- `mcp>=1.6.0` — Model Context Protocol SDK
- `tradingview-ta>=3.3.0` — Technical analysis
- `tradingview-screener>=3.0.0` — Market screener
- `feedparser>=6.0.0` — News RSS
- `python-dotenv>=1.1.0` — Environment management
- `websockets>=13.0` — WebSocket support

### Frontend Dependencies

- React 18 — UI framework
- Vite 6 — Build tool
- Electron 33 — Desktop shell
- Font Awesome 6 — Icons
- electron-builder 25 — .exe packaging

---

## 3. Architecture Overview

```
+------------------------------------------------------------------+
|                    TradeHub Desktop App                           |
|         (Electron + React + Vite + FastAPI Backend)               |
|                                                                  |
|  +- User Interface (React Components) -------------------------+ |
|  |                                                              | |
|  |  +----------+  +----------+  +-----------+  +----------+    | |
|  |  | Dashboard|  | AI Chat  |  |MCP Command|  | Scanner  |    | |
|  |  |Account,  |  |NL -> MCP |  | Center    |  | Gainers, |    | |
|  |  |Positions |  |Tools/MT5 |  | Tool Grid |  | Bollinger|    | |
|  |  +----------+  +----------+  +-----------+  +----------+    | |
|  |  +----------+  +----------+                                  | |
|  |  |  Charts  |  | Backtest |                                  | |
|  |  |Candlestck|  |Strategies|                                  | |
|  |  +----------+  +----------+                                  | |
|  +--------------------------------------------------------------+ |
|                              |                                    |
|  +- Backend API (FastAPI, port 8765) --------------------------+ |
|  |                                                              | |
|  |  /api/health | /api/account | /api/positions | /api/trade   | |
|  |  /api/analysis | /api/trailing | /api/scanner/*             | |
|  |  /api/chat (MCP-powered command routing)                    | |
|  |  /api/mcp/servers | /api/mcp/call                           | |
|  |  /api/chart/{symbol} | /api/backtest                        | |
|  |                                                              | |
|  |  +- MCP Hub (mcp_hub.py) ---------------------------------+ | |
|  |  | Auto-connects to MCP servers on startup                 | | |
|  |  | Discovers all tools -> unified registry                  | | |
|  |  | Routes NL commands -> MCP tools or direct MT5          | | |
|  |  +--------------------------------------------------------+ | |
|  +--------------------------------------------------------------+ |
|                    |                 |                             |
|          +---------+                 +----------+                  |
|          v                                       v                |
|  +----------------+                  +------------------+         |
|  | metatrader-mcp  |                  |  tradingview-mcp |         |
|  |   (subprocess)  |                  |   (subprocess)   |         |
|  |                 |                  |                  |         |
|  | get_account_info|                  | coin_analysis    |         |
|  | get_all_positions|                 | top_gainers      |         |
|  | place_market_order|                | market_sentiment |         |
|  | get_symbol_price|                  | backtest_strategy|         |
|  | + 16 more tools |                  | + 26 more tools  |         |
|  +----------------+                  +------------------+         |
|          |                                                         |
|          v                                                         |
|  +--------------+                                                 |
|  |  MT5 Terminal|  <- Also connected directly by backend          |
|  |  (Exness)    |    for fallback commands (buy/sell/trailing)    |
|  +--------------+                                                 |
+------------------------------------------------------------------+
```

### Data Flow

1. **User types a command** in the AI Chat panel (e.g., "analyze BTC")
2. **Frontend sends POST** to `/api/chat` with `{ message: "analyze BTC" }`
3. **McpCommand.process()** routes the command:
   - Checks MCP_ROUTES for keyword matches
   - If MCP server is connected, calls MCP tool
   - If MCP fails, falls through to direct MT5 commands
4. **Frontend receives formatted response** and displays it in the chat

---

## 4. Phase 1: Core Shell + AI Chat + MT5

**Goal:** Create the Electron app shell with basic MT5 connection and AI chat.

### Backend Files Created

#### backend/main.py (395 lines) - FastAPI Server
- MT5 connection via mt5.initialize() on startup
- CORS middleware for Electron
- Core REST endpoints: health, account, positions, trade, trailing
- Analysis endpoint using tradingview_ta (multi-timeframe RSI, MACD,
