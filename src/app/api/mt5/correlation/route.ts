import { NextRequest, NextResponse } from 'next/server'
import { getPositions, getCloses, pearsonCorrelation } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbol = searchParams.get('symbol')
    const threshold = parseFloat(searchParams.get('threshold') || '0.8')
    if (!symbol) {
      return NextResponse.json({ error: 'symbol required' }, { status: 400 })
    }
    const positions = await getPositions()
    if (positions.length === 0) {
      return {
        symbol,
        positions: [],
        correlations: [],
        maxAbsCorrelation: 0,
        blocked: false,
        message: 'No open positions — no correlation risk',
      }
    }
    const allSymbols = Array.from(new Set([symbol, ...positions.map((p) => p.symbol)]))
    const closesMap: Record<string, number[]> = {}
    await Promise.all(
      allSymbols.map(async (s) => {
        const closes = await getCloses(s, 'D1', 30)
        closesMap[s] = closes.map((c) => c.close)
      })
    )
    const proposedCloses = closesMap[symbol] || []
    const correlations = positions.map((p) => {
      const posCloses = closesMap[p.symbol] || []
      const corr = pearsonCorrelation(proposedCloses, posCloses)
      return {
        positionTicket: p.ticket,
        positionSymbol: p.symbol,
        positionDirection: p.type,
        correlation: Math.round(corr * 100) / 100,
        exceeds: Math.abs(corr) > threshold,
      }
    })
    const maxAbs = correlations.reduce((m, c) => Math.max(m, Math.abs(c.correlation)), 0)
    return {
      symbol,
      threshold,
      correlations,
      maxAbsCorrelation: Math.round(maxAbs * 100) / 100,
      blocked: maxAbs > threshold,
    }
  })
}
