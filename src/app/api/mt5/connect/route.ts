import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 5000)
    const res = await fetch(`${BACKEND_URL}/api/health`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) {
      return NextResponse.json({ ok: false, mt5Connected: false, message: `Backend returned ${res.status}` }, { status: 503 })
    }
    const data = await res.json()
    return NextResponse.json({
      ok: data.mt5_connected,
      mt5Connected: data.mt5_connected,
      message: data.mt5_connected ? 'MT5 connected' : 'MT5 not connected',
      mcpServers: data.mcp_servers,
      version: data.version,
    })
  } catch (err: any) {
    const msg = err?.name === 'AbortError' ? 'Backend timeout' : err?.message || 'Backend unreachable'
    return NextResponse.json({ ok: false, mt5Connected: false, message: msg }, { status: 503 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    // Backend MT5 connection details are in .env on the backend side
    // Just check connectivity
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 5000)
    const res = await fetch(`${BACKEND_URL}/api/health`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) {
      return NextResponse.json({ ok: false, message: `Backend returned ${res.status}` }, { status: 503 })
    }
    const data = await res.json()
    return NextResponse.json({
      ok: data.mt5_connected,
      mt5Connected: data.mt5_connected,
      message: data.mt5_connected ? 'MT5 connected via backend' : 'Backend running but MT5 not connected',
    })
  } catch (err: any) {
    const msg = err?.name === 'AbortError' ? 'Backend timeout' : err?.message || 'Backend unreachable'
    return NextResponse.json({ ok: false, mt5Connected: false, message: msg }, { status: 503 })
  }
}
