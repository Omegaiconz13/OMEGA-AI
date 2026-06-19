/**
 * Risk engine — Phase 1 core checks.
 *
 * Ported-from / inspired-by Argus ArgusCore.mqh.
 * Full institutional version (correlation matrix, Kelly, news calendar) lands in Phase 2.
 *
 * Every trade proposed by the AI OR placed manually by the user MUST pass `evaluateTrade`.
 * If any check fails, the trade is vetoed and the reason is logged.
 */
import 'server-only'
import { db } from '@/lib/db'
import {
  getAccountInfo, getPositions, getSymbolInfo, getNews, getCloses,
  pearsonCorrelation,
  type MT5AccountInfo, type MT5Position, type MT5TradeRequest,
} from '@/lib/mt5/client'

export type RiskConfig = {
  riskPerTradePct: number
  maxDailyDrawdownPct: number
  maxWeeklyDrawdownPct: number
  maxConcurrentPositions: number
  maxPositionsPerSymbol: number
  spreadFilterMult: number
  newsFilterMinutes: number
  fridayCloseHour: number
  killSwitchActive: boolean
  killSwitchUntil: Date | null
  accountType: 'demo' | 'live'
  tradeMode: 'copilot' | 'auto'
}

export type RiskVerdict = {
  ok: boolean
  reasons: string[]
  computedLot?: number
  riskAmount?: number
}

export const DEFAULT_RISK_CONFIG: RiskConfig = {
  riskPerTradePct: 1.0,
  maxDailyDrawdownPct: 5.0,
  maxWeeklyDrawdownPct: 10.0,
  maxConcurrentPositions: 3,
  maxPositionsPerSymbol: 2,
  spreadFilterMult: 2.0,
  newsFilterMinutes: 30,
  fridayCloseHour: 21,
  killSwitchActive: false,
  killSwitchUntil: null,
  accountType: 'demo',
  tradeMode: 'copilot',
}

