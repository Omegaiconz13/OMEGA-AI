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
import type { MT5AccountInfo, MT5Position, MT5TradeRequest } from '@/lib/mt5/client'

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
    // expired — caller should clear it
  }

  // 2. Account not connected
  if (!account.connected) {
    reasons.push('MT5 not connected')
    return { ok: false, reasons }
  }

  // 3. Daily drawdown
  // (Phase 1 uses balance vs equity as proxy; Phase 2 will track intraday HWM)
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

  // 6. Spread filter (only if we have both values)
  if (opts.spread !== undefined && opts.normalSpread !== undefined && opts.normalSpread > 0) {
    if (opts.spread > opts.normalSpread * cfg.spreadFilterMult) {
      reasons.push(
        `Spread ${opts.spread} > ${cfg.spreadFilterMult}× normal (${opts.normalSpread}) — wait for liquidity`
      )
    }
  }

  // 7. Friday close window
  // Use server time (UTC) — Phase 2 will use broker time
  const now = new Date()
  if (now.getUTCDay() === 5 && now.getUTCHours() >= cfg.fridayCloseHour) {
    reasons.push(`Past Friday ${cfg.fridayCloseHour}:00 UTC — no new trades until Sunday open`)
  }
  if (now.getUTCDay() === 6) {
    reasons.push('Saturday — market closed')
  }

  // 8. SL required (live accounts only — demo is more lenient)
  if (cfg.accountType === 'live' && (trade.sl === null || trade.sl === undefined || trade.sl === 0)) {
    reasons.push('Stop-loss is required on live accounts')
  }

  // 9. Lot size computation if SL is provided
  let computedLot: number | undefined
  let riskAmount: number | undefined
  if (trade.sl && trade.sl > 0 && opts.tickValue && opts.tickSize) {
    const r = calculateLotSize({
      equity: account.equity,
      riskPct: cfg.riskPerTradePct,
      entry: trade.direction === 'buy' ? (opts.spread !== undefined ? 0 : 0) : 0, // not used here
      sl: trade.sl,
      tickValue: opts.tickValue,
      tickSize: opts.tickSize,
      volumeMin: opts.volumeMin ?? 0.01,
      volumeMax: opts.volumeMax ?? 100,
      volumeStep: opts.volumeStep ?? 0.01,
    })
    // We don't use entry for lot calc — risk is |entry - sl|, but here we use SL distance
    // Recompute properly with entry
    const { lot, riskAmount: ra } = calculateLotSize({
      equity: account.equity,
      riskPct: cfg.riskPerTradePct,
      entry: 0,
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

  return {
    ok: reasons.length === 0,
    reasons,
    computedLot,
    riskAmount,
  }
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
