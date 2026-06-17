/**
 * Performance calculator — computes real trade metrics from the DB.
 *
 * Reads closed trades from the Trade table, computes Sharpe / Calmar /
 * expectancy / profit factor / R-multiple / drawdown, and persists
 * a PerformanceSnapshot for the requested period.
 */
import 'server-only'
import { db } from '@/lib/db'
import { logAudit } from '@/lib/risk/engine'

export type Period = 'daily' | 'weekly' | 'monthly' | 'all'

export type PerformanceMetrics = {
  period: Period
  snapshotDate: string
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
  avgRMultiple: number
  avgHoldHours: number
  // For UI
  equityCurve: Array<{ time: string; equity: number; drawdown: number }>
  tradeDistribution: {
    bySymbol: Array<{ symbol: string; trades: number; pnl: number; winRate: number }>
    byStrategy: Array<{ strategy: string; trades: number; pnl: number; winRate: number }>
    byDirection: { buys: number; sells: number; buysPnl: number; sellsPnl: number }
    byExitReason: Array<{ reason: string; count: number; pnl: number }>
  }
  bestTrade: { symbol: string; pnl: number; ticket: number } | null
  worstTrade: { symbol: string; pnl: number; ticket: number } | null
  longestStreak: { type: 'win' | 'loss'; count: number }
}

