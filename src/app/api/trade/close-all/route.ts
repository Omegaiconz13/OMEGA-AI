import { NextResponse } from 'next/server'
import { closeAllPositions, getPositions } from '@/lib/mt5/client'
import { activateKillSwitch, logAudit } from '@/lib/risk/engine'
import { writeJournalEntryForCloseAll } from '@/lib/journal/auto'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function POST() {
  const t0 = Date.now()
  // Capture positions before closing so we can journal each
  const positionsBefore = await getPositions()
  const result = await closeAllPositions()
  await activateKillSwitch(30)

  // Mark all open trades as closed in DB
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

  // Phase 2: journal entry for the kill-switch event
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
  return NextResponse.json(result)
}
