import { NextRequest, NextResponse } from 'next/server'
import { getBackendConfig, getPositions, getCloses, pearsonCorrelation } from '@/lib/mt5/client'
import { STRATEGY_MANIFESTS } from '@/lib/strategies/manifest'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET() {
  try {
    // Fetch positions and closes for live symbol correlation
    let positions: any[] = []
    let closesMap: Record<string, number[]> = {}
    try {
      positions = await getPositions()
      const symbols = [...new Set(positions.map((p: any) => p.symbol))]
      await Promise.all(
        symbols.map(async (s: string) => {
          const closes = await getCloses(s, 'D1', 60).catch(() => [])
          closesMap[s] = closes.map((c: any) => c.close)
        })
      )
    } catch {}

    // Compute strategy correlation matrix (based on suitability overlap)
    const strategyCorrelation: Array<{
      a: string
      b: string
      aName: string
      bName: string
      corr: number
      regimeOverlap: number
      sessionOverlap: number
    }> = []

    for (let i = 0; i < STRATEGY_MANIFESTS.length; i++) {
      for (let j = i + 1; j < STRATEGY_MANIFESTS.length; j++) {
        const sa = STRATEGY_MANIFESTS[i]
        const sb = STRATEGY_MANIFESTS[j]
        // Regime overlap: how many regimes both can trade
        const regimeOverlap = sa.allowedRegimes.filter((r) => sb.allowedRegimes.includes(r)).length / Math.max(sa.allowedRegimes.length, sb.allowedRegimes.length)
        const sessionOverlap = sa.allowedSessions.filter((s) => sb.allowedSessions.includes(s)).length / Math.max(sa.allowedSessions.length, sb.allowedSessions.length)
        // Combined correlation estimate
        const corr = 1 - (regimeOverlap * 0.4 + sessionOverlap * 0.6)
        strategyCorrelation.push({
          a: sa.id,
          b: sb.id,
          aName: sa.name,
          bName: sb.name,
          corr: Math.round(corr * 100) / 100,
          regimeOverlap: Math.round(regimeOverlap * 100) / 100,
          sessionOverlap: Math.round(sessionOverlap * 100) / 100,
        })
      }
    }

    // Compute optimal allocation (equal-weight with inverse correlation adjustment)
    const n = STRATEGY_MANIFESTS.length
    const baseWeight = 1 / n
    const allocations = STRATEGY_MANIFESTS.map((s, i) => {
      // Find avg correlation of this strategy with all others
      const corrs = strategyCorrelation
        .filter((c) => c.a === s.id || c.b === s.id)
        .map((c) => c.corr)
      const avgCorr = corrs.length > 0 ? corrs.reduce((sum, c) => sum + c, 0) / corrs.length : 0.5
      // Lower correlation = higher weight (diversification benefit)
      const weight = baseWeight * (2 - avgCorr)
      return {
        id: s.id,
        name: s.name,
        timeframe: s.timeframe,
        riskPerTrade: s.riskPerTradePct,
        avgCorrelation: Math.round(avgCorr * 100) / 100,
        weight: Math.round(weight * 10000) / 100, // percentage
        suggestedAllocation: avgCorr < 0.3 ? 'Aggressive' : avgCorr < 0.6 ? 'Moderate' : 'Conservative',
      }
    })

    // Normalize weights to sum to 100%
    const totalWeight = allocations.reduce((s, a) => s + a.weight, 0)
    const normalizedAllocations = allocations.map((a) => ({
      ...a,
      weight: Math.round((a.weight / totalWeight) * 10000) / 100,
    }))

    // Live symbol correlation
    const symbolCorrelation: Array<{ a: string; b: string; corr: number }> = []
    const symbols = Object.keys(closesMap)
    for (let i = 0; i < symbols.length; i++) {
      for (let j = i + 1; j < symbols.length; j++) {
        const a = closesMap[symbols[i]] || []
        const b = closesMap[symbols[j]] || []
        if (a.length >= 5 && b.length >= 5) {
          symbolCorrelation.push({
            a: symbols[i],
            b: symbols[j],
            corr: Math.round(pearsonCorrelation(a, b) * 100) / 100,
          })
        }
      }
    }

    return NextResponse.json({
      strategies: normalizedAllocations,
      strategyCorrelation,
      symbolCorrelation,
      portfolioMetrics: {
        totalStrategies: n,
        avgDiversification: normalizedAllocations.reduce((s, a) => s + (1 - a.avgCorrelation), 0) / n,
        recommendedMode: normalizedAllocations.filter((a) => a.suggestedAllocation === 'Aggressive').length >= 2
          ? 'Aggressive growth'
          : normalizedAllocations.filter((a) => a.suggestedAllocation === 'Conservative').length >= 2
            ? 'Capital preservation'
            : 'Balanced',
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
