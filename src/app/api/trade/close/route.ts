import { NextRequest, NextResponse } from 'next/server'
import { closePosition, getPositions } from '@/lib/mt5/client'
import { logAudit } from '@/lib/risk/engine'
import { writeJournalEntryForClose } from '@/lib/journal/auto'
import { alertTradeClose } from '@/lib/telegram/notifier'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST(req: NextRequest) {
  const t0 = Date.now()
  try {
    const body = await req.json()
    const ticket = Number(body.ticket)
    if (!ticket) {
      return NextResponse.json({ ok: false, error: 'ticket required' }, { status: 400 })
    }

    // Fetch the position BEFORE closing so we have entry info for journaling
    const positions = await getPositions()
    const position = positions.find((p) => p.ticket === ticket)

    const result = await closePosition(ticket)

    if (result.ok) {
      await db.trade.updateMany({
        where: { ticket },
        data: {
          status: 'closed',
          closeTime: new Date(),
          closePrice: position?.currentPrice ?? null,
          profit: position?.profit ?? null,
        },
      })

      // Phase 2: Auto-write AI journal entry
      if (position) {
        const tradeRow = await db.trade.findFirst({ where: { ticket } })
        const holdHours = (Date.now() - position.openTime * 1000) / 3600_000
        writeJournalEntryForClose({
          ticket,
          symbol: position.symbol,
          direction: position.type,
          volume: position.volume,
          openPrice: position.openPrice,
          closePrice: position.currentPrice,
          profit: position.profit,
          openTime: new Date(position.openTime * 1000).toISOString(),
          closeTime: new Date().toISOString(),
          comment: position.comment,
          sl: position.sl,
          tp: position.tp,
          aiReasoning: tradeRow?.aiReasoningJson,
        }).catch((err) => {
          console.error('[journal] auto-write error', err)
        })
        // Phase 4: Telegram alert on trade close
        alertTradeClose({
          symbol: position.symbol,
          direction: position.type,
          volume: position.volume,
          pnl: position.profit,
          ticket,
          holdHours,
        }).catch((err) => console.error('[telegram] alert error', err))
      }
    }

    await logAudit({
      category: 'trade',
      action: 'manual.close_position',
      payloadJson: JSON.stringify({ ticket, result }),
      outcome: result.ok ? 'success' : 'error',
      errorMsg: result.error,
      durationMs: Date.now() - t0,
    })
    return NextResponse.json({ ok: result.ok, result })
  } catch (err: any) {
    return NextResponse.json({ ok: false, error: err?.message }, { status: 500 })
  }
}
