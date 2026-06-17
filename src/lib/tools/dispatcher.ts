/**
 * AI tool definitions — these are the functions the LLM can call from chat.
 *
 * Phase 1 tools (8):
 *   mt5_get_account     — get account info (balance, equity, P&L)
 *   mt5_get_ticks       — get current bid/ask for one or more symbols
 *   mt5_get_candles     — get OHLCV history for a symbol/timeframe
 *   mt5_get_positions   — list open positions
 *   mt5_propose_trade   — AI proposes a trade plan (does NOT execute)
 *   mt5_place_trade     — execute a trade (passes through risk engine)
 *   mt5_close_position  — close a single position
 *   mt5_close_all       — close everything (kill switch)
 *
 * Each tool: { spec, handler }. The spec is the OpenAI-style JSON Schema
 * that goes to the LLM. The handler is the server-side function.
 */
import 'server-only'
import type { LLMTool } from '@/lib/llm/provider'
import * as mt5 from '@/lib/mt5/client'
import {
  getRiskConfig,
  evaluateTrade,
  logAudit,
  activateKillSwitch,
} from '@/lib/risk/engine'
import { db } from '@/lib/db'

export type ToolCallContext = {
  conversationId: string
  userId?: string
}

export type ToolResult = {
  ok: boolean
  data?: unknown
  error?: string
}

