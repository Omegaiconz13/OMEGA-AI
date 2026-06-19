import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { encrypt, decrypt, isEncrypted } from '@/lib/crypto'
import { LLM_PROVIDERS } from '@/lib/llm/provider'

export const runtime = 'nodejs'

const DEFAULT_SETTINGS = {
  tradeMode: 'copilot',
  accountType: 'demo',
  riskPerTradePct: 1.0,
  maxDailyDrawdownPct: 5.0,
  maxWeeklyDrawdownPct: 10.0,
  maxConcurrentPositions: 3,
  maxPositionsPerSymbol: 2,
  spreadFilterMult: 2.0,
  newsFilterMinutes: 30,
  fridayCloseHour: 21,
  killSwitchActive: false,
  killSwitchUntil: null as string | null,
  watchlist: ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD'],
  llmProvider: 'zai',
  llmModel: null as string | null,
  telegramBotToken: null as string | null,
  telegramChatId: null as string | null,
  mt5Login: null as string | null,
  mt5Server: process.env.MT5_SERVER || 'Exness-MT5Trial9',
  mt5Path: null as string | null,
  mt5ConnectedAt: null as string | null,
}

function decryptStored(val: string | null): string | null {
  if (!val) return val
  if (isEncrypted(val)) {
    const d = decrypt(val)
    return d || val
  }
  return val
}

/** Mask a sensitive token — show only last 4 chars */
function maskToken(val: string | null): string | null {
  if (!val) return val
  const decrypted = decryptStored(val)
  if (!decrypted || decrypted.length < 6) return decrypted
  return '*'.repeat(decrypted.length - 4) + decrypted.slice(-4)
}

function formatSettings(row: any) {
  return {
    tradeMode: row.tradeMode || DEFAULT_SETTINGS.tradeMode,
    accountType: row.accountType || DEFAULT_SETTINGS.accountType,
    riskPerTradePct: row.riskPerTradePct ?? DEFAULT_SETTINGS.riskPerTradePct,
    maxDailyDrawdownPct: row.maxDailyDrawdownPct ?? DEFAULT_SETTINGS.maxDailyDrawdownPct,
    maxWeeklyDrawdownPct: row.maxWeeklyDrawdownPct ?? DEFAULT_SETTINGS.maxWeeklyDrawdownPct,
    maxConcurrentPositions: row.maxConcurrentPositions ?? DEFAULT_SETTINGS.maxConcurrentPositions,
    maxPositionsPerSymbol: row.maxPositionsPerSymbol ?? DEFAULT_SETTINGS.maxPositionsPerSymbol,
    spreadFilterMult: row.spreadFilterMult ?? DEFAULT_SETTINGS.spreadFilterMult,
    newsFilterMinutes: row.newsFilterMinutes ?? DEFAULT_SETTINGS.newsFilterMinutes,
    fridayCloseHour: row.fridayCloseHour ?? DEFAULT_SETTINGS.fridayCloseHour,
    killSwitchActive: row.killSwitchActive ?? false,
    killSwitchUntil: row.killSwitchUntil ? row.killSwitchUntil.toISOString() : null,
    watchlist: (() => {
      try { return JSON.parse(row.watchlistJson || '[]') }
      catch { return DEFAULT_SETTINGS.watchlist }
    })(),
    llmProvider: row.llmProvider || DEFAULT_SETTINGS.llmProvider,
    llmModel: row.llmModel,
    telegramBotToken: maskToken(row.telegramBotToken),
    telegramChatId: row.telegramChatId,
    mt5Login: row.mt5Login,
    mt5Server: row.mt5Server || DEFAULT_SETTINGS.mt5Server,
    mt5Path: row.mt5Path,
    mt5ConnectedAt: row.mt5ConnectedAt ? row.mt5ConnectedAt.toISOString() : null,
  }
}

