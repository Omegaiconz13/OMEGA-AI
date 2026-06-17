import { NextResponse } from 'next/server'
import { closeAllPositions } from '@/lib/mt5/client'
import { activateKillSwitch, logAudit } from '@/lib/risk/engine'

export const runtime = 'nodejs'

export async function POST() {
  const t0 = Date.now()
  const result = await closeAllPositions()
  await activateKillSwitch(30)
  await logAudit({
    category: 'risk',
    action: 'manual.close_all',
    payloadJson: JSON.stringify(result),
    outcome: result.ok ? 'success' : 'error',
    durationMs: Date.now() - t0,
  })
  return NextResponse.json(result)
}
