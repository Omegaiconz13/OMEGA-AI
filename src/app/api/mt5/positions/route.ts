import { NextResponse } from 'next/server'
import { getPositions } from '@/lib/mt5/client'

export const runtime = 'nodejs'

export async function GET() {
  const positions = await getPositions()
  return NextResponse.json({ positions })
}
