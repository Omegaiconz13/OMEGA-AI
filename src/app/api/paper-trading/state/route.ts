import { NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function GET() {
  try {
    let account = await db.paperAccount.findUnique({ where: { id: 'default' } })
    if (!account) {
      account = await db.paperAccount.create({
        data: { id: 'default', balance: 10000, equity: 10000, enabled: false },
      })
    }
    const trades = await db.paperTrade.findMany({
      where: { status: 'open' },
      orderBy: { openTime: 'desc' },
    })
    return NextResponse.json({ account, trades })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json()
    if (body.enabled !== undefined) {
      await db.paperAccount.update({
        where: { id: 'default' },
        data: { enabled: body.enabled },
      })
    }
    if (body.reset) {
      await db.paperAccount.update({
        where: { id: 'default' },
        data: { balance: 10000, equity: 10000 },
      })
      await db.paperTrade.deleteMany({})
    }
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
