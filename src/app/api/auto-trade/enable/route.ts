import { NextRequest, NextResponse } from 'next/server'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}))
    const enabled = body.enabled !== undefined ? Boolean(body.enabled) : true
    return NextResponse.json({ ok: true, enabled })
  } catch {
    return NextResponse.json({ ok: false, enabled: false }, { status: 500 })
  }
}
