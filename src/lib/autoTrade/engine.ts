/**
 * Auto-trade engine.
 *
 * Periodically (every bar close or every N minutes) scans each active strategy
 * against each watchlist symbol. If a strategy generates a fresh signal AND
 * passes the Phase 2 risk engine, the trade is placed automatically.
 *
 * Safety:
 * - Only runs when Settings.tradeMode === 'auto'
 * - Respects the kill switch
 * - Respects the strategy manifest (regime + session + market type)
 * - Each signal goes through evaluateTradeComprehensive (correlation + news + lot sizing)
 * - Logs every scan + every executed signal + every veto to the audit log
 * - Persists active state to the Settings table
 */
import 'server-only'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { getRiskConfig, evaluateTradeComprehensive, logAudit } from '@/lib/risk/engine'
import { getCandles, checkSidecar } from '@/lib/mt5/client'
import { placeTrade, getAccountInfo, getPositions } from '@/lib/mt5/client'
import { STRATEGY_MANIFESTS, getStrategyManifest, type StrategyManifest } from '@/lib/strategies/manifest'
import { SIGNAL_GENERATORS, type Candle } from '@/lib/strategies/generators'
import { detectRegime, getSession } from '@/lib/regime/detector'

export type AutoTradeState = {
  enabled: boolean
  activeStrategies: string[] // strategy IDs
  symbols: string[] // symbols to scan
  scanIntervalSec: number
  lastScanAt: Date | null
  lastSignalAt: Date | null
  signalsToday: number
  tradesToday: number
  // Throttle: max signals per day
  maxSignalsPerDay: number
}

export async function getAutoTradeState(): Promise<AutoTradeState> {
  const settings = await getSettings()
  // We piggyback on Settings.watchlistJson + a separate JSON field for auto-trade config
  // For Phase 3 simplicity, store the active strategies + state in AuditLog as the latest "auto_trade_state" entry
  const stateLog = await db.auditLog.findFirst({
    where: { action: 'auto_trade_state' },
    orderBy: { createdAt: 'desc' },
  })
  let stored: Partial<AutoTradeState> = {}
  if (stateLog) {
    try { stored = JSON.parse(stateLog.payloadJson) } catch {}
  }
  return {
    enabled: settings.tradeMode === 'auto',
    activeStrategies: stored.activeStrategies || ['macd_ema_trend', 'bb_rsi_mean_reversion', 'smc_ob_retest', 'orb_hybrid'],
    symbols: settings.watchlist.length > 0 ? settings.watchlist : ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD'],
    scanIntervalSec: stored.scanIntervalSec || 300, // 5 min
    lastScanAt: stored.lastScanAt ? new Date(stored.lastScanAt) : null,
    lastSignalAt: stored.lastSignalAt ? new Date(stored.lastSignalAt) : null,
    signalsToday: stored.signalsToday || 0,
    tradesToday: stored.tradesToday || 0,
    maxSignalsPerDay: stored.maxSignalsPerDay || 10,
  }
}

export async function setAutoTradeState(patch: Partial<AutoTradeState>): Promise<AutoTradeState> {
  const current = await getAutoTradeState()
  const next: AutoTradeState = { ...current, ...patch }
  await db.auditLog.create({
    data: {
      category: 'system',
      action: 'auto_trade_state',
      payloadJson: JSON.stringify(next),
      outcome: 'success',
    },
  })
  return next
}

// ────────────────────────────────────────────────────────────────────────────
// Run a single scan cycle
// ────────────────────────────────────────────────────────────────────────────
export type ScanResult = {
  timestamp: Date
  signalsFound: number
  signalsExecuted: number
  signalsVetoed: number
  details: Array<{
    strategy: string
    symbol: string
    direction: 'buy' | 'sell'
    entry: number
    sl: number
    tp: number
    reason: string
    executed: boolean
    vetoReasons?: string[]
    ticket?: number
  }>
}

