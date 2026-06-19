import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol') || 'EURUSD'
  const timeframe = searchParams.get('timeframe') || 'H4'

  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 8000)
    const res = await fetch(`${BACKEND_URL}/api/analysis/smc`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ symbol }),
      signal: ctrl.signal,
    })
    clearTimeout(t)
    if (res.ok) {
      const data = await res.json()
      return NextResponse.json(data)
    }
  } catch (err) {
    console.warn('[SMC] analysis failed:', err instanceof Error ? err.message : err)
  }
  
  // Return fallback mock data when SMC analysis is unavailable
  return NextResponse.json({
    symbol,
    timeframe,
    count: 200,
    lastTime: new Date().toISOString(),
    lastClose: 0,
    swings: [],
    bos_choch: [],
    fvg: [],
    order_blocks: [],
    liquidity: [],
    retracement: null,
    mock: true,
    error: 'SMC analysis temporarily unavailable',
  })
}
