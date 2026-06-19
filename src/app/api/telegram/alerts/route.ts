import { NextRequest, NextResponse } from 'next/server'
export const runtime = 'nodejs'
export async function GET() { return NextResponse.json({ alerts: [] }) }
export async function POST(req: NextRequest) {
  try { await req.json(); return NextResponse.json({ ok: true }) }
  catch { return NextResponse.json({ ok: false }, { status: 400 }) }
}
