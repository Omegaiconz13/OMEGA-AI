/**
 * Strategy manifest — declarative description of each strategy.
 *
 * Inspired by Argus's `StrategyManifest` struct + bitmask approach.
 * Each strategy declares which regimes + sessions it's allowed to trade in,
 * and which markets it's suited for.
 *
 * Each manifest maps to a signal generator in generators.ts via its `id`.
 */
export type MarketRegime = 'trend' | 'range' | 'expansion' | 'compression' | 'reversal' | 'unknown'
export type TradingSession = 'asian' | 'london' | 'new_york' | 'overlap' | 'off'

export type StrategyManifest = {
  id: string
  name: string
  description: string
  repo: string // GitHub source repo
  allowedRegimes: MarketRegime[]
  allowedSessions: TradingSession[]
  suitedFor: ('fx' | 'gold' | 'crypto')[]
  defaultParams: Record<string, number | string | boolean>
  paramSchema: Array<{
    name: string
    type: 'number' | 'boolean' | 'select'
    label: string
    default: number | string | boolean
    min?: number
    max?: number
    step?: number
    options?: string[]
    description?: string
  }>
  riskPerTradePct: number
  timeframe: 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1' | 'W1'
  expectedHoldHours: number
}

export const STRATEGY_MANIFESTS: StrategyManifest[] = [

  // ═══════════════════════════════════════════════════════════════════════════
  // BUILT-IN ORIGINALS (4)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'macd_ema_trend',
    name: 'MACD-EMA Trend Follow',
    description: 'MACD(12,26,9) crossover confirmed by EMA(100) filter. Enters on MACD signal line cross when price is on the correct side of EMA(100). ATR-based SL/TP.',
    repo: 'built-in',
    allowedRegimes: ['trend', 'expansion'],
    allowedSessions: ['london', 'new_york', 'overlap'],
    suitedFor: ['fx', 'gold'],
    defaultParams: { macdFast: 12, macdSlow: 26, macdSignal: 9, emaPeriod: 100, atrPeriod: 14, atrSlMult: 1.5, atrTpMult: 3.0 },
    paramSchema: [
      { name: 'macdFast', type: 'number', label: 'MACD Fast', default: 12, min: 2, max: 50, step: 1 },
      { name: 'macdSlow', type: 'number', label: 'MACD Slow', default: 26, min: 5, max: 100, step: 1 },
      { name: 'macdSignal', type: 'number', label: 'MACD Signal', default: 9, min: 2, max: 50, step: 1 },
      { name: 'emaPeriod', type: 'number', label: 'EMA Filter', default: 100, min: 20, max: 400, step: 1 },
      { name: 'atrPeriod', type: 'number', label: 'ATR Period', default: 14, min: 5, max: 50, step: 1 },
      { name: 'atrSlMult', type: 'number', label: 'ATR SL Mult', default: 1.5, min: 0.5, max: 5, step: 0.1 },
      { name: 'atrTpMult', type: 'number', label: 'ATR TP Mult', default: 3.0, min: 1, max: 10, step: 0.1 },
    ],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 8,
  },
  {
    id: 'bb_rsi_mean_reversion',
    name: 'BB-RSI Mean Reversion',
    description: 'Buys when RSI<30 and close below lower BB with bounce confirmation. Sells the inverse. Targets BB middle band. Best in range regimes.',
    repo: 'built-in',
    allowedRegimes: ['range', 'compression'],
    allowedSessions: ['asian', 'london', 'new_york', 'overlap'],
    suitedFor: ['fx', 'gold'],
    defaultParams: { bbPeriod: 20, bbStd: 2.0, rsiPeriod: 14, rsiOversold: 30, rsiOverbought: 70 },
    paramSchema: [
      { name: 'bbPeriod', type: 'number', label: 'BB Period', default: 20, min: 5, max: 100, step: 1 },
      { name: 'bbStd', type: 'number', label: 'BB Std Dev', default: 2.0, min: 1, max: 4, step: 0.1 },
      { name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 14, min: 2, max: 50, step: 1 },
      { name: 'rsiOversold', type: 'number', label: 'RSI Oversold', default: 30, min: 10, max: 40, step: 1 },
      { name: 'rsiOverbought', type: 'number', label: 'RSI Overbought', default: 70, min: 60, max: 90, step: 1 },
    ],
    riskPerTradePct: 0.75, timeframe: 'M15', expectedHoldHours: 3,
  },
  {
    id: 'smc_ob_retest',
    name: 'SMC Order Block Retest',
    description: 'Identifies institutional OBs via SMC library. Enters on price retest of active OB with SL beyond OB and TP at next liquidity zone.',
    repo: 'built-in',
    allowedRegimes: ['trend', 'range', 'reversal'],
    allowedSessions: ['london', 'new_york', 'overlap'],
    suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { swingLength: 10, requireBOS: true, obMaxAgeBars: 50, slBufferPct: 0.1 },
    paramSchema: [
      { name: 'swingLength', type: 'number', label: 'Swing Length', default: 10, min: 2, max: 50, step: 1 },
      { name: 'requireBOS', type: 'boolean', label: 'Require BOS', default: true },
      { name: 'obMaxAgeBars', type: 'number', label: 'Max OB Age', default: 50, min: 5, max: 200, step: 1 },
      { name: 'slBufferPct', type: 'number', label: 'SL Buffer %', default: 0.1, min: 0, max: 1, step: 0.05 },
    ],
    riskPerTradePct: 1.0, timeframe: 'H4', expectedHoldHours: 24,
  },
  {
    id: 'orb_hybrid',
    name: 'Opening Range Breakout',
    description: 'Defines opening range of London/NY session. Enters on breakout with expansion confirmation. Includes failure-trade reversal logic.',
    repo: 'built-in',
    allowedRegimes: ['expansion', 'trend'],
    allowedSessions: ['london', 'new_york'],
    suitedFor: ['fx', 'gold'],
    defaultParams: { rangeMinutes: 60, session: 'london', expansionMult: 1.2, allowFailureTrade: true },
    paramSchema: [
      { name: 'rangeMinutes', type: 'number', label: 'Range Min', default: 60, min: 15, max: 240, step: 15 },
      { name: 'session', type: 'select', label: 'Session', default: 'london', options: ['london', 'new_york'] },
      { name: 'expansionMult', type: 'number', label: 'Exp Mult', default: 1.2, min: 1, max: 3, step: 0.1 },
      { name: 'allowFailureTrade', type: 'boolean', label: 'Failure Trade', default: true },
    ],
    riskPerTradePct: 0.5, timeframe: 'M15', expectedHoldHours: 4,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // DILLONGRECH/METATRADER-STRATEGIES (4)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'trend_pullback', name: 'Trend Pullback',
    description: 'Waits for price to pull back to a moving average in an established trend, then enters in the trend direction. ATR-based SL/TP.',
    repo: 'DillonGrech/Metatrader-Strategies',
    allowedRegimes: ['trend'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { maPeriod: 50, maType: 'EMA', atrMult: 2, riskPct: 1 },
    paramSchema: [{ name: 'maPeriod', type: 'number', label: 'MA Period', default: 50, min: 10, max: 200, step: 5 }, { name: 'maType', type: 'select', label: 'MA Type', default: 'EMA', options: ['SMA', 'EMA'] }, { name: 'atrMult', type: 'number', label: 'ATR Mult', default: 2, min: 0.5, max: 5, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },
  {
    id: 'momentum_breakout', name: 'Momentum Breakout',
    description: 'Detects strong momentum candles breaking key levels with volume surge. Enters with tight SL and trailing TP.',
    repo: 'DillonGrech/Metatrader-Strategies',
    allowedRegimes: ['trend', 'expansion'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { momentumPeriod: 14, threshold: 2.5, atrSl: 1.5 },
    paramSchema: [{ name: 'momentumPeriod', type: 'number', label: 'Mom Period', default: 14, min: 5, max: 50, step: 1 }, { name: 'threshold', type: 'number', label: 'Threshold', default: 2.5, min: 1, max: 5, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'M15', expectedHoldHours: 2,
  },
  {
    id: 'vwap_bounce', name: 'VWAP Bounce',
    description: 'Trades bounces off VWAP with RSI divergence confirmation. Best on intraday timeframes.',
    repo: 'DillonGrech/Metatrader-Strategies',
    allowedRegimes: ['range', 'compression'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { rsiPeriod: 14, oversold: 30, overbought: 70 },
    paramSchema: [{ name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 14, min: 5, max: 30, step: 1 }, { name: 'oversold', type: 'number', label: 'Oversold', default: 30, min: 10, max: 40, step: 1 }, { name: 'overbought', type: 'number', label: 'Overbought', default: 70, min: 60, max: 90, step: 1 }],
    riskPerTradePct: 0.75, timeframe: 'M15', expectedHoldHours: 3,
  },
  {
    id: 'multi_ma_cross', name: 'Multi-MA Cross',
    description: 'Triple MA crossover (fast/med/slow) with trend alignment filter. Enters when all MAs aligned in same direction.',
    repo: 'DillonGrech/Metatrader-Strategies',
    allowedRegimes: ['trend'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { fastPeriod: 9, midPeriod: 21, slowPeriod: 50 },
    paramSchema: [{ name: 'fastPeriod', type: 'number', label: 'Fast MA', default: 9, min: 3, max: 30, step: 1 }, { name: 'midPeriod', type: 'number', label: 'Mid MA', default: 21, min: 10, max: 60, step: 1 }, { name: 'slowPeriod', type: 'number', label: 'Slow MA', default: 50, min: 20, max: 200, step: 5 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // GERAKED/METATRADER5 (5)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'ema_cross', name: 'EMA Crossover Classic',
    description: 'Classic EMA crossover (12/26) with ATR-based stop. Two EMA lines generate signals on cross.',
    repo: 'geraked/metatrader5',
    allowedRegimes: ['trend', 'expansion'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { fastEma: 12, slowEma: 26, atrMult: 2 },
    paramSchema: [{ name: 'fastEma', type: 'number', label: 'Fast EMA', default: 12, min: 3, max: 50, step: 1 }, { name: 'slowEma', type: 'number', label: 'Slow EMA', default: 26, min: 10, max: 100, step: 1 }, { name: 'atrMult', type: 'number', label: 'ATR Mult', default: 2, min: 0.5, max: 5, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 8,
  },
  {
    id: 'rsi_divergence', name: 'RSI Divergence',
    description: 'Detects hidden/regular RSI divergences for trend reversal entries. Combines with support/resistance zones.',
    repo: 'geraked/metatrader5',
    allowedRegimes: ['reversal', 'range'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { rsiPeriod: 14, divergenceBars: 5, atrSl: 1.5 },
    paramSchema: [{ name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 14, min: 5, max: 30, step: 1 }, { name: 'divergenceBars', type: 'number', label: 'Div Bars', default: 5, min: 3, max: 30, step: 1 }, { name: 'atrSl', type: 'number', label: 'ATR SL', default: 1.5, min: 0.5, max: 5, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },
  {
    id: 'supertrend', name: 'SuperTrend System',
    description: 'Uses SuperTrend indicator with ADX filter. Only trades in strong trends (ADX>25). Complete trend-following system.',
    repo: 'geraked/metatrader5',
    allowedRegimes: ['trend'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { atrPeriod: 10, multiplier: 3, adxThreshold: 25 },
    paramSchema: [{ name: 'atrPeriod', type: 'number', label: 'ATR Period', default: 10, min: 5, max: 30, step: 1 }, { name: 'multiplier', type: 'number', label: 'Mult', default: 3, min: 1, max: 5, step: 0.5 }, { name: 'adxThreshold', type: 'number', label: 'ADX Min', default: 25, min: 15, max: 40, step: 1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },
  {
    id: 'parabolic_sar', name: 'Parabolic SAR Switch',
    description: 'Tracks trend changes via Parabolic SAR reversal. Enters on SAR flip with volume confirmation and ATR trailing stop.',
    repo: 'geraked/metatrader5',
    allowedRegimes: ['trend', 'reversal'], allowedSessions: ['asian', 'london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { sarStep: 0.02, sarMax: 0.2, atrTrailMult: 2 },
    paramSchema: [{ name: 'sarStep', type: 'number', label: 'SAR Step', default: 0.02, min: 0.005, max: 0.1, step: 0.005 }, { name: 'sarMax', type: 'number', label: 'SAR Max', default: 0.2, min: 0.05, max: 0.5, step: 0.01 }, { name: 'atrTrailMult', type: 'number', label: 'ATR Trail', default: 2, min: 0.5, max: 5, step: 0.1 }],
    riskPerTradePct: 0.75, timeframe: 'H1', expectedHoldHours: 24,
  },
  {
    id: 'adx_filter', name: 'ADX Trend Strength',
    description: 'Only trades when ADX > 25 with +DI/-DI alignment. Completely filters out ranging markets.',
    repo: 'geraked/metatrader5',
    allowedRegimes: ['trend', 'expansion'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { adxPeriod: 14, adxThreshold: 25, diCross: true },
    paramSchema: [{ name: 'adxPeriod', type: 'number', label: 'ADX Period', default: 14, min: 7, max: 30, step: 1 }, { name: 'adxThreshold', type: 'number', label: 'ADX Min', default: 25, min: 15, max: 40, step: 1 }, { name: 'diCross', type: 'boolean', label: 'DI Cross Required', default: true }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // NKANVEN/MT4-MT5-EA-COLLECTIONS (2)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'scalper_fast', name: 'Fast Scalper',
    description: 'High-frequency scalper on M1/M5 with 3-5 pip targets. Uses momentum detection for fast entries.',
    repo: 'nkanven/MT4-MT5-Trading-EA-Collections',
    allowedRegimes: ['range', 'compression'], allowedSessions: ['asian', 'london', 'new_york', 'overlap'], suitedFor: ['fx'],
    defaultParams: { targetPips: 5, stopPips: 10, maxSpread: 2 },
    paramSchema: [{ name: 'targetPips', type: 'number', label: 'Target Pips', default: 5, min: 2, max: 20, step: 1 }, { name: 'stopPips', type: 'number', label: 'Stop Pips', default: 10, min: 5, max: 30, step: 1 }, { name: 'maxSpread', type: 'number', label: 'Max Spread', default: 2, min: 0.5, max: 5, step: 0.5 }],
    riskPerTradePct: 0.25, timeframe: 'M5', expectedHoldHours: 0.5,
  },
  {
    id: 'trendline_breakout', name: 'Trendline Breakout',
    description: 'Breaks out of recent range with sustained closes. Enters on confirmed breakout with ATR target.',
    repo: 'nkanven/MT4-MT5-Trading-EA-Collections',
    allowedRegimes: ['trend', 'expansion'], allowedSessions: ['london', 'new_york'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { touchPoints: 3, breakCandles: 2, atrSl: 2 },
    paramSchema: [{ name: 'touchPoints', type: 'number', label: 'Touch Points', default: 3, min: 2, max: 10, step: 1 }, { name: 'breakCandles', type: 'number', label: 'Confirm Bars', default: 2, min: 1, max: 5, step: 1 }, { name: 'atrSl', type: 'number', label: 'ATR SL', default: 2, min: 0.5, max: 5, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 8,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // EA31337/EA31337-STRATEGIES (4)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'tdi_trend', name: 'TDI Trend Strategy',
    description: 'Trader Dynamic Index — combines RSI, volatility bands, and trend direction. EA31337 flagship strategy.',
    repo: 'EA31337/EA31337-strategies',
    allowedRegimes: ['trend'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { rsiPeriod: 13, volatilityBand: 34, trendLine: 34 },
    paramSchema: [{ name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 13, min: 5, max: 30, step: 1 }, { name: 'volatilityBand', type: 'number', label: 'Vol Band', default: 34, min: 10, max: 100, step: 1 }, { name: 'trendLine', type: 'number', label: 'Trend Line', default: 34, min: 10, max: 100, step: 1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },
  {
    id: 'triple_ma', name: 'Triple MA Trend',
    description: 'Three MAs with slope detection. Only trades when all three MAs are sloping in same direction.',
    repo: 'EA31337/EA31337-strategies',
    allowedRegimes: ['trend'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { fastMa: 10, midMa: 30, slowMa: 100 },
    paramSchema: [{ name: 'fastMa', type: 'number', label: 'Fast MA', default: 10, min: 3, max: 30, step: 1 }, { name: 'midMa', type: 'number', label: 'Mid MA', default: 30, min: 10, max: 80, step: 1 }, { name: 'slowMa', type: 'number', label: 'Slow MA', default: 100, min: 30, max: 300, step: 5 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 24,
  },
  {
    id: 'atr_volatility_breakout', name: 'ATR Volatility Breakout',
    description: 'Measures ATR expansion/compression cycles. Enters on volatility expansion with ADX direction.',
    repo: 'EA31337/EA31337-strategies',
    allowedRegimes: ['expansion', 'trend'], allowedSessions: ['london', 'new_york'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { atrPeriod: 14, expansionThreshold: 1.5, adxFilter: 25 },
    paramSchema: [{ name: 'atrPeriod', type: 'number', label: 'ATR Period', default: 14, min: 7, max: 30, step: 1 }, { name: 'expansionThreshold', type: 'number', label: 'Exp Thr', default: 1.5, min: 1, max: 3, step: 0.1 }, { name: 'adxFilter', type: 'number', label: 'ADX Min', default: 25, min: 15, max: 40, step: 1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 4,
  },
  {
    id: 'multi_indicator_confluence', name: 'Multi-Indicator Confluence',
    description: 'Requires 3+ indicators to align before entry (MA + RSI + MACD + ADX). Maximum confluence filter.',
    repo: 'EA31337/EA31337-strategies',
    allowedRegimes: ['trend', 'range'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { requiredSignals: 3, maPeriod: 50, rsiPeriod: 14 },
    paramSchema: [{ name: 'requiredSignals', type: 'number', label: 'Min Signals', default: 3, min: 2, max: 4, step: 1 }, { name: 'maPeriod', type: 'number', label: 'MA Period', default: 50, min: 20, max: 200, step: 5 }, { name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 14, min: 5, max: 30, step: 1 }],
    riskPerTradePct: 0.5, timeframe: 'H1', expectedHoldHours: 8,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // PETRJOE/SOPHISTICATED-MT5-TRADING-BOT (2)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'candlestick_pattern', name: 'Candlestick Pattern Bot',
    description: 'Identifies 12+ patterns (engulfing, doji, hammer, shooting star) with RSI/MACD confirmation filters.',
    repo: 'PetrJoe/sophisticated-mt5-trading-bot',
    allowedRegimes: ['range', 'reversal'], allowedSessions: ['asian', 'london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { patternConfidence: 'high', rsiFilter: true, macdFilter: true },
    paramSchema: [{ name: 'patternConfidence', type: 'select', label: 'Confidence', default: 'high', options: ['low', 'medium', 'high'] }, { name: 'rsiFilter', type: 'boolean', label: 'RSI Filter', default: true }, { name: 'macdFilter', type: 'boolean', label: 'MACD Filter', default: true }],
    riskPerTradePct: 0.75, timeframe: 'H1', expectedHoldHours: 4,
  },
  {
    id: 'engulfing_confirmation', name: 'Engulfing + Confirmation',
    description: 'Bullish/bearish engulfing patterns with 3-bar confirmation, volume surge filter, and ATR-based targets.',
    repo: 'PetrJoe/sophisticated-mt5-trading-bot',
    allowedRegimes: ['reversal'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { confirmBars: 3, volumeMultiplier: 1.5, atrTp: 2 },
    paramSchema: [{ name: 'confirmBars', type: 'number', label: 'Confirm Bars', default: 3, min: 1, max: 5, step: 1 }, { name: 'volumeMultiplier', type: 'number', label: 'Vol Mult', default: 1.5, min: 1, max: 3, step: 0.1 }, { name: 'atrTp', type: 'number', label: 'ATR TP', default: 2, min: 0.5, max: 5, step: 0.1 }],
    riskPerTradePct: 0.75, timeframe: 'H1', expectedHoldHours: 6,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // SANTIAGO-CRUZLOPEZ/MQL5 (2)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'bollinger_squeeze', name: 'Bollinger Squeeze Pro',
    description: 'BB squeeze with Keltner Channel confirmation. Enters on first candle close outside the squeeze zone.',
    repo: 'santiago-cruzlopez/MQL5',
    allowedRegimes: ['expansion', 'trend'], allowedSessions: ['london', 'new_york'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { bbPeriod: 20, bbStd: 2, kcMult: 1.5 },
    paramSchema: [{ name: 'bbPeriod', type: 'number', label: 'BB Period', default: 20, min: 10, max: 50, step: 1 }, { name: 'bbStd', type: 'number', label: 'BB Std', default: 2, min: 1, max: 4, step: 0.1 }, { name: 'kcMult', type: 'number', label: 'KC Mult', default: 1.5, min: 1, max: 3, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'M15', expectedHoldHours: 2,
  },
  {
    id: 'macd_divergence', name: 'MACD Divergence',
    description: 'Detects regular/hidden MACD divergences between price and MACD histogram. Enters with trendline break confirmation.',
    repo: 'santiago-cruzlopez/MQL5',
    allowedRegimes: ['reversal'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { macdFast: 12, macdSlow: 26, macdSignal: 9 },
    paramSchema: [{ name: 'macdFast', type: 'number', label: 'MACD Fast', default: 12, min: 5, max: 30, step: 1 }, { name: 'macdSlow', type: 'number', label: 'MACD Slow', default: 26, min: 10, max: 50, step: 1 }, { name: 'macdSignal', type: 'number', label: 'MACD Signal', default: 9, min: 3, max: 20, step: 1 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 12,
  },

  // ═══════════════════════════════════════════════════════════════════════════
  // BUILT-IN ORIGINAL TEMPLATES (6 — kept for backward compatibility)
  // ═══════════════════════════════════════════════════════════════════════════
  {
    id: 'ma_crossover', name: 'MA Crossover Classic',
    description: 'Simple MA crossover from built-in library with ATR stop.',
    repo: 'built-in',
    allowedRegimes: ['trend', 'expansion'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { fastPeriod: 10, slowPeriod: 30 },
    paramSchema: [{ name: 'fastPeriod', type: 'number', label: 'Fast MA', default: 10, min: 3, max: 50, step: 1 }, { name: 'slowPeriod', type: 'number', label: 'Slow MA', default: 30, min: 10, max: 200, step: 5 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 8,
  },
  {
    id: 'rsi_mean_rev', name: 'RSI Mean Reversion',
    description: 'Classic RSI overbought/oversold with ATR stop. From built-in library.',
    repo: 'built-in',
    allowedRegimes: ['range', 'compression'], allowedSessions: ['asian', 'london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { rsiPeriod: 14, oversold: 30, overbought: 70 },
    paramSchema: [{ name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 14, min: 5, max: 30, step: 1 }, { name: 'oversold', type: 'number', label: 'Oversold', default: 30, min: 10, max: 40, step: 1 }, { name: 'overbought', type: 'number', label: 'Overbought', default: 70, min: 60, max: 90, step: 1 }],
    riskPerTradePct: 0.75, timeframe: 'M15', expectedHoldHours: 3,
  },
  {
    id: 'macd_trend', name: 'MACD Trend Follow',
    description: 'MACD cross with EMA filter. From built-in library.',
    repo: 'built-in',
    allowedRegimes: ['trend', 'expansion'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { fast: 12, slow: 26, signal: 9 },
    paramSchema: [{ name: 'fast', type: 'number', label: 'Fast', default: 12, min: 5, max: 30, step: 1 }, { name: 'slow', type: 'number', label: 'Slow', default: 26, min: 10, max: 50, step: 1 }, { name: 'signal', type: 'number', label: 'Signal', default: 9, min: 3, max: 20, step: 1 }],
    riskPerTradePct: 1.5, timeframe: 'H1', expectedHoldHours: 8,
  },
  {
    id: 'bb_squeeze', name: 'BB Squeeze Breakout',
    description: 'Bollinger squeeze breakout from built-in library.',
    repo: 'built-in',
    allowedRegimes: ['expansion', 'trend'], allowedSessions: ['london', 'new_york'], suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: { bbPeriod: 20, bbStd: 2, squeezeMult: 1.5 },
    paramSchema: [{ name: 'bbPeriod', type: 'number', label: 'BB Period', default: 20, min: 10, max: 50, step: 1 }, { name: 'bbStd', type: 'number', label: 'BB Std', default: 2, min: 1, max: 4, step: 0.1 }],
    riskPerTradePct: 1.0, timeframe: 'M15', expectedHoldHours: 2,
  },
  {
    id: 'ichimoku', name: 'Ichimoku Cloud System',
    description: 'Ichimoku Kinko Hyo from built-in library with TK cross + cloud filter.',
    repo: 'built-in',
    allowedRegimes: ['trend'], allowedSessions: ['asian', 'london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { tenkan: 9, kijun: 26, senkou: 52 },
    paramSchema: [{ name: 'tenkan', type: 'number', label: 'Tenkan', default: 9, min: 5, max: 20, step: 1 }, { name: 'kijun', type: 'number', label: 'Kijun', default: 26, min: 10, max: 40, step: 1 }, { name: 'senkou', type: 'number', label: 'Senkou', default: 52, min: 20, max: 100, step: 5 }],
    riskPerTradePct: 1.0, timeframe: 'H1', expectedHoldHours: 24,
  },
  {
    id: 'atr_trailing', name: 'ATR Trailing Stop',
    description: 'Chandelier trailing stop with ADX trend filter. From built-in library.',
    repo: 'built-in',
    allowedRegimes: ['trend'], allowedSessions: ['london', 'new_york', 'overlap'], suitedFor: ['fx', 'gold'],
    defaultParams: { atrPeriod: 14, atrMult: 3, trailStep: 1 },
    paramSchema: [{ name: 'atrPeriod', type: 'number', label: 'ATR Period', default: 14, min: 5, max: 30, step: 1 }, { name: 'atrMult', type: 'number', label: 'ATR Mult', default: 3, min: 1, max: 5, step: 0.5 }, { name: 'trailStep', type: 'number', label: 'Trail Step', default: 1, min: 1, max: 5, step: 1 }],
    riskPerTradePct: 2.0, timeframe: 'H1', expectedHoldHours: 24,
  },
]

export function getStrategyManifest(id: string): StrategyManifest | undefined {
  return STRATEGY_MANIFESTS.find((s) => s.id === id)
}
