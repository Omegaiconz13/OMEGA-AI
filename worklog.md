---

## Task ID: ANALYSIS-4
**Agent:** Explore (Sub-agent)
**Task:** Thorough analysis of two bridge/orchestrator repos: `niiisho/TradingView-MT5-Bridge` and `logiccrafterdz/Argus`, cloned to `/home/z/my-project/research/`.

### Work Log

Read README, LICENSE, manifest, and all source files for both repos. For TradingView-MT5-Bridge: read `Trading_Bot.mq5` (301 lines, the MT5 EA), `content.js` (the Chrome MV3 extension DOM observer), `logger.js`/`logger.html` (popup UI), `manifest.json`, and confirmed the `Trading_Bridge.exe` (16 MB closed-source binary, source "available on request"). For Argus: read `ArgusPanoptesEA.mq5` (orchestrator), all 4 `Shared/*.mqh` headers, `backtest/bridge.py` (ZeroMQ bridge), `engine.py`, `risk_manager.py`, `allocator.py`, `agent_system.py`, `rl_agent.py`, `news_filter.py`, `sentiment.py`, `meta_labeling.py`, `config.py`/`config.yaml`, `requirements.txt`, `run_backtest.py`, `signal_types.py`, `strategies/base_strategy.py`, `strategies/trend_pullback.py`, one sample strategy EA (`OpeningRangeHybridEA.mq5`), `tests/test_engine.py`, `docs/analysis_report.md`, `docs/index.html`, `skills/backtest-learning-loop/SKILL.md`. Inspected git history of both repos and tallied source line counts (~14,405 LOC for Argus across 28 source files).

---

# Consolidated Analysis Report

## SECTION 1 — TradingView-MT5-Bridge (`niiisho/TradingView-MT5-Bridge`)

### 1.1 Purpose & one-line summary
A free, single-symbol, single-position TradingView → MT5 bridge that detects new rows in the **TradingView Strategy Tester "List of Trades"** panel via a Chrome extension and forwards them as JSON to a localhost HTTP server, which an MT5 EA polls every 750 ms and executes.

### 1.2 Tech stack
- **MQL5** — `Trading_Bot/Trading_Bot.mq5` (the EA, v5.1, 301 lines, includes `<Trade\Trade.mqh>`)
- **JavaScript (Chrome Extension Manifest V3)** — `Tradingview Trade Detector (Extension)/content.js` (MutationObserver DOM scraper, ~307 lines), `logger.js` (popup, 45 lines), `logger.html`, `manifest.json`
- **Python (closed-source binary)** — `Trading_Bridge.exe` (16 MB PyInstaller-style bundle; README states "Production Waitress server", ~45 MB RAM, source "available upon request for developers")
- **Compiled EA** — `Trading_Bot/Trading_Bot.ex5` (40 KB)
- No `requirements.txt`, no `pyproject.toml` — Python side is opaque.

### 1.3 Architecture

```
┌──────────────────────────────────┐
│ TradingView.com (browser, Chrome)│
│  Strategy Tester → List of Trades│
│  (HTML <tbody class="ka-row">)   │
└──────────────┬───────────────────┘
               │ DOM MutationObserver
               ▼
┌──────────────────────────────────┐
│ Chrome MV3 Extension             │
│  content.js                      │
│   extractSignal()  regex:        │
│    BUY|SELL SL=x TP=y LOT=z      │
│   trackedTrades Set dedup        │
│   refresh detection (skip dupes) │
└──────────────┬───────────────────┘
               │ POST http://localhost:8080/signal
               │ Body: {"signal":"BUY SL=50 TP=100 LOT=0.01","timestamp":...}
               ▼
┌──────────────────────────────────┐
│ TradingBridge.exe (Python,       │
│   Waitress, closed-source)       │
│  GET  /signal        → {signal,  │
│                          status} │
│  POST /signal/processed          │
│  GET  /health                    │
│  in-memory state: NEW → PROCESSED│
└──────────────┬───────────────────┘
               │ MT5 WebRequest (GET, poll every 750 ms)
               ▼
┌──────────────────────────────────┐
│ MT5 Terminal                     │
│  Trading_Bot.mq5 (v5.1 EA)       │
│   OnTick() polls /signal         │
│   ProcessAlert() parses SL/TP/   │
│     LOT via StringFind           │
│   CTrade.Buy / .Sell             │
│   ClosePositionsByType() flips   │
│   POST /signal/processed         │
└──────────────┬───────────────────┘
               │
               ▼
            Broker
```

End-to-end latency claim: <500 ms. No file I/O (v1 used `Alerts.txt`, dropped in v2).

