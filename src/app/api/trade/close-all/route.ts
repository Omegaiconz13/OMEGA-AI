import { NextResponse } from 'next/server'
import { closeAllPositions, getPositions } from '@/lib/mt5/client'
import { activateKillSwitch, logAudit } from '@/lib/risk/engine'
import { writeJournalEntryForCloseAll } from '@/lib/journal/auto'
import { withSidecarError } from '@/lib/api/helpers'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST() {
  return withSidecarError(async () => {
    const t0 = Date.now()
    const positionsBefore = await getPositions()
    const result = await closeAllPositions()
    await activateKillSwitch(30)

    for (const p of positionsBefore) {
      await db.trade.updateMany({
        where: { ticket: p.ticket, status: 'open' },
        data: {
          status: 'closed',
          closeTime: new Date(),
          closePrice: p.currentPrice,
          profit: p.profit,
        },
      })
    }

    writeJournalEntryForCloseAll(result.closed).catch((err) =>
      console.error('[journal] close-all entry error', err)
    )

    await logAudit({
      category: 'risk',
      action: 'manual.close_all',
      payloadJson: JSON.stringify(result),
      outcome: result.ok ? 'success' : 'error',
      durationMs: Date.now() - t0,
    })
    return result
  })
}
