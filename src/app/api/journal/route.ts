import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const limit = Math.min(100, parseInt(searchParams.get('limit') || '50', 10))
  const type = searchParams.get('type')
  const entries = await db.journalEntry.findMany({
    where: type ? { type } : undefined,
    orderBy: { createdAt: 'desc' },
    take: limit,
  })
  return NextResponse.json({ entries })
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const entry = await db.journalEntry.create({
    data: {
      tradeId: body.tradeId ?? null,
      ticket: body.ticket ?? null,
      type: body.type || 'manual',
      title: body.title,
      content: body.content,
      tagsJson: JSON.stringify(body.tags ?? []),
      pnl: body.pnl ?? null,
    },
  })
  return NextResponse.json({ entry })
}