export async function getRiskConfig(): Promise<RiskConfig> {
  const row = await db.settings.findUnique({ where: { id: 'default' } })
  if (!row) return DEFAULT_RISK_CONFIG
  return {
    riskPerTradePct: row.riskPerTradePct,
    maxDailyDrawdownPct: row.maxDailyDrawdownPct,
    maxWeeklyDrawdownPct: row.maxWeeklyDrawdownPct,
    maxConcurrentPositions: row.maxConcurrentPositions,
    maxPositionsPerSymbol: row.maxPositionsPerSymbol,
    spreadFilterMult: row.spreadFilterMult,
    newsFilterMinutes: row.newsFilterMinutes,
    fridayCloseHour: row.fridayCloseHour,
    killSwitchActive: row.killSwitchActive,
    killSwitchUntil: row.killSwitchUntil,
    accountType: row.accountType as 'demo' | 'live',
    tradeMode: row.tradeMode as 'copilot' | 'auto',
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Lot sizing — risk-based
//   lot = (equity * riskPct/100) / (|entry - sl| * tickValue / tickSize)
//   tickValue / tickSize gives "value per 1.0 lot per 1.0 price move"
//   We use SYMBOL_TRADE_TICK_VALUE and SYMBOL_TRADE_TICK_SIZE from MT5.
// ────────────────────────────────────────────────────────────────────────────
export function calculateLotSize(opts: {
  equity: number
  riskPct: number
  entry: number
  sl: number
  tickValue: number // value of 1 tick for 1.0 lot, in account currency
  tickSize: number  // price increment of 1 tick
  volumeMin: number
  volumeMax: number
  volumeStep: number
}): { lot: number; riskAmount: number } {
  const { equity, riskPct, entry, sl, tickValue, tickSize, volumeMin, volumeMax, volumeStep } = opts
  const riskAmount = equity * (riskPct / 100)
  const priceRisk = Math.abs(entry - sl)
  if (priceRisk <= 0 || tickSize <= 0 || tickValue <= 0) {
    return { lot: volumeMin, riskAmount }
  }
  const valuePerLotPerPrice = tickValue / tickSize
  const lot = riskAmount / (priceRisk * valuePerLotPerPrice)
  // Clamp to broker limits, round to step
  const stepped = Math.floor(lot / volumeStep) * volumeStep
  const clamped = Math.min(volumeMax, Math.max(volumeMin, stepped))
  return { lot: clamped, riskAmount }
}

// ────────────────────────────────────────────────────────────────────────────
// Evaluate a proposed trade against all risk checks
// ────────────────────────────────────────────────────────────────────────────
export async function evaluateTrade(opts: {
  cfg: RiskConfig
  account: MT5AccountInfo
  positions: MT5Position[]
  trade: MT5TradeRequest
  spread?: number // in price units
  normalSpread?: number // typical spread for symbol
  entryPrice?: number // current market price for lot sizing
  // Symbol info needed for lot sizing
  tickValue?: number
  tickSize?: number
  volumeMin?: number
  volumeMax?: number
  volumeStep?: number
}): Promise<RiskVerdict> {
  const { cfg, account, positions, trade } = opts
  const reasons: string[] = []

  // 1. Kill switch
  if (cfg.killSwitchActive) {
    const until = cfg.killSwitchUntil ? cfg.killSwitchUntil.getTime() : 0
    if (until === 0 || Date.now() < until) {
      reasons.push('Kill switch is active — all trading locked')
      return { ok: false, reasons }
    }
  }

  // 2. Account not connected
  if (!account.connected) {
    reasons.push('MT5 not connected')
    return { ok: false, reasons }
  }

  // 3. Daily drawdown
  if (account.balance > 0) {
    const dailyDD = ((account.balance - account.equity) / account.balance) * 100
    if (dailyDD >= cfg.maxDailyDrawdownPct) {
      reasons.push(
        `Daily drawdown ${dailyDD.toFixed(2)}% ≥ limit ${cfg.maxDailyDrawdownPct}% — auto-halt active`
      )
    }
  }

  // 4. Max concurrent positions
  if (positions.length >= cfg.maxConcurrentPositions) {
    reasons.push(
      `Max concurrent positions reached (${positions.length}/${cfg.maxConcurrentPositions})`
    )
  }

  // 5. Max positions per symbol
  const symbolPositions = positions.filter((p) => p.symbol === trade.symbol).length
  if (symbolPositions >= cfg.maxPositionsPerSymbol) {
    reasons.push(
      `Max positions per ${trade.symbol} reached (${symbolPositions}/${cfg.maxPositionsPerSymbol})`
    )
  }

  // 6. Spread filter
  if (opts.spread !== undefined && opts.normalSpread !== undefined && opts.normalSpread > 0) {
    if (opts.spread > opts.normalSpread * cfg.spreadFilterMult) {
      reasons.push(
        `Spread ${opts.spread} > ${cfg.spreadFilterMult}× normal (${opts.normalSpread}) — wait for liquidity`
      )
    }
  }

  // 7. Friday close window
  const now = new Date()
  if (now.getUTCDay() === 5 && now.getUTCHours() >= cfg.fridayCloseHour) {
    reasons.push(`Past Friday ${cfg.fridayCloseHour}:00 UTC — no new trades until Sunday open`)
  }
  if (now.getUTCDay() === 6) {
    reasons.push('Saturday — market closed')
  }

  // 8. SL required (live accounts only)
  if (cfg.accountType === 'live' && (trade.sl === null || trade.sl === undefined || trade.sl === 0)) {
    reasons.push('Stop-loss is required on live accounts')
  }

  // 9. Lot size computation if SL + entry price + symbol info provided
  let computedLot: number | undefined
  let riskAmount: number | undefined
  if (trade.sl && trade.sl > 0 && opts.tickValue && opts.tickSize) {
    const entryPrice = opts.entryPrice ?? 0
    if (entryPrice > 0) {
      const { lot, riskAmount: ra } = calculateLotSize({
        equity: account.equity,
        riskPct: cfg.riskPerTradePct,
        entry: entryPrice,
        sl: trade.sl,
        tickValue: opts.tickValue,
        tickSize: opts.tickSize,
        volumeMin: opts.volumeMin ?? 0.01,
        volumeMax: opts.volumeMax ?? 100,
        volumeStep: opts.volumeStep ?? 0.01,
      })
      computedLot = lot
      riskAmount = ra
    }
  }

  return {
    ok: reasons.length === 0,
    reasons,
    computedLot,
    riskAmount,
  }
}

// ────────────────────────────────────────────────────────────────────────────
// PHASE 2: Comprehensive risk evaluation with correlation + news + symbol info
// Fetches everything needed from the sidecar (with mock fallbacks).
// ────────────────────────────────────────────────────────────────────────────
export async function evaluateTradeComprehensive(opts: {
  cfg: RiskConfig
  trade: MT5TradeRequest
  entryPrice?: number // current ask (buy) or bid (sell)
}): Promise<RiskVerdict> {
  const { cfg, trade } = opts
  const t0 = Date.now()

  // Fetch everything in parallel
  const [account, positions, symbolInfo, newsResult] = await Promise.all([
    getAccountInfo(),
    getPositions(),
    getSymbolInfo(trade.symbol).catch(() => null),
    getNews(trade.symbol, cfg.newsFilterMinutes).catch(() => null),
  ])

  // Determine entry price: use provided price, or derive from symbol info
  const entryPrice = opts.entryPrice
    ?? (symbolInfo ? (trade.direction === 'buy' ? symbolInfo.ask : symbolInfo.bid) : undefined)

  // Run base checks first
  const baseVerdict = await evaluateTrade({
    cfg,
    account,
    positions,
    trade,
    entryPrice,
    spread: symbolInfo ? symbolInfo.spread * symbolInfo.point : undefined,
    normalSpread: symbolInfo ? symbolInfo.point * 20 : undefined, // heuristic baseline
    tickValue: symbolInfo?.tickValue,
    tickSize: symbolInfo?.tickSize,
    volumeMin: symbolInfo?.volumeMin,
    volumeMax: symbolInfo?.volumeMax,
    volumeStep: symbolInfo?.volumeStep,
  })
  const reasons = [...baseVerdict.reasons]

  // Phase 2: News filter
  if (newsResult && !newsResult.mock && newsResult.blocked) {
    const next = newsResult.events[0]
    reasons.push(
      `High-impact news on ${next.country} within ±${cfg.newsFilterMinutes}min — wait until after the event`
    )
  }

  // Phase 2: Correlation check — reject if |corr| > 0.8 with any open position
  if (positions.length > 0) {
    const otherPositions = positions.filter((p) => p.symbol !== trade.symbol)
    if (otherPositions.length > 0) {
      try {
        const allSymbols = Array.from(new Set([trade.symbol, ...otherPositions.map((p) => p.symbol)]))
        const closesMap: Record<string, number[]> = {}
        await Promise.all(
          allSymbols.map(async (s) => {
            const closes = await getCloses(s, 'D1', 30).catch(() => [])
            closesMap[s] = closes.map((c) => c.close)
          })
        )
        const proposedCloses = closesMap[trade.symbol] || []
        if (proposedCloses.length >= 5) {
          const correlations = otherPositions.map((p) => {
            const posCloses = closesMap[p.symbol] || []
            return {
              symbol: p.symbol,
              corr: pearsonCorrelation(proposedCloses, posCloses),
              direction: p.type,
            }
          })
          const maxCorr = correlations.reduce((m, c) => Math.max(m, Math.abs(c.corr)), 0)
          if (maxCorr > 0.8) {
            const offender = correlations.find((c) => Math.abs(c.corr) > 0.8)
            reasons.push(
              `Correlation ${maxCorr.toFixed(2)} with open ${offender?.symbol} position exceeds 0.8 — concentration risk`
            )
          }
        }
      } catch (err) {
        // correlation check failed — don't veto, just skip
        console.warn('[risk] correlation check failed:', err instanceof Error ? err.message : err)
      }
    }
  }

  const verdict: RiskVerdict = {
    ok: reasons.length === 0,
    reasons,
    computedLot: baseVerdict.computedLot,
    riskAmount: baseVerdict.riskAmount,
  }

  await logAudit({
    category: 'risk',
    action: 'evaluate_trade_comprehensive',
    payloadJson: JSON.stringify({
      trade,
      verdict,
      symbolInfo: symbolInfo ? { tickValue: symbolInfo.tickValue, tickSize: symbolInfo.tickSize, volumeMin: symbolInfo.volumeMin } : null,
      newsBlocked: newsResult?.blocked,
      positionCount: positions.length,
    }),
    outcome: verdict.ok ? 'success' : 'vetoed',
    durationMs: Date.now() - t0,
  })

  return verdict
}

// ────────────────────────────────────────────────────────────────────────────
// Activate / deactivate kill switch
// ────────────────────────────────────────────────────────────────────────────
export async function activateKillSwitch(durationMinutes = 30): Promise<void> {
  const until = new Date(Date.now() + durationMinutes * 60_000)
  await db.settings.update({
    where: { id: 'default' },
    data: {
      killSwitchActive: true,
      killSwitchUntil: until,
    },
  })
  await logAudit({
    category: 'risk',
    action: 'kill_switch.activated',
    payloadJson: JSON.stringify({ durationMinutes, until }),
    outcome: 'success',
  })
}

export async function deactivateKillSwitch(): Promise<void> {
  await db.settings.update({
    where: { id: 'default' },
    data: {
      killSwitchActive: false,
      killSwitchUntil: null,
    },
  })
  await logAudit({
    category: 'risk',
    action: 'kill_switch.deactivated',
    payloadJson: '{}',
    outcome: 'success',
  })
}

// ────────────────────────────────────────────────────────────────────────────
// Audit log helper
// ────────────────────────────────────────────────────────────────────────────
export async function logAudit(opts: {
  category: 'llm' | 'tool' | 'trade' | 'risk' | 'system'
  action: string
  payloadJson?: string
  outcome?: 'success' | 'error' | 'vetoed'
  errorMsg?: string
  durationMs?: number
}) {
  try {
    await db.auditLog.create({
      data: {
        category: opts.category,
        action: opts.action,
        payloadJson: opts.payloadJson || '{}',
        outcome: opts.outcome || 'success',
        errorMsg: opts.errorMsg,
        durationMs: opts.durationMs,
      },
    })
  } catch (err) {
    // Audit logging must never break the main flow
    console.error('[audit log error]', err)
  }
}
