/**
 * Strategy signal generators.
 *
 * Each strategy takes OHLCV data + params and returns a list of signals.
 * A signal is: { time, index, direction: 'buy'|'sell', entry, sl, tp, reason }
 *
 * Pure functions — no side effects, no DB, no API calls. This makes them
 * trivially testable + reusable for both backtesting and live signal generation.
 */
import { sma, ema, rsi, atr, macd, bollingerBands, findSwings } from '../backtest/indicators'
import { getSymbolInfo, getSMCAnalysis } from '@/lib/mt5/client'

export type Candle = {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type Signal = {
  time: number
  index: number
  direction: 'buy' | 'sell'
  entry: number
  sl: number
  tp: number
  reason: string
  strategy: string
}

export type SignalContext = {
  symbol: string
  candles: Candle[]
  params: Record<string, number | string | boolean>
}

// ────────────────────────────────────────────────────────────────────────────
// Strategy 1: MACD-EMA Trend Follow
// ────────────────────────────────────────────────────────────────────────────
export function macdEmaTrendSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map((c) => c.close)
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const macdFast = Number(params.macdFast) || 12
  const macdSlow = Number(params.macdSlow) || 26
  const macdSignalP = Number(params.macdSignal) || 9
  const emaPeriod = Number(params.emaPeriod) || 100
  const atrPeriod = Number(params.atrPeriod) || 14
  const atrSlMult = Number(params.atrSlMult) || 1.5
  const atrTpMult = Number(params.atrTpMult) || 3.0

  const { macd: macdLine, signal: signalLine } = macd(closes, macdFast, macdSlow, macdSignalP)
  const emaLine = ema(closes, emaPeriod)
  const atrLine = atr(highs, lows, closes, atrPeriod)

  const signals: Signal[] = []
  for (let i = 2; i < candles.length; i++) {
    if (isNaN(macdLine[i]) || isNaN(signalLine[i]) || isNaN(emaLine[i]) || isNaN(atrLine[i])) continue
    // Bullish cross: MACD crosses above signal
    const crossUp = macdLine[i - 1] <= signalLine[i - 1] && macdLine[i] > signalLine[i]
    // Bearish cross: MACD crosses below signal
    const crossDown = macdLine[i - 1] >= signalLine[i - 1] && macdLine[i] < signalLine[i]
    // EMA filter: price must be on correct side
    const aboveEma = candles[i].close > emaLine[i]
    const belowEma = candles[i].close < emaLine[i]
    const a = atrLine[i]
    const entry = candles[i].close

    if (crossUp && aboveEma) {
      signals.push({
        time: candles[i].time,
        index: i,
        direction: 'buy',
        entry,
        sl: entry - a * atrSlMult,
        tp: entry + a * atrTpMult,
        reason: `MACD bullish cross above signal, price above EMA(${emaPeriod})`,
        strategy: 'macd_ema_trend',
      })
    } else if (crossDown && belowEma) {
      signals.push({
        time: candles[i].time,
        index: i,
        direction: 'sell',
        entry,
        sl: entry + a * atrSlMult,
        tp: entry - a * atrTpMult,
        reason: `MACD bearish cross below signal, price below EMA(${emaPeriod})`,
        strategy: 'macd_ema_trend',
      })
    }
  }
  return signals
}

// ────────────────────────────────────────────────────────────────────────────
// Strategy 2: BB-RSI Mean Reversion
// ────────────────────────────────────────────────────────────────────────────
export function bbRsiMeanReversionSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map((c) => c.close)
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const bbPeriod = Number(params.bbPeriod) || 20
  const bbStd = Number(params.bbStd) || 2.0
  const rsiPeriod = Number(params.rsiPeriod) || 14
  const rsiOversold = Number(params.rsiOversold) || 30
  const rsiOverbought = Number(params.rsiOverbought) || 70

  const { middle, upper, lower } = bollingerBands(closes, bbPeriod, bbStd)
  const rsiLine = rsi(closes, rsiPeriod)
  const atrLine = atr(highs, lows, closes, 14)

  const signals: Signal[] = []
  for (let i = 3; i < candles.length; i++) {
    if (isNaN(rsiLine[i]) || isNaN(lower[i]) || isNaN(upper[i]) || isNaN(middle[i]) || isNaN(atrLine[i])) continue
    // Long setup: prev bar RSI<oversold AND prev close below lower BB AND current close above prev close (bounce confirmation)
    const longSetup =
      rsiLine[i - 1] < rsiOversold &&
      candles[i - 1].close < lower[i - 1] &&
      candles[i].close > candles[i - 1].close
    // Short setup
    const shortSetup =
      rsiLine[i - 1] > rsiOverbought &&
      candles[i - 1].close > upper[i - 1] &&
      candles[i].close < candles[i - 1].close

    const entry = candles[i].close
    const a = atrLine[i]

    if (longSetup) {
      signals.push({
        time: candles[i].time,
        index: i,
        direction: 'buy',
        entry,
        sl: entry - a * 1.0,
        tp: middle[i],
        reason: `RSI(${rsiPeriod})=${rsiLine[i - 1].toFixed(1)} oversold + close below lower BB + bounce`,
        strategy: 'bb_rsi_mean_reversion',
      })
    } else if (shortSetup) {
      signals.push({
        time: candles[i].time,
        index: i,
        direction: 'sell',
        entry,
        sl: entry + a * 1.0,
        tp: middle[i],
        reason: `RSI(${rsiPeriod})=${rsiLine[i - 1].toFixed(1)} overbought + close above upper BB + rejection`,
        strategy: 'bb_rsi_mean_reversion',
      })
    }
  }
  return signals
}

