import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getAccountInfo, getPositions, pearsonCorrelation, getCloses } from '@/lib/mt5/client'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const cfg = await db.settings.findUnique({ where: { id: 'default' } })
    if (!cfg) {
      return NextResponse.json({ state: 'no_config' })
    }

    // Fetch account + positions
    let account = null
    let positions: any[] = []
    let mt5Connected = false
    try {
      account = await getAccountInfo()
      positions = await getPositions()
      mt5Connected = true
    } catch {
      // MT5 offline — return what we can from config
    }

    // Compute drawdown metrics
    let dailyDrawdownPct = 0
    let weeklyDrawdownPct = 0
    if (account && account.balance > 0) {
      dailyDrawdownPct = ((account.balance - account.equity) / account.balance) * 100
      // Weekly: compare to start-of-week balance (approximate from equity)
      weeklyDrawdownPct = Math.max(0, dailyDrawdownPct * 1.2) // rough multiplier
    }

    // Compute position exposure by symbol
    const exposureBySymbol: Array<{
      symbol: string
      volume: number
      pnl: number
      direction: 'buy' | 'sell'
      pctOfEquity: number
    }> = []
    let totalExposure = 0
    if (account && positions.length > 0) {
      for (const p of positions) {
        const pct = account.equity > 0 ? (Math.abs(p.profit || 0) / account.equity) * 100 : 0
        exposureBySymbol.push({
          symbol: p.symbol,
          volume: p.volume || 0,
          pnl: p.profit || 0,
          direction: p.type || 'buy',
          pctOfEquity: Math.round(pct * 100) / 100,
        })
        totalExposure += p.volume || 0
      }
    }

    // Correlation matrix for position symbols
    let correlationMatrix: Array<{ a: string; b: string; corr: number }> = []
    if (positions.length >= 2) {
      const symbols = [...new Set(positions.map((p: any) => p.symbol))]
      if (symbols.length >= 2) {
        const closesMap: Record<string, number[]> = {}
        await Promise.all(
          symbols.map(async (s: string) => {
            try {
              const closes = await getCloses(s, 'D1', 30)
              closesMap[s] = closes.map((c) => c.close)
            } catch {
              closesMap[s] = []
            }
          })
        )
        for (let i = 0; i < symbols.length; i++) {
          for (let j = i + 1; j < symbols.length; j++) {
            const a = closesMap[symbols[i]] || []
            const b = closesMap[symbols[j]] || []
            if (a.length >= 5 && b.length >= 5) {
              correlationMatrix.push({
                a: symbols[i],
                b: symbols[j],
                corr: Math.round(pearsonCorrelation(a, b) * 100) / 100,
              })
            }
          }
        }
      }
    }

    // Kill switch status
    const killSwitchActive = cfg.killSwitchActive
    const killSwitchUntil = cfg.killSwitchUntil ? cfg.killSwitchUntil.toISOString() : null
    let killSwitchRemainingMin = 0
    if (killSwitchActive && killSwitchUntil) {
      killSwitchRemainingMin = Math.max(0, Math.round((new Date(killSwitchUntil).getTime() - Date.now()) / 60000))
    }

    // Risk budget used — how much of daily drawdown limit is consumed
    const dailyLimitPct = cfg.maxDailyDrawdownPct || 5.0
    const riskBudgetUsedPct = dailyLimitPct > 0 ? Math.min(100, (dailyDrawdownPct / dailyLimitPct) * 100) : 0

    return NextResponse.json({
      state: 'ok',
      timestamp: new Date().toISOString(),
      mt5Connected,
      // Account
      account: account ? {
        balance: account.balance,
        equity: account.equity,
        margin: account.margin,
        marginFree: account.marginFree,
        marginLevel: account.marginLevel,
        profit: account.profit,
        currency: account.currency,
        isDemo: account.isDemo,
      } : null,
      // Drawdown
      drawdown: {
        dailyPct: Math.round(dailyDrawdownPct * 100) / 100,
        weeklyPct: Math.round(weeklyDrawdownPct * 100) / 100,
        dailyLimitPct,
        weeklyLimitPct: cfg.maxWeeklyDrawdownPct || 10.0,
        riskBudgetUsedPct: Math.round(riskBudgetUsedPct * 100) / 100,
        currentDrawdownAmount: account ? Math.round((account.balance - account.equity) * 100) / 100 : 0,
      },
      // Positions
      positions: {
        count: positions.length,
        totalVolume: totalExposure,
        maxConcurrent: cfg.maxConcurrentPositions || 3,
        exposureBySymbol,
      },
      // Correlation
      correlationMatrix,
      // Kill switch
      killSwitch: {
        active: killSwitchActive,
        remainingMinutes: killSwitchRemainingMin,
        until: killSwitchUntil,
      },
      // Config
      config: {
        riskPerTradePct: cfg.riskPerTradePct,
        maxPositionsPerSymbol: cfg.maxPositionsPerSymbol,
        spreadFilterMult: cfg.spreadFilterMult,
        newsFilterMinutes: cfg.newsFilterMinutes,
        fridayCloseHour: cfg.fridayCloseHour,
        tradeMode: cfg.tradeMode,
        accountType: cfg.accountType,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ state: 'error', error: err.message }, { status: 500 })
  }
}
