import { NextResponse } from 'next/server'
import { checkBackend } from '@/lib/mt5/client'

export const runtime = 'nodejs'

export async function GET() {
  const status = await checkBackend()
  return NextResponse.json(status)
}
