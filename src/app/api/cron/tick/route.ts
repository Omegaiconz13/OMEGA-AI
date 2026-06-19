import { NextResponse } from 'next/server'
import { runCronTick } from '@/lib/cron/engine'
export const runtime = 'nodejs'
export async function POST() {
  try {
    const result = await runCronTick()
    return NextResponse.json({
      ok: true,
      ticked: new Date().toISOString(),
      ran: result.ran,
      skipped: result.skipped,
    })
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 })
  }
}