// ────────────────────────────────────────────────────────────────────────────
// Tool specs
// ────────────────────────────────────────────────────────────────────────────
export const TOOL_SPECS: LLMTool[] = [
  {
    type: 'function',
    function: {
      name: 'mt5_get_account',
      description:
        'Get the connected MT5 account info: balance, equity, margin, P&L, leverage, account type (demo/live).',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_get_ticks',
      description:
        'Get current bid/ask/spread for one or more symbols. Use this to check live prices before proposing trades.',
      parameters: {
        type: 'object',
        properties: {
          symbols: {
            type: 'array',
            items: { type: 'string' },
            description: 'e.g. ["EURUSD","XAUUSD","BTCUSD"]',
          },
        },
        required: ['symbols'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_get_candles',
      description:
        'Get OHLCV candle history for a symbol and timeframe. Useful for trend/SR/SMC analysis.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string', description: 'e.g. "EURUSD"' },
          timeframe: {
            type: 'string',
            enum: ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'],
            description: 'Timeframe code',
          },
          count: {
            type: 'integer',
            minimum: 10,
            maximum: 1000,
            description: 'Number of candles to fetch (default 100)',
          },
        },
        required: ['symbol', 'timeframe'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_get_positions',
      description: 'List all open positions on the MT5 account.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_propose_trade',
      description:
        'Propose a trade plan WITHOUT executing it. Always use this first to surface a plan to the user. Returns a structured plan including risk checks. The user (or auto-mode logic) decides whether to actually execute.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          direction: { type: 'string', enum: ['buy', 'sell'] },
          entry: { type: 'number', description: 'Proposed entry price' },
          sl: { type: 'number', description: 'Stop-loss price (REQUIRED on live)' },
          tp: { type: 'number', description: 'Take-profit price' },
          rationale: { type: 'string', description: '1-2 sentence reason for this trade' },
          strategy: {
            type: 'string',
            description: 'Optional strategy name (e.g. "smc_ob_retest", "trend_follow")',
          },
        },
        required: ['symbol', 'direction', 'entry', 'sl', 'tp', 'rationale'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_place_trade',
      description:
        'Execute a trade on MT5. Passes through the risk engine — if any check fails, the trade is vetoed. Use mt5_propose_trade first, then call this only after user confirmation (or in auto mode after the risk engine approves).',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          direction: { type: 'string', enum: ['buy', 'sell'] },
          volume: { type: 'number', description: 'Lot size' },
          sl: { type: 'number' },
          tp: { type: 'number' },
          comment: { type: 'string' },
          magic: { type: 'integer' },
        },
        required: ['symbol', 'direction', 'volume'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_close_position',
      description: 'Close a single open position by ticket number.',
      parameters: {
        type: 'object',
        properties: { ticket: { type: 'integer' } },
        required: ['ticket'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'mt5_close_all',
      description:
        'Close every open position immediately. Use only as a kill switch / panic button.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  // ─── Phase 2: SMC, MTF, correlation, news ───
  {
    type: 'function',
    function: {
      name: 'analyze_smc',
      description:
        'Run Smart Money Concepts analysis on a symbol/timeframe. Returns: recent swings (highs/lows), BOS/CHoCH events, active Fair Value Gaps, Order Blocks (with volume strength + mitigation status), Liquidity zones (equal highs/lows), and current retracement depth. Use this to identify institutional footprints before proposing trades.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string', description: 'e.g. "EURUSD"' },
          timeframe: {
            type: 'string',
            enum: ['M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1'],
            description: 'Timeframe to analyze (H4 is a good default for intraday/swing)',
          },
          count: {
            type: 'integer',
            minimum: 50,
            maximum: 1000,
            description: 'Number of candles to analyze (default 200)',
          },
        },
        required: ['symbol', 'timeframe'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'multi_timeframe_analysis',
      description:
        'Run multi-timeframe confluence analysis on a symbol. Pulls SMC analysis for W1, D1, H4, H1, M15 and returns a structured alignment matrix: bias per timeframe (bullish/bearish/neutral), key levels (BOS, OB, FVG), and overall confluence score (0-100). Use this BEFORE proposing any trade — high-confluence setups only.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string', description: 'e.g. "XAUUSD"' },
        },
        required: ['symbol'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'check_news',
      description:
        'Check the MT5 Economic Calendar for high-impact news affecting a symbol within the next N minutes. Returns list of events + whether trading should be paused. Use this before proposing trades to avoid news-driven volatility.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string', description: 'e.g. "EURUSD" — extracts EUR and USD currencies' },
          minutes: {
            type: 'integer',
            minimum: 5,
            maximum: 1440,
            description: 'Window in minutes around now to check (default 30)',
          },
        },
        required: ['symbol'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_correlation',
      description:
        'Compute the Pearson correlation between a proposed symbol and every currently open position. Returns correlation matrix + whether any correlation exceeds the safe threshold (default 0.8). Use this before opening a new position to avoid concentration risk.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string', description: 'Proposed symbol to check' },
          threshold: {
            type: 'number',
            minimum: 0.5,
            maximum: 0.99,
            description: 'Reject if |corr| > threshold (default 0.8)',
          },
        },
        required: ['symbol'],
      },
    },
  },
  // ─── Phase 3: Strategies + backtesting + regime ───
  {
    type: 'function',
    function: {
      name: 'list_strategies',
      description:
        'List all available trading strategies with their manifests (allowed regimes, sessions, suited markets, default params, expected hold time). Use this when the user asks what strategies are available or which suits a given market.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'backtest_strategy',
      description:
        'Backtest a strategy on a symbol/timeframe with optional walk-forward validation. Returns full trade log, equity curve, metrics (Sharpe, Calmar, expectancy, max DD, profit factor, win rate), and if walk-forward is enabled, an overfitting verdict (ROBUST/MODERATE/WEAK/OVERFITTED). Use this BEFORE deploying any strategy live.',
      parameters: {
        type: 'object',
        properties: {
          strategyId: {
            type: 'string',
            enum: ['macd_ema_trend', 'bb_rsi_mean_reversion', 'smc_ob_retest', 'orb_hybrid'],
          },
          symbol: { type: 'string' },
          timeframe: {
            type: 'string',
            enum: ['M15', 'H1', 'H4', 'D1'],
            description: 'Timeframe to backtest on (defaults to strategy manifest)',
          },
          count: {
            type: 'integer',
            minimum: 100,
            maximum: 1000,
            description: 'Number of candles to backtest on (default 500)',
          },
          walkForward: {
            type: 'object',
            description: 'Enable walk-forward validation',
            properties: {
              trainWindow: { type: 'integer', minimum: 50, default: 200 },
              testWindow: { type: 'integer', minimum: 30, default: 100 },
            },
          },
          params: {
            type: 'object',
            description: 'Parameter overrides (merged with strategy defaults)',
          },
        },
        required: ['strategyId', 'symbol'],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'run_strategy_scan',
      description:
        'Manually trigger an auto-trade scan cycle. Scans each active strategy against each watchlist symbol, generates fresh signals, runs them through the risk engine, and executes those that pass. Returns the full result (signals found, executed, vetoed). Use this when the user wants to manually trigger a scan or see what signals are firing right now.',
      parameters: { type: 'object', properties: {}, required: [] },
    },
  },
  {
    type: 'function',
    function: {
      name: 'detect_regime',
      description:
        'Detect the current market regime for a symbol (trend/range/expansion/compression/reversal). Returns ADX, ATR ratio, +DI/-DI, bias (bullish/bearish/neutral), current session, and a description. Use this to determine which strategies are appropriate right now.',
      parameters: {
        type: 'object',
        properties: {
          symbol: { type: 'string' },
          timeframe: {
            type: 'string',
            enum: ['M15', 'H1', 'H4', 'D1'],
            description: 'Timeframe for regime detection (H4 is good default)',
          },
        },
        required: ['symbol'],
      },
    },
  },
  // ─── Phase 4: Morning brief + performance ───
  {
    type: 'function',
    function: {
      name: 'generate_morning_brief',
      description:
        'Generate (or fetch today\'s) morning brief — a structured AI-written market briefing covering all watchlist symbols: regime, bias, confluence score, key levels, open positions review, top setups, risks, and a plan for the day. Returns markdown content + structured summary. Auto-sent to Telegram if configured.',
      parameters: {
        type: 'object',
        properties: {
          force: {
            type: 'boolean',
            description: 'If true, regenerate even if today\'s brief already exists (default false)',
          },
        },
        required: [],
      },
    },
  },
  {
    type: 'function',
    function: {
      name: 'get_performance_metrics',
      description:
        'Compute performance metrics from actual trade history. Returns total trades, win rate, net profit, profit factor, expectancy, max drawdown, Sharpe ratio, Calmar ratio, avg R-multiple, equity curve, and trade distribution by symbol/strategy/direction. Use period: daily (last 24h), weekly (7d), monthly (30d), or all (default).',
      parameters: {
        type: 'object',
        properties: {
          period: {
            type: 'string',
            enum: ['daily', 'weekly', 'monthly', 'all'],
            description: 'Time window for metrics (default all)',
          },
        },
        required: [],
      },
    },
  },
]

