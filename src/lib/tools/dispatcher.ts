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
