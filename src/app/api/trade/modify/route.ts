import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 10000)
    const res = await fetch(`${BACKEND_URL}/api/positions/sltp`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ticket: Number(body.ticket),
        sl: body.sl !== undefined && body.sl !== null ? Number(body.sl) : null,
        tp: body.tp !== undefined && body.tp !== null ? Number(body.tp) : null,
      }),
      signal: ctrl.signal,
    })
    clearTimeout(t)
    const data = await res.json()
    return NextResponse.json({ ok: data.success ?? true, result: data })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Modify failed' },
      { status: 503 }
    )
  }
}
