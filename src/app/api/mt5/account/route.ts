import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 5000)
    const res = await fetch(`${BACKEND_URL}/api/account`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) {
      return NextResponse.json(
        { error: 'backend_error', message: `Backend returned ${res.status}`, mt5Connected: false },
        { status: 503 }
      )
    }
    const data = await res.json()
    return NextResponse.json({
      account: {
        login: data.login || 0,
        server: data.server || '',
        currency: data.currency || '',
        balance: data.balance || 0,
        equity: data.equity || 0,
        margin: data.margin || 0,
        marginFree: data.margin_free || 0,
        marginLevel: data.margin_level ?? null,
        leverage: data.leverage || 0,
        name: data.name || '',
        company: data.company || '',
        profit: data.profit || 0,
        isDemo: data.server ? data.server.toLowerCase().includes('demo') : true,
        connected: true,
      },
      backend: { mode: 'online', mt5Connected: true, message: '' },
      killSwitchActive: false,
      watchlist: ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD'],
    })
  } catch (err: any) {
    return NextResponse.json(
      {
        error: 'backend_unreachable',
        message: err?.name === 'AbortError' ? 'Backend timeout' : err?.message || 'Backend unreachable',
        mt5Connected: false,
      },
      { status: 503 }
    )
  }
}