export async function GET() {
  try {
    let row = await db.settings.findUnique({ where: { id: 'default' } })
    if (!row) {
      row = await db.settings.create({
        data: { id: 'default', watchlistJson: JSON.stringify(DEFAULT_SETTINGS.watchlist) },
      })
    }
    return NextResponse.json({
      settings: formatSettings(row),
      providers: LLM_PROVIDERS,
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message, settings: DEFAULT_SETTINGS }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const data: any = {}
    // ─── Input validation ───
    const VALID_TRADE_MODES = ['copilot', 'auto']
    const VALID_ACCOUNT_TYPES = ['demo', 'live']

    function clamp(val: unknown, min: number, max: number, fallback: number): number {
      const n = Number(val)
      return isNaN(n) ? fallback : Math.min(max, Math.max(min, n))
    }

    if (body.tradeMode !== undefined) {
      if (!VALID_TRADE_MODES.includes(body.tradeMode)) {
        return NextResponse.json({ error: `Invalid tradeMode: ${body.tradeMode}` }, { status: 400 })
      }
      data.tradeMode = body.tradeMode
    }
    if (body.accountType !== undefined) {
      if (!VALID_ACCOUNT_TYPES.includes(body.accountType)) {
        return NextResponse.json({ error: `Invalid accountType: ${body.accountType}` }, { status: 400 })
      }
      data.accountType = body.accountType
    }
    if (body.riskPerTradePct !== undefined) data.riskPerTradePct = clamp(body.riskPerTradePct, 0.1, 50, 1.0)
    if (body.maxDailyDrawdownPct !== undefined) data.maxDailyDrawdownPct = clamp(body.maxDailyDrawdownPct, 1, 100, 5.0)
    if (body.maxWeeklyDrawdownPct !== undefined) data.maxWeeklyDrawdownPct = clamp(body.maxWeeklyDrawdownPct, 1, 100, 10.0)
    if (body.maxConcurrentPositions !== undefined) data.maxConcurrentPositions = Math.round(clamp(body.maxConcurrentPositions, 1, 50, 3))
    if (body.maxPositionsPerSymbol !== undefined) data.maxPositionsPerSymbol = Math.round(clamp(body.maxPositionsPerSymbol, 1, 20, 2))
    if (body.spreadFilterMult !== undefined) data.spreadFilterMult = clamp(body.spreadFilterMult, 1.0, 10, 2.0)
    if (body.newsFilterMinutes !== undefined) data.newsFilterMinutes = Math.round(clamp(body.newsFilterMinutes, 0, 1440, 30))
    if (body.fridayCloseHour !== undefined) data.fridayCloseHour = Math.round(clamp(body.fridayCloseHour, 0, 23, 21))
    if (body.killSwitchActive !== undefined) data.killSwitchActive = body.killSwitchActive === true
    if (body.killSwitchUntil !== undefined) data.killSwitchUntil = body.killSwitchUntil ? new Date(body.killSwitchUntil) : null
    if (body.watchlist !== undefined) {
      if (!Array.isArray(body.watchlist)) {
        return NextResponse.json({ error: 'watchlist must be an array' }, { status: 400 })
      }
      data.watchlistJson = JSON.stringify(body.watchlist)
    }
    if (body.llmProvider !== undefined) {
      const validProviders = Object.keys(LLM_PROVIDERS)
      if (!validProviders.includes(body.llmProvider)) {
        return NextResponse.json({ error: `Invalid llmProvider: ${body.llmProvider}` }, { status: 400 })
      }
      data.llmProvider = body.llmProvider
    }
    if (body.llmModel !== undefined) data.llmModel = body.llmModel
    if (body.telegramBotToken !== undefined) {
      // Allow masked tokens (last 4 chars) to pass through without re-encryption
      // Full tokens get encrypted; masked tokens are ignored (read-only view)
      const raw = body.telegramBotToken
      if (raw && !/^[*]+[*]{0,3}[a-zA-Z0-9:_-]{1,4}$/.test(raw)) {
        data.telegramBotToken = encrypt(raw)
      }
      // If it's a masked token, leave existing value unchanged
    }
    if (body.telegramChatId !== undefined) data.telegramChatId = body.telegramChatId

    const row = await db.settings.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...data, watchlistJson: data.watchlistJson || '[]' },
      update: data,
    })

    return NextResponse.json({ settings: formatSettings(row), ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
