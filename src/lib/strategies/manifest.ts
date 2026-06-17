/**
 * Strategy manifest — declarative description of each strategy.
 *
 * Inspired by Argus's `StrategyManifest` struct + bitmask approach.
 * Each strategy declares which regimes + sessions it's allowed to trade in,
 * and which markets it's suited for.
 */
export type MarketRegime = 'trend' | 'range' | 'expansion' | 'compression' | 'reversal' | 'unknown'
export type TradingSession = 'asian' | 'london' | 'new_york' | 'overlap' | 'off'

export type StrategyManifest = {
  id: string
  name: string
  description: string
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
  timeframe: 'M5' | 'M15' | 'M30' | 'H1' | 'H4' | 'D1'
  expectedHoldHours: number
}

export const STRATEGY_MANIFESTS: StrategyManifest[] = [
  {
    id: 'macd_ema_trend',
    name: 'MACD-EMA Trend Follow',
    description: 'MACD(12,26,9) crossover confirmed by EMA(100) filter. Enters on MACD signal line cross when price is on the correct side of EMA(100). ATR-based SL/TP with ratcheting trailing stop.',
    allowedRegimes: ['trend', 'expansion'],
    allowedSessions: ['london', 'new_york', 'overlap'],
    suitedFor: ['fx', 'gold'],
    defaultParams: {
      macdFast: 12,
      macdSlow: 26,
      macdSignal: 9,
      emaPeriod: 100,
      atrPeriod: 14,
      atrSlMult: 1.5,
      atrTpMult: 3.0,
    },
    paramSchema: [
      { name: 'macdFast', type: 'number', label: 'MACD Fast', default: 12, min: 2, max: 50, step: 1 },
      { name: 'macdSlow', type: 'number', label: 'MACD Slow', default: 26, min: 5, max: 100, step: 1 },
      { name: 'macdSignal', type: 'number', label: 'MACD Signal', default: 9, min: 2, max: 50, step: 1 },
      { name: 'emaPeriod', type: 'number', label: 'EMA Filter', default: 100, min: 20, max: 400, step: 1 },
      { name: 'atrPeriod', type: 'number', label: 'ATR Period', default: 14, min: 5, max: 50, step: 1 },
      { name: 'atrSlMult', type: 'number', label: 'ATR SL Mult', default: 1.5, min: 0.5, max: 5, step: 0.1 },
      { name: 'atrTpMult', type: 'number', label: 'ATR TP Mult', default: 3.0, min: 1, max: 10, step: 0.1 },
    ],
    riskPerTradePct: 1.0,
    timeframe: 'H1',
    expectedHoldHours: 8,
  },
  {
    id: 'bb_rsi_mean_reversion',
    name: 'BB-RSI Mean Reversion',
    description: 'Buys when RSI<30 and price closes below lower Bollinger Band, then bounces back above. Sells the inverse. Targets the BB middle band. Best in range regimes.',
    allowedRegimes: ['range', 'compression'],
    allowedSessions: ['asian', 'london', 'new_york', 'overlap'],
    suitedFor: ['fx', 'gold'],
    defaultParams: {
      bbPeriod: 20,
      bbStd: 2.0,
      rsiPeriod: 14,
      rsiOversold: 30,
      rsiOverbought: 70,
    },
    paramSchema: [
      { name: 'bbPeriod', type: 'number', label: 'BB Period', default: 20, min: 5, max: 100, step: 1 },
      { name: 'bbStd', type: 'number', label: 'BB Std Dev', default: 2.0, min: 1, max: 4, step: 0.1 },
      { name: 'rsiPeriod', type: 'number', label: 'RSI Period', default: 14, min: 2, max: 50, step: 1 },
      { name: 'rsiOversold', type: 'number', label: 'RSI Oversold', default: 30, min: 10, max: 40, step: 1 },
      { name: 'rsiOverbought', type: 'number', label: 'RSI Overbought', default: 70, min: 60, max: 90, step: 1 },
    ],
    riskPerTradePct: 0.75,
    timeframe: 'M15',
    expectedHoldHours: 3,
  },
  {
    id: 'smc_ob_retest',
    name: 'SMC Order Block Retest',
    description: 'Identifies institutional Order Blocks via SMC library. Enters on price retest of an active (unmitigated) OB, with SL just beyond the OB and TP at next liquidity zone. Requires bullish OB for longs, bearish OB for shorts.',
    allowedRegimes: ['trend', 'range', 'reversal'],
    allowedSessions: ['london', 'new_york', 'overlap'],
    suitedFor: ['fx', 'gold', 'crypto'],
    defaultParams: {
      swingLength: 10,
      requireBOS: true,
      obMaxAgeBars: 50,
      slBufferPct: 0.1,
    },
    paramSchema: [
      { name: 'swingLength', type: 'number', label: 'Swing Length', default: 10, min: 2, max: 50, step: 1 },
      { name: 'requireBOS', type: 'boolean', label: 'Require BOS Confirmation', default: true },
      { name: 'obMaxAgeBars', type: 'number', label: 'Max OB Age (bars)', default: 50, min: 5, max: 200, step: 1 },
      { name: 'slBufferPct', type: 'number', label: 'SL Buffer %', default: 0.1, min: 0, max: 1, step: 0.05 },
    ],
    riskPerTradePct: 1.0,
    timeframe: 'H4',
    expectedHoldHours: 24,
  },
  {
    id: 'orb_hybrid',
    name: 'Opening Range Breakout',
    description: 'Defines the opening range (first N minutes of London or NY session). Enters on breakout of the range with expansion confirmation. Stops at opposite end of range, targets 2× range size.',
    allowedRegimes: ['expansion', 'trend'],
    allowedSessions: ['london', 'new_york'],
    suitedFor: ['fx', 'gold'],
    defaultParams: {
      rangeMinutes: 60,
      session: 'london',
      expansionMult: 1.2,
      allowFailureTrade: true,
    },
    paramSchema: [
      { name: 'rangeMinutes', type: 'number', label: 'Range Minutes', default: 60, min: 15, max: 240, step: 15 },
      { name: 'session', type: 'select', label: 'Session', default: 'london', options: ['london', 'new_york'] },
      { name: 'expansionMult', type: 'number', label: 'Expansion Mult', default: 1.2, min: 1, max: 3, step: 0.1 },
      { name: 'allowFailureTrade', type: 'boolean', label: 'Allow Failure Trade', default: true },
    ],
    riskPerTradePct: 0.5,
    timeframe: 'M15',
    expectedHoldHours: 4,
  },
]

export function getStrategyManifest(id: string): StrategyManifest | undefined {
  return STRATEGY_MANIFESTS.find((s) => s.id === id)
}
