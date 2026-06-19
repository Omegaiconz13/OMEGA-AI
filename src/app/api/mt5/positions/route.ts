import { NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 5000)
    const res = await fetch(`${BACKEND_URL}/api/positions`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) {
      return NextResponse.json({ positions: [] })
    }
    const raw = await res.json()
    const positions = (raw?.positions || []).map((p: any) => ({
      ticket: p.ticket || 0,
      symbol: p.symbol || '',
      type: (p.type || '').toLowerCase() === 'buy' ? 'buy' as const : 'sell' as const,
      volume: p.volume || 0,
      openPrice: p.open_price || p.openPrice || 0,
      currentPrice: p.current_price || p.currentPrice || 0,
      sl: p.sl ?? null,
      tp: p.tp ?? null,
      profit: p.profit || 0,
      swap: p.swap || 0,
      openTime: p.time || p.openTime || 0,
      comment: p.comment || '',
      magic: p.magic || 0,
    }))
    return NextResponse.json({ positions })
  } catch {
    return NextResponse.json({ positions: [] })
  }
}
