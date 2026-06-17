import { NextRequest, NextResponse } from 'next/server'
import { getTicks } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbolsParam = searchParams.get('symbols') || ''
    const symbols = symbolsParam
      ? symbolsParam.split(',').map((s) => s.trim()).filter(Boolean)
      : []
    const ticks = await getTicks(symbols)
    return { ticks }
  })
}
