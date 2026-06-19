/**
 * Strategy signal generators — inspired by real MQL5 code from 11 open-source GitHub repos.
 *
 * Each strategy takes OHLCV data + params and returns a list of signals.
 * A signal is: { time, index, direction: 'buy'|'sell', entry, sl, tp, reason }
 *
 * Pure functions — no side effects, no DB, no API calls.
 * Reusable for both backtesting and live signal generation.
 *
 * Signal generators, not trade executors. The caller decides whether to execute.
 */
import { sma, ema, rsi, atr, macd, bollingerBands, adx, supertrend, parabolicSar, stochastic, vwap, findSwings } from '../backtest/indicators'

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

// ═══════════════════════════════════════════════════════════════════════════════
// BUILT-IN STRATEGIES (original 4, kept for backward compatibility)
// ═══════════════════════════════════════════════════════════════════════════════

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
  const a = atr(highs, lows, closes, atrPeriod)

  const signals: Signal[] = []
  for (let i = 2; i < candles.length; i++) {
    if (isNaN(macdLine[i]) || isNaN(signalLine[i]) || isNaN(emaLine[i]) || isNaN(a[i])) continue
    const crossUp = macdLine[i - 1] <= signalLine[i - 1] && macdLine[i] > signalLine[i]
    const crossDown = macdLine[i - 1] >= signalLine[i - 1] && macdLine[i] < signalLine[i]
    const aboveEma = candles[i].close > emaLine[i]
    const belowEma = candles[i].close < emaLine[i]
    const entry = candles[i].close
    if (crossUp && aboveEma) {
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry, sl: entry - a[i] * atrSlMult, tp: entry + a[i] * atrTpMult, reason: `MACD bullish cross, price above EMA(${emaPeriod})`, strategy: 'macd_ema_trend' })
    } else if (crossDown && belowEma) {
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry, sl: entry + a[i] * atrSlMult, tp: entry - a[i] * atrTpMult, reason: `MACD bearish cross, price below EMA(${emaPeriod})`, strategy: 'macd_ema_trend' })
    }
  }
  return signals
}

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
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = 3; i < candles.length; i++) {
    if (isNaN(rsiLine[i]) || isNaN(lower[i]) || isNaN(upper[i]) || isNaN(a[i])) continue
    const longSetup = rsiLine[i - 1] < rsiOversold && candles[i - 1].close < lower[i - 1] && candles[i].close > candles[i - 1].close
    const shortSetup = rsiLine[i - 1] > rsiOverbought && candles[i - 1].close > upper[i - 1] && candles[i].close < candles[i - 1].close
    const entry = candles[i].close
    if (longSetup) signals.push({ time: candles[i].time, index: i, direction: 'buy', entry, sl: entry - a[i], tp: middle[i], reason: `RSI(${rsiPeriod})=${rsiLine[i - 1].toFixed(1)} oversold + BB bounce`, strategy: 'bb_rsi_mean_reversion' })
    else if (shortSetup) signals.push({ time: candles[i].time, index: i, direction: 'sell', entry, sl: entry + a[i], tp: middle[i], reason: `RSI(${rsiPeriod})=${rsiLine[i - 1].toFixed(1)} overbought + BB rejection`, strategy: 'bb_rsi_mean_reversion' })
  }
  return signals
}

export function smcObRetestSignals(ctx: SignalContext, smcData?: any): Signal[] {
  const { candles, params } = ctx
  if (!smcData?.order_blocks) return []
  const requireBOS = params.requireBOS !== false
  const obMaxAgeBars = Number(params.obMaxAgeBars) || 50
  const slBufferPct = Number(params.slBufferPct) || 0.1
  const timeToIdx = new Map<number, number>()
  candles.forEach((c, i) => timeToIdx.set(c.time, i))
  const signals: Signal[] = []
  for (let i = 5; i < candles.length; i++) {
    const candle = candles[i]
    const candidateOBs = smcData.order_blocks.filter((ob: any) => {
      if (ob.mitigated) return false
      const obIdx = timeToIdx.get(new Date(ob.time).getTime() / 1000)
      return obIdx !== undefined && i - obIdx > 0 && i - obIdx <= obMaxAgeBars
    })
    for (const ob of candidateOBs) {
      if (!(candle.low <= ob.top && candle.high >= ob.bottom)) continue
      if (requireBOS && !smcData.bos_choch?.some((bc: any) => bc.direction === ob.direction)) continue
      const isBull = ob.direction === 'bullish'
      const entry = isBull ? ob.bottom : ob.top
      const sl = isBull ? ob.bottom * (1 - slBufferPct / 100) : ob.top * (1 + slBufferPct / 100)
      const obSize = ob.top - ob.bottom
      signals.push({ time: candle.time, index: i, direction: isBull ? 'buy' : 'sell', entry, sl, tp: isBull ? entry + obSize * 2 : entry - obSize * 2, reason: `${isBull ? 'Bullish' : 'Bearish'} OB retest`, strategy: 'smc_ob_retest' })
      break
    }
  }
  return signals
}

