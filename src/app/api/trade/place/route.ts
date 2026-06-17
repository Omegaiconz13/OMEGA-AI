import { NextRequest, NextResponse } from 'next/server'
import { placeTrade, getAccountInfo, getPositions, getTicks } from '@/lib/mt5/client'
import { getRiskConfig, evaluateTrade, logAudit } from '@/lib/risk/engine'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const t0 = Date.now()
  try {
    const body = await req.json()
    const trade = {
      symbol: body.symbol as string,
      direction: body.direction as 'buy' | 'sell',
      volume: Number(body.volume),
      sl: body.sl !== undefined && body.sl !== null ? Number(body.sl) : null,
      tp: body.tp !== undefined && body.tp !== null ? Number(body.tp) : null,
      deviation: body.deviation ? Number(body.deviation) : 20,
      magic: body.magic ? Number(body.magic) : 100001,
      comment: (body.comment as string) || 'Manual trade',
    }
    if (!trade.symbol || !trade.direction || !trade.volume) {
      return NextResponse.json({ ok: false, error: 'symbol, direction, volume required' }, { status: 400 })
    }

    const cfg = await getRiskConfig()
    const [account, positions] = await Promise.all([getAccountInfo(), getPositions()])

    // Fetch current spread for the symbol
    let spread: number | undefined
    let normalSpread: number | undefined
    try {
      const ticks = await getTicks([trade.symbol])
      if (ticks.length > 0) {
        spread = ticks[0].spread
        // Approximate "normal spread" as a fraction of the price — Phase 2 will track real baseline
        normalSpread = trade.symbol.startsWith('BTC') || trade.symbol.startsWith('ETH')
          ? ticks[0].ask * 0.0005
          : trade.symbol.includes('JPY')
            ? 0.02
            : 0.0002
      }
    } catch {
      // tick fetch failed — proceed without spread filter
    }

    const verdict = await evaluateTrade({
      cfg,
      account,
      positions,
      trade,
      spread,
      normalSpread,
    })

    if (!verdict.ok) {
      await logAudit({
        category: 'trade',
        action: 'manual.place_trade.vetoed',
        payloadJson: JSON.stringify({ trade, verdict }),
        outcome: 'vetoed',
        durationMs: Date.now() - t0,
      })
      return NextResponse.json({
        ok: false,
        error: 'Risk engine vetoed',
        reasons: verdict.reasons,
      })
    }

    const result = await placeTrade(trade)
    if (result.ok && result.ticket) {
      await db.trade.create({
        data: {
          ticket: result.ticket,
          symbol: trade.symbol,
          direction: trade.direction,
          volume: trade.volume,
          openPrice: 0,
          sl: trade.sl ?? null,
          tp: trade.tp ?? null,
          openTime: new Date(),
          aiProposed: false,
          status: 'open',
          magicNumber: trade.magic ?? 100001,
        },
      })
    }

    await logAudit({
      category: 'trade',
      action: 'manual.place_trade',
      payloadJson: JSON.stringify({ trade, result, verdict }),
      outcome: result.ok ? 'success' : 'error',
      errorMsg: result.error,
      durationMs: Date.now() - t0,
    })

    return NextResponse.json({ ok: result.ok, result, verdict })
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message ?? String(err) }, { status: 500 })
  }
}
