/**
 * Pure TypeScript technical indicators — no external deps.
 * Used by both the strategy signal generators and the backtester.
 *
 * All functions take a plain number[] of close prices (and high/low where needed)
 * and return a number[] of the same length (with NaN warmup at the start).
 */

export function sma(values: number[], period: number): number[] {
  const out: number[] = new Array(values.length).fill(NaN)
  if (period <= 0 || values.length < period) return out
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    sum += values[i]
    if (i >= period) sum -= values[i - period]
    if (i >= period - 1) out[i] = sum / period
  }
  return out
}

export function ema(values: number[], period: number): number[] {
  const out: number[] = new Array(values.length).fill(NaN)
  if (period <= 0 || values.length === 0) return out
  const k = 2 / (period + 1)
  let prev = values[0]
  out[0] = values[0]
  for (let i = 1; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k)
    out[i] = prev
  }
  // Warmup: first period-1 values are not stable
  for (let i = 0; i < Math.min(period - 1, values.length); i++) out[i] = NaN
  return out
}

export function rsi(values: number[], period: number): number[] {
  const out: number[] = new Array(values.length).fill(NaN)
  if (period <= 0 || values.length <= period) return out
  let avgGain = 0
  let avgLoss = 0
  // Initial averages
  for (let i = 1; i <= period; i++) {
    const change = values[i] - values[i - 1]
    if (change > 0) avgGain += change
    else avgLoss -= change
  }
  avgGain /= period
  avgLoss /= period
  out[period] = 100 - 100 / (1 + (avgLoss === 0 ? Infinity : avgGain / avgLoss))
  // Smoothed
  for (let i = period + 1; i < values.length; i++) {
    const change = values[i] - values[i - 1]
    const gain = change > 0 ? change : 0
    const loss = change < 0 ? -change : 0
    avgGain = (avgGain * (period - 1) + gain) / period
    avgLoss = (avgLoss * (period - 1) + loss) / period
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss)
  }
  return out
}

export function atr(high: number[], low: number[], close: number[], period: number): number[] {
  const n = high.length
  const out: number[] = new Array(n).fill(NaN)
  if (n < period + 1) return out
  const tr: number[] = new Array(n).fill(0)
  tr[0] = high[0] - low[0]
  for (let i = 1; i < n; i++) {
    tr[i] = Math.max(
      high[i] - low[i],
      Math.abs(high[i] - close[i - 1]),
      Math.abs(low[i] - close[i - 1])
    )
  }
  // Wilder's smoothing
  let sum = 0
  for (let i = 1; i <= period; i++) sum += tr[i]
  out[period] = sum / period
  for (let i = period + 1; i < n; i++) {
    out[i] = (out[i - 1] * (period - 1) + tr[i]) / period
  }
  return out
}

export function macd(values: number[], fast: number, slow: number, signal: number): {
  macd: number[]
  signal: number[]
  histogram: number[]
} {
  const emaFast = ema(values, fast)
  const emaSlow = ema(values, slow)
  const macdLine = values.map((_, i) =>
    isNaN(emaFast[i]) || isNaN(emaSlow[i]) ? NaN : emaFast[i] - emaSlow[i]
  )
  // Filter NaN for signal EMA computation
  const validStart = macdLine.findIndex((v) => !isNaN(v))
  const signalLine: number[] = new Array(values.length).fill(NaN)
  if (validStart >= 0) {
    const validMacd = macdLine.slice(validStart)
    const validSignal = ema(validMacd, signal)
    for (let i = 0; i < validSignal.length; i++) {
      signalLine[validStart + i] = validSignal[i]
    }
  }
  const histogram = values.map((_, i) =>
    isNaN(macdLine[i]) || isNaN(signalLine[i]) ? NaN : macdLine[i] - signalLine[i]
  )
  return { macd: macdLine, signal: signalLine, histogram }
}

export function bollingerBands(values: number[], period: number, stdMult: number): {
  middle: number[]
  upper: number[]
  lower: number[]
} {
  const middle = sma(values, period)
  const upper: number[] = new Array(values.length).fill(NaN)
  const lower: number[] = new Array(values.length).fill(NaN)
  for (let i = period - 1; i < values.length; i++) {
    if (i >= period) {
      let sum = 0
      for (let j = i - period + 1; j <= i; j++) sum += (values[j] - middle[i]) ** 2
      const sd = Math.sqrt(sum / period)
      upper[i] = middle[i] + stdMult * sd
      lower[i] = middle[i] - stdMult * sd
    }
  }
  return { middle, upper, lower }
}

