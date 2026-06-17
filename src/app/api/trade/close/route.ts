import { NextRequest, NextResponse } from 'next/server'
import { closePosition } from '@/lib/mt5/client'
import { logAudit } from '@/lib/risk/engine'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const t0 = Date.now()
  try {
    const body = await req.json()
    const ticket = Number(body.ticket)
    if (!ticket) {
      return NextResponse.json({ ok: false, error: 'ticket required' }, { status: 400 })
    }
    const result = await closePosition(ticket)
    if (result.ok) {
      await db.trade.updateMany({
        where: { ticket },
        data: { status: 'closed', closeTime: new Date() },
      })
    }
    await logAudit({
      category: 'trade',
      action: 'manual.close_position',
      payloadJson: JSON.stringify({ ticket, result }),
      outcome: result.ok ? 'success' : 'error',
      errorMsg: result.error,
      durationMs: Date.now() - t0,
    })
    return NextResponse.json({ ok: result.ok, result })
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message }, { status: 500 })
  }
}
