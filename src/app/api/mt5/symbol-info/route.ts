import { NextRequest, NextResponse } from 'next/server'
import { getSymbolInfo } from '@/lib/mt5/client'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol') || 'EURUSD'
  const info = await getSymbolInfo(symbol)
  return NextResponse.json(info)
}