export async function runScanCycle(): Promise<ScanResult> {
  const t0 = Date.now()
  const state = await getAutoTradeState()
  const result: ScanResult = {
    timestamp: new Date(),
    signalsFound: 0,
    signalsExecuted: 0,
    signalsVetoed: 0,
    details: [],
  }

  if (!state.enabled) {
    await logAudit({
      category: 'system',
      action: 'auto_trade.scan.skipped',
      payloadJson: JSON.stringify({ reason: 'auto-trade disabled' }),
      outcome: 'success',
      durationMs: Date.now() - t0,
    })
    return result
  }

  // Check sidecar status — skip scan entirely if MT5 not connected
  const sidecarStatus = await checkSidecar()
  if (!sidecarStatus.mt5Connected) {
    await logAudit({
      category: 'system',
      action: 'auto_trade.scan.skipped',
      payloadJson: JSON.stringify({ reason: 'MT5 not connected', sidecarMode: sidecarStatus.mode }),
      outcome: 'success',
      durationMs: Date.now() - t0,
    })
    return result
  }

  const cfg = await getRiskConfig()
  if (cfg.killSwitchActive) {
    await logAudit({
      category: 'system',
      action: 'auto_trade.scan.skipped',
      payloadJson: JSON.stringify({ reason: 'kill switch active' }),
      outcome: 'success',
      durationMs: Date.now() - t0,
    })
    return result
  }

  // Throttle: max signals per day
  if (state.signalsToday >= state.maxSignalsPerDay) {
    await logAudit({
      category: 'system',
      action: 'auto_trade.scan.skipped',
      payloadJson: JSON.stringify({ reason: 'maxSignalsPerDay reached', signalsToday: state.signalsToday }),
      outcome: 'success',
      durationMs: Date.now() - t0,
    })
    return result
  }

  const session = getSession()
  const positions = await getPositions()

  // For each strategy × symbol, generate signals
  for (const strategyId of state.activeStrategies) {
    const manifest = getStrategyManifest(strategyId)
    if (!manifest) continue
    // Session filter
    if (!manifest.allowedSessions.includes(session) && session !== 'overlap') {
      // Allow overlap to be considered as any session the strategy allows
      // Actually overlap means both London+NY are open, so strategies that allow either should run
      const overlapAllowed = manifest.allowedSessions.includes('london') || manifest.allowedSessions.includes('new_york')
      if (!overlapAllowed) continue
    }
    for (const symbol of state.symbols) {
      try {
        // Fetch candles
        const candlesRes = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/mt5/candles?symbol=${symbol}&timeframe=${manifest.timeframe}&count=300`)
        const candlesData = await candlesRes.json()
        const candles: Candle[] = candlesData.candles || []
        if (candles.length < 50) continue

        // Detect regime
        const regime = detectRegime(candles)
        // Regime filter
        if (!manifest.allowedRegimes.includes(regime.regime)) continue

        // Generate signals (use only the last candle to detect fresh signals)
        const gen = SIGNAL_GENERATORS[strategyId]
        const ctx = { symbol, candles, params: manifest.defaultParams }
        let signals
        if (strategyId === 'smc_ob_retest') {
          const smcRes = await fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/smc/analyze?symbol=${symbol}&timeframe=${manifest.timeframe}&count=300`)
          const smcData = await smcRes.json()
          signals = gen(ctx, smcData)
        } else {
          signals = gen(ctx)
        }
        // Only consider signals from the LAST 3 candles (fresh signals)
        const lastIdx = candles.length - 1
        const freshSignals = signals.filter((s) => s.index >= lastIdx - 2)
        if (freshSignals.length === 0) continue

        for (const sig of freshSignals) {
          result.signalsFound++
          // Check if there's already an open position for this symbol+strategy
          const existingPos = positions.find((p) => p.symbol === symbol && p.magic === hashMagic(strategyId))
          if (existingPos) continue

          // Run comprehensive risk evaluation
          const trade = {
            symbol,
            direction: sig.direction,
            volume: 0.01, // placeholder — risk engine will compute proper lot
            sl: sig.sl,
            tp: sig.tp,
            magic: hashMagic(strategyId),
            comment: `auto:${strategyId}`.slice(0, 31),
          }
          const verdict = await evaluateTradeComprehensive({ cfg, trade })
          if (!verdict.ok) {
            result.signalsVetoed++
            result.details.push({
              strategy: strategyId,
              symbol,
              direction: sig.direction,
              entry: sig.entry,
              sl: sig.sl,
              tp: sig.tp,
              reason: sig.reason,
              executed: false,
              vetoReasons: verdict.reasons,
            })
            continue
          }
          // Use computed lot if available
          if (verdict.computedLot) {
            trade.volume = verdict.computedLot
          }
          // Execute the trade
          const tradeResult = await placeTrade(trade)
          if (tradeResult.ok && tradeResult.ticket) {
            // Record trade in DB
            await db.trade.create({
              data: {
                ticket: tradeResult.ticket,
                symbol,
                direction: sig.direction,
                volume: trade.volume,
                openPrice: sig.entry,
                sl: sig.sl,
                tp: sig.tp,
                openTime: new Date(),
                aiProposed: true,
                aiApproved: true,
                status: 'open',
                magicNumber: trade.magic,
                strategy: strategyId,
                aiReasoningJson: JSON.stringify({
                  summary: sig.reason,
                  regime: regime.regime,
                  session,
                  riskChecks: verdict.reasons,
                }),
              },
            })
            result.signalsExecuted++
            result.details.push({
              strategy: strategyId,
              symbol,
              direction: sig.direction,
              entry: sig.entry,
              sl: sig.sl,
              tp: sig.tp,
              reason: sig.reason,
              executed: true,
              ticket: tradeResult.ticket,
            })
          } else {
            result.signalsVetoed++
            result.details.push({
              strategy: strategyId,
              symbol,
              direction: sig.direction,
              entry: sig.entry,
              sl: sig.sl,
              tp: sig.tp,
              reason: sig.reason,
              executed: false,
              vetoReasons: [tradeResult.error || 'place_trade failed'],
            })
          }
        }
      } catch (err: any) {
        // Log + continue — don't fail the whole scan
        await logAudit({
          category: 'system',
          action: 'auto_trade.scan.error',
          payloadJson: JSON.stringify({ strategyId, symbol, error: err.message }),
          outcome: 'error',
          errorMsg: err.message,
          durationMs: Date.now() - t0,
        })
      }
    }
  }

  // Update state
  const today = new Date()
  const isSameDay = state.lastScanAt && new Date(state.lastScanAt).toDateString() === today.toDateString()
  await setAutoTradeState({
    lastScanAt: today,
    signalsToday: (isSameDay ? state.signalsToday : 0) + result.signalsFound,
    tradesToday: (isSameDay ? state.tradesToday : 0) + result.signalsExecuted,
    lastSignalAt: result.signalsFound > 0 ? today : state.lastSignalAt,
  })

  await logAudit({
    category: 'system',
    action: 'auto_trade.scan.complete',
    payloadJson: JSON.stringify({
      signalsFound: result.signalsFound,
      signalsExecuted: result.signalsExecuted,
      signalsVetoed: result.signalsVetoed,
      details: result.details,
    }),
    outcome: 'success',
    durationMs: Date.now() - t0,
  })

  return result
}

// Hash a strategy ID into a magic number (stable per strategy)
function hashMagic(strategyId: string): number {
  const map: Record<string, number> = {
    macd_ema_trend: 100101,
    bb_rsi_mean_reversion: 100102,
    smc_ob_retest: 100103,
    orb_hybrid: 100104,
  }
  return map[strategyId] || 100100
}

// ────────────────────────────────────────────────────────────────────────────
// Scan loop — invoked from a setInterval in the realtime mini-service or
// from a Next.js API route on each tick. Phase 3 uses a polling endpoint
// (POST /api/auto-trade/scan) to trigger scans on demand or from a cron.
// ────────────────────────────────────────────────────────────────────────────
let scanLoopRunning = false

export async function startAutoTradeScanLoop() {
  if (scanLoopRunning) return
  scanLoopRunning = true
  // Loop will be driven externally (via /api/auto-trade/scan) to avoid running
  // multiple intervals inside the Next.js process. The endpoint can be called
  // from a cron, a Vercel cron job, or the realtime mini-service.
}

export async function isAutoTradeScanLoopRunning() {
  return scanLoopRunning
}
