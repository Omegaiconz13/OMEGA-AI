import { NextRequest, NextResponse } from 'next/server'
import { generateMorningBrief, getLatestMorningBrief, listMorningBriefs } from '@/lib/brief/engine'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const list = searchParams.get('list') === 'true'
  const limit = Math.min(100, parseInt(searchParams.get('limit') || '30', 10))
  if (list) {
    const briefs = await listMorningBriefs(limit)
    return NextResponse.json({ briefs })
  }
  const brief = await getLatestMorningBrief()
  return NextResponse.json({ brief })
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}))
  const force = body?.force === true
  const result = await generateMorningBrief(force)
  return NextResponse.json(result)
}
