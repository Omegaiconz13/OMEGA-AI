import { NextRequest, NextResponse } from 'next/server'
import { modifyPosition } from '@/lib/mt5/client'
import { logAudit } from '@/lib/risk/engine'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  return withSidecarError(async () => {
    const t0 = Date.now()
    const body = await req.json()
    const ticket = Number(body.ticket)
    const sl = body.sl !== undefined && body.sl !== null ? Number(body.sl) : null
    const tp = body.tp !== undefined && body.tp !== null ? Number(body.tp) : null
    if (!ticket) {
      return NextResponse.json({ ok: false, error: 'ticket required' }, { status: 400 })
    }
    const result = await modifyPosition(ticket, sl, tp)
    await logAudit({
      category: 'trade',
      action: 'manual.modify_position',
      payloadJson: JSON.stringify({ ticket, sl, tp, result }),
      outcome: result.ok ? 'success' : 'error',
      errorMsg: result.error,
      durationMs: Date.now() - t0,
    })
    return { ok: result.ok, result }
  })
}
