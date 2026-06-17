import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const limit = Math.min(500, parseInt(searchParams.get('limit') || '100', 10))
  const category = searchParams.get('category')
  const action = searchParams.get('action')
  const logs = await db.auditLog.findMany({
    where: {
      ...(category ? { category } : {}),
      ...(action ? { action } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  return NextResponse.json({ logs })
}
