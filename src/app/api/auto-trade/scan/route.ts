import { NextResponse } from 'next/server'
import { runScanCycle } from '@/lib/autoTrade/engine'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST() {
  try {
    const result = await runScanCycle()
    return NextResponse.json({
      ok: true,
      timestamp: result.timestamp.toISOString(),
      signalsFound: result.signalsFound,
      signalsExecuted: result.signalsExecuted,
      signalsVetoed: result.signalsVetoed,
      details: result.details,
    })
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 })
  }
}