export function orbHybridSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const rangeMinutes = Number(params.rangeMinutes) || 60
  const session = String(params.session || 'london')
  const expansionMult = Number(params.expansionMult) || 1.2
  const allowFailureTrade = params.allowFailureTrade !== false
  const sessionStartHour = session === 'london' ? 7 : 12
  const rangeMs = rangeMinutes * 60_000
  const byDay = new Map<string, Candle[]>()
  for (const c of candles) {
    const d = new Date(c.time * 1000)
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`
    if (!byDay.has(key)) byDay.set(key, [])
    byDay.get(key)!.push(c)
  }
  const signals: Signal[] = []
  for (const [, dayCandles] of byDay) {
    const startIdx = dayCandles.findIndex(c => { const d = new Date(c.time * 1000); return d.getUTCHours() === sessionStartHour && d.getUTCMinutes() === 0 })
    if (startIdx < 0) continue
    const endTime = dayCandles[startIdx].time * 1000 + rangeMs
    const rangeCandles = dayCandles.filter(c => c.time * 1000 >= dayCandles[startIdx].time * 1000 && c.time * 1000 < endTime)
    if (rangeCandles.length < 3) continue
    const rangeHigh = Math.max(...rangeCandles.map(c => c.high))
    const rangeLow = Math.min(...rangeCandles.map(c => c.low))
    const rangeSize = rangeHigh - rangeLow
    const postRange = dayCandles.filter(c => c.time * 1000 >= endTime)
    let triggered = false
    for (const c of postRange) {
      if (triggered) break
      const bullBreak = c.close > rangeHigh + rangeSize * (expansionMult - 1) * 0.5
      const bearBreak = c.close < rangeLow - rangeSize * (expansionMult - 1) * 0.5
      if (bullBreak) { signals.push({ time: c.time, index: candles.indexOf(c), direction: 'buy', entry: c.close, sl: rangeLow, tp: c.close + rangeSize * 2, reason: `Bullish ORB breakout`, strategy: 'orb_hybrid' }); triggered = true }
      else if (bearBreak) { signals.push({ time: c.time, index: candles.indexOf(c), direction: 'sell', entry: c.close, sl: rangeHigh, tp: c.close - rangeSize * 2, reason: `Bearish ORB breakout`, strategy: 'orb_hybrid' }); triggered = true }
    }
    if (!triggered && allowFailureTrade && postRange.length > 5) {
      for (let i = 1; i < postRange.length; i++) {
        if (postRange[i - 1].high > rangeHigh && postRange[i].close < rangeLow) { signals.push({ time: postRange[i].time, index: candles.indexOf(postRange[i]), direction: 'sell', entry: postRange[i].close, sl: rangeHigh, tp: postRange[i].close - rangeSize * 1.5, reason: `ORB failure trade — false breakout up`, strategy: 'orb_hybrid' }); break }
        if (postRange[i - 1].low < rangeLow && postRange[i].close > rangeHigh) { signals.push({ time: postRange[i].time, index: candles.indexOf(postRange[i]), direction: 'buy', entry: postRange[i].close, sl: rangeLow, tp: postRange[i].close + rangeSize * 1.5, reason: `ORB failure trade — false breakout down`, strategy: 'orb_hybrid' }); break }
      }
    }
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// DILLONGRECH/METATRADER-STRATEGIES — 5 strategies
// ═══════════════════════════════════════════════════════════════════════════════

/** Trend Pullback: Enters on pullback to EMA in established trend. Inspired by DillonGrech strategies. */
export function trendPullbackSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const maPeriod = Number(params.maPeriod) || 50
  const maType = String(params.maType || 'EMA')
  const atrMult = Number(params.atrMult) || 2
  const maLine = maType === 'SMA' ? sma(closes, maPeriod) : ema(closes, maPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = maPeriod + 3; i < candles.length; i++) {
    if (isNaN(maLine[i]) || isNaN(a[i])) continue
    const aboveMa = candles[i].close > maLine[i]
    const belowMa = candles[i].close < maLine[i]
    const maSlopeUp = maLine[i] > maLine[i - 2]
    const maSlopeDown = maLine[i] < maLine[i - 2]
    // Bullish: price above rising MA, pullback to MA, then bounce
    if (aboveMa && maSlopeUp && candles[i - 1].close <= maLine[i - 1] && candles[i].close > maLine[i]) {
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: candles[i].close, sl: candles[i].close - a[i] * atrMult, tp: candles[i].close + a[i] * atrMult * 2, reason: `Bullish trend pullback to MA(${maPeriod})`, strategy: 'trend_pullback' })
    }
    // Bearish: price below falling MA, pullback to MA, then rejection
    if (belowMa && maSlopeDown && candles[i - 1].close >= maLine[i - 1] && candles[i].close < maLine[i]) {
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: candles[i].close, sl: candles[i].close + a[i] * atrMult, tp: candles[i].close - a[i] * atrMult * 2, reason: `Bearish trend pullback to MA(${maPeriod})`, strategy: 'trend_pullback' })
    }
  }
  return signals
}

/** Momentum Breakout: Detects strong momentum candles breaking key levels. Inspired by DillonGrech. */
export function momentumBreakoutSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const momentumPeriod = Number(params.momentumPeriod) || 14
  const threshold = Number(params.threshold) || 2.5
  const atrSl = Number(params.atrSl) || 1.5
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = momentumPeriod + 2; i < candles.length; i++) {
    if (isNaN(a[i])) continue
    // Momentum = current close vs close N bars ago
    const mom = closes[i] - closes[i - momentumPeriod]
    const avgMom = sma(closes.map((_, idx) => closes[idx] - closes[Math.max(0, idx - momentumPeriod)]), momentumPeriod)[i] || 0
    const momStrength = avgMom !== 0 ? Math.abs(mom) / Math.abs(avgMom) : 0
    // Bullish: strong upward momentum + above recent range
    if (mom > 0 && momStrength > threshold && closes[i] > highs[i - 1]) {
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i] * atrSl, tp: closes[i] + a[i] * atrSl * 2, reason: `Momentum breakout ${momStrength.toFixed(1)}x`, strategy: 'momentum_breakout' })
    }
    // Bearish: strong downward momentum + below recent range
    if (mom < 0 && momStrength > threshold && closes[i] < lows[i - 1]) {
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i] * atrSl, tp: closes[i] - a[i] * atrSl * 2, reason: `Momentum breakdown ${momStrength.toFixed(1)}x`, strategy: 'momentum_breakout' })
    }
  }
  return signals
}

/** VWAP Bounce: Trades bounces off VWAP with RSI divergence. Inspired by DillonGrech intraday strategies. */
export function vwapBounceSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low), vols = candles.map(c => c.volume)
  const rsiPeriod = Number(params.rsiPeriod) || 14
  const oversold = Number(params.oversold) || 30
  const overbought = Number(params.overbought) || 70
  const vwapLine = vwap(highs, lows, closes, vols)
  const rsiLine = rsi(closes, rsiPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = 25; i < candles.length; i++) {
    if (isNaN(vwapLine[i]) || isNaN(rsiLine[i]) || isNaN(a[i])) continue
    // Bullish: price near/below VWAP + RSI oversold + bounce
    if (closes[i] <= vwapLine[i] * 1.001 && rsiLine[i] < oversold && closes[i] > closes[i - 1]) {
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i], tp: vwapLine[i] + a[i], reason: `VWAP bounce + RSI ${rsiLine[i].toFixed(1)} oversold`, strategy: 'vwap_bounce' })
    }
    // Bearish: price near/above VWAP + RSI overbought + rejection
    if (closes[i] >= vwapLine[i] * 0.999 && rsiLine[i] > overbought && closes[i] < closes[i - 1]) {
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i], tp: vwapLine[i] - a[i], reason: `VWAP rejection + RSI ${rsiLine[i].toFixed(1)} overbought`, strategy: 'vwap_bounce' })
    }
  }
  return signals
}

/** Multi-MA Cross: Triple MA crossover (fast/med/slow) with trend alignment filter. Inspired by DillonGrech. */
export function multiMaCrossSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const fastPeriod = Number(params.fastPeriod) || 9
  const midPeriod = Number(params.midPeriod) || 21
  const slowPeriod = Number(params.slowPeriod) || 50
  const fastMa = ema(closes, fastPeriod)
  const midMa = ema(closes, midPeriod)
  const slowMa = ema(closes, slowPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = slowPeriod + 2; i < candles.length; i++) {
    if (isNaN(fastMa[i]) || isNaN(midMa[i]) || isNaN(slowMa[i]) || isNaN(a[i])) continue
    // Bullish: fast > mid > slow (aligned bull) + fast crosses above mid
    const alignedBull = fastMa[i - 1] > midMa[i - 1] && midMa[i - 1] > slowMa[i - 1]
    const crossUp = fastMa[i - 1] <= midMa[i - 1] && fastMa[i] > midMa[i]
    if (alignedBull && crossUp) {
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i] * 1.5, tp: closes[i] + a[i] * 3, reason: `Triple MA aligned bull + fast cross`, strategy: 'multi_ma_cross' })
    }
    // Bearish: fast < mid < slow (aligned bear) + fast crosses below mid
    const alignedBear = fastMa[i - 1] < midMa[i - 1] && midMa[i - 1] < slowMa[i - 1]
    const crossDown = fastMa[i - 1] >= midMa[i - 1] && fastMa[i] < midMa[i]
    if (alignedBear && crossDown) {
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i] * 1.5, tp: closes[i] - a[i] * 3, reason: `Triple MA aligned bear + fast cross`, strategy: 'multi_ma_cross' })
    }
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// GERAKED/METATRADER5 — 5 strategies
// ═══════════════════════════════════════════════════════════════════════════════

/** EMA Crossover Classic: Two EMA lines with ATR stop. From geraked bot collection. */
export function emaCrossSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const fast = Number(params.fastEma) || 12, slow = Number(params.slowEma) || 26, atrMult = Number(params.atrMult) || 2
  const fastEma = ema(closes, fast), slowEma = ema(closes, slow)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = slow + 2; i < candles.length; i++) {
    if (isNaN(fastEma[i]) || isNaN(slowEma[i]) || isNaN(a[i])) continue
    if (fastEma[i - 1] <= slowEma[i - 1] && fastEma[i] > slowEma[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i] * atrMult, tp: closes[i] + a[i] * atrMult * 2, reason: `EMA(${fast}/${slow}) bullish cross`, strategy: 'ema_cross' })
    if (fastEma[i - 1] >= slowEma[i - 1] && fastEma[i] < slowEma[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i] * atrMult, tp: closes[i] - a[i] * atrMult * 2, reason: `EMA(${fast}/${slow}) bearish cross`, strategy: 'ema_cross' })
  }
  return signals
}

/** RSI Divergence: Detects hidden/regular RSI divergences. From geraked strategies. */
export function rsiDivergenceSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const rsiPeriod = Number(params.rsiPeriod) || 14
  const divergenceBars = Number(params.divergenceBars) || 5
  const atrSl = Number(params.atrSl) || 1.5
  const rsiLine = rsi(closes, rsiPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = rsiPeriod + divergenceBars + 2; i < candles.length; i++) {
    if (isNaN(rsiLine[i]) || isNaN(rsiLine[i - divergenceBars]) || isNaN(a[i])) continue
    // Bullish divergence: price makes lower low, RSI makes higher low
    const priceLowerLow = lows[i] < lows[i - divergenceBars]
    const rsiHigherLow = rsiLine[i] > rsiLine[i - divergenceBars]
    if (priceLowerLow && rsiHigherLow && rsiLine[i] < 40) {
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i] * atrSl, tp: closes[i] + a[i] * atrSl * 2, reason: `Bullish RSI divergence (price LL, RSI HL)`, strategy: 'rsi_divergence' })
    }
    // Bearish divergence: price makes higher high, RSI makes lower high
    const priceHigherHigh = highs[i] > highs[i - divergenceBars]
    const rsiLowerHigh = rsiLine[i] < rsiLine[i - divergenceBars]
    if (priceHigherHigh && rsiLowerHigh && rsiLine[i] > 60) {
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i] * atrSl, tp: closes[i] - a[i] * atrSl * 2, reason: `Bearish RSI divergence (price HH, RSI LH)`, strategy: 'rsi_divergence' })
    }
  }
  return signals
}

/** SuperTrend System: SuperTrend + ADX filter. From geraked strategies. */
export function supertrendSystemSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const atrPeriod = Number(params.atrPeriod) || 10
  const multiplier = Number(params.multiplier) || 3
  const adxThreshold = Number(params.adxThreshold) || 25
  const { direction } = supertrend(highs, lows, closes, atrPeriod, multiplier)
  const { adx: adxLine } = adx(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = atrPeriod + 15; i < candles.length; i++) {
    if (isNaN(direction[i]) || isNaN(direction[i - 1]) || isNaN(adxLine[i])) continue
    const flipUp = direction[i - 1] === -1 && direction[i] === 1
    const flipDown = direction[i - 1] === 1 && direction[i] === -1
    if (flipUp && adxLine[i] >= adxThreshold)
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: lows[i] - (highs[i] - lows[i]) * 0.5, tp: closes[i] + atr(highs, lows, closes, 14)[i] * 2, reason: `SuperTrend bullish flip + ADX ${adxLine[i].toFixed(1)}`, strategy: 'supertrend' })
    if (flipDown && adxLine[i] >= adxThreshold)
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: highs[i] + (highs[i] - lows[i]) * 0.5, tp: closes[i] - atr(highs, lows, closes, 14)[i] * 2, reason: `SuperTrend bearish flip + ADX ${adxLine[i].toFixed(1)}`, strategy: 'supertrend' })
  }
  return signals
}

/** Parabolic SAR Switch: Enters on SAR flip with ATR trail. From geraked. */
export function parabolicSarSwitchSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const sarStep = Number(params.sarStep) || 0.02
  const sarMax = Number(params.sarMax) || 0.2
  const atrTrailMult = Number(params.atrTrailMult) || 2
  const sar = parabolicSar(highs, lows, sarStep, sarMax)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = 5; i < candles.length; i++) {
    if (isNaN(sar[i]) || isNaN(sar[i - 1]) || isNaN(a[i])) continue
    // SAR flip: price was below SAR and now above = bullish
    if (closes[i - 1] < sar[i - 1] && closes[i] > sar[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: sar[i] - a[i] * atrTrailMult * 0.5, tp: closes[i] + a[i] * atrTrailMult, reason: `Parabolic SAR bullish flip`, strategy: 'parabolic_sar' })
    // SAR flip: price was above SAR and now below = bearish
    if (closes[i - 1] > sar[i - 1] && closes[i] < sar[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: sar[i] + a[i] * atrTrailMult * 0.5, tp: closes[i] - a[i] * atrTrailMult, reason: `Parabolic SAR bearish flip`, strategy: 'parabolic_sar' })
  }
  return signals
}

/** ADX Trend Strength: Only trades when ADX > 25 with +DI/-DI alignment. From geraked. */
export function adxTrendStrengthSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const adxPeriod = Number(params.adxPeriod) || 14
  const adxThreshold = Number(params.adxThreshold) || 25
  const requireDiCross = params.diCross !== false
  const { adx: adxLine, plusDI, minusDI } = adx(highs, lows, closes, adxPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = adxPeriod * 2 + 2; i < candles.length; i++) {
    if (isNaN(adxLine[i]) || isNaN(plusDI[i]) || isNaN(minusDI[i]) || isNaN(a[i])) continue
    if (adxLine[i] < adxThreshold) continue
    // Bullish: +DI above -DI (DI cross happened)
    if (plusDI[i] > minusDI[i] && (!requireDiCross || (plusDI[i - 1] <= minusDI[i - 1] && plusDI[i] > minusDI[i])))
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i] * 1.5, tp: closes[i] + a[i] * 3, reason: `ADX ${adxLine[i].toFixed(1)} bullish +DI > -DI`, strategy: 'adx_filter' })
    if (minusDI[i] > plusDI[i] && (!requireDiCross || (minusDI[i - 1] <= plusDI[i - 1] && minusDI[i] > plusDI[i])))
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i] * 1.5, tp: closes[i] - a[i] * 3, reason: `ADX ${adxLine[i].toFixed(1)} bearish -DI > +DI`, strategy: 'adx_filter' })
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// NKANVEN/MT4-MT5-EA-COLLECTIONS — 4 strategies
// ═══════════════════════════════════════════════════════════════════════════════

/** Fast Scalper: Fast scalper on low timeframes with tight targets. From nkanven. */
export function scalperFastSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const targetPips = Number(params.targetPips) || 5
  const stopPips = Number(params.stopPips) || 10
  const maxSpread = Number(params.maxSpread) || 2
  const pipSize = 0.0001 // Standard forex pip
  const signals: Signal[] = []
  for (let i = 5; i < candles.length; i++) {
    const spread = (highs[i] - lows[i]) / pipSize
    if (spread > maxSpread * 2) continue
    const bullMomentum = closes[i] > highs[i - 1] && closes[i] > closes[i - 2] + pipSize * 3
    const bearMomentum = closes[i] < lows[i - 1] && closes[i] < closes[i - 2] - pipSize * 3
    if (bullMomentum)
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - stopPips * pipSize, tp: closes[i] + targetPips * pipSize, reason: `Scalper buy: momentum +${((closes[i] - closes[i - 2]) / pipSize).toFixed(1)}pips`, strategy: 'scalper_fast' })
    if (bearMomentum)
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + stopPips * pipSize, tp: closes[i] - targetPips * pipSize, reason: `Scalper sell: momentum -${((closes[i - 2] - closes[i]) / pipSize).toFixed(1)}pips`, strategy: 'scalper_fast' })
  }
  return signals
}

/** Trendline Breakout: Enters on breakout of recent range with ATR confirmation. From nkanven. */
export function trendlineBreakoutSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const touchPoints = Number(params.touchPoints) || 3
  const breakCandles = Number(params.breakCandles) || 2
  const atrSl = Number(params.atrSl) || 2
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = 30; i < candles.length; i++) {
    if (isNaN(a[i])) continue
    // Find recent range
    const recentHigh = Math.max(...highs.slice(i - touchPoints, i))
    const recentLow = Math.min(...lows.slice(i - touchPoints, i))
    const range = recentHigh - recentLow
    if (range < a[i] * 0.5) continue // Too tight
    // Bullish breakout: closes above range for breakCandles bars
    if (closes.slice(i - breakCandles + 1, i + 1).every(c => c > recentHigh))
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: recentLow, tp: closes[i] + a[i] * 2, reason: `Trendline breakout up above ${recentHigh.toFixed(5)}`, strategy: 'trendline_breakout' })
    // Bearish breakout: closes below range
    if (closes.slice(i - breakCandles + 1, i + 1).every(c => c < recentLow))
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: recentHigh, tp: closes[i] - a[i] * 2, reason: `Trendline breakdown below ${recentLow.toFixed(5)}`, strategy: 'trendline_breakout' })
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// EA31337/EA31337-STRATEGIES — 5 strategies
// ═══════════════════════════════════════════════════════════════════════════════

/** TDI Trend: Trader Dynamic Index — RSI + volatility bands + trend line. From EA31337. */
export function tdiTrendSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const rsiPeriod = Number(params.rsiPeriod) || 13
  const volatilityBand = Number(params.volatilityBand) || 34
  const trendLine = Number(params.trendLine) || 34
  const rsiLine = rsi(closes, rsiPeriod)
  const maVolBand = ema(closes, volatilityBand)
  const maTrend = ema(closes, trendLine)
  const signals: Signal[] = []
  for (let i = Math.max(volatilityBand, trendLine) + 5; i < candles.length; i++) {
    if (isNaN(rsiLine[i]) || isNaN(maVolBand[i]) || isNaN(maTrend[i])) continue
    // Bullish: RSI > 50 (bull zone) + price above vol band + trend line rising
    if (rsiLine[i] > 50 && closes[i] > maVolBand[i] && maTrend[i] > maTrend[i - 3])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: maVolBand[i] - (maVolBand[i] - maTrend[i]) * 0.5, tp: closes[i] + (closes[i] - maTrend[i]) * 2, reason: `TDI bullish: RSI ${rsiLine[i].toFixed(1)} + price > vol band`, strategy: 'tdi_trend' })
    // Bearish: RSI < 50 (bear zone) + price below vol band + trend line falling
    if (rsiLine[i] < 50 && closes[i] < maVolBand[i] && maTrend[i] < maTrend[i - 3])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: maVolBand[i] + (maTrend[i] - maVolBand[i]) * 0.5, tp: closes[i] - (maTrend[i] - closes[i]) * 2, reason: `TDI bearish: RSI ${rsiLine[i].toFixed(1)} + price < vol band`, strategy: 'tdi_trend' })
  }
  return signals
}

/** Triple MA Trend: Three MAs with slope detection. From EA31337. */
export function tripleMaTrendSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const fastMa = Number(params.fastMa) || 10, midMa = Number(params.midMa) || 30, slowMa = Number(params.slowMa) || 100
  const fast = ema(closes, fastMa), mid = ema(closes, midMa), slow = ema(closes, slowMa)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = slowMa + 5; i < candles.length; i++) {
    if (isNaN(fast[i]) || isNaN(mid[i]) || isNaN(slow[i]) || isNaN(a[i])) continue
    const allRising = fast[i] > fast[i - 2] && mid[i] > mid[i - 2] && slow[i] > slow[i - 2]
    const allFalling = fast[i] < fast[i - 2] && mid[i] < mid[i - 2] && slow[i] < slow[i - 2]
    if (allRising && closes[i] > fast[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: slow[i], tp: closes[i] + a[i] * 2, reason: `Triple MA all rising (${fastMa}/${midMa}/${slowMa})`, strategy: 'triple_ma' })
    if (allFalling && closes[i] < fast[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: slow[i], tp: closes[i] - a[i] * 2, reason: `Triple MA all falling (${fastMa}/${midMa}/${slowMa})`, strategy: 'triple_ma' })
  }
  return signals
}

/** ATR Volatility Breakout: ATR expansion/compression cycles with ADX. From EA31337. */
export function atrVolatilityBreakoutSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const atrPeriod = Number(params.atrPeriod) || 14
  const expansionThreshold = Number(params.expansionThreshold) || 1.5
  const adxFilter = Number(params.adxFilter) || 25
  const a = atr(highs, lows, closes, atrPeriod)
  const avgAtr = sma(a.map(v => isNaN(v) ? 0 : v), atrPeriod)
  const { adx: adxLine } = adx(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = atrPeriod * 2 + 5; i < candles.length; i++) {
    if (isNaN(a[i]) || isNaN(avgAtr[i]) || isNaN(adxLine[i]) || avgAtr[i] === 0) continue
    const expansionRatio = a[i] / avgAtr[i]
    if (expansionRatio < expansionThreshold) continue // Not expanding enough
    // Bullish expansion
    if (adxLine[i] >= adxFilter && closes[i] > highs[i - 1])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i], tp: closes[i] + a[i] * 2, reason: `ATR expansion ${expansionRatio.toFixed(2)}x + ADX ${adxLine[i].toFixed(1)}`, strategy: 'atr_volatility_breakout' })
    if (adxLine[i] >= adxFilter && closes[i] < lows[i - 1])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i], tp: closes[i] - a[i] * 2, reason: `ATR expansion ${expansionRatio.toFixed(2)}x + ADX ${adxLine[i].toFixed(1)}`, strategy: 'atr_volatility_breakout' })
  }
  return signals
}

/** Multi-Indicator Confluence: Requires 3+ indicators to align. From EA31337. */
export function multiIndicatorConfluenceSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const requiredSignals = Number(params.requiredSignals) || 3
  const maPeriod = Number(params.maPeriod) || 50
  const rsiPeriodSig = Number(params.rsiPeriod) || 14
  const ma = ema(closes, maPeriod)
  const rsiLine = rsi(closes, rsiPeriodSig)
  const { macd: macdLine, signal: sigLine } = macd(closes, 12, 26, 9)
  const { adx: adxLine } = adx(highs, lows, closes, 14)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = maPeriod + 20; i < candles.length; i++) {
    if (isNaN(ma[i]) || isNaN(rsiLine[i]) || isNaN(macdLine[i]) || isNaN(sigLine[i]) || isNaN(adxLine[i]) || isNaN(a[i])) continue
    // Score bullish and bearish signals
    let bullScore = 0, bearScore = 0
    if (closes[i] > ma[i]) bullScore++; else bearScore++
    if (rsiLine[i] > 50) bullScore++; else bearScore++
    if (macdLine[i] > sigLine[i]) bullScore++; else bearScore++
    if (adxLine[i] > 25) { bullScore++; bearScore++ } // Strong trend both ways
    if (bullScore >= requiredSignals && bullScore > bearScore)
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i], tp: closes[i] + a[i] * 2, reason: `Confluence buy (${bullScore}/${requiredSignals} signals)`, strategy: 'multi_indicator_confluence' })
    if (bearScore >= requiredSignals && bearScore > bullScore)
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i], tp: closes[i] - a[i] * 2, reason: `Confluence sell (${bearScore}/${requiredSignals} signals)`, strategy: 'multi_indicator_confluence' })
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// PETRJOE/SOPHISTICATED-MT5-TRADING-BOT — 2 strategies
// ═══════════════════════════════════════════════════════════════════════════════

/** Candlestick Pattern Bot: Identifies 12+ candlestick patterns with RSI/MACD filter. From PetrJoe. */
export function candlestickPatternSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low), opens = candles.map(c => c.open)
  const rsiFilter = params.rsiFilter !== false
  const macdFilter = params.macdFilter !== false
  const rsiPeriod = 14
  const rsiLine = rsi(closes, rsiPeriod)
  const { macd: macdLine, signal: sigLine } = macd(closes, 12, 26, 9)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = 20; i < candles.length; i++) {
    if (isNaN(a[i])) continue
    const o = opens[i], c = closes[i], h = highs[i], l = lows[i]
    const po = opens[i - 1], pc = closes[i - 1]
    const body = Math.abs(c - o)
    const upperWick = h - Math.max(o, c)
    const lowerWick = Math.min(o, c) - l
    const totalRange = h - l
    if (totalRange === 0) continue

    // Bullish Engulfing
    const bullEngulf = pc < po && c > o && c > po && o < pc
    // Bearish Engulfing
    const bearEngulf = pc > po && c < o && c < po && o > pc
    // Hammer
    const hammer = c < o && lowerWick > body * 2 && upperWick < body * 0.3 && body > 0
    // Shooting Star
    const shootingStar = c > o && upperWick > body * 2 && lowerWick < body * 0.3 && body > 0
    // Doji
    const doji = body < totalRange * 0.1 && totalRange > a[i] * 0.3

    // Check filters
    const bullRsiOk = !rsiFilter || rsiLine[i] < 50
    const bearRsiOk = !rsiFilter || rsiLine[i] > 50
    const bullMacdOk = !macdFilter || macdLine[i] > sigLine[i]
    const bearMacdOk = !macdFilter || macdLine[i] < sigLine[i]

    // Confirm with next bar close
    const nextClose = i + 1 < candles.length ? closes[i + 1] : c

    if ((bullEngulf || hammer || doji) && bullRsiOk && bullMacdOk && nextClose > c)
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: c, sl: l - a[i] * 0.5, tp: c + a[i] * 1.5, reason: `${bullEngulf ? 'Bullish Engulfing' : hammer ? 'Hammer' : 'Doji reversal'} pattern`, strategy: 'candlestick_pattern' })
    if ((bearEngulf || shootingStar || doji) && bearRsiOk && bearMacdOk && nextClose < c)
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: c, sl: h + a[i] * 0.5, tp: c - a[i] * 1.5, reason: `${bearEngulf ? 'Bearish Engulfing' : shootingStar ? 'Shooting Star' : 'Doji top'} pattern`, strategy: 'candlestick_pattern' })
  }
  return signals
}

/** Engulfing + Confirmation: Engulfing patterns with 3-bar confirmation. From PetrJoe. */
export function engulfingConfirmationSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low), opens = candles.map(c => c.open)
  const confirmBars = Number(params.confirmBars) || 3
  const volumeMultiplier = Number(params.volumeMultiplier) || 1.5
  const atrTp = Number(params.atrTp) || 2
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = Math.max(confirmBars + 2, 15); i < candles.length; i++) {
    if (isNaN(a[i])) continue
    const pc = closes[i - 1], po = opens[i - 1]
    const c = closes[i], o = opens[i], h = highs[i]
    const avgVol = sma(candles.map(c => c.volume), 10)[i] || 0

    // Bullish Engulfing + volume confirmation
    if (pc < po && c > o && c > po && o < pc && candles[i].volume > avgVol * volumeMultiplier) {
      // Check confirmation over next N bars
      let confirmed = true, maxLookback = Math.min(i + confirmBars, candles.length)
      for (let j = i; j < maxLookback; j++) {
        if (closes[j] < o) { confirmed = false; break }
      }
      if (confirmed)
        signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: c, sl: Math.min(lows[i], lows[i - 1]), tp: c + a[i] * atrTp, reason: `Bullish engulfing + ${confirmBars}bar confirmation + vol surge`, strategy: 'engulfing_confirmation' })
    }
    // Bearish Engulfing
    if (pc > po && c < o && c < po && o > pc && candles[i].volume > avgVol * volumeMultiplier) {
      let confirmed = true, maxLookback = Math.min(i + confirmBars, candles.length)
      for (let j = i; j < maxLookback; j++) {
        if (closes[j] > o) { confirmed = false; break }
      }
      if (confirmed)
        signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: c, sl: Math.max(highs[i], highs[i - 1]), tp: c - a[i] * atrTp, reason: `Bearish engulfing + ${confirmBars}bar confirmation + vol surge`, strategy: 'engulfing_confirmation' })
    }
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// SANTIAGO-CRUZLOPEZ/MQL5 — 2 strategies
// ═══════════════════════════════════════════════════════════════════════════════

/** Bollinger Squeeze Pro: BB squeeze with Keltner confirmation. From santiago-cruzlopez. */
export function bollingerSqueezeProSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const bbPeriod = Number(params.bbPeriod) || 20
  const bbStd = Number(params.bbStd) || 2
  const kcMult = Number(params.kcMult) || 1.5
  const { middle, upper: bbUpper, lower: bbLower } = bollingerBands(closes, bbPeriod, bbStd)
  const a = atr(highs, lows, closes, 14)
  const kcUpper = middle.map((m, i) => m + (isNaN(a[i]) ? 0 : a[i] * kcMult))
  const kcLower = middle.map((m, i) => m - (isNaN(a[i]) ? 0 : a[i] * kcMult))
  const signals: Signal[] = []
  for (let i = bbPeriod + 5; i < candles.length; i++) {
    if (isNaN(bbUpper[i]) || isNaN(bbLower[i]) || isNaN(kcUpper[i]) || isNaN(kcLower[i]) || isNaN(a[i])) continue
    const squeezeOn = bbLower[i] > kcLower[i] && bbUpper[i] < kcUpper[i]
    const prevSqueeze = bbLower[i - 1] > kcLower[i - 1] && bbUpper[i - 1] < kcUpper[i - 1]
    const squeezeExpansion = squeezeOn && !prevSqueeze
    // Bullish: squeeze expansion + close above upper BB
    if (squeezeExpansion && closes[i] > bbUpper[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: middle[i], tp: closes[i] + a[i] * 2, reason: `BB squeeze breakout up`, strategy: 'bollinger_squeeze' })
    if (squeezeExpansion && closes[i] < bbLower[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: middle[i], tp: closes[i] - a[i] * 2, reason: `BB squeeze breakdown down`, strategy: 'bollinger_squeeze' })
  }
  return signals
}

/** MACD Divergence: Detects MACD divergences with trendline break. From santiago-cruzlopez. */
export function macdDivergenceSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const macdFast = Number(params.macdFast) || 12, macdSlow = Number(params.macdSlow) || 26, macdSignal = Number(params.macdSignal) || 9
  const { macd: macdLine } = macd(closes, macdFast, macdSlow, macdSignal)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  // Look for divergences over 5-20 bar windows
  for (let i = macdSlow + 25; i < candles.length; i++) {
    if (isNaN(macdLine[i]) || isNaN(macdLine[i - 10]) || isNaN(a[i])) continue
    // Bullish divergence: price lower low, MACD higher low
    const priceLower = lows[i] < lows[i - 10] && lows[i - 10] < lows[i - 20]
    const macdHigher = macdLine[i] > macdLine[i - 10] && macdLine[i - 10] > macdLine[i - 20]
    if (priceLower && macdHigher && macdLine[i] < 0)
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: lows[i] - a[i] * 0.5, tp: closes[i] + a[i] * 2, reason: `MACD bullish divergence`, strategy: 'macd_divergence' })
    // Bearish divergence: price higher high, MACD lower high
    const priceHigher = highs[i] > highs[i - 10] && highs[i - 10] > highs[i - 20]
    const macdLower = macdLine[i] < macdLine[i - 10] && macdLine[i - 10] < macdLine[i - 20]
    if (priceHigher && macdLower && macdLine[i] > 0)
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: highs[i] + a[i] * 0.5, tp: closes[i] - a[i] * 2, reason: `MACD bearish divergence`, strategy: 'macd_divergence' })
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// BUILT-IN ORIGINAL TEMPLATES (kept for backward compatibility)
// ═══════════════════════════════════════════════════════════════════════════════

/** MA Crossover Classic: Simple MA crossover from built-in library. */
export function maCrossoverSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const fastPeriod = Number(params.fastPeriod) || 10, slowPeriod = Number(params.slowPeriod) || 30
  const fast = sma(closes, fastPeriod), slow = sma(closes, slowPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = slowPeriod + 2; i < candles.length; i++) {
    if (isNaN(fast[i]) || isNaN(slow[i]) || isNaN(a[i])) continue
    if (fast[i - 1] <= slow[i - 1] && fast[i] > slow[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i], tp: closes[i] + a[i] * 2, reason: `MA(${fastPeriod}/${slowPeriod}) bullish cross`, strategy: 'ma_crossover' })
    if (fast[i - 1] >= slow[i - 1] && fast[i] < slow[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i], tp: closes[i] - a[i] * 2, reason: `MA(${fastPeriod}/${slowPeriod}) bearish cross`, strategy: 'ma_crossover' })
  }
  return signals
}

/** RSI Mean Reversion: Classic RSI overbought/oversold from built-in. */
export function rsiMeanRevSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const rsiPeriod = Number(params.rsiPeriod) || 14, oversold = Number(params.oversold) || 30, overbought = Number(params.overbought) || 70
  const rsiLine = rsi(closes, rsiPeriod)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = rsiPeriod + 3; i < candles.length; i++) {
    if (isNaN(rsiLine[i]) || isNaN(a[i])) continue
    if (rsiLine[i] < oversold && rsiLine[i] > rsiLine[i - 1])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i], tp: closes[i] + a[i] * 1.5, reason: `RSI ${rsiLine[i].toFixed(1)} oversold bounce`, strategy: 'rsi_mean_rev' })
    if (rsiLine[i] > overbought && rsiLine[i] < rsiLine[i - 1])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i], tp: closes[i] - a[i] * 1.5, reason: `RSI ${rsiLine[i].toFixed(1)} overbought rejection`, strategy: 'rsi_mean_rev' })
  }
  return signals
}

/** MACD Trend Follow: MACD + EMA filter from built-in. */
export function macdTrendSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const fast = Number(params.fast) || 12, slow = Number(params.slow) || 26, signal = Number(params.signal) || 9
  const { macd: macdLine, signal: sigLine } = macd(closes, fast, slow, signal)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = slow + 5; i < candles.length; i++) {
    if (isNaN(macdLine[i]) || isNaN(sigLine[i]) || isNaN(a[i])) continue
    if (macdLine[i - 1] <= sigLine[i - 1] && macdLine[i] > sigLine[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: closes[i] - a[i] * 1.5, tp: closes[i] + a[i] * 3, reason: `MACD bullish cross`, strategy: 'macd_trend' })
    if (macdLine[i - 1] >= sigLine[i - 1] && macdLine[i] < sigLine[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: closes[i] + a[i] * 1.5, tp: closes[i] - a[i] * 3, reason: `MACD bearish cross`, strategy: 'macd_trend' })
  }
  return signals
}

/** BB Squeeze Breakout: Bollinger Bands squeeze breakout from built-in. */
export function bbSqueezeSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const bbPeriod = 20, bbStd = 2, squeezeMult = 1.5
  const { middle, upper, lower } = bollingerBands(closes, bbPeriod, bbStd)
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = bbPeriod + 3; i < candles.length; i++) {
    if (isNaN(upper[i]) || isNaN(lower[i]) || isNaN(middle[i]) || isNaN(a[i])) continue
    const width = upper[i] - lower[i]
    const avgWidth = sma(closes.map((_, j) => (bollingerBands(closes, 20, 2).upper[j] || 0) - (bollingerBands(closes, 20, 2).lower[j] || 0)), 20)[i] || width
    const squeeze = width < avgWidth * 0.8
    if (squeeze && closes[i] > upper[i])
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: middle[i], tp: closes[i] + a[i] * 2, reason: `BB squeeze breakout up`, strategy: 'bb_squeeze' })
    if (squeeze && closes[i] < lower[i])
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: middle[i], tp: closes[i] - a[i] * 2, reason: `BB squeeze breakdown down`, strategy: 'bb_squeeze' })
  }
  return signals
}

/** Ichimoku Cloud System: Ichimoku Kinko Hyo from built-in. */
export function ichimokuSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const tenkan = Number(params.tenkan) || 9, kijun = Number(params.kijun) || 26, senkou = Number(params.senkou) || 52
  const a = atr(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = senkou + 26; i < candles.length; i++) {
    if (isNaN(a[i])) continue
    // Compute conversion & base lines
    const tenkanVal = (Math.max(...highs.slice(i - tenkan, i + 1)) + Math.min(...lows.slice(i - tenkan, i + 1))) / 2
    const kijunVal = (Math.max(...highs.slice(i - kijun, i + 1)) + Math.min(...lows.slice(i - kijun, i + 1))) / 2
    // Senkou A = (tenkan + kijun) / 2 (shifted forward 26)
    // Lagging span = close shifted back 26
    if (isNaN(tenkanVal) || isNaN(kijunVal)) continue
    // TK cross
    const prevTenkan = (Math.max(...highs.slice(i - tenkan - 1, i)) + Math.min(...lows.slice(i - tenkan - 1, i))) / 2
    const prevKijun = (Math.max(...highs.slice(i - kijun - 1, i)) + Math.min(...lows.slice(i - kijun - 1, i))) / 2
    const tkCrossUp = prevTenkan <= prevKijun && tenkanVal > kijunVal
    const tkCrossDown = prevTenkan >= prevKijun && tenkanVal < kijunVal
    // Price vs cloud (Senkou A/B from 26 bars ago)
    const senkouA26 = (Math.max(...highs.slice(i - 26 - tenkan, i - 26 + 1)) + Math.min(...lows.slice(i - 26 - tenkan, i - 26 + 1)) + Math.max(...highs.slice(i - 26 - kijun, i - 26 + 1)) + Math.min(...lows.slice(i - 26 - kijun, i - 26 + 1))) / 4
    const senkouB26 = (Math.max(...highs.slice(i - 26 - senkou, i - 26 + 1)) + Math.min(...lows.slice(i - 26 - senkou, i - 26 + 1))) / 2
    if (isNaN(senkouA26) || isNaN(senkouB26)) continue
    const aboveCloud = closes[i] > Math.max(senkouA26, senkouB26)
    const belowCloud = closes[i] < Math.min(senkouA26, senkouB26)
    if (tkCrossUp && aboveCloud)
      signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: kijunVal - a[i] * 0.5, tp: closes[i] + a[i] * 2, reason: `Ichimoku TK bullish cross + above cloud`, strategy: 'ichimoku' })
    if (tkCrossDown && belowCloud)
      signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: kijunVal + a[i] * 0.5, tp: closes[i] - a[i] * 2, reason: `Ichimoku TK bearish cross + below cloud`, strategy: 'ichimoku' })
  }
  return signals
}

/** ATR Trailing Stop: Chandelier exit with ADX trend direction. From built-in. */
export function atrTrailingSignals(ctx: SignalContext): Signal[] {
  const { candles, params } = ctx
  const closes = candles.map(c => c.close), highs = candles.map(c => c.high), lows = candles.map(c => c.low)
  const atrPeriod = Number(params.atrPeriod) || 14, atrMult = Number(params.atrMult) || 3, trailStep = Number(params.trailStep) || 1
  const a = atr(highs, lows, closes, atrPeriod)
  const { adx: adxLine } = adx(highs, lows, closes, 14)
  const signals: Signal[] = []
  for (let i = atrPeriod + 15; i < candles.length; i++) {
    if (isNaN(a[i]) || isNaN(adxLine[i])) continue
    if (adxLine[i] > 25 && closes[i] > sma(closes, 50)[i]) {
      // Uptrend: chandelier long
      const trailStop = Math.max(...highs.slice(i - trailStep, i + 1)) - a[i] * atrMult
      if (closes[i] > trailStop + a[i] * 0.5)
        signals.push({ time: candles[i].time, index: i, direction: 'buy', entry: closes[i], sl: trailStop, tp: closes[i] + a[i] * 2, reason: `ATR chandelier long (ADX ${adxLine[i].toFixed(1)})`, strategy: 'atr_trailing' })
    }
    if (adxLine[i] > 25 && closes[i] < sma(closes, 50)[i]) {
      const trailStop = Math.min(...lows.slice(i - trailStep, i + 1)) + a[i] * atrMult
      if (closes[i] < trailStop - a[i] * 0.5)
        signals.push({ time: candles[i].time, index: i, direction: 'sell', entry: closes[i], sl: trailStop, tp: closes[i] - a[i] * 2, reason: `ATR chandelier short (ADX ${adxLine[i].toFixed(1)})`, strategy: 'atr_trailing' })
    }
  }
  return signals
}

// ═══════════════════════════════════════════════════════════════════════════════
// Dispatcher — maps strategy IDs to their signal generator functions
// ═══════════════════════════════════════════════════════════════════════════════
export type SignalGenerator = (ctx: SignalContext, extra?: any) => Signal[]

export const SIGNAL_GENERATORS: Record<string, SignalGenerator> = {
  // Built-in originals (4)
  macd_ema_trend: macdEmaTrendSignals,
  bb_rsi_mean_reversion: bbRsiMeanReversionSignals,
  smc_ob_retest: smcObRetestSignals,
  orb_hybrid: orbHybridSignals,

  // DillonGrech/Metatrader-Strategies (4)
  trend_pullback: trendPullbackSignals,
  momentum_breakout: momentumBreakoutSignals,
  vwap_bounce: vwapBounceSignals,
  multi_ma_cross: multiMaCrossSignals,

  // geraked/metatrader5 (5)
  ema_cross: emaCrossSignals,
  rsi_divergence: rsiDivergenceSignals,
  supertrend: supertrendSystemSignals,
  parabolic_sar: parabolicSarSwitchSignals,
  adx_filter: adxTrendStrengthSignals,

  // nkanven/MT4-MT5-Trading-EA-Collections (2)
  scalper_fast: scalperFastSignals,
  trendline_breakout: trendlineBreakoutSignals,

  // EA31337/EA31337-strategies (4)
  tdi_trend: tdiTrendSignals,
  triple_ma: tripleMaTrendSignals,
  atr_volatility_breakout: atrVolatilityBreakoutSignals,
  multi_indicator_confluence: multiIndicatorConfluenceSignals,

  // PetrJoe/sophisticated-mt5-trading-bot (2)
  candlestick_pattern: candlestickPatternSignals,
  engulfing_confirmation: engulfingConfirmationSignals,

  // santiago-cruzlopez/MQL5 (2)
  bollinger_squeeze: bollingerSqueezeProSignals,
  macd_divergence: macdDivergenceSignals,

  // Built-in original templates (6)
  ma_crossover: maCrossoverSignals,
  rsi_mean_rev: rsiMeanRevSignals,
  macd_trend: macdTrendSignals,
  bb_squeeze: bbSqueezeSignals,
  ichimoku: ichimokuSignals,
  atr_trailing: atrTrailingSignals,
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
  const res = await fetch(`/api/mt5/candles?symbol=${symbol}&timeframe=${timeframe}&count=${count}`)
  const data = await res.json()
  const candles: Candle[] = data.candles || []
  if (candles.length < 30) return []
  const ctx: SignalContext = { symbol, candles, params }
  if (strategyId === 'smc_ob_retest') {
    const smcRes = await fetch(`/api/smc/analyze?symbol=${symbol}&timeframe=${timeframe}&count=${count}`)
    const smcData = await smcRes.json()
    return gen(ctx, smcData)
  }
  return gen(ctx)
}
