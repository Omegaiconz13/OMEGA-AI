import { NextRequest, NextResponse } from 'next/server'
import { computePerformance } from '@/lib/performance/calculator'

export const runtime = 'nodejs'

const METRICS_CACHE_TTL_MS = 60_000
let metricsCache: { period: string; data: any; timestamp: number } | null = null

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const period = searchParams.get('period') || 'all'
    const validPeriods = ['daily', 'weekly', 'monthly', 'all']
    if (!validPeriods.includes(period)) {
      return NextResponse.json({ error: 'Invalid period' }, { status: 400 })
    }

    // Use cache if fresh to avoid recomputing on every UI poll
    if (metricsCache && metricsCache.period === period && Date.now() - metricsCache.timestamp < METRICS_CACHE_TTL_MS) {
      return NextResponse.json(metricsCache.data)
    }

    const metrics = await computePerformance(period as any)

    metricsCache = { period, data: metrics, timestamp: Date.now() }

    return NextResponse.json(metrics)
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
