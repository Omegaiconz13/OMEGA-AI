import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { symbol, direction, volume, entryPrice, sl, tp, strategy } = body

    // Validate
    if (!symbol || !direction || !volume || !entryPrice) {
      return NextResponse.json({ error: 'Missing required fields: symbol, direction, volume, entryPrice' }, { status: 400 })
    }

    // Check paper account exists and is enabled
    const account = await db.paperAccount.findUnique({ where: { id: 'default' } })
    if (!account || !account.enabled) {
      return NextResponse.json({ error: 'Paper trading is not enabled. Enable it first.' }, { status: 400 })
    }

    const vol = Math.max(0.01, Math.min(100, Number(volume) || 0.01))
    const price = Number(entryPrice) || 1.0

    // Place the trade
    const trade = await db.paperTrade.create({
      data: {
        symbol,
        direction,
        volume: vol,
        openPrice: price,
        sl: sl ? Number(sl) : null,
        tp: tp ? Number(tp) : null,
        strategy: strategy || 'Manual',
        status: 'open',
      },
    })

    return NextResponse.json({ ok: true, trade })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id } = body
    if (!id) return NextResponse.json({ error: 'Missing trade id' }, { status: 400 })

    const trade = await db.paperTrade.findUnique({ where: { id } })
    if (!trade) return NextResponse.json({ error: 'Trade not found' }, { status: 404 })
    if (trade.status === 'closed') return NextResponse.json({ error: 'Trade already closed' }, { status: 400 })

    // Simulate close price (random walk from open — simplified)
    const directionMult = trade.direction === 'buy' ? 1 : -1
    const randomMove = (Math.random() - 0.48) * 0.005 // slight negative bias for realism
    const closePrice = trade.openPrice * (1 + randomMove)
    const priceDiff = directionMult * (closePrice - trade.openPrice)
    const profit = priceDiff * trade.volume * 100_000
    const profitPct = (profit / 10000) * 100

    await db.paperTrade.update({
      where: { id },
      data: {
        status: 'closed',
        closePrice,
        profit,
        profitPct,
        closeTime: new Date(),
      },
    })

    // Update account balance
    const account = await db.paperAccount.findUnique({ where: { id: 'default' } })
    if (account) {
      const newBalance = Math.max(0, account.balance + profit)
      await db.paperAccount.update({
        where: { id: 'default' },
        data: { balance: newBalance, equity: newBalance },
      })
    }

    return NextResponse.json({ ok: true, profit, profitPct, closePrice })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
