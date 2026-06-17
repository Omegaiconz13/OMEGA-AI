import { NextRequest, NextResponse } from 'next/server'
import { getCandles } from '@/lib/mt5/client'
import { detectRegime } from '@/lib/regime/detector'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbol = searchParams.get('symbol') || 'EURUSD'
    const timeframe = searchParams.get('timeframe') || 'H4'
    const candles = await getCandles(symbol, timeframe, 200)
    const regime = detectRegime(candles)
    return { symbol, timeframe, ...regime }
  })
}
