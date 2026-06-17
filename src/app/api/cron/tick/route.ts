import { NextResponse } from 'next/server'
import { runCronTick } from '@/lib/cron/engine'

export const runtime = 'nodejs'
export const maxDuration = 60

/**
 * POST /api/cron/tick
 *
 * Should be called every minute by an external scheduler.
 * On Windows: use Task Scheduler + a curl one-liner.
 * On Linux/Mac: use crontab.
 *
 * Or set up polling from the browser when the app is open.
 */
export async function POST() {
  const result = await runCronTick()
  return NextResponse.json(result)
}
