import { NextResponse } from 'next/server'
import { listRecentAlerts } from '@/lib/telegram/notifier'

export const runtime = 'nodejs'

export async function GET() {
  const alerts = await listRecentAlerts(50)
  return NextResponse.json({ alerts })
}
