/**
 * Telegram notifier — sends alerts to a configured Telegram chat.
 *
 * Alert types: trade_fill, ai_decision, kill_switch, daily_summary, morning_brief, error
 * Uses Telegram Bot API via WebRequest (server-side fetch).
 */
import 'server-only'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { logAudit } from '@/lib/risk/engine'

export type AlertType =
  | 'trade_fill'
  | 'ai_decision'
  | 'kill_switch'
  | 'daily_summary'
  | 'morning_brief'
  | 'error'
  | 'test'

/**
 * Send a Telegram alert. Persists to DB regardless of delivery success.
 */
export async function sendTelegramAlert(
  message: string,
  type: AlertType = 'ai_decision'
): Promise<{ ok: boolean; error?: string }> {
  const settings = await getSettings()
  // Always persist to DB
  const alert = await db.telegramAlert.create({
    data: { type, message },
  })

  if (!settings.telegramBotToken || !settings.telegramChatId) {
    // Not configured — leave as undelivered
    return { ok: false, error: 'Telegram not configured' }
  }

  try {
    const url = `https://api.telegram.org/bot${settings.telegramBotToken}/sendMessage`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: settings.telegramChatId,
        text: message,
        parse_mode: 'Markdown',
        disable_web_page_preview: true,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      const errTxt = await res.text().catch(() => res.statusText)
      await db.telegramAlert.update({
        where: { id: alert.id },
        data: { delivered: false, errorMsg: `HTTP ${res.status}: ${errTxt.slice(0, 200)}` },
      })
      return { ok: false, error: `Telegram ${res.status}` }
    }
    await db.telegramAlert.update({
      where: { id: alert.id },
      data: { delivered: true },
    })
    return { ok: true }
  } catch (err: any) {
    await db.telegramAlert.update({
      where: { id: alert.id },
      data: { delivered: false, errorMsg: err?.message ?? String(err) },
    })
    return { ok: false, error: err?.message ?? String(err) }
  }
}

// Convenience wrappers for common alert types
export async function alertTradeFill(opts: {
  symbol: string
  direction: 'buy' | 'sell'
  volume: number
  price: number
  ticket: number
  sl?: number | null
  tp?: number | null
  strategy?: string | null
  aiProposed: boolean
}) {
  const emoji = opts.direction === 'buy' ? '🟢' : '🔴'
  const lines = [
    `${emoji} *Trade Filled*`,
    '',
    `*${opts.direction.toUpperCase()} ${opts.volume} ${opts.symbol}* @ ${opts.price}`,
    `Ticket: #${opts.ticket}`,
    opts.sl ? `SL: ${opts.sl}` : '',
    opts.tp ? `TP: ${opts.tp}` : '',
    opts.strategy ? `Strategy: \`${opts.strategy}\`` : (opts.aiProposed ? 'Source: AI' : 'Source: Manual'),
  ].filter(Boolean)
  return sendTelegramAlert(lines.join('\n'), 'trade_fill')
}

export async function alertTradeClose(opts: {
  symbol: string
  direction: 'buy' | 'sell'
  volume: number
  pnl: number
  ticket: number
  holdHours: number
}) {
  const win = opts.pnl >= 0
  const emoji = win ? '✅' : '❌'
  const lines = [
    `${emoji} *Trade Closed*`,
    '',
    `${opts.direction.toUpperCase()} ${opts.volume} ${opts.symbol} — #${opts.ticket}`,
    `P&L: ${win ? '+' : ''}${opts.pnl.toFixed(2)}`,
    `Hold: ${opts.holdHours.toFixed(1)}h`,
  ]
  return sendTelegramAlert(lines.join('\n'), 'trade_fill')
}

export async function alertKillSwitch(reason: string, closedCount: number = 0) {
  const lines = [
    '🛑 *Kill Switch Activated*',
    '',
    `Reason: ${reason}`,
    closedCount > 0 ? `Closed ${closedCount} position${closedCount === 1 ? '' : 's'}` : '',
    'Trading locked for 30 minutes.',
  ].filter(Boolean)
  return sendTelegramAlert(lines.join('\n'), 'kill_switch')
}

export async function alertError(source: string, error: string) {
  const lines = [
    '⚠️ *Error*',
    '',
    `Source: \`${source}\``,
    `Error: ${error.slice(0, 500)}`,
  ]
  return sendTelegramAlert(lines.join('\n'), 'error')
}

export async function sendDailySummary(opts: {
  tradesToday: number
  pnlToday: number
  winRate: number
  openPositions: number
  floatingPnl: number
}) {
  const win = opts.pnlToday >= 0
  const lines = [
    '📊 *Daily Summary*',
    '',
    `Closed trades: ${opts.tradesToday}`,
    `Realized P&L: ${win ? '+' : ''}${opts.pnlToday.toFixed(2)}`,
    `Win rate: ${opts.winRate.toFixed(1)}%`,
    `Open positions: ${opts.openPositions}`,
    `Floating P&L: ${opts.floatingPnl >= 0 ? '+' : ''}${opts.floatingPnl.toFixed(2)}`,
  ]
  return sendTelegramAlert(lines.join('\n'), 'daily_summary')
}

export async function testTelegramConnection(): Promise<{ ok: boolean; message: string }> {
  const settings = await getSettings()
  if (!settings.telegramBotToken || !settings.telegramChatId) {
    return { ok: false, message: 'Telegram bot token and chat ID must be configured first' }
  }
  const result = await sendTelegramAlert(
    '🤖 *AI Trading Copilot*\n\nTelegram alerts are working. You will receive notifications on:\n• Trade fills\n• Trade closes\n• Kill switch events\n• Morning briefs\n• Daily summaries\n• Errors',
    'test'
  )
  if (result.ok) {
    return { ok: true, message: 'Test message sent — check your Telegram chat' }
  }
  return { ok: false, message: result.error || 'Failed to send test message' }
}

export async function listRecentAlerts(limit = 50) {
  const alerts = await db.telegramAlert.findMany({
    orderBy: { sentAt: 'desc' },
    take: limit,
  })
  return alerts
}
