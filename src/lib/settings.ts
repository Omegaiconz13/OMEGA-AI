/**
 * Settings helpers — single-row settings table.
 */
import 'server-only'
import { db } from '@/lib/db'
import type { LLMProviderId } from '@/lib/llm/provider'
import { DEFAULT_RISK_CONFIG } from '@/lib/risk/engine'

export type AppSettings = {
  // MT5
  mt5Login: string | null
  mt5Server: string | null
  mt5Path: string | null
  mt5ConnectedAt: Date | null
  // LLM
  llmProvider: LLMProviderId
  llmModel: string | null
  llmApiKey: string | null
  llmBaseUrl: string | null
  // Mode
  tradeMode: 'copilot' | 'auto'
  accountType: 'demo' | 'live'
  // Risk
  riskPerTradePct: number
  maxDailyDrawdownPct: number
  maxWeeklyDrawdownPct: number
  maxConcurrentPositions: number
  maxPositionsPerSymbol: number
  spreadFilterMult: number
  newsFilterMinutes: number
  fridayCloseHour: number
  // Kill switch
  killSwitchActive: boolean
  killSwitchUntil: Date | null
  // Watchlist
  watchlist: string[]
  // Telegram
  telegramBotToken: string | null
  telegramChatId: string | null
}

export async function getSettings(): Promise<AppSettings> {
  const row = await db.settings.upsert({
    where: { id: 'default' },
    create: { id: 'default' },
    update: {},
  })
  return {
    mt5Login: row.mt5Login,
    mt5Server: row.mt5Server,
    mt5Path: row.mt5Path,
    mt5ConnectedAt: row.mt5ConnectedAt,
    llmProvider: row.llmProvider as LLMProviderId,
    llmModel: row.llmModel,
    llmApiKey: row.llmApiKey,
    llmBaseUrl: row.llmBaseUrl,
    tradeMode: row.tradeMode as 'copilot' | 'auto',
    accountType: row.accountType as 'demo' | 'live',
    riskPerTradePct: row.riskPerTradePct,
    maxDailyDrawdownPct: row.maxDailyDrawdownPct,
    maxWeeklyDrawdownPct: row.maxWeeklyDrawdownPct,
    maxConcurrentPositions: row.maxConcurrentPositions,
    maxPositionsPerSymbol: row.maxPositionsPerSymbol,
    spreadFilterMult: row.spreadFilterMult,
    newsFilterMinutes: row.newsFilterMinutes,
    fridayCloseHour: row.fridayCloseHour,
    killSwitchActive: row.killSwitchActive,
    killSwitchUntil: row.killSwitchUntil,
    watchlist: safeParseWatchlist(row.watchlistJson),
    telegramBotToken: row.telegramBotToken,
    telegramChatId: row.telegramChatId,
  }
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const dbPatch: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) continue
    if (k === 'watchlist') {
      dbPatch.watchlistJson = JSON.stringify(v)
    } else {
      // Convert dates to ISO if needed
      dbPatch[k] = v instanceof Date ? v : v
    }
  }
  // Auto-detect demo/live from server name
  if (patch.mt5Server) {
    const s = patch.mt5Server.toLowerCase()
    if (s.includes('demo') || s.includes('practice') || s.includes('metaquotes-demo')) {
      dbPatch.accountType = 'demo'
    } else if (s.includes('live') || s.includes('real')) {
      dbPatch.accountType = 'live'
    }
  }
  if (patch.mt5Login && patch.mt5Server) {
    dbPatch.mt5ConnectedAt = new Date()
  }
  await db.settings.update({
    where: { id: 'default' },
    data: dbPatch,
  })
  return getSettings()
}

function safeParseWatchlist(s: string): string[] {
  try {
    const arr = JSON.parse(s)
    return Array.isArray(arr) ? arr.filter((x) => typeof x === 'string') : []
  } catch {
    return []
  }
}

export { DEFAULT_RISK_CONFIG }