export async function computePerformance(period: Period = 'all'): Promise<PerformanceMetrics> {
  const t0 = Date.now()
  const now = new Date()
  let startDate: Date | undefined

  switch (period) {
    case 'daily':
      startDate = new Date(now.getTime() - 24 * 3600_000)
      break
    case 'weekly':
      startDate = new Date(now.getTime() - 7 * 24 * 3600_000)
      break
    case 'monthly':
      startDate = new Date(now.getTime() - 30 * 24 * 3600_000)
      break
    case 'all':
    default:
      startDate = undefined
  }

  // Fetch closed trades in period
  const trades = await db.trade.findMany({
    where: {
      status: 'closed',
      closeTime: startDate ? { gte: startDate } : undefined,
    },
    orderBy: { closeTime: 'asc' },
  })

  // Get starting balance (use first trade's open or 10000 default)
  const initialBalance = 10000 // could be configurable
  let runningEquity = initialBalance
  const equityCurve: Array<{ time: string; equity: number; drawdown: number }> = [
    { time: startDate?.toISOString() || new Date(now.getTime() - 30 * 24 * 3600_000).toISOString(), equity: initialBalance, drawdown: 0 },
  ]
  let peak = initialBalance
  let maxDD = 0
  let maxDDPct = 0

  for (const trade of trades) {
    const pnl = trade.profit || 0
    runningEquity += pnl
    if (runningEquity > peak) peak = runningEquity
    const dd = peak - runningEquity
    if (dd > maxDD) {
      maxDD = dd
      maxDDPct = peak > 0 ? (dd / peak) * 100 : 0
    }
    equityCurve.push({
      time: trade.closeTime?.toISOString() || new Date().toISOString(),
      equity: runningEquity,
      drawdown: dd,
    })
  }

  // Metrics
  const wins = trades.filter((t) => (t.profit || 0) > 0)
  const losses = trades.filter((t) => (t.profit || 0) <= 0)
  const grossProfit = wins.reduce((s, t) => s + (t.profit || 0), 0)
  const grossLoss = Math.abs(losses.reduce((s, t) => s + (t.profit || 0), 0))
  const netProfit = runningEquity - initialBalance
  const netProfitPct = (netProfit / initialBalance) * 100
  const avgWin = wins.length > 0 ? grossProfit / wins.length : 0
  const avgLoss = losses.length > 0 ? grossLoss / losses.length : 0
  const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : (grossProfit > 0 ? Infinity : 0)
  const expectancy = trades.length > 0
    ? (wins.length / trades.length) * avgWin - (losses.length / trades.length) * avgLoss
    : 0
  // Sharpe — using trade returns (not bar returns, simplified)
  const returns = trades.map((t) => (t.profit || 0) / initialBalance)
  const meanReturn = returns.length > 0 ? returns.reduce((s, r) => s + r, 0) / returns.length : 0
  const stdReturn = returns.length > 1
    ? Math.sqrt(returns.reduce((s, r) => s + (r - meanReturn) ** 2, 0) / (returns.length - 1))
    : 0
  // Annualize: assume ~252 trading days, ~3 trades/day = ~750 trades/year
  const tradesPerYear = 750
  const sharpe = stdReturn > 0 ? (meanReturn / stdReturn) * Math.sqrt(tradesPerYear) : 0
  const calmar = maxDDPct > 0 ? netProfitPct / maxDDPct : 0

  // R-multiple (simplified: assume 1R = risk_per_trade_pct of equity)
  // For closed trades, R = pnl / (riskAmount). Without storing riskAmount we estimate from SL distance.
  // For Phase 4 simplicity, use pnl / avgLoss as R proxy (avgLoss = -1R)
  const avgRMultiple = avgLoss > 0
    ? trades.reduce((s, t) => s + (t.profit || 0) / avgLoss, 0) / trades.length
    : 0

  // Avg hold time
  const avgHoldHours = trades.length > 0
    ? trades.reduce((s, t) => {
        if (!t.closeTime) return s
        const openT = t.openTime.getTime()
        const closeT = t.closeTime.getTime()
        return s + (closeT - openT) / 3600_000
      }, 0) / trades.length
    : 0

  // Trade distribution
  const symbolMap = new Map<string, { trades: number; pnl: number; wins: number }>()
  const strategyMap = new Map<string, { trades: number; pnl: number; wins: number }>()
  let buys = 0, sells = 0, buysPnl = 0, sellsPnl = 0
  const exitMap = new Map<string, { count: number; pnl: number }>()

  for (const t of trades) {
    // by symbol
    const s = symbolMap.get(t.symbol) || { trades: 0, pnl: 0, wins: 0 }
    s.trades++
    s.pnl += t.profit || 0
    if ((t.profit || 0) > 0) s.wins++
    symbolMap.set(t.symbol, s)
    // by strategy
    const stratKey = t.strategy || 'manual'
    const st = strategyMap.get(stratKey) || { trades: 0, pnl: 0, wins: 0 }
    st.trades++
    st.pnl += t.profit || 0
    if ((t.profit || 0) > 0) st.wins++
    strategyMap.set(stratKey, st)
    // by direction
    if (t.direction === 'buy') {
      buys++
      buysPnl += t.profit || 0
    } else {
      sells++
      sellsPnl += t.profit || 0
    }
    // by exit reason (we don't track this in DB yet — use status as proxy)
    const exitKey = t.status
    const e = exitMap.get(exitKey) || { count: 0, pnl: 0 }
    e.count++
    e.pnl += t.profit || 0
    exitMap.set(exitKey, e)
  }

  const bySymbol = Array.from(symbolMap.entries()).map(([symbol, v]) => ({
    symbol,
    trades: v.trades,
    pnl: v.pnl,
    winRate: v.trades > 0 ? (v.wins / v.trades) * 100 : 0,
  })).sort((a, b) => b.pnl - a.pnl)

  const byStrategy = Array.from(strategyMap.entries()).map(([strategy, v]) => ({
    strategy,
    trades: v.trades,
    pnl: v.pnl,
    winRate: v.trades > 0 ? (v.wins / v.trades) * 100 : 0,
  })).sort((a, b) => b.pnl - a.pnl)

  const byExitReason = Array.from(exitMap.entries()).map(([reason, v]) => ({
    reason,
    count: v.count,
    pnl: v.pnl,
  }))

  // Best / worst trade
  let bestTrade: PerformanceMetrics['bestTrade'] = null
  let worstTrade: PerformanceMetrics['worstTrade'] = null
  for (const t of trades) {
    const pnl = t.profit || 0
    if (!bestTrade || pnl > bestTrade.pnl) {
      bestTrade = { symbol: t.symbol, pnl, ticket: t.ticket }
    }
    if (!worstTrade || pnl < worstTrade.pnl) {
      worstTrade = { symbol: t.symbol, pnl, ticket: t.ticket }
    }
  }

  // Longest streak
  let currentStreakType: 'win' | 'loss' | null = null
  let currentStreak = 0
  let longestStreakType: 'win' | 'loss' = 'win'
  let longestStreakCount = 0
  for (const t of trades) {
    const pnl = t.profit || 0
    const type: 'win' | 'loss' = pnl > 0 ? 'win' : 'loss'
    if (type === currentStreakType) {
      currentStreak++
    } else {
      currentStreakType = type
      currentStreak = 1
    }
    if (currentStreak > longestStreakCount) {
      longestStreakCount = currentStreak
      longestStreakType = type
    }
  }

  const metrics: PerformanceMetrics = {
    period,
    snapshotDate: now.toISOString().slice(0, 10),
    totalTrades: trades.length,
    wins: wins.length,
    losses: losses.length,
    winRate: trades.length > 0 ? (wins.length / trades.length) * 100 : 0,
    netProfit,
    netProfitPct,
    avgWin,
    avgLoss,
    profitFactor,
    expectancy,
    maxDrawdown: maxDD,
    maxDrawdownPct: maxDDPct,
    sharpeRatio: sharpe,
    calmarRatio: calmar,
    avgRMultiple,
    avgHoldHours,
    equityCurve,
    tradeDistribution: {
      bySymbol,
      byStrategy,
      byDirection: { buys, sells, buysPnl, sellsPnl },
      byExitReason,
    },
    bestTrade,
    worstTrade,
    longestStreak: { type: longestStreakType, count: longestStreakCount },
  }

  // Persist snapshot
  await db.performanceSnapshot.create({
    data: {
      snapshotDate: metrics.snapshotDate,
      period,
      totalTrades: metrics.totalTrades,
      winRate: metrics.winRate,
      netProfit: metrics.netProfit,
      netProfitPct: metrics.netProfitPct,
      profitFactor: isFinite(metrics.profitFactor) ? metrics.profitFactor : 999,
      expectancy: metrics.expectancy,
      maxDrawdownPct: metrics.maxDrawdownPct,
      sharpeRatio: metrics.sharpeRatio,
      calmarRatio: metrics.calmarRatio,
      avgRMultiple: metrics.avgRMultiple,
      equityJson: JSON.stringify(metrics.equityCurve),
      tradeDistributionJson: JSON.stringify(metrics.tradeDistribution),
    },
  })

  await logAudit({
    category: 'system',
    action: 'performance.computed',
    payloadJson: JSON.stringify({
      period,
      totalTrades: metrics.totalTrades,
      netProfit: metrics.netProfit,
      winRate: metrics.winRate,
    }),
    outcome: 'success',
    durationMs: Date.now() - t0,
  })

  return metrics
}

export async function getLatestPerformanceSnapshot(period: Period = 'all') {
  const snap = await db.performanceSnapshot.findFirst({
    where: { period },
    orderBy: { computedAt: 'desc' },
  })
  if (!snap) return null
  return {
    ...snap,
    equityCurve: JSON.parse(snap.equityJson),
    tradeDistribution: JSON.parse(snap.tradeDistributionJson),
  }
}
