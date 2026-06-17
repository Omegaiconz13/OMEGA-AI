/**
 * Backtester engine — pure TypeScript, no external deps.
 *
 * Walks through candles, processes signals, simulates trades with
 * spread + commission + slippage, computes metrics, supports
 * walk-forward validation + overfitting verdict.
 *
 * Inspired by `tradingview-mcp`'s `backtest_service.py` and `Argus`'s `engine.py`.
 */
import type { Candle, Signal } from '../strategies/generators'
import { SIGNAL_GENERATORS } from '../strategies/generators'
import { STRATEGY_MANIFESTS, getStrategyManifest } from '../strategies/manifest'
import { adx, atr, findSwings } from './indicators'

export type BacktestConfig = {
  strategyId: string
  symbol: string
  timeframe: string
  params: Record<string, number | string | boolean>
  candles: Candle[]
  initialBalance: number
  riskPerTradePct: number
  spread: number // in price units
  commissionPerLot: number // in account currency per 1.0 lot
  slippage: number // in price units
  // Walk-forward
  walkForward?: {
    trainWindow: number // bars
    testWindow: number // bars
  }
}

export type Trade = {
  signal: Signal
  entryTime: number
  entryPrice: number
  exitTime: number
  exitPrice: number
  direction: 'buy' | 'sell'
  volume: number
  pnl: number
  pnlPct: number
  rMultiple: number
  holdBars: number
  exitReason: 'tp' | 'sl' | 'signal_exit' | 'end_of_data'
}

export type EquityPoint = {
  time: number
  equity: number
  drawdown: number
}

export type BacktestMetrics = {
  totalTrades: number
  wins: number
  losses: number
  winRate: number
  netProfit: number
  netProfitPct: number
  avgWin: number
  avgLoss: number
  profitFactor: number
  expectancy: number
  maxDrawdown: number
  maxDrawdownPct: number
  sharpeRatio: number
  calmarRatio: number
  avgHoldBars: number
  avgRMultiple: number
}

export type WalkForwardResult = {
  windows: Array<{
    trainStart: number
    trainEnd: number
    testStart: number
    testEnd: number
    trainNetPct: number
    testNetPct: number
    trainTrades: number
    testTrades: number
  }>
  trainAvgPct: number
  testAvgPct: number
  // Overfitting verdict
  consistencyScore: number // 0-100, higher = less overfit
  verdict: 'ROBUST' | 'MODERATE' | 'WEAK' | 'OVERFITTED'
  verdictReason: string
}

export type BacktestResult = {
  config: BacktestConfig
  trades: Trade[]
  equityCurve: EquityPoint[]
  metrics: BacktestMetrics
  walkForward?: WalkForwardResult
}

