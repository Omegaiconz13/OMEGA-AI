/**
 * Market regime detector — uses ADX + ATR ratio to classify the current regime.
 *
 * Inspired by Argus's `MarketRegimeEngine.mqh`.
 *
 * Regimes:
 *   - trend        : ADX > 25 (clear directional movement)
 *   - expansion    : ATR ratio > 1.3 (volatility expanding)
 *   - compression  : ATR ratio < 0.7 (volatility contracting, squeeze)
 *   - range        : ADX < 20 (no clear trend)
 *   - reversal     : ADX > 45 (over-extended trend, often precedes reversal)
 *   - unknown      : insufficient data
 */
import { adx, atr, sma } from '../backtest/indicators'
import type { Candle } from '../strategies/generators'
import type { MarketRegime, TradingSession } from '../strategies/manifest'

export type RegimeAnalysis = {
  regime: MarketRegime
  adx: number
  atrRatio: number
  trendStrength: 'weak' | 'moderate' | 'strong' | 'extreme'
  volatilityState: 'low' | 'normal' | 'high' | 'extreme'
  plusDI: number
  minusDI: number
  bias: 'bullish' | 'bearish' | 'neutral'
  session: TradingSession
  confidence: number // 0-100
  description: string
}

export function detectRegime(candles: Candle[]): RegimeAnalysis {
  if (candles.length < 50) {
    return {
      regime: 'unknown',
      adx: 0,
      atrRatio: 0,
      trendStrength: 'weak',
      volatilityState: 'normal',
      plusDI: 0,
      minusDI: 0,
      bias: 'neutral',
      session: getSession(),
      confidence: 0,
      description: 'Insufficient data for regime detection',
    }
  }
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const closes = candles.map((c) => c.close)
  const period = 14
  const adxData = adx(highs, lows, closes, period)
  const atrLine = atr(highs, lows, closes, period)
  const atrSMA = sma(atrLine.map((v) => (isNaN(v) ? 0 : v)), 20)

  const lastIdx = candles.length - 1
  const lastAdx = adxData.adx[lastIdx] || 0
  const lastAtr = atrLine[lastIdx] || 0
  const lastAtrSMA = atrSMA[lastIdx] || 0
  const lastPlusDI = adxData.plusDI[lastIdx] || 0
  const lastMinusDI = adxData.minusDI[lastIdx] || 0
  const atrRatio = lastAtrSMA > 0 ? lastAtr / lastAtrSMA : 1

  // Determine regime
  let regime: MarketRegime = 'range'
  if (lastAdx > 45) regime = 'reversal'
  else if (lastAdx > 25) regime = 'trend'
  else if (atrRatio > 1.3) regime = 'expansion'
  else if (atrRatio < 0.7) regime = 'compression'
  else regime = 'range'

  // Trend strength
  let trendStrength: RegimeAnalysis['trendStrength'] = 'weak'
  if (lastAdx > 45) trendStrength = 'extreme'
  else if (lastAdx > 35) trendStrength = 'strong'
  else if (lastAdx > 25) trendStrength = 'moderate'

  // Volatility state
  let volatilityState: RegimeAnalysis['volatilityState'] = 'normal'
  if (atrRatio > 1.6) volatilityState = 'extreme'
  else if (atrRatio > 1.3) volatilityState = 'high'
  else if (atrRatio < 0.7) volatilityState = 'low'

  // Bias from +DI vs -DI
  let bias: 'bullish' | 'bearish' | 'neutral' = 'neutral'
  if (lastPlusDI > lastMinusDI * 1.2) bias = 'bullish'
  else if (lastMinusDI > lastPlusDI * 1.2) bias = 'bearish'

  // Confidence: how cleanly the regime is detected
  let confidence = 50
  if (regime === 'trend' && lastAdx > 30) confidence = 80
  else if (regime === 'trend') confidence = 65
  else if (regime === 'range' && lastAdx < 15) confidence = 75
  else if (regime === 'range') confidence = 60
  else if (regime === 'expansion' && atrRatio > 1.5) confidence = 80
  else if (regime === 'compression' && atrRatio < 0.6) confidence = 80
  else if (regime === 'reversal') confidence = 70

  // Description
  const descriptions: Record<MarketRegime, string> = {
    trend: `Trending market (ADX ${lastAdx.toFixed(1)}). ${bias === 'bullish' ? 'Bulls in control' : bias === 'bearish' ? 'Bears in control' : 'Balanced'}. Trend-follow strategies favored.`,
    range: `Ranging market (ADX ${lastAdx.toFixed(1)}). No clear direction. Mean-reversion strategies favored.`,
    expansion: `Volatility expanding (ATR ratio ${atrRatio.toFixed(2)}). Breakout strategies favored but use tighter stops.`,
    compression: `Volatility compressing (ATR ratio ${atrRatio.toFixed(2)}). Squeeze — breakout pending. Wait for expansion.`,
    reversal: `Over-extended trend (ADX ${lastAdx.toFixed(1)} > 45). Reversal risk elevated. Consider taking profits.`,
    unknown: 'Insufficient data',
  }

  return {
    regime,
    adx: lastAdx,
    atrRatio,
    trendStrength,
    volatilityState,
    plusDI: lastPlusDI,
    minusDI: lastMinusDI,
    bias,
    session: getSession(),
    confidence,
    description: descriptions[regime],
  }
}

/**
 * Determine the current trading session from UTC time.
 * Asian: 00:00-07:00 UTC
 * London: 07:00-16:00 UTC
 * NY:    12:00-21:00 UTC
 * Overlap: 12:00-16:00 UTC (London + NY)
 */
export function getSession(now: Date = new Date()): TradingSession {
  const hour = now.getUTCHours()
  if (hour >= 12 && hour < 16) return 'overlap'
  if (hour >= 7 && hour < 12) return 'london'
  if (hour >= 16 && hour < 21) return 'new_york'
  if (hour >= 0 && hour < 7) return 'asian'
  return 'off'
}