### 1.4 TradingView side
- **Signal arrives via**: Chrome extension scraping the Strategy Tester "List of Trades" DOM table — *not* a webhook, *not* a Pine `alert()`, *not* email.
- `content.js::findTradesListContainer()` locates the table via 4 fallback selectors (`tr.ka-tr.ka-row` → `[data-name="list-of-trades"]` → `[class*="strategy-tester"] tbody` → generic `[class*="list-of-trades"]`).
- `content.js::handleMutations()` is a MutationObserver callback with refresh-detection (`detectListRefresh`): if >4 nodes removed AND >4 added simultaneously, it clears `trackedTrades` and suppresses firing for 750 ms.
- `content.js::extractSignal()` (regex):
  - Full match: `/\\b(BUY|SELL)\\s+SL=([\\d.]+)\\s+TP=([\\d.]+)\\s+LOT=([\\d.]+)\\b/i`
  - Side-only: `/\\b(BUY|SELL)\\b/i`
  - Fallback: contains "long" → BUY, "short" → SELL, else UNKNOWN (dropped)
- 1-second dedup guard (`lastSignalKey` + `lastSignalTime`) suppresses duplicate subtree mutations.
- Local Network Access permission must be enabled in Chrome site info for `tradingview.com`.
- Pine setup is **optional**: user embeds `"BUY SL=50 TP=100 LOT=0.01"` into the `strategy.entry(..., name=...)` call so the entry name shows up in the List of Trades row. Without it, the EA falls back to default `LotSize`/`StopLossPoints`/`TakeProfitPoints` inputs.

### 1.5 MetaTrader 5 side
- **Execution path**: custom MQL5 EA (`Trading_Bot.mq5`) using `WebRequest()` (MT5 built-in HTTP client) to **poll** the bridge every 750 ms (`CheckIntervalMs = 750`).
- **Not** the `MetaTrader5` Python package. **Not** a DLL. **Not** a socket EA. **Not** an EA exposing a REST API (the EA is the HTTP client, the Python bridge is the HTTP server).
- `GetSignalFromServer()` does `WebRequest("GET", ServerURL, ...)` → expects `{"signal":"BUY SL=50 TP=100 LOT=0.01","status":"NEW"}`.
- `MarkSignalProcessed()` does `WebRequest("POST", ProcessedURL, ...)` to acknowledge.
- `ParseJSONValue()` is a hand-rolled JSON string extractor (no MQL5 JSON library).
- MT5 Tools → Options → Expert Advisors → WebRequest must whitelist `http://127.0.0.1:8080`.

### 1.6 Order execution logic
`Trading_Bot.mq5::ProcessAlert(alert)`:
1. **Position guard**: `if(PositionsTotal() > 0) return;` — only one trade at a time, on any symbol.
2. Parse `SL=`, `TP=`, `LOT=` from the signal string via `StringFind`. Fall back to EA inputs if absent.
3. **Lot clamping**: `SymbolInfoDouble(Symbol(), SYMBOL_VOLUME_MIN/MAX)` enforced.
4. **Direction**: `StringFind(alert, "BUY") >= 0` → `OpenBuyOrder()`, similarly for SELL.
5. `OpenBuyOrder()`:
   - Calls `ClosePositionsByType(symbol, POSITION_TYPE_SELL)` — flips opposite side first.
   - Computes `tp = ask + tp_pips * point`, `sl = ask - sl_pips * point` (PIP-based, not price-level).
   - `trade.Buy(lot, symbol, ask, sl, tp, "BUY")`.
6. `ClosePositionsByType()` filters by magic number `MagicNumber` (= 12345) so it doesn't touch other EAs' positions.

**No risk checks. No position sizing beyond static lot. No symbol mapping. No reverse-trade option. No multi-symbol/multi-account support** (one instance per symbol recommended per FAQ).

**Signal rejection safety net**: on `OnInit()` the EA calls `ClearOldSignalsOnStartup()` which marks any pending NEW signal as PROCESSED so a terminal restart doesn't fire stale trades. The server also rejects pending signals while one is in-flight.

### 1.7 Configuration
- **EA inputs** (`Trading_Bot.mq5`):
  - `LotSize = 0.01`
  - `TakeProfitPoints = 100`
  - `StopLossPoints = 50`
  - `MagicNumber = 12345`
  - `ServerURL = "http://127.0.0.1:8080/signal"`
  - `ProcessedURL = "http://127.0.0.1:8080/signal/processed"`
- **Chrome extension** (`manifest.json`): hardcoded `http://localhost:8080/*` and `http://127.0.0.1:8080/*` host_permissions.
- **Bridge exe**: port 8080, firewall allow on first run.
- **No `.env` file, no config file, no env vars.** All knobs are MT5 EA inputs or extension source edits.

### 1.8 Auth / security
- **No webhook signing.** No HMAC, no shared secret, no bearer token.
- **No API keys.**
- **No IP allowlist** beyond `127.0.0.1`/`localhost` (implicit via the URL).
- Chrome requires "Local Network Access" site permission for `tradingview.com` (manifest v3 mixed-content rule).
- Any local process can POST a fake signal to `:8080/signal`. README explicitly markets this as a feature ("100% Local — No cloud — No API Keys").
- README's "Security" section: 100% local, no cloud, no third-party services, credentials stay on machine.

