import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 10000)
    const res = await fetch(`${BACKEND_URL}/api/positions/close`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket: Number(body.ticket) }),
      signal: ctrl.signal,
    })
    clearTimeout(t)
    const data = await res.json()
    return NextResponse.json({ ok: data.success ?? true, result: data, ticket: Number(body.ticket) })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Close failed' },
      { status: 503 }
    )
  }
}
