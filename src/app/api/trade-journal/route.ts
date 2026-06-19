import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  try {
    const url = new URL(req.url)
    const period = url.searchParams.get('period') || 'all' // daily | weekly | monthly | all
    const limit = Math.min(100, Number(url.searchParams.get('limit')) || 50)

    // Calculate date filter
    let dateFilter: Date | null = null
    const now = new Date()
    if (period === 'daily') dateFilter = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    else if (period === 'weekly') dateFilter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    else if (period === 'monthly') dateFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)

    // Fetch closed trades
    const closedTrades = await db.trade.findMany({
      where: {
        status: 'closed',
        ...(dateFilter ? { closeTime: { gte: dateFilter } } : {}),
      },
      orderBy: { closeTime: 'desc' },
      take: limit,
    })

    // Fetch journal entries
    const journalEntries = await db.journalEntry.findMany({
      where: {
        type: { in: ['trade_close', 'daily_summary', 'ai_observation'] },
        ...(dateFilter ? { createdAt: { gte: dateFilter } } : {}),
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    })

    // Compute analysis
    const totalTrades = closedTrades.length
    const wins = closedTrades.filter((t) => (t.profit || 0) > 0)
    const losses = closedTrades.filter((t) => (t.profit || 0) <= 0)
    const winRate = totalTrades > 0 ? (wins.length / totalTrades) * 100 : 0
    const netProfit = closedTrades.reduce((s, t) => s + (t.profit || 0), 0)
    const grossProfit = wins.reduce((s, t) => s + (t.profit || 0), 0)
    const grossLoss = Math.abs(losses.reduce((s, t) => s + (t.profit || 0), 0))
    const profitFactor = grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? Infinity : 0

    // Best / worst trades
    const bestTrade = closedTrades.length > 0
      ? closedTrades.reduce((best, t) => (t.profit || 0) > (best.profit || 0) ? t : best)
      : null
    const worstTrade = closedTrades.length > 0
      ? closedTrades.reduce((worst, t) => (t.profit || 0) < (worst.profit || 0) ? t : worst)
      : null

    // Pattern detection
    const consecutiveLosses = findLongestStreak(closedTrades, false)
    const consecutiveWins = findLongestStreak(closedTrades, true)

    // Performance by symbol
    const bySymbol: Record<string, { trades: number; wins: number; pnl: number }> = {}
    for (const t of closedTrades) {
      if (!bySymbol[t.symbol]) bySymbol[t.symbol] = { trades: 0, wins: 0, pnl: 0 }
      bySymbol[t.symbol].trades++
      if ((t.profit || 0) > 0) bySymbol[t.symbol].wins++
      bySymbol[t.symbol].pnl += (t.profit || 0)
    }

    // Performance by direction
    const byDirection = { buys: { count: 0, wins: 0, pnl: 0 }, sells: { count: 0, wins: 0, pnl: 0 } }
    for (const t of closedTrades) {
      const dir = t.direction === 'buy' ? 'buys' : 'sells'
      byDirection[dir].count++
      if ((t.profit || 0) > 0) byDirection[dir].wins++
      byDirection[dir].pnl += (t.profit || 0)
    }

    // Generate insights
    const insights: string[] = []
    if (totalTrades >= 5) {
      if (winRate >= 60) insights.push(`Strong win rate (${winRate.toFixed(0)}%) — strategy is working`)
      else if (winRate <= 40) insights.push(`Low win rate (${winRate.toFixed(0)}%) — consider tightening SL or filtering signals`)
      if (profitFactor >= 2) insights.push(`Excellent profit factor (${profitFactor.toFixed(2)}) — winners significantly outsize losers`)
      else if (profitFactor < 1) insights.push(`Profit factor below 1.0 — you're losing money overall`)
      if (consecutiveLosses >= 3) insights.push(`${consecutiveLosses} consecutive losses — consider pausing to re-evaluate`)
      if (byDirection.buys.pnl > byDirection.sells.pnl * 1.5) insights.push(`Long bias detected — buys outperform sells considerably`)
      else if (byDirection.sells.pnl > byDirection.buys.pnl * 1.5) insights.push(`Short bias detected — sells outperform buys considerably`)
    }
    if (totalTrades === 0) insights.push('No closed trades in this period — start trading to generate data')

    return NextResponse.json({
      period,
      totalTrades,
      wins: wins.length,
      losses: losses.length,
      winRate,
      netProfit,
      profitFactor,
      bestTrade: bestTrade ? { symbol: bestTrade.symbol, pnl: bestTrade.profit, ticket: bestTrade.ticket } : null,
      worstTrade: worstTrade ? { symbol: worstTrade.symbol, pnl: worstTrade.profit, ticket: worstTrade.ticket } : null,
      consecutiveWins,
      consecutiveLosses,
      bySymbol: Object.entries(bySymbol).map(([symbol, data]) => ({
        symbol,
        ...data,
        winRate: data.trades > 0 ? (data.wins / data.trades) * 100 : 0,
      })),
      byDirection: {
        buys: byDirection.buys,
        sells: byDirection.sells,
      },
      journalEntries: journalEntries.map((e) => ({
        id: e.id,
        title: e.title,
        content: e.content,
        type: e.type,
        tags: JSON.parse(e.tagsJson || '[]'),
        createdAt: e.createdAt.toISOString(),
      })),
      insights,
      avgTradePnl: totalTrades > 0 ? netProfit / totalTrades : 0,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

function findLongestStreak(trades: any[], lookingForWin: boolean): number {
  let maxStreak = 0
  let currentStreak = 0
  for (const t of trades) {
    const isWin = (t.profit || 0) > 0
    if (isWin === lookingForWin) {
      currentStreak++
      if (currentStreak > maxStreak) maxStreak = currentStreak
    } else {
      currentStreak = 0
    }
  }
  return maxStreak
}
