import { NextRequest, NextResponse } from 'next/server'
import { activateKillSwitch, deactivateKillSwitch } from '@/lib/risk/engine'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const action: string = body.action || 'activate'
  const minutes: number = Number(body.minutes) || 30
  if (action === 'deactivate') {
    await deactivateKillSwitch()
    return NextResponse.json({ ok: true, active: false })
  }
  await activateKillSwitch(minutes)
  return NextResponse.json({
    ok: true,
    active: true,
    until: new Date(Date.now() + minutes * 60_000).toISOString(),
  })
}
