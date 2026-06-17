import { NextResponse } from 'next/server'
import { STRATEGY_MANIFESTS } from '@/lib/strategies/manifest'

export const runtime = 'nodejs'

export async function GET() {
  return NextResponse.json({ strategies: STRATEGY_MANIFESTS })
}