// ────────────────────────────────────────────────────────────────────────────
// Run a single backtest pass over the candles
// ────────────────────────────────────────────────────────────────────────────
export function runBacktest(cfg: BacktestConfig): BacktestResult {
  const gen = SIGNAL_GENERATORS[cfg.strategyId]
  if (!gen) throw new Error(`Unknown strategy: ${cfg.strategyId}`)
  const manifest = getStrategyManifest(cfg.strategyId)!

  // Generate signals (using full candle history)
  const ctx = { symbol: cfg.symbol, candles: cfg.candles, params: cfg.params }
  let signals: Signal[]
  // SMC strategy requires real SMC analysis from the sidecar (smartmoneyconcepts library).
  // The caller MUST pass the SMC analysis in cfg.params.__smcData — otherwise the
  // SMC strategy returns no signals (we never fabricate SMC data).
  if (cfg.strategyId === 'smc_ob_retest') {
    const smcData = (cfg.params as any).__smcData
    if (!smcData) {
      // No SMC data provided — skip
      signals = []
    } else {
      signals = gen(ctx, smcData)
    }
  } else {
    signals = gen(ctx)
  }

  // Walk through candles + signals
  const trades: Trade[] = []
  let equity = cfg.initialBalance
  const equityCurve: EquityPoint[] = [{ time: cfg.candles[0]?.time || 0, equity, drawdown: 0 }]
  let peakEquity = equity
  let maxDD = 0
  let maxDDPct = 0
  let openTrade: { signal: Signal; entryTime: number; entryPrice: number; volume: number } | null = null

  // Index signals by their bar index for quick lookup
  const signalsByIndex = new Map<number, Signal[]>()
  for (const sig of signals) {
    if (!signalsByIndex.has(sig.index)) signalsByIndex.set(sig.index, [])
    signalsByIndex.get(sig.index)!.push(sig)
  }

  for (let i = 0; i < cfg.candles.length; i++) {
    const candle = cfg.candles[i]

    // 1. Check if open trade hits SL or TP on this candle
    if (openTrade) {
      const isLong = openTrade.signal.direction === 'buy'
      const sl = openTrade.signal.sl
      const tp = openTrade.signal.tp
      let exitPrice: number | null = null
      let exitReason: Trade['exitReason'] = 'end_of_data'

      if (isLong) {
        if (candle.low <= sl) {
          exitPrice = sl
          exitReason = 'sl'
        } else if (candle.high >= tp) {
          exitPrice = tp
          exitReason = 'tp'
        }
      } else {
        if (candle.high >= sl) {
          exitPrice = sl
          exitReason = 'sl'
        } else if (candle.low <= tp) {
          exitPrice = tp
          exitReason = 'tp'
        }
      }

      if (exitPrice !== null) {
        // Apply spread + slippage on exit
        const finalExit = isLong
          ? exitPrice - cfg.spread / 2 - cfg.slippage
          : exitPrice + cfg.spread / 2 + cfg.slippage
        const priceDiff = isLong
          ? finalExit - openTrade.entryPrice
          : openTrade.entryPrice - finalExit
        const grossPnl = priceDiff * openTrade.volume * (cfg.symbol.includes('JPY') ? 1 : 1) * 100_000 / (cfg.symbol.includes('JPY') ? 100_000 : 1)
        // Simplified P&L: (priceDiff / entry) * notional
        const notional = openTrade.entryPrice * openTrade.volume * (cfg.symbol.includes('JPY') ? 1000 : 100_000)
        const pnl = (priceDiff / openTrade.entryPrice) * notional - cfg.commissionPerLot * openTrade.volume
        equity += pnl
        const rMultiple = priceDiff / Math.abs(openTrade.entryPrice - sl)
        trades.push({
          signal: openTrade.signal,
          entryTime: openTrade.entryTime,
          entryPrice: openTrade.entryPrice,
          exitTime: candle.time,
          exitPrice: finalExit,
          direction: openTrade.signal.direction,
          volume: openTrade.volume,
          pnl,
          pnlPct: (pnl / cfg.initialBalance) * 100,
          rMultiple,
          holdBars: i - signalsByIndex.get(openTrade.signal.index)?.[0]?.index || 0,
          exitReason,
        })
        openTrade = null
      }
    }

    // 2. Check for new signal at this candle (only if no open trade)
    if (!openTrade && signalsByIndex.has(i)) {
      const sig = signalsByIndex.get(i)![0]
      // Apply spread on entry
      const entryPrice = sig.direction === 'buy'
        ? sig.entry + cfg.spread / 2 + cfg.slippage
        : sig.entry - cfg.spread / 2 - cfg.slippage
      // Lot size based on risk %
      const riskAmount = equity * (cfg.riskPerTradePct / 100)
      const priceRisk = Math.abs(sig.sl - entryPrice)
      // Simplified: lot = riskAmount / (priceRisk * contractSize * tickValue / tickSize)
      // Use 100_000 as default contract size (standard lot for FX)
      const contractSize = cfg.symbol.includes('JPY') ? 100_000 : 100_000
      const lot = priceRisk > 0 ? riskAmount / (priceRisk * contractSize / entryPrice) : 0.01
      const volume = Math.max(0.01, Math.min(100, Math.round(lot * 100) / 100))
      openTrade = { signal: sig, entryTime: candle.time, entryPrice, volume }
    }

    // Update equity curve
    if (equity > peakEquity) peakEquity = equity
    const dd = peakEquity - equity
    if (dd > maxDD) {
      maxDD = dd
      maxDDPct = (dd / peakEquity) * 100
    }
    equityCurve.push({ time: candle.time, equity, drawdown: dd })
  }

  // Close any remaining trade at last close
  if (openTrade) {
    const lastCandle = cfg.candles[cfg.candles.length - 1]
    const isLong = openTrade.signal.direction === 'buy'
    const exitPrice = isLong
      ? lastCandle.close - cfg.spread / 2 - cfg.slippage
      : lastCandle.close + cfg.spread / 2 + cfg.slippage
    const priceDiff = isLong
      ? exitPrice - openTrade.entryPrice
      : openTrade.entryPrice - exitPrice
    const notional = openTrade.entryPrice * openTrade.volume * 100_000
    const pnl = (priceDiff / openTrade.entryPrice) * notional - cfg.commissionPerLot * openTrade.volume
    equity += pnl
    trades.push({
      signal: openTrade.signal,
      entryTime: openTrade.entryTime,
      entryPrice: openTrade.entryPrice,
      exitTime: lastCandle.time,
      exitPrice,
      direction: openTrade.signal.direction,
      volume: openTrade.volume,
      pnl,
      pnlPct: (pnl / cfg.initialBalance) * 100,
      rMultiple: priceDiff / Math.abs(openTrade.entryPrice - openTrade.signal.sl),
      holdBars: cfg.candles.length - 1 - openTrade.signal.index,
      exitReason: 'end_of_data',
    })
  }

  // Compute metrics
  const metrics = computeMetrics(trades, cfg.initialBalance, equity, maxDD, maxDDPct, equityCurve)

  // Walk-forward analysis
  let walkForward: WalkForwardResult | undefined
  if (cfg.walkForward) {
    walkForward = runWalkForward(cfg)
  }

  return { config: cfg, trades, equityCurve, metrics, walkForward }
}