// ────────────────────────────────────────────────────────────────────────────
// Tool dispatcher
// ────────────────────────────────────────────────────────────────────────────
export async function dispatchTool(
  name: string,
  args: Record<string, unknown>,
  ctx: ToolCallContext
): Promise<ToolResult> {
  const t0 = Date.now()
  try {
    let data: unknown
    switch (name) {
      case 'mt5_get_account': {
        data = await mt5.getAccountInfo()
        break
      }
      case 'mt5_get_ticks': {
        const symbols = (args.symbols as string[]) || []
        data = await mt5.getTicks(symbols)
        break
      }
      case 'mt5_get_candles': {
        const symbol = args.symbol as string
        const timeframe = (args.timeframe as string) || 'H1'
        const count = (args.count as number) || 100
        data = await mt5.getCandles(symbol, timeframe, count)
        break
      }
      case 'mt5_get_positions': {
        data = await mt5.getPositions()
        break
      }
      case 'mt5_propose_trade': {
        // Doesn't execute — just structures + risk-checks the plan
        const cfg = await getRiskConfig()
        const [account, positions] = await Promise.all([
          mt5.getAccountInfo(),
          mt5.getPositions(),
        ])
        const trade: mt5.MT5TradeRequest = {
          symbol: args.symbol as string,
          direction: args.direction as 'buy' | 'sell',
          volume: 0.01, // placeholder
          sl: args.sl as number | undefined,
          tp: args.tp as number | undefined,
          comment: (args.rationale as string)?.slice(0, 28),
          magic: 100001,
        }
        const verdict = await evaluateTrade({
          cfg,
          account,
          positions,
          trade,
        })
        data = {
          proposal: args,
          riskChecks: verdict,
          account: {
            equity: account.equity,
            balance: account.balance,
            accountType: cfg.accountType,
            tradeMode: cfg.tradeMode,
          },
          nextStep:
            cfg.tradeMode === 'auto' && verdict.ok
              ? 'auto-eligible'
              : 'user_confirmation_required',
        }
        await logAudit({
          category: 'trade',
          action: 'ai.proposed_trade',
          payloadJson: JSON.stringify({ proposal: args, verdict }),
          outcome: verdict.ok ? 'success' : 'vetoed',
          durationMs: Date.now() - t0,
        })
        break
      }
      case 'mt5_place_trade': {
        const cfg = await getRiskConfig()
        const [account, positions] = await Promise.all([
          mt5.getAccountInfo(),
          mt5.getPositions(),
        ])
        const trade: mt5.MT5TradeRequest = {
          symbol: args.symbol as string,
          direction: args.direction as 'buy' | 'sell',
          volume: args.volume as number,
          sl: args.sl as number | undefined,
          tp: args.tp as number | undefined,
          comment: (args.comment as string) || 'AI trade',
          magic: (args.magic as number) || 100001,
        }
        const verdict = await evaluateTrade({
          cfg,
          account,
          positions,
          trade,
        })
        if (!verdict.ok) {
          await logAudit({
            category: 'trade',
            action: 'ai.place_trade.vetoed',
            payloadJson: JSON.stringify({ trade, verdict }),
            outcome: 'vetoed',
            durationMs: Date.now() - t0,
          })
          return {
            ok: false,
            error: `Risk engine vetoed: ${verdict.reasons.join('; ')}`,
          }
        }
        const result = await mt5.placeTrade(trade)
        // Record trade in DB
        if (result.ok && result.ticket) {
          await db.trade.create({
            data: {
              ticket: result.ticket,
              symbol: trade.symbol,
              direction: trade.direction,
              volume: trade.volume,
              openPrice: 0, // will be filled from MT5 in Phase 2
              sl: trade.sl ?? null,
              tp: trade.tp ?? null,
              openTime: new Date(),
              aiProposed: true,
              aiApproved: true,
              status: 'open',
              magicNumber: trade.magic ?? 100001,
              strategy: (args.strategy as string) || null,
            },
          })
        }
        await logAudit({
          category: 'trade',
          action: 'ai.place_trade',
          payloadJson: JSON.stringify({ trade, result }),
          outcome: result.ok ? 'success' : 'error',
          errorMsg: result.error,
          durationMs: Date.now() - t0,
        })
        data = result
        break
      }
      case 'mt5_close_position': {
        const ticket = args.ticket as number
        const result = await mt5.closePosition(ticket)
        await db.trade.updateMany({
          where: { ticket },
          data: { status: 'closed', closeTime: new Date() },
        })
        await logAudit({
          category: 'trade',
          action: 'ai.close_position',
          payloadJson: JSON.stringify({ ticket, result }),
          outcome: result.ok ? 'success' : 'error',
          errorMsg: result.error,
          durationMs: Date.now() - t0,
        })
        data = result
        break
      }
      case 'mt5_close_all': {
        const result = await mt5.closeAllPositions()
        await activateKillSwitch(30)
        await logAudit({
          category: 'risk',
          action: 'kill_switch.close_all',
          payloadJson: JSON.stringify(result),
          outcome: result.ok ? 'success' : 'error',
          durationMs: Date.now() - t0,
        })
        data = result
        break
      }
      // ─── Phase 2 tools ───
      case 'analyze_smc': {
        const symbol = args.symbol as string
        const timeframe = (args.timeframe as string) || 'H4'
        const count = (args.count as number) || 200
        const result = await mt5.getSMCAnalysis(symbol, timeframe, count)
        // Trim large arrays for LLM consumption — keep last 5 of each
        data = {
          symbol: result.symbol,
          timeframe: result.timeframe,
          lastClose: result.lastClose,
          lastTime: result.lastTime,
          mock: result.mock,
          summary: {
            swingCount: result.swings.length,
            recentSwing: result.swings[result.swings.length - 1] || null,
            latestBOSChoCH: result.bos_choch[result.bos_choch.length - 1] || null,
            activeFVGs: result.fvg.filter((f) => !f.mitigated).slice(-3),
            activeOrderBlocks: result.order_blocks.filter((o) => !o.mitigated).slice(-3),
            unsweptLiquidity: result.liquidity.filter((l) => !l.swept).slice(-3),
            retracement: result.retracement,
          },
          // Include full arrays too so the LLM can reason about specifics
          swings: result.swings.slice(-5),
          bos_choch: result.bos_choch.slice(-5),
          fvg: result.fvg.slice(-5),
          order_blocks: result.order_blocks.slice(-5),
          liquidity: result.liquidity.slice(-5),
        }
        break
      }
      case 'multi_timeframe_analysis': {
        const symbol = args.symbol as string
        const timeframes = ['W1', 'D1', 'H4', 'H1', 'M15']
        // Run all 5 analyses in parallel
        const results = await Promise.all(
          timeframes.map((tf) => mt5.getSMCAnalysis(symbol, tf, 200).catch(() => null))
        )
        // Build alignment matrix
        const matrix = timeframes.map((tf, i) => {
          const r = results[i]
          if (!r) return { timeframe: tf, bias: 'unknown', error: true }
          // Determine bias from latest BOS/CHoCH + retracement direction
          const lastEvent = r.bos_choch[r.bos_choch.length - 1]
          const retr = r.retracement
          let bias: 'bullish' | 'bearish' | 'neutral' = 'neutral'
          if (lastEvent) {
            bias = lastEvent.direction as 'bullish' | 'bearish'
          }
          if (retr && retr.direction !== 'none') {
            // Retracement direction confirms or tempers bias
            if (retr.direction === bias) bias = bias
            else if (retr.current_pct > 70) bias = 'neutral'
          }
          return {
            timeframe: tf,
            bias,
            lastClose: r.lastClose,
            latestBOSChoCH: lastEvent,
            activeOBs: r.order_blocks.filter((o) => !o.mitigated).slice(-2),
            activeFVGs: r.fvg.filter((f) => !f.mitigated).slice(-2),
            retracement: retr,
            mock: r.mock,
          }
        })
        // Compute confluence score: how many timeframes agree?
        const bullCount = matrix.filter((m) => m.bias === 'bullish').length
        const bearCount = matrix.filter((m) => m.bias === 'bearish').length
        const maxAgree = Math.max(bullCount, bearCount)
        const confluenceScore = Math.round((maxAgree / timeframes.length) * 100)
        const overallBias = bullCount > bearCount ? 'bullish' : bearCount > bullCount ? 'bearish' : 'neutral'
        data = {
          symbol,
          matrix,
          summary: {
            bullishCount: bullCount,
            bearishCount: bearCount,
            neutralCount: matrix.filter((m) => m.bias === 'neutral').length,
            confluenceScore,
            overallBias,
            recommendation:
              confluenceScore >= 80 ? 'high-confluence setup — proceed if other checks pass'
              : confluenceScore >= 60 ? 'moderate confluence — proceed with caution'
              : 'low confluence — wait for better alignment',
          },
        }
        break
      }
      case 'check_news': {
        const symbol = args.symbol as string
        const minutes = (args.minutes as number) || 30
        const result = await mt5.getNews(symbol, minutes)
        data = result
        break
      }
      case 'get_correlation': {
        const symbol = args.symbol as string
        const threshold = (args.threshold as number) || 0.8
        // Get open positions
        const positions = await mt5.getPositions()
        if (positions.length === 0) {
          data = {
            symbol,
            positions: [],
            correlations: [],
            maxAbsCorrelation: 0,
            blocked: false,
            message: 'No open positions — no correlation risk',
          }
          break
        }
        // Fetch D1 closes for proposed symbol + all position symbols (in parallel)
        const allSymbols = Array.from(new Set([symbol, ...positions.map((p) => p.symbol)]))
        const closesMap: Record<string, number[]> = {}
        await Promise.all(
          allSymbols.map(async (s) => {
            const closes = await mt5.getCloses(s, 'D1', 30).catch(() => [])
            closesMap[s] = closes.map((c) => c.close)
          })
        )
        // Compute correlation of proposed symbol vs each position symbol
        const proposedCloses = closesMap[symbol] || []
        const correlations = positions.map((p) => {
          const posCloses = closesMap[p.symbol] || []
          const corr = mt5.pearsonCorrelation(proposedCloses, posCloses)
          return {
            positionTicket: p.ticket,
            positionSymbol: p.symbol,
            positionDirection: p.type,
            correlation: Math.round(corr * 100) / 100,
            exceeds: Math.abs(corr) > threshold,
          }
        })
        const maxAbs = correlations.reduce((m, c) => Math.max(m, Math.abs(c.correlation)), 0)
        data = {
          symbol,
          threshold,
          correlations,
          maxAbsCorrelation: Math.round(maxAbs * 100) / 100,
          blocked: maxAbs > threshold,
          message:
            maxAbs > threshold
              ? `Blocked: |corr|=${maxAbs.toFixed(2)} exceeds threshold ${threshold} with at least one open position`
              : `OK: max |corr|=${maxAbs.toFixed(2)} under threshold ${threshold}`,
        }
        break
      }
      // ─── Phase 3 tools ───
      case 'list_strategies': {
        const { STRATEGY_MANIFESTS } = await import('@/lib/strategies/manifest')
        data = {
          strategies: STRATEGY_MANIFESTS.map((s) => ({
            id: s.id,
            name: s.name,
            description: s.description,
            allowedRegimes: s.allowedRegimes,
            allowedSessions: s.allowedSessions,
            suitedFor: s.suitedFor,
            timeframe: s.timeframe,
            expectedHoldHours: s.expectedHoldHours,
            riskPerTradePct: s.riskPerTradePct,
            defaultParams: s.defaultParams,
          })),
        }
        break
      }
      case 'backtest_strategy': {
        const strategyId = args.strategyId as string
        const symbol = args.symbol as string
        const manifest = (await import('@/lib/strategies/manifest')).getStrategyManifest(strategyId)
        if (!manifest) {
          return { ok: false, error: `Unknown strategy: ${strategyId}` }
        }
        const timeframe = (args.timeframe as string) || manifest.timeframe
        const count = (args.count as number) || 500
        const params = { ...manifest.defaultParams, ...(args.params as object || {}) }
        const walkForward = args.walkForward as { trainWindow: number; testWindow: number } | undefined
        // Call the internal backtest API
        const btRes = await fetch(
          `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/backtest`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              strategyId, symbol, timeframe, count, params,
              walkForward,
              initialBalance: 10000,
              riskPerTradePct: manifest.riskPerTradePct,
              spread: 0.0002,
              commissionPerLot: 7,
              slippage: 0,
            }),
          }
        )
        const bt = await btRes.json()
        if (bt.error) {
          return { ok: false, error: bt.error }
        }
        // Trim for LLM consumption
        data = {
          strategyId, symbol, timeframe,
          metrics: bt.metrics,
          walkForward: bt.walkForward ? {
            verdict: bt.walkForward.verdict,
            verdictReason: bt.walkForward.verdictReason,
            consistencyScore: bt.walkForward.consistencyScore,
            trainAvgPct: bt.walkForward.trainAvgPct,
            testAvgPct: bt.walkForward.testAvgPct,
            windowCount: bt.walkForward.windows.length,
          } : null,
          sampleTrades: (bt.trades || []).slice(0, 5).map((t: any) => ({
            direction: t.direction,
            entry: t.entryPrice,
            exit: t.exitPrice,
            pnl: Math.round(t.pnl * 100) / 100,
            rMultiple: Math.round(t.rMultiple * 100) / 100,
            exitReason: t.exitReason,
          })),
          recommendation: bt.walkForward
            ? (bt.walkForward.verdict === 'ROBUST' ? 'Safe to deploy in live — robust across windows'
              : bt.walkForward.verdict === 'MODERATE' ? 'Deploy with caution — moderate robustness'
              : bt.walkForward.verdict === 'WEAK' ? 'Do not deploy live — weak generalization'
              : 'Do not deploy — overfitted to training data')
            : 'No walk-forward validation — request walkForward:true for overfitting verdict',
        }
        break
      }
      case 'run_strategy_scan': {
        const scanRes = await fetch(
          `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/auto-trade/scan`,
          { method: 'POST' }
        )
        const scan = await scanRes.json()
        data = scan
        break
      }
      case 'detect_regime': {
        const symbol = args.symbol as string
        const timeframe = (args.timeframe as string) || 'H4'
        const regRes = await fetch(
          `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/regime?symbol=${symbol}&timeframe=${timeframe}`
        )
        const regime = await regRes.json()
        data = regime
        break
      }
      // ─── Phase 4 tools ───
      case 'generate_morning_brief': {
        const force = args.force === true
        const { generateMorningBrief } = await import('@/lib/brief/engine')
        const result = await generateMorningBrief(force)
        if (!result.ok || !result.brief) {
          return { ok: false, error: result.error || 'Failed to generate brief' }
        }
        data = {
          briefDate: result.brief.briefDate,
          generatedAt: result.brief.generatedAt,
          content: result.brief.content,
          summary: {
            overallBias: result.brief.summary.overallBias,
            topSetups: result.brief.summary.topSetups,
            risks: result.brief.summary.risks,
            perSymbol: result.brief.summary.perSymbol.map((s) => ({
              symbol: s.symbol,
              regime: s.regime,
              bias: s.bias,
              confluence: s.confluence,
              price: s.price,
              changePct: Math.round(s.changePct * 100) / 100,
            })),
            openPositions: result.brief.summary.openPositionsSummary,
          },
        }
        break
      }
      case 'get_performance_metrics': {
        const period = (args.period as 'daily' | 'weekly' | 'monthly' | 'all') || 'all'
        const perfRes = await fetch(
          `${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/performance?period=${period}`
        )
        const perf = await perfRes.json()
        if (perf.error) {
          return { ok: false, error: perf.error }
        }
        // Trim equity curve for LLM consumption
        data = {
          period: perf.period,
          snapshotDate: perf.snapshotDate,
          totalTrades: perf.totalTrades,
          winRate: Math.round(perf.winRate * 10) / 10,
          netProfit: Math.round(perf.netProfit * 100) / 100,
          netProfitPct: Math.round(perf.netProfitPct * 100) / 100,
          profitFactor: isFinite(perf.profitFactor) ? Math.round(perf.profitFactor * 100) / 100 : '∞',
          expectancy: Math.round(perf.expectancy * 100) / 100,
          maxDrawdownPct: Math.round(perf.maxDrawdownPct * 100) / 100,
          sharpeRatio: Math.round(perf.sharpeRatio * 100) / 100,
          calmarRatio: Math.round(perf.calmarRatio * 100) / 100,
          avgRMultiple: Math.round(perf.avgRMultiple * 100) / 100,
          avgHoldHours: Math.round(perf.avgHoldHours * 10) / 10,
          bySymbol: perf.tradeDistribution.bySymbol.slice(0, 10),
          byStrategy: perf.tradeDistribution.byStrategy,
          byDirection: perf.tradeDistribution.byDirection,
          bestTrade: perf.bestTrade,
          worstTrade: perf.worstTrade,
          longestStreak: perf.longestStreak,
          equityCurvePointCount: perf.equityCurve.length,
        }
        break
      }
      default:
        return { ok: false, error: `Unknown tool: ${name}` }
    }
    return { ok: true, data }
  } catch (err: any) {
    await logAudit({
      category: 'tool',
      action: name,
      payloadJson: JSON.stringify(args),
      outcome: 'error',
      errorMsg: err?.message ?? String(err),
      durationMs: Date.now() - t0,
    })
    return { ok: false, error: err?.message ?? String(err) }
  }
}
