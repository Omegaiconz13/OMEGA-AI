import 'server-only'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { chatWithLLM } from '@/lib/llm/provider'
import { logAudit } from '@/lib/risk/engine'

type TradeCloseContext = {
  ticket: number
  symbol: string
  direction: 'buy' | 'sell'
  volume: number
  openPrice: number
  closePrice: number
  profit: number
  openTime: string
  closeTime: string
  comment?: string
  aiReasoning?: string | null
  sl?: number | null
  tp?: number | null
}

/**
 * Auto-write a journal entry when a trade closes.
 * Calls the LLM with the trade context + asks for a structured reflection.
 * Falls back to a templated entry if the LLM call fails.
 */
export async function writeJournalEntryForClose(ctx: TradeCloseContext) {
  const t0 = Date.now()
  const pnl = ctx.profit
  const win = pnl >= 0
  const holdHours = (new Date(ctx.closeTime).getTime() - new Date(ctx.openTime).getTime()) / 3600_000

  const prompt = `Write a short trade journal entry for this closed position. Be honest, specific, and concise.

TRADE
- Ticket: #${ctx.ticket}
- Symbol: ${ctx.symbol}
- Direction: ${ctx.direction.toUpperCase()}
- Volume: ${ctx.volume}
- Open: ${ctx.openPrice} @ ${ctx.openTime}
- Close: ${ctx.closePrice} @ ${ctx.closeTime}
- SL: ${ctx.sl ?? 'none'}
- TP: ${ctx.tp ?? 'none'}
- P&L: ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} (${win ? 'WIN' : 'LOSS'})
- Hold time: ${holdHours.toFixed(1)}h
- Comment: ${ctx.comment || 'n/a'}
${ctx.aiReasoning ? `- AI entry reasoning: ${ctx.aiReasoning}` : ''}

WRITE
1. Title: one-line summary (e.g. "EURUSD long +15 — trend follow worked")
2. Body (3-4 sentences): what was the thesis, did it play out, what was the key moment, what's the lesson?

Return as plain text:
TITLE: <title>
BODY: <body>`

  let title = `${ctx.symbol} ${ctx.direction.toUpperCase()} ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)}`
  let body = `${ctx.direction.toUpperCase()} ${ctx.volume} ${ctx.symbol} opened at ${ctx.openPrice} and closed at ${ctx.closePrice} for ${pnl >= 0 ? '+' : ''}${pnl.toFixed(2)} P&L over ${holdHours.toFixed(1)}h. ${win ? 'Profitable trade.' : 'Losing trade.'} Auto-journal entry.`

  try {
    const settings = await getSettings()
    const result = await chatWithLLM(
      {
        provider: settings.llmProvider,
        apiKey: settings.llmApiKey ?? undefined,
        baseUrl: settings.llmBaseUrl ?? undefined,
        model: settings.llmModel ?? undefined,
      },
      [{ role: 'user', content: prompt }],
      { temperature: 0.5, maxTokens: 300 }
    )
    const text = result.content
    const titleMatch = text.match(/TITLE:\s*(.+)/i)
    const bodyMatch = text.match(/BODY:\s*([\s\S]+?)(?:$)/i)
    if (titleMatch) title = titleMatch[1].trim().slice(0, 200)
    if (bodyMatch) body = bodyMatch[1].trim()
  } catch (err) {
    // fall back to template
  }

  await db.journalEntry.create({
    data: {
      ticket: ctx.ticket,
      type: 'trade_close',
      title,
      content: body,
      pnl,
      tagsJson: JSON.stringify([win ? 'win' : 'loss', ctx.symbol, ctx.direction]),
    },
  })

  await logAudit({
    category: 'trade',
    action: 'journal.auto_written',
    payloadJson: JSON.stringify({ ticket: ctx.ticket, title }),
    outcome: 'success',
    durationMs: Date.now() - t0,
  })
}

/**
 * Write a journal entry when close-all is triggered.
 */
export async function writeJournalEntryForCloseAll(closedCount: number) {
  await db.journalEntry.create({
    data: {
      type: 'ai_observation',
      title: `Kill switch activated — closed ${closedCount} position${closedCount === 1 ? '' : 's'}`,
      content: `Close-all was triggered at ${new Date().toISOString()}. ${closedCount} position${closedCount === 1 ? '' : 's'} were closed and trading was locked for 30 minutes. Review the market conditions and your emotional state before re-engaging.`,
      tagsJson: JSON.stringify(['kill_switch', 'risk']),
    },
  })
}
