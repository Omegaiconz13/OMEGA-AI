import { NextRequest, NextResponse } from 'next/server'
import { getNews } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbol = searchParams.get('symbol') || 'EURUSD'
    const minutes = Math.min(1440, Math.max(5, parseInt(searchParams.get('minutes') || '30', 10)))
    const result = await getNews(symbol, minutes)
    return result
  })
}