/**
 * ADX (Average Directional Index) — trend strength.
 * >25 = trending, >45 = strong trend (often precedes reversal).
 * Returns adx, plus DI, minus DI.
 */
export function adx(high: number[], low: number[], close: number[], period: number): {
  adx: number[]
  plusDI: number[]
  minusDI: number[]
} {
  const n = high.length
  const adx: number[] = new Array(n).fill(NaN)
  const plusDI: number[] = new Array(n).fill(NaN)
  const minusDI: number[] = new Array(n).fill(NaN)
  if (n < 2 * period + 1) return { adx, plusDI, minusDI }

  // +DM / -DM
  const plusDM: number[] = new Array(n).fill(0)
  const minusDM: number[] = new Array(n).fill(0)
  const tr: number[] = new Array(n).fill(0)
  tr[0] = high[0] - low[0]
  for (let i = 1; i < n; i++) {
    const upMove = high[i] - high[i - 1]
    const downMove = low[i - 1] - low[i]
    plusDM[i] = upMove > downMove && upMove > 0 ? upMove : 0
    minusDM[i] = downMove > upMove && downMove > 0 ? downMove : 0
    tr[i] = Math.max(
      high[i] - low[i],
      Math.abs(high[i] - close[i - 1]),
      Math.abs(low[i] - close[i - 1])
    )
  }
  // Wilder's smoothing
  const smoothTR: number[] = new Array(n).fill(0)
  const smoothPlusDM: number[] = new Array(n).fill(0)
  const smoothMinusDM: number[] = new Array(n).fill(0)
  let trSum = 0, plusSum = 0, minusSum = 0
  for (let i = 1; i <= period; i++) {
    trSum += tr[i]
    plusSum += plusDM[i]
    minusSum += minusDM[i]
  }
  smoothTR[period] = trSum
  smoothPlusDM[period] = plusSum
  smoothMinusDM[period] = minusSum
  for (let i = period + 1; i < n; i++) {
    smoothTR[i] = smoothTR[i - 1] - smoothTR[i - 1] / period + tr[i]
    smoothPlusDM[i] = smoothPlusDM[i - 1] - smoothPlusDM[i - 1] / period + plusDM[i]
    smoothMinusDM[i] = smoothMinusDM[i - 1] - smoothMinusDM[i - 1] / period + minusDM[i]
  }
  // +DI / -DI
  const dx: number[] = new Array(n).fill(NaN)
  for (let i = period; i < n; i++) {
    if (smoothTR[i] > 0) {
      plusDI[i] = (smoothPlusDM[i] / smoothTR[i]) * 100
      minusDI[i] = (smoothMinusDM[i] / smoothTR[i]) * 100
      const sum = plusDI[i] + minusDI[i]
      dx[i] = sum > 0 ? (Math.abs(plusDI[i] - minusDI[i]) / sum) * 100 : 0
    }
  }
  // ADX = Wilder's smoothed DX
  let adxSum = 0
  let adxCount = 0
  for (let i = period; i < n; i++) {
    if (!isNaN(dx[i])) {
      if (adxCount < period) {
        adxSum += dx[i]
        adxCount++
        if (adxCount === period) adx[i] = adxSum / period
      } else {
        adx[i] = (adx[i - 1] * (period - 1) + dx[i]) / period
      }
    }
  }
  return { adx, plusDI, minusDI }
}

/**
 * SuperTrend indicator — ATR-based trend following.
 * Returns { supertrend: number[], direction: number[] } where direction = 1 (up) or -1 (down).
 */
export function supertrend(high: number[], low: number[], close: number[], period: number, multiplier: number): {
  supertrend: number[]
  direction: number[]
} {
  const n = high.length
  const result: number[] = new Array(n).fill(NaN)
  const direction: number[] = new Array(n).fill(0)
  const atrLine = atr(high, low, close, period)
  
  // Upper/lower bands
  const upperBand: number[] = new Array(n).fill(NaN)
  const lowerBand: number[] = new Array(n).fill(NaN)
  
  for (let i = period; i < n; i++) {
    if (isNaN(atrLine[i])) continue
    const mid = (high[i] + low[i]) / 2
    upperBand[i] = mid + multiplier * atrLine[i]
    lowerBand[i] = mid - multiplier * atrLine[i]
    
    if (i === period) {
      direction[i] = close[i] > upperBand[i] ? -1 : 1
    } else {
      // Calculate current bands
      const prevUpper = upperBand[i - 1]
      const prevLower = lowerBand[i - 1]
      upperBand[i] = close[i] > prevUpper ? mid + multiplier * atrLine[i] : upperBand[i]
      lowerBand[i] = close[i] < prevLower ? mid - multiplier * atrLine[i] : lowerBand[i]
      
      if (direction[i - 1] === 1) {
        direction[i] = close[i] < lowerBand[i] ? -1 : 1
      } else {
        direction[i] = close[i] > upperBand[i] ? 1 : -1
      }
    }
    result[i] = direction[i] === 1 ? lowerBand[i] : upperBand[i]
  }
  
  return { supertrend: result, direction }
}

