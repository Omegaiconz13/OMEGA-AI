import { NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function POST() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 15000)
    const res = await fetch(`${BACKEND_URL}/api/trade/close_all`, {
      method: 'POST',
      signal: ctrl.signal,
    })
    clearTimeout(t)
    const data = await res.json()
    return NextResponse.json({ ok: data.success ?? true, closed: data.closed || 0 })
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, error: err?.message || 'Close all failed' },
      { status: 503 }
    )
  }
}