// ────────────────────────────────────────────────────────────────────────────
// Strategy 3: SMC Order Block Retest
// ────────────────────────────────────────────────────────────────────────────
// Uses the SMC analysis from the sidecar (cached per bar via the analyzer).
// For backtesting we recompute the SMC analysis once on the full history,
// then walk forward looking for retest entries.
export function smcObRetestSignals(ctx: SignalContext, smcData?: any): Signal[] {
  const { candles, params, symbol } = ctx
  if (!smcData || !smcData.order_blocks) return []
  const requireBOS = params.requireBOS !== false
  const obMaxAgeBars = Number(params.obMaxAgeBars) || 50
  const slBufferPct = Number(params.slBufferPct) || 0.1
  const swingLength = Number(params.swingLength) || 10

  // Get the time → index map
  const timeToIdx = new Map<number, number>()
  candles.forEach((c, i) => timeToIdx.set(c.time, i))

  // Find OBs with timestamps
  const signals: Signal[] = []
  // For each candle, find OBs that are:
  //   1. Active (unmitigated)
  //   2. Within obMaxAgeBars of the current candle
  //   3. Price is retesting the OB zone
  for (let i = 5; i < candles.length; i++) {
    const candle = candles[i]
    const candleTime = candle.time
    // Find OBs that fired in the past obMaxAgeBars bars
    const candidateOBs = smcData.order_blocks.filter((ob: any) => {
      if (ob.mitigated) return false
      const obTime = new Date(ob.time).getTime() / 1000
      const obIdx = timeToIdx.get(obTime)
      if (obIdx === undefined) return false
      const ageBars = i - obIdx
      return ageBars > 0 && ageBars <= obMaxAgeBars
    })
    for (const ob of candidateOBs) {
      const isBullOB = ob.direction === 'bullish'
      const inZone = candle.low <= ob.top && candle.high >= ob.bottom
      if (!inZone) continue
      // Check BOS confirmation if required
      if (requireBOS) {
        const hasBOS = smcData.bos_choch.some((bc: any) => {
          const bcTime = new Date(bc.time).getTime() / 1000
          const bcIdx = timeToIdx.get(bcTime)
          return bcIdx !== undefined && bcIdx < i && bc.direction === ob.direction
        })
        if (!hasBOS) continue
      }
      // Entry at OB top (bullish) or OB bottom (bearish)
      const entry = isBullOB ? ob.bottom : ob.top
      const sl = isBullOB
        ? ob.bottom * (1 - slBufferPct / 100)
        : ob.top * (1 + slBufferPct / 100)
      // Target: 2× the OB size in the trade direction
      const obSize = ob.top - ob.bottom
      const tp = isBullOB ? entry + obSize * 2 : entry - obSize * 2
      signals.push({
        time: candleTime,
        index: i,
        direction: isBullOB ? 'buy' : 'sell',
        entry,
        sl,
        tp,
        reason: `${isBullOB ? 'Bullish' : 'Bearish'} OB retest (${ob.percentage?.toFixed(0)}% strength)`,
        strategy: 'smc_ob_retest',
      })
      break // only one signal per bar
    }
  }
  return signals
}

