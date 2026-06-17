import { NextRequest, NextResponse } from 'next/server'
import { computePerformance, type Period } from '@/lib/performance/calculator'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const period = (searchParams.get('period') || 'all') as Period
  const validPeriods: Period[] = ['daily', 'weekly', 'monthly', 'all']
  if (!validPeriods.includes(period)) {
    return NextResponse.json({ error: 'Invalid period' }, { status: 400 })
  }
  const metrics = await computePerformance(period)
  return NextResponse.json(metrics)
}
