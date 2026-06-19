import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 10000)
    const res = await fetch(`${BACKEND_URL}/api/trade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol: body.symbol,
        action: (body.direction || 'buy').toUpperCase(),
        volume: body.volume || undefined,
        risk_pct: body.volume ? undefined : 1.0,
        num_positions: 1,
        sl: body.sl || undefined,
        tp: body.tp || undefined,
      }),
      signal: ctrl.signal,
    })
    clearTimeout(t)
    const data = await res.json()
    return NextResponse.json({ ok: !data.error, result: data, ticket: data.ticket })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Trade failed' },
      { status: 503 }
    )
  }
}