// ────────────────────────────────────────────────────────────────────────────
// Strategy 4: Opening Range Breakout (ORB)
// ────────────────────────────────────────────────────────────────────────────
export function orbHybridSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const rangeMinutes = Number(params.rangeMinutes) || 60
  const session = String(params.session || 'london')
  const expansionMult = Number(params.expansionMult) || 1.2
  const allowFailureTrade = params.allowFailureTrade !== false

  // Session start times in UTC (rough — adjust per broker)
  const sessionStartHour = session === 'london' ? 7 : 12 // London 07:00 UTC, NY 12:00 UTC (07:00 EST)
  const rangeMs = rangeMinutes * 60_000

  // Group candles by day
  const byDay = new Map<string, Candle[]>()
  for (const c of candles) {
    const d = new Date(c.time * 1000)
    const dayKey = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`
    if (!byDay.has(dayKey)) byDay.set(dayKey, [])
    byDay.get(dayKey)!.push(c)
  }

  const signals: Signal[] = []
  for (const [, dayCandles] of byDay) {
    // Find session start candle
    const startIdx = dayCandles.findIndex((c) => {
      const d = new Date(c.time * 1000)
      return d.getUTCHours() === sessionStartHour && d.getUTCMinutes() === 0
    })
    if (startIdx < 0) continue
    const startTime = dayCandles[startIdx].time * 1000
    const endTime = startTime + rangeMs
    // Collect range candles
    const rangeCandles = dayCandles.filter((c) => c.time * 1000 >= startTime && c.time * 1000 < endTime)
    if (rangeCandles.length < 3) continue
    const rangeHigh = Math.max(...rangeCandles.map((c) => c.high))
    const rangeLow = Math.min(...rangeCandles.map((c) => c.low))
    const rangeSize = rangeHigh - rangeLow
    // Look for breakout in the candles after the range
    const postRangeCandles = dayCandles.filter((c) => c.time * 1000 >= endTime)
    let triggered = false
    for (const c of postRangeCandles) {
      if (triggered) break
      // Bullish breakout: close above rangeHigh + expansion
      const bullBreak = c.close > rangeHigh + rangeSize * (expansionMult - 1) * 0.5
      const bearBreak = c.close < rangeLow - rangeSize * (expansionMult - 1) * 0.5
      if (bullBreak) {
        const i = candles.indexOf(c)
        signals.push({
          time: c.time,
          index: i,
          direction: 'buy',
          entry: c.close,
          sl: rangeLow,
          tp: c.close + rangeSize * 2,
          reason: `Bullish ORB: range ${rangeHigh.toFixed(5)}-${rangeLow.toFixed(5)} broken up`,
          strategy: 'orb_hybrid',
        })
        triggered = true
      } else if (bearBreak) {
        const i = candles.indexOf(c)
        signals.push({
          time: c.time,
          index: i,
          direction: 'sell',
          entry: c.close,
          sl: rangeHigh,
          tp: c.close - rangeSize * 2,
          reason: `Bearish ORB: range ${rangeHigh.toFixed(5)}-${rangeLow.toFixed(5)} broken down`,
          strategy: 'orb_hybrid',
        })
        triggered = true
      }
    }
    // Failure trade: price breaks out one way then reverses to break the other side
    if (!triggered && allowFailureTrade && postRangeCandles.length > 5) {
      // Look for: candle that broke above range high, then next candle closes below range low
      for (let i = 1; i < postRangeCandles.length; i++) {
        const prev = postRangeCandles[i - 1]
        const cur = postRangeCandles[i]
        if (prev.high > rangeHigh && cur.close < rangeLow) {
          const ci = candles.indexOf(cur)
          signals.push({
            time: cur.time,
            index: ci,
            direction: 'sell',
            entry: cur.close,
            sl: rangeHigh,
            tp: cur.close - rangeSize * 1.5,
            reason: `ORB failure trade: false breakout up, reversed below range low`,
            strategy: 'orb_hybrid',
          })
          break
        }
        if (prev.low < rangeLow && cur.close > rangeHigh) {
          const ci = candles.indexOf(cur)
          signals.push({
            time: cur.time,
            index: ci,
            direction: 'buy',
            entry: cur.close,
            sl: rangeLow,
            tp: cur.close + rangeSize * 1.5,
            reason: `ORB failure trade: false breakout down, reversed above range high`,
            strategy: 'orb_hybrid',
          })
          break
        }
      }
    }
  }
  return signals
}

// ────────────────────────────────────────────────────────────────────────────
// Dispatcher
// ────────────────────────────────────────────────────────────────────────────
export type SignalGenerator = (ctx: SignalContext, extra?: any) => Signal[]

export const SIGNAL_GENERATORS: Record<string, SignalGenerator> = {
  macd_ema_trend: macdEmaTrendSignals,
  bb_rsi_mean_reversion: bbRsiMeanReversionSignals,
  smc_ob_retest: smcObRetestSignals,
  orb_hybrid: orbHybridSignals,
}

export async function generateSignalsForStrategy(
  strategyId: string,
  symbol: string,
  params: Record<string, number | string | boolean>,
  timeframe: string = 'H1',
  count: number = 500
): Promise<Signal[]> {
  const gen = SIGNAL_GENERATORS[strategyId]
  if (!gen) throw new Error(`Unknown strategy: ${strategyId}`)
  // Fetch candles
  const res = await fetch(`/api/mt5/candles?symbol=${symbol}&timeframe=${timeframe}&count=${count}`)
  const data = await res.json()
  const candles: Candle[] = data.candles || []
  if (candles.length < 30) return []
  const ctx: SignalContext = { symbol, candles, params }
  // For SMC strategy, also fetch SMC analysis
  if (strategyId === 'smc_ob_retest') {
    const smcRes = await fetch(`/api/smc/analyze?symbol=${symbol}&timeframe=${timeframe}&count=${count}`)
    const smcData = await smcRes.json()
    return gen(ctx, smcData)
  }
  return gen(ctx)
}
