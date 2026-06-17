import { NextRequest, NextResponse } from 'next/server'
import { getCandles } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbol = searchParams.get('symbol') || 'EURUSD'
    const timeframe = searchParams.get('timeframe') || 'H1'
    const count = Math.min(1000, Math.max(10, parseInt(searchParams.get('count') || '100', 10)))
    const candles = await getCandles(symbol, timeframe, count)
    return { symbol, timeframe, candles }
  })
}
