import { NextRequest, NextResponse } from 'next/server'
import { getAutoTradeState, setAutoTradeState } from '@/lib/autoTrade/engine'

export const runtime = 'nodejs'

export async function GET() {
  const state = await getAutoTradeState()
  return NextResponse.json(state)
}

export async function PATCH(req: NextRequest) {
  const body = await req.json()
  const updated = await setAutoTradeState(body)
  return NextResponse.json(updated)
}
