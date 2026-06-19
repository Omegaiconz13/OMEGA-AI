import { NextRequest, NextResponse } from 'next/server'
export const runtime = 'nodejs'
export async function GET() { return NextResponse.json({ logs: [] }) }
export async function POST(req: NextRequest) {
  try { const body = await req.json(); return NextResponse.json({ ok: true, ...body }) }
  catch { return NextResponse.json({ ok: false }, { status: 400 }) }
}
