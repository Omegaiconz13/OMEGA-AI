import { NextRequest, NextResponse } from 'next/server'
import { activateKillSwitch, deactivateKillSwitch, getRiskConfig } from '@/lib/risk/engine'
import { logAudit } from '@/lib/risk/engine'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const action: string = body.action || 'activate'
    const minutes: number = Number(body.minutes) || 30

    if (action === 'deactivate') {
      await deactivateKillSwitch()
      return NextResponse.json({ ok: true, active: false, until: null })
    }

    // Activate and persist to DB
    await activateKillSwitch(minutes)
    const until = new Date(Date.now() + minutes * 60_000)

    await logAudit({
      category: 'risk',
      action: 'kill_switch.api_activated',
      payloadJson: JSON.stringify({ action, minutes, until: until.toISOString() }),
      outcome: 'success',
    })

    return NextResponse.json({
      ok: true,
      active: true,
      until: until.toISOString(),
    })
  } catch (err: any) {
    return NextResponse.json({ ok: false, active: false, error: err.message }, { status: 500 })
  }
}

export async function GET() {
  try {
    const cfg = await getRiskConfig()
    return NextResponse.json({
      ok: true,
      active: cfg.killSwitchActive,
      until: cfg.killSwitchUntil?.toISOString() || null,
    })
  } catch (err: any) {
    return NextResponse.json({ ok: false, active: false, error: err.message }, { status: 500 })
  }
}