### 1.9 Code quality
- **Tests**: none.
- **Docs**: README.md (349 lines, thorough — install video, Pine example, troubleshooting, FAQ).
- **Examples**: only the Pine snippet in README.
- **License**: MIT, © 2025 Nishant Prakash Garg.
- **Maintenance**: GitHub `Status: Active` badge. Single commit visible (`a8a9812 "Fix Bugs and Issues"`, 2026-05-27). Repo is at v2.0.0; EA at v5.1.
- **Transparency issue**: the central `Trading_Bridge.exe` is closed-source (source "available upon request" — semi-open model). All the AI/LLM-relevant server-side logic (signal queue, dedup, health endpoint) is hidden behind a 16 MB binary.

### 1.10 Notable files
1. `README.md` (349 lines) — full setup, Pine script integration example, signal format spec, troubleshooting, security overview.
2. `Trading_Bot/Trading_Bot.mq5` (301 lines, v5.1) — the MT5 EA: `OnTick()` polling loop, `ProcessAlert()` parser, `OpenBuyOrder`/`OpenSellOrder`, `ClearOldSignalsOnStartup`, hand-rolled `ParseJSONValue`. **This is the only bridge-side file you can actually read.**
3. `Trading_Bot/Trading_Bot.ex5` — pre-compiled EA so users don't need MetaEditor.
4. `Trading_Bridge.exe` (16 MB) — closed-source Python Waitress server. Endpoints: `GET /signal`, `POST /signal`, `POST /signal/processed`, `GET /health`.
5. `Tradingview Trade Detector (Extension)/manifest.json` — MV3 manifest, host_permissions to `tradingview.com` + `localhost:8080`.
6. `Tradingview Trade Detector (Extension)/content.js` (307 lines) — `findTradesListContainer()`, `handleMutations()`, `extractSignal()`, `sendToServer()`, refresh detection, dedup guard, popup message broadcast.
7. `Tradingview Trade Detector (Extension)/logger.js` (45 lines) — popup: loads persisted logs from `chrome.storage.local`, polls `/health` every 5 s.
8. `Tradingview Trade Detector (Extension)/logger.html` (79 lines) — minimal dark-themed popup UI.
9. `LICENSE` — MIT.

### 1.11 Reusability as MCP foundation
**Verdict: weak foundation alone, but a useful *signal-ingestion* component in a larger MCP system.**

