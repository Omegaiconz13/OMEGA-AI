import { NextRequest, NextResponse } from 'next/server'
import { runScanCycle } from '@/lib/autoTrade/engine'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST() {
  const result = await runScanCycle()
  return NextResponse.json(result)
}
