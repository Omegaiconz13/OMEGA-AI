import { NextRequest, NextResponse } from 'next/server'
import { getCandles } from '@/lib/mt5/client'
import { detectRegime } from '@/lib/regime/detector'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol') || 'EURUSD'
  const timeframe = searchParams.get('timeframe') || 'H4'
  const candles = await getCandles(symbol, timeframe, 200)
  const regime = detectRegime(candles)
  return NextResponse.json({ symbol, timeframe, ...regime })
}