What's reusable:
- The Chrome extension (`content.js`) is a clean, well-engineered TradingView DOM-scraper with refresh/dedup handling — directly usable as a signal source that POSTs to an MCP server's `/signal` endpoint.
- `Trading_Bot.mq5` is a readable reference for the `WebRequest`-polling pattern (useful as a fallback transport when ZMQ isn't available).
- The signal format `"BUY SL=50 TP=100 LOT=0.01"` is simple and human-auditable.

What's missing for MCP:
1. **The bridge is closed-source.** You cannot extend `Trading_Bridge.exe` to expose MCP tools — you'd have to re-implement it.
2. **No MCP tool surface.** No `open_trade`, `close_position`, `get_positions`, `modify_sl_tp` — the EA can only consume one signal at a time.
3. **No risk management** (no Kelly, no correlation, no HWM circuit breaker, no news filter).
4. **Single-symbol, single-position** constraint baked into `PositionsTotal() > 0`.
5. **No symbol mapping** (Pine symbol → broker symbol, e.g. `XAUUSD` → `GOLD`).
6. **No reverse-trade option** (some users want their signals flipped).
7. **No multi-account support** — one MT5 terminal only.

What you'd need to add to make it MCP-ready:
- Re-implement the bridge in Python (Flask/FastAPI) exposing MCP tools (`submit_signal`, `get_state`, `flush_queue`).
- Replace the EA's polling with a ZMQ subscriber (or keep HTTP polling but extend the JSON schema to carry `symbol`, `magic`, `account_id`).
- Add an LLM-facing tool layer that lets the model inspect positions, modify SL/TP, close trades — none of which the current EA supports.

---

## SECTION 2 — Argus (`logiccrafterdz/Argus`)

### 2.1 Purpose & one-line summary
A 20-strategy, multi-symbol, institutional-grade algorithmic trading portfolio for MT5 with a central orchestrator EA (ArgusPanoptes) that broadcasts regime/session/halt state via MT5 Global Variables, paired with a Python backtest framework (~14,400 LOC) for offline strategy validation, walk-forward analysis, and an iterative learning-loop skill system.

### 2.2 Tech stack
- **MQL5** — 20 strategy EAs (`*_EA.mq5` files in 20 subdirectories, 218–360 lines each) + 1 orchestrator (`ArgusPanoptesEA.mq5`, 321 lines) + 4 shared headers (`Shared/*.mqh`, 881 lines total). All compiled in MetaEditor.
- **Python 3** — backtest framework in `backtest/` (~6,000 LOC across ~30 modules).
- **Key Python deps** (`requirements.txt`): `pandas>=2.0`, `numpy>=1.24`, `scikit-learn>=1.3`, `hmmlearn>=0.3` (Hidden Markov Model regime detection), `pyzmq>=25.0` (the live bridge, currently unused in backtest loop).
- **Dashboards**: `docs/index.html` (Chart.js-driven portfolio dashboard), `docs/style.css`, `docs/data/*.json` (50+ backtest result snapshots), `docs/analysis_report.md` (Arabic-language post-mortem of 11 disabled strategies).
- **Skills system**: a `skills/` directory with 6 strategy playbooks + a `backtest-learning-loop` SKILL.md + `scripts/argus_learn.py` (hypothesis generation + evidence memory).
- No Docker, no `.env` template, no `pyproject.toml` — flat Python scripts run from `backtest/` directory.

### 2.3 Architecture

```
                       LIVE TRADING (MT5 Terminal)
┌────────────────────────────────────────────────────────────┐
│  Tier 1: Orchestrator (ArgusPanoptesEA.mq5, 1 chart)      │
│  - OnTimer() @ 1s: tracks HWM, computes DD, sets halt     │
│  - Broadcasts via MT5 Global Variables:                   │
│      Argus_Halt, Argus_Regime, Argus_Session,             │
│      Argus_PropMode, Argus_InitDailyBal/WeeklyBal/MonthBal│
│  - EmergencyCloseAll() on circuit breaker                 │
│  - Friday close (Prop Firm compliance)                    │
│  - On-chart dashboard (8 OBJ_LABELs)                      │
└──────┬─────────────────────────────────────────────────────┘
       │ Global Variables (read by all strategy EAs)
       ▼
┌────────────────────────────────────────────────────────────┐
│  Tier 2: Shared Core (ArgusCore.mqh, static class)        │
│  CArgusCore::                                              │
│   CalculateLotSize / ValidateStopsLevel /                  │
│   CalculateDynamicTP / HasOpenPosition /                   │
│   GetNetDirectionalExposure / IsExposureSafe /             │
│   GetCorrelation (Pearson, 30-day D1) /                    │
│   IsCorrelationSafe / IsHalted /                           │
│   CheckNewsForCurrency / IsHighImpactNews                  │
│     (uses CalendarValueHistory — MT5 Economic Calendar)    │
│   ExecuteTradeWithRetry (3x exp backoff, requote-safe)     │
│   ManageBreakEven / ManagePartialClose /                   │
│   ProcessTradeTransaction / LogTradeData (CSV+Telegram)    │
│  + ArgusManifest.mqh  (StrategyManifest struct + bitmasks) │
│  + ArgusStructure.mqh (swings, EQH/EQL, MSB, HTF bias)     │
│  + MarketRegimeEngine.mqh (ADX 25 / ATR ratio → 5 regimes) │
└──────┬─────────────────────────────────────────────────────┘
       │ Each EA #includes Shared/*.mqh
       ▼
┌────────────────────────────────────────────────────────────┐
│  Tier 3: 20 Strategy EAs                                   │
│  Each EA: OnInit → OnTick:                                 │
│    1. if(CArgusCore::IsHalted()) return;                  │
│    2. read GlobalVariables Regime/Session                  │
│    3. GetManifest() → check regime_mask & session_mask     │
│    4. strategy-specific signal logic (iMA/iADX/iATR/iRSI)  │
│    5. CArgusCore::ExecuteTradeWithRetry(...)               │
│  Each EA has its own MagicNumber (e.g. ORB_Hybrid=100011)  │
│  Each EA journals to MQL5/Files/ArgusJournal_YYYY-MM-DD.csv│
└────────────────────────────────────────────────────────────┘

                      BACKTEST / RESEARCH (Python)
┌────────────────────────────────────────────────────────────┐
│  run_backtest.py → load_data() (CSV/Parquet)              │
│   → 11 strategies in parallel (ThreadPoolExecutor, 8 w)    │
│   → _compute_strategy_signals() (cached by source hash)    │
│   → signal_schedule: {timestamp: [signal,...]}             │
│   → BacktestEngine.update() per bar (H1/H4/M15 master t/l) │
│       ↳ RiskManager.check_exposure / check_correlation     │
│       ↳ type-based BE/PC/Trailing (mean_rev / trend /      │
│         stop_hunt)                                         │
│       ↳ Kelly multiplier per strategy                      │
│   → InstitutionalAllocator.filter() (WEIGHT_TABLES per     │
│      MarketContext, Darwinian 63-day PF multiplier,        │
│      DD-based throttle 1.0→0.5→0.25→0.1→0.0)              │
│   → engine.execute_trade()                                 │
│   → analytics.calculate_metrics() → docs/data/results.json │
│                                                             │
│  Optional (config flags, mostly off):                      │
│   - AgentSystem (5 agents: Macro/Tech/Sentiment/Risk/Exec) │
│   - AdaptiveTPSLAgent (contextual bandit, 4 arms)          │
│   - MetaLabelingFilter (LogisticRegression, López de Prado)│
│   - FearGreedIndex (VIX proxy from OHLC)                   │
│   - HMMRegimeDetector (Gaussian HMM, 4 regimes)            │
│                                                             │
│  ZMQ Bridge (designed for live, currently dormant):        │
│   BridgeServer  PULL tcp://*:5559  ← MT5 ticks             │
│                 PUB  tcp://*:5560  → MT5 signals/regimes   │
└────────────────────────────────────────────────────────────┘
```

### 2.4 TradingView side
**None.** Argus is a fully self-contained MT5 system. All 20 strategies generate signals from MT5 chart data (iADX/iATR/iMA/iRSI/CopyBuffer on the EA's own symbol). There is no webhook receiver, no Pine alert parser, no external signal ingestion path.

The closest thing to "external signal source" is the dormant `backtest/bridge.py` ZeroMQ server, which defines a JSON protocol for receiving ticks and sending signals — but no MQL5 EA in the repo actually subscribes to it (the bridge is a research stub).

### 2.5 MetaTrader 5 side
- **Live trading**: pure MQL5 EA execution via `<Trade\Trade.mqh>` (`CTrade` class). Each strategy EA calls `trade.Buy()`/`trade.Sell()` directly through `CArgusCore::ExecuteTradeWithRetry()` (3 retries with exponential backoff: 500 → 1000 → 2000 ms, only retries on `TRADE_RETCODE_REQUOTE / PRICE_OFF / PRICE_CHANGED / CONNECTION`).
- **Not** the `MetaTrader5` Python package in live trading.
- **Not** a custom socket EA (no ZMQ subscriber EA exists).
- **Not** a DLL.
- **Not** a REST API exposed by an EA.
- The Python backtest is a **simulator** (`backtest/engine.py::BacktestEngine`) that emulates MT5 semantics (contract sizes, tick sizes, spreads, swaps, commissions, slippage) — it never talks to a real MT5 terminal.
- News filter uses MT5's built-in `CalendarValueHistory()` / `CalendarEventById()` API (live EA) and a simplified NFP/FOMC calendar (backtest `news_filter.py`).

### 2.6 Order execution logic
Live EA path (`<Strategy>EA.mq5::ExecuteTrade`, example from `OpeningRangeHybridEA.mq5`):
1. **Halt check**: `if(CArgusCore::IsHalted()) return;` (reads `Argus_Halt` global).
2. **Regime/session gate**: read `Argus_Regime` and `Argus_Session` globals, check against the EA's `StrategyManifest.regime_mask` / `session_mask` via `CManifestUtils::IsRegimeMatch` / `IsSessionMatch`.
3. **Spread filter**: `SymbolInfoInteger(_Symbol, SYMBOL_SPREAD) > MaxSpread` → skip.
4. **Existing position guard**: `CArgusCore::HasOpenPosition(_Symbol, MagicNumber)`.
5. **Daily trade cap**: `trades_today >= MaxTradesPerDay`.
6. **Correlation matrix** (live): `CArgusCore::IsCorrelationSafe(proposed_symbol, 0.8)` — computes 30-day D1 Pearson correlation against every open position; rejects if `|corr| > 0.8`.
7. **Net exposure cap**: `CArgusCore::IsExposureSafe(symbol, order_type, max_directional_exposure=2)`.
8. **News filter** (Prop Firm mode only): `CArgusCore::IsHighImpactNews(symbol, 30, 30)` — checks MT5 Economic Calendar for HIGH-impact events on base/quote currency within ±30 min.
9. **Position sizing** (`CArgusCore::CalculateLotSize`): `lot = (balance * risk_pct/100) / (risk_dist_points / tick_size * tick_value)`, floored to `SYMBOL_VOLUME_STEP`, clamped to `[SYMBOL_VOLUME_MIN, SYMBOL_VOLUME_MAX]`, normalized to volume precision.
10. **Stops validation** (`ValidateStopsLevel`): adjusts SL/TP if too close to price per broker's `SYMBOL_TRADE_STOPS_LEVEL` + `SYMBOL_TRADE_FREEZE_LEVEL`.
11. **Submit**: `trade.Buy/Sell(lot, symbol, price, sl, tp, comment)`.
12. **Journal**: `CArgusCore::LogTradeData()` writes `MQL5/Files/ArgusJournal_YYYY-MM-DD.csv` and optionally fires a Telegram alert (`SendTelegramAlert`, reads `Argus_TelegramConfig.txt`).

Backtest engine (`engine.py::execute_trade`) additionally:
- Applies **half-Kelly multiplier** (0.25–2.5×) per strategy based on rolling 50-trade window.
- Computes SL/TP per `StrategyType` (`trend_momentum`: 2 ATR SL / 14 ATR TP; `mean_reversion`: 1 ATR / 2 ATR; `stop_hunt`: 0.5 ATR / 2 ATR).
- Per-type trade management post-entry:
  - `mean_reversion`: BE at 1.0R, partial close 50% at 1.5R.
  - `stop_hunt`: BE at 0.5R, partial close 50% at 2.0R.
  - `trend_momentum`: BE at 1.5R, ATR trailing (3×ATR from highest/lowest price).
- Portfolio-level BE: at +2% daily, all SLs moved to entry.

**Symbol mapping**: none explicit; each EA runs on its chart's `_Symbol`.
**Reverse-trade**: not provided.
**Multi-symbol**: yes (one EA per chart, coordinated via Global Variables).
**Multi-account**: no (single MT5 terminal).
**Risk checks**: comprehensive (HWM circuit breaker, correlation, exposure, news, weekend close, prop-firm mode).

### 2.7 Configuration
- `backtest/config.yaml` (73 lines) + `backtest/config.py` (mirror with `DEFAULT_CONFIG`, `load_config`, `save_config`, `create_default_config`):
  - `backtest.initial_balance`, `start_date`, `end_date`
  - `risk`: `risk_percent_per_trade: 1.0`, `max_daily_dd: 3.0`, `max_weekly_dd: 8.0`, `max_monthly_dd: 15.0`, `max_exposure_per_symbol: 4`, `correlation_threshold: 0.8`, `prop_firm_mode`, `news_filter_enabled`
  - `execution`: `slippage_min/max`, `commission_map` (per-symbol), `default_commission: 7.0`
  - `spread`: per-symbol map (EURUSD 0.00012, XAUUSD 0.35, US30 3.0, etc.)
  - `contract_size`: per-symbol (XAUUSD 100, US30 1.0, EURJPY 100000, etc.)
  - `regime.method: adx` (or `hmm`)
  - Toggles: `sentiment.enabled`, `meta_labeling.enabled`, `rl_agent.enabled`, `news_filter.enabled`, `kelly.enabled`, `agent_system.enabled`
  - `strategies.*`: per-strategy params (e.g. `TrendPullback.fast_ema_period: 50`)
- **Orchestrator EA inputs**: `MaxDailyDrawdown`, `MaxWeeklyDrawdown`, `MaxMonthlyDrawdown`, `CloseAllOnHalt`, session hours (Asian/London/NY), `HaltVariableName`, `PropFirmCompliance`, `FridayCloseHour`.
- **Strategy EA inputs** (example ORB_Hybrid): `OR_Start`, `OR_DurationMins`, `MonitoringMins`, `UseBiasFilter`, `ExpansionMult`, `AllowFailureTrade`, `RiskPercent`, `TP_Ratio`, `MaxTradesPerDay`, `MaxSpread`, `MagicNumber`.
- **Telegram** (optional): `MQL5/Files/Argus_TelegramConfig.txt` with `token\nchat_id`.
- **No `.env` file, no env vars.**

### 2.8 Auth / security
- **No webhook** → no webhook signing needed.
- **No API keys** (except optional Telegram bot token in MT5 file).
- **No IP allowlist** — local MT5 terminal only.
- **No transport security on ZMQ bridge** (tcp://*:5559/5560 binds to all interfaces — would need tightening if exposed).
- README legal disclaimer: "educational and informational purposes only", "no warranty", "use at your own risk".

### 2.9 Code quality
- **Tests**: `tests/` has 4 unittest files — `test_engine.py` (verifies contract sizes for forex/gold/indices, execute_buy/sell, position_value), `test_indicators.py`, `test_market_structure.py`, `test_advanced_analytics.py`. Coverage is partial (engine + indicators + analytics, no strategy-level tests, no MQL5 tests).
- **Docs**: 
  - `README.md` (136 lines) with Mermaid architecture diagram, strategy manifest, install steps.
  - `docs/index.html` — extensive Chart.js dashboard with story-tracker nav (Thesis → Evidence → Validation → Strategies → Analysis → Network).
  - `docs/analysis_report.md` — 344-line Arabic post-mortem of 11 disabled strategies, including PF/win-rate/return tables and "what was tested" notes (e.g. SR_Breakout_Retest BE toggle crashed PF from 0.97 to 0.38).
  - `docs/data/` — 50+ JSON snapshots (`single_*.json`, `results_*.json`, `oos_*.json`, `run_manifest.json`).
- **Skills system** (notable): 6 strategy-specific `SKILL.md` playbooks + `backtest-learning-loop/SKILL.md` defining a 5-phase loop (Run → Score → Hypothesis → Experiment → Encode). `skills/scripts/argus_learn.py` generates hypotheses; `skills/references/evidence_memory.json` is a structured run database; `skills/references/results-history.md` is a human-readable log. Promotion gates: PF > 1.05, DD not up, ≥50 trades, OOS stable.
- **License**: MIT, © 2026 LogicCrafterDz.
- **Maintenance**: 1 commit visible (`8a13a23 "Phase 4: Darwinian Rolling Weights, regime mask fixes, proportional allocation improvements"`, 2026-06-17). Single author. Repo describes itself as v2.0.
- **Code smells**: 
  - Live trading and backtest share concepts but **not code** (MQL5 vs Python) — risk logic is duplicated by hand, so the simulator can drift from production.
  - `bridge.py` and `agent_system.py` are clearly future-facing stubs (default-disabled, no MT5 client EA).
  - `engine.py` has some unused config branches (`tick_value_map`, `pip_size_map`, `usd_multiplier_map` are empty dicts populated nowhere).
  - `risk_manager.py::check_exposure` uses a hard-coded `max_exposure=4` default, ignoring config's `max_exposure_per_symbol` in some paths.

### 2.10 Notable files
1. `README.md` — Mermaid architecture diagram, 20-strategy manifest, install instructions, institutional risk overview.
2. `Argus_Orchestrator/ArgusPanoptesEA.mq5` (321 lines) — Tier-1 orchestrator: `OnTimer()` HWM/DD tracking, `EmergencyCloseAll()`, Friday close, regime/session broadcast, 8-object on-chart dashboard.
3. `Shared/ArgusCore.mqh` (462 lines) — **the heart of the system**. Static class with `CalculateLotSize`, `ValidateStopsLevel`, `CalculateDynamicTP`, `HasOpenPosition`, `GetNetDirectionalExposure`, `IsExposureSafe`, `GetCorrelation` (30-day D1 Pearson), `IsCorrelationSafe`, `IsHalted`, `CheckNewsForCurrency`/`IsHighImpactNews` (MT5 Economic Calendar), `ExecuteTradeWithRetry` (3× exponential backoff), `ManageBreakEven`, `ManagePartialClose`, `ProcessTradeTransaction`, `LogTradeData` (CSV journal + optional Telegram).
4. `Shared/ArgusManifest.mqh` (61 lines) — `StrategyManifest` struct (`name, category, magic_number, regime_mask, session_mask, requires_trend, hates_high_volatility, target_style`) + bitmask constants (`REGIME_TREND=1`, `REGIME_RANGE=2`, `REGIME_EXPANSION=4`, `REGIME_COMPRESSION=8`, `REGIME_REVERSAL=16`, `SESSION_ASIAN=1`, `SESSION_LONDON=2`, `SESSION_NY=4`).
5. `Shared/MarketRegimeEngine.mqh` (96 lines) — `CMarketRegimeEngine::GetCurrentRegime()` classifies via ADX (>25 = TREND, >45 = REVERSAL) and ATR ratio vs 20-SMA (>1.3 = EXPANSION, <0.7 = COMPRESSION).
6. `Shared/ArgusStructure.mqh` (262 lines) — swing detection (`IsSwingHigh/Low`), liquidity pools (`GetLiquidityHigh/Low` — EQH/EQL detection), MSB (`IsBullishMSB`/`IsBearishMSB`), HTF bias, session range.
7. `backtest/engine.py` (511 lines) — `BacktestEngine` class: equity curve (parallel arrays for speed), `calculate_lot_size` (risk-distance based with USD multiplier), `get_kelly_multiplier` (half-Kelly, 0.25–2.5×, 50-trade window), `compute_sl_tp` per strategy type, `execute_trade`, `close_position`/`close_position_partial`, `update()` with per-type BE/PC/trailing logic.
8. `backtest/risk_manager.py` (139 lines) — HWM circuit breaker (daily/weekly/monthly), `check_exposure` (net directional), `check_correlation` (matrix-based), `is_news_blocked` (4 US news windows), `is_weekend_closure`, `should_close_weekend_positions`.
9. `backtest/allocator.py` (381 lines) — `InstitutionalAllocator` with `WEIGHT_TABLES` per `MarketContext` (ACCUMULATION/DISTRIBUTION/STOP_HUNT/PURE_TREND/PURE_RANGE/AMBIGUOUS), `_darwin_multiplier` (63-day trailing PF → 0.1/0.5/1.0/1.5×), `throttle_multiplier` (rolling 126-day DD → 1.0/0.5/0.25/0.1/0.0 with recovery bump), correlation discount.
10. `backtest/bridge.py` (158 lines) — `BridgeServer` (ZMQ PULL 5559 / PUB 5560) and `BridgeClient` (simulated for backtest). JSON protocol: `tick`, `signal`, `regime`, `order_result`. **Designed for live AI inference but currently not wired to any EA.**
11. `backtest/agent_system.py` (289 lines) — 5-agent pipeline (`MacroAgent` → `TechAgent` → `SentimentAgent` → `RiskAgent` → `ExecutorAgent`), `SignalVote` dataclass, `TradeOrder` dataclass, `AgentSystem.process()`. Default-disabled in config.
12. `backtest/config.yaml` (73 lines) — all configurable knobs (risk, execution, spread, contract_size, regime method, toggleable filters, per-strategy params).
13. `ORB_Hybrid/OpeningRangeHybridEA.mq5` (313 lines) — representative strategy EA showing the canonical structure: `OnInit` → `OnTick` → regime/session gate → `ManageStrategy` state machine → `CheckForSignals` (breakout + failure logic) → `ExecuteTrade` → `OnTradeTransaction` (journals via `CArgusCore::LogTradeData`).
14. `skills/backtest-learning-loop/SKILL.md` — defines the 5-phase learning loop with promotion gates (PF > 1.05, DD not up, ≥50 trades, OOS stable).

### 2.11 Reusability as MCP foundation
**Verdict: strong candidate. Argus is the natural foundation for an MCP-driven trading system. The pieces are mostly there — they just need to be wired together and exposed as tools.**

What's directly reusable:
- **`Shared/ArgusCore.mqh`** is a complete, well-organized risk library (sizing, correlation, exposure, news, retry, BE/PC, journaling). This is exactly the kind of "trusted execution kernel" an MCP system needs.
- **`Shared/ArgusManifest.mqh`** + the per-EA `GetManifest()` pattern gives a clean declarative strategy registry — easily ported to an MCP `list_strategies` tool.
- **`backtest/bridge.py`** defines a clean JSON-over-ZMQ protocol (`tick`, `signal`, `regime`, `order_result`) that's already designed for a Python↔MT5 split. This is the natural MCP transport.
- **`backtest/agent_system.py`** is a 5-agent pipeline (Macro/Tech/Sentiment/Risk/Executor) with `SignalVote` + `TradeOrder` dataclasses — directly mappable to MCP sub-agents or tool compositions.
- **`backtest/allocator.py::InstitutionalAllocator`** with `WEIGHT_TABLES`, Darwinian multiplier, and DD-throttle is a sophisticated "approval gate" that could be exposed as an MCP `approve_signal` tool.
- **`skills/` system** (evidence_memory.json, hypothesis generation, promotion gates) is a ready-made "experimental loop" pattern that an MCP orchestrator could drive.
- **MT5 Economic Calendar integration** (`CalendarValueHistory` in `IsHighImpactNews`) is a unique live-data feature that would be valuable as an MCP resource.

What's missing for full MCP exposure:
1. **No ZMQ subscriber EA exists.** `bridge.py` server is dormant — no MQL5 EA in the repo binds to the PUB socket. You'd need to write a small "BridgeEA.mq5" that pushes ticks via ZMQ PUSH and listens for signals via ZMQ SUB. (The TradingView-MT5-Bridge repo's `Trading_Bot.mq5` WebRequest pattern is a useful reference for the MQL5 side, but ZMQ requires a different MQL5 binding library.)
2. **No MCP server scaffold.** No `pyproject.toml`, no `mcp.server.fastmcp` usage. You'd build a new `mcp_server.py` exposing tools like:
   - `submit_signal(symbol, direction, strategy, sl, tp, lots, reason)` → routes through `InstitutionalAllocator.filter()` then to the ZMQ bridge.
   - `list_open_positions()`, `close_position(ticket)`, `modify_sl_tp(ticket, sl, tp)`.
   - `get_portfolio_state()` → reads MT5 Global Variables (Argus_Halt/Regime/Session/equity).
   - `get_correlation_matrix()`, `is_high_impact_news(symbol, minutes)`.
   - `run_backtest(strategies, start, end)` → wraps `run_backtest.py`.
   - `get_strategy_manifest(strategy_name)` → returns the `StrategyManifest` struct.
   - `set_risk_params(max_daily_dd, max_weekly_dd, ...)`.
3. **No streaming market-data tool.** The EAs assume their own chart feed; an MCP `subscribe_ticks(symbol)` tool would need the BridgeEA to fan-out ticks.
4. **No multi-account abstraction.** Single MT5 terminal assumed. An MCP `list_accounts()` / `switch_account()` layer would need a different transport (e.g. one BridgeEA per terminal, registered with the MCP server).
5. **No external signal ingestion.** Combining Argus with the TradingView-MT5-Bridge Chrome extension would give the MCP server an external signal source (TradingView alerts → MCP signal queue → Argus allocator → MT5 execution). Today Argus has no TradingView integration.
6. **No LLM-friendly trade journal.** `LogTradeData` writes CSV; an MCP `search_journal(filter)` tool would need an indexable store (SQLite/Parquet).
7. **Backtest/sim drift risk.** The Python `BacktestEngine` and the MQL5 `CArgusCore` reimplement the same risk math independently. An MCP system that uses the backtest for "what-if" queries must be aware that production behavior may diverge (e.g. broker stops_level adjustments happen in MQL5 but not in the simulator).

**Recommended integration path for an MCP system:**
1. Use Argus's `Shared/*.mqh` and `ArgusPanoptesEA.mq5` as the MT5 side unchanged.
2. Write a new `BridgeEA.mq5` (per symbol or per terminal) that ZMQ-PUSHes ticks + order events and ZMQ-SUBscribes to signal commands.
3. Build a Python MCP server wrapping `bridge.py`'s `BridgeServer`, exposing tools that call into a shared `risk_kernel.py` (a Python port of `ArgusCore.mqh` so live and backtest share code).
4. Plug the TradingView-MT5-Bridge Chrome extension's `sendToServer()` POST into the MCP server as one of several signal sources.
5. Expose `InstitutionalAllocator` as an `approve_signal` tool the LLM must call before `submit_signal` — turning the allocator into an MCP-enforced policy gate.

---

### Stage Summary

Both repos were analyzed end-to-end (README, all source, config, tests, docs, git history, line counts). TradingView-MT5-Bridge is a small (4-file), single-purpose, semi-closed bridge that solves the narrow problem of getting TradingView Strategy Tester trades into MT5 without a Premium account — useful as a signal-source component but not as an MCP foundation. Argus is a 14,400-LOC institutional framework with a 3-tier architecture (Orchestrator → Core → 20 Strategies), a Python backtest simulator, a dormant ZMQ bridge, a 5-agent pipeline, and a self-described learning-loop skill system — far stronger MCP foundation, missing only the live ZMQ EA client, the MCP server scaffold, and an external signal ingestion path (which TradingView-MT5-Bridge could provide). Detailed file/function/line references and a recommended integration path are in the report above. Worklog entry appended.
