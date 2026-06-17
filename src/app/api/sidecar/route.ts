import { NextResponse } from 'next/server'
import { checkSidecar } from '@/lib/mt5/client'

export const runtime = 'nodejs'

export async function GET() {
  const status = await checkSidecar()
  return NextResponse.json(status)
}