/**
 * Parabolic SAR — trailing stop and reversal.
 */
export function parabolicSar(high: number[], low: number[], step: number = 0.02, maxStep: number = 0.2): number[] {
  const n = high.length
  const sar: number[] = new Array(n).fill(NaN)
  if (n < 2) return sar
  
  let isUp = high[1] > high[0] // Initial direction
  let ep = isUp ? high[1] : low[1]
  let af = step
  sar[0] = isUp ? low[0] : high[0] // Start at extreme opposite
  sar[1] = sar[0] + af * (ep - sar[0])
  
  for (let i = 2; i < n; i++) {
    if (isUp) {
      // Long position
      sar[i] = sar[i - 1] + af * (ep - sar[i - 1])
      // Don't let SAR go above the prior two lows
      sar[i] = Math.min(sar[i], low[i - 1], low[i - 2])
      if (high[i] > ep) {
        ep = high[i]
        af = Math.min(af + step, maxStep)
      }
      // Flip if price goes below SAR
      if (low[i] < sar[i]) {
        isUp = false
        sar[i] = ep
        ep = low[i]
        af = step
      }
    } else {
      // Short position
      sar[i] = sar[i - 1] + af * (ep - sar[i - 1])
      sar[i] = Math.max(sar[i], high[i - 1], high[i - 2])
      if (low[i] < ep) {
        ep = low[i]
        af = Math.min(af + step, maxStep)
      }
      if (high[i] > sar[i]) {
        isUp = true
        sar[i] = ep
        ep = high[i]
        af = step
      }
    }
  }
  return sar
}

/**
 * Stochastic oscillator — %K and %D lines.
 */
export function stochastic(high: number[], low: number[], close: number[], kPeriod: number, dPeriod: number): {
  k: number[]
  d: number[]
} {
  const n = high.length
  const rawK: number[] = new Array(n).fill(NaN)
  for (let i = kPeriod - 1; i < n; i++) {
    let hh = -Infinity, ll = Infinity
    for (let j = i - kPeriod + 1; j <= i; j++) {
      hh = Math.max(hh, high[j])
      ll = Math.min(ll, low[j])
    }
    rawK[i] = hh === ll ? 50 : ((close[i] - ll) / (hh - ll)) * 100
  }
  const k = sma(rawK, dPeriod)
  const d = sma(k, dPeriod)
  return { k, d }
}

/**
 * VWAP — Volume-Weighted Average Price (cumulative).
 * Requires volume data.
 */
export function vwap(high: number[], low: number[], close: number[], volume: number[]): number[] {
  const n = high.length
  const out: number[] = new Array(n).fill(NaN)
  let cumVP = 0
  let cumVol = 0
  for (let i = 0; i < n; i++) {
    const typPrice = (high[i] + low[i] + close[i]) / 3
    cumVP += typPrice * volume[i]
    cumVol += volume[i]
    out[i] = cumVol > 0 ? cumVP / cumVol : NaN
  }
  return out
}

/**
 * Detect swing highs/lows — simple centered pivot approach.
 * Returns array of { index, type: 'high'|'low', level }.
 */
export function findSwings(high: number[], low: number[], length: number): Array<{
  index: number
  type: 'high' | 'low'
  level: number
}> {
  const swings: Array<{ index: number; type: 'high' | 'low'; level: number }> = []
  const win = length * 2
  for (let i = win; i < high.length - win; i++) {
    let isHigh = true
    let isLow = true
    for (let j = i - win; j <= i + win; j++) {
      if (j === i) continue
      if (high[j] >= high[i]) isHigh = false
      if (low[j] <= low[i]) isLow = false
    }
    if (isHigh) swings.push({ index: i, type: 'high', level: high[i] })
    if (isLow) swings.push({ index: i, type: 'low', level: low[i] })
  }
  return swings
}
