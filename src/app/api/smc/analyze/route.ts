import { NextRequest, NextResponse } from 'next/server'
import { getSMCAnalysis } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbol = searchParams.get('symbol') || 'EURUSD'
    const timeframe = searchParams.get('timeframe') || 'H4'
    const count = Math.min(1000, Math.max(50, parseInt(searchParams.get('count') || '200', 10)))
    const swingLength = Math.min(100, Math.max(2, parseInt(searchParams.get('swing_length') || '10', 10)))
    const result = await getSMCAnalysis(symbol, timeframe, count, swingLength)
    return result
  })
}