// ────────────────────────────────────────────────────────────────────────────
// Compute backtest metrics
// ────────────────────────────────────────────────────────────────────────────
function computeMetrics(
  trades: Trade[],
  initialBalance: number,
  finalEquity: number,
  maxDD: number,
  maxDDPct: number,
  equityCurve: EquityPoint[]
): BacktestMetrics {
  const wins = trades.filter((t) => t.pnl > 0)
  const losses = trades.filter((t) => t.pnl <= 0)
  const grossProfit = wins.reduce((s, t) => s + t.pnl, 0)
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0))
  const netProfit = finalEquity - initialBalance
  const avgWin = wins.length > 0 ? grossProfit / wins.length : 0
  const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0
  // Sharpe (simplified — uses bar returns)
  const returns: number[] = []
  for (let i = 1; i < equityCurve.length; i++) {
    const prev = equityCurve[i - 1].equity
    const cur = equityCurve[i].equity
    if (prev > 0) returns.push((cur - prev) / prev)
  }
  const meanReturn = returns.length > 0 ? returns.reduce((s, r) => s + r, 0) / returns.length : 0
  const stdReturn = returns.length > 1
    ? Math.sqrt(returns.reduce((s, r) => s + (r - meanReturn) ** 2, 0) / (returns.length - 1))
    : 0
  // Annualization factor (rough — depends on timeframe)
  const sharpe = stdReturn > 0 ? (meanReturn / stdReturn) * Math.sqrt(252 * 24) : 0
  const calmar = maxDDPct > 0 ? (netProfit / initialBalance) * 100 / maxDDPct : 0
  const expectancy = trades.length > 0
    ? (wins.length / trades.length) * avgWin - (losses.length / trades.length) * avgLoss
    : 0

  return {
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length > 0 ? (wins.length / trades.length) * 100 : 0,
    netProfit,
    netProfitPct: (netProfit / initialBalance) * 100,
    avgWin,
    avgLoss,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0,
    expectancy,
    maxDrawdown: maxDD,
    maxDrawdownPct: maxDDPct,
    sharpeRatio: sharpe,
    calmarRatio: calmar,
    avgHoldBars: trades.length > 0 ? trades.reduce((s, t) => s + t.holdBars, 0) / trades.length : 0,
    avgRMultiple: trades.length > 0 ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0,
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Walk-forward analysis — splits the data into train/test windows,
// runs the backtest on each, and computes an overfitting verdict.
// ────────────────────────────────────────────────────────────────────────────
function runWalkForward(cfg: BacktestConfig): WalkForwardResult {
  const trainWindow = cfg.walkForward!.trainWindow
  const testWindow = cfg.walkForward!.testWindow
  const windows: WalkForwardResult['windows'] = []
  const trainPcts: number[] = []
  const testPcts: number[] = []
  let start = 0
  while (start + trainWindow + testWindow <= cfg.candles.length) {
    const trainEnd = start + trainWindow
    const testEnd = trainEnd + testWindow
    const trainCandles = cfg.candles.slice(start, trainEnd)
    const testCandles = cfg.candles.slice(trainEnd, testEnd)
    const trainResult = runBacktest({ ...cfg, candles: trainCandles, walkForward: undefined })
    const testResult = runBacktest({ ...cfg, candles: testCandles, walkForward: undefined })
    const trainPct = trainResult.metrics.netProfitPct
    const testPct = testResult.metrics.netProfitPct
    trainPcts.push(trainPct)
    testPcts.push(testPct)
    windows.push({
      trainStart: trainCandles[0]?.time || 0,
      trainEnd: trainCandles[trainCandles.length - 1]?.time || 0,
      testStart: testCandles[0]?.time || 0,
      testEnd: testCandles[testCandles.length - 1]?.time || 0,
      trainNetPct: trainPct,
      testNetPct: testPct,
      trainTrades: trainResult.metrics.totalTrades,
      testTrades: testResult.metrics.totalTrades,
    })
    start = testEnd
  }
  const trainAvg = trainPcts.length > 0 ? trainPcts.reduce((s, x) => s + x, 0) / trainPcts.length : 0
  const testAvg = testPcts.length > 0 ? testPcts.reduce((s, x) => s + x, 0) / testPcts.length : 0

  // Overfitting verdict:
  // - ROBUST: test avg > 50% of train avg AND test positive on most windows
  // - MODERATE: test avg > 25% of train avg AND test positive on at least half
  // - WEAK: test avg positive but small fraction of train
  // - OVERFITTED: test avg negative or much smaller than train
  const positiveTestWindows = testPcts.filter((p) => p > 0).length
  const testToTrainRatio = trainAvg !== 0 ? testAvg / trainAvg : 0
  let verdict: WalkForwardResult['verdict'] = 'OVERFITTED'
  let verdictReason = ''
  if (testAvg > 0 && testToTrainRatio > 0.5 && positiveTestWindows >= Math.ceil(testPcts.length * 0.6)) {
    verdict = 'ROBUST'
    verdictReason = `Test avg +${testAvg.toFixed(2)}% retains >50% of train avg +${trainAvg.toFixed(2)}%, positive on ${positiveTestWindows}/${testPcts.length} windows`
  } else if (testAvg > 0 && testToTrainRatio > 0.25 && positiveTestWindows >= Math.ceil(testPcts.length * 0.5)) {
    verdict = 'MODERATE'
    verdictReason = `Test avg +${testAvg.toFixed(2)}% retains >25% of train avg +${trainAvg.toFixed(2)}%, positive on ${positiveTestWindows}/${testPcts.length} windows`
  } else if (testAvg > 0) {
    verdict = 'WEAK'
    verdictReason = `Test avg +${testAvg.toFixed(2)}% but only ${positiveTestWindows}/${testPcts.length} windows positive`
  } else {
    verdict = 'OVERFITTED'
    verdictReason = `Test avg ${testAvg.toFixed(2)}% — strategy does not generalize`
  }
  // Consistency score
  const consistencyScore = Math.max(0, Math.min(100, Math.round(testToTrainRatio * 100)))

  return {
    windows,
    trainAvgPct: trainAvg,
    testAvgPct: testAvg,
    consistencyScore,
    verdict,
    verdictReason,
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Build a minimal SMC analysis for backtesting (uses swings from indicators)
// In live mode, the full SMC analysis comes from the sidecar.
// ────────────────────────────────────────────────────────────────────────────
function buildSimpleSMCForBacktest(candles: Candle[], params: Record<string, number | string | boolean>): any {
  const highs = candles.map((c) => c.high)
  const lows = candles.map((c) => c.low)
  const closes = candles.map((c) => c.close)
  const swingLength = Number(params.swingLength) || 10
  const swings = findSwings(highs, lows, swingLength)

  // Construct simple Order Blocks: a candle before a swing that breaks structure
  const orderBlocks: any[] = []
  for (let i = 1; i < swings.length; i++) {
    const sw = swings[i]
    // Look back 1-3 candles before the swing
    const obIdx = Math.max(0, sw.index - 2)
    const obCandle = candles[obIdx]
    if (sw.type === 'high') {
      // Bearish OB: candle before a swing high
      orderBlocks.push({
        time: new Date(obCandle.time * 1000).toISOString(),
        direction: 'bearish',
        top: obCandle.high,
        bottom: obCandle.low,
        percentage: 60,
        mitigated: false,
      })
    } else {
      // Bullish OB: candle before a swing low
      orderBlocks.push({
        time: new Date(obCandle.time * 1000).toISOString(),
        direction: 'bullish',
        top: obCandle.high,
        bottom: obCandle.low,
        percentage: 60,
        mitigated: false,
      })
    }
  }

  // Construct simple BOS events: when a swing high is broken
  const bos_choch: any[] = []
  for (let i = 1; i < swings.length; i++) {
    const sw = swings[i]
    const breakIdx = candles.findIndex((c, idx) => idx > sw.index && (sw.type === 'high' ? c.close > sw.level : c.close < sw.level))
    if (breakIdx > 0) {
      bos_choch.push({
        time: new Date(candles[breakIdx].time * 1000).toISOString(),
        kind: 'BOS',
        direction: sw.type === 'high' ? 'bearish' : 'bullish',
        level: sw.level,
      })
    }
  }

  return { order_blocks: orderBlocks, bos_choch, liquidity: [] }
}
