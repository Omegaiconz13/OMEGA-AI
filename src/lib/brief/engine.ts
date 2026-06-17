/**
 * Morning brief engine.
 *
 * Generates a daily AI-written market briefing at a configurable time (default 07:00 local).
 * Pulls: account state, watchlist ticks, MTF confluence per symbol, regime per symbol,
 * open positions, news calendar. Then calls the LLM to synthesize into a structured brief.
 *
 * Reference: tradingview-mcp-jackson's morning.js + Argus's morning brief pattern.
 */
import 'server-only'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { chatWithLLM, buildTradingSystemPrompt } from '@/lib/llm/provider'
import { getAccountInfo, getPositions, getTicks, getCloses, checkSidecar } from '@/lib/mt5/client'
import { logAudit } from '@/lib/risk/engine'
import { detectRegime } from '@/lib/regime/detector'
import { sendTelegramAlert } from '@/lib/telegram/notifier'

export type BriefSummary = {
  briefDate: string
  generatedAt: string
  overallBias: 'bullish' | 'bearish' | 'neutral'
  topSetups: Array<{ symbol: string; direction: 'buy' | 'sell'; reason: string; confluence: number }>
  risks: string[]
  perSymbol: Array<{
    symbol: string
    price: number
    changePct: number
    regime: string
    bias: string
    confluence: number
    keyLevels: { support: number; resistance: number }
  }>
  openPositionsSummary: {
    count: number
    totalPnl: number
    symbols: string[]
  }
  newsToday: number
}

export type MorningBriefResult = {
  ok: boolean
  brief?: {
    id: string
    briefDate: string
    content: string
    summary: BriefSummary
    generatedAt: string
  }
  error?: string
}

/**
 * Generate today's morning brief. If one already exists for today, returns it.
 */
export async function generateMorningBrief(force = false): Promise<MorningBriefResult> {
  const t0 = Date.now()
  const today = new Date().toISOString().slice(0, 10)

  // Check if already generated today
  if (!force) {
    const existing = await db.morningBrief.findUnique({ where: { briefDate: today } })
    if (existing) {
      return {
        ok: true,
        brief: {
          id: existing.id,
          briefDate: existing.briefDate,
          content: existing.content,
          summary: JSON.parse(existing.summaryJson),
          generatedAt: existing.generatedAt.toISOString(),
        },
      }
    }
  }

  // Check sidecar status — refuse to generate if MT5 not connected
  // (we don't fabricate market data for briefs)
  const sidecarStatus = await checkSidecar()
  if (!sidecarStatus.mt5Connected) {
    return {
      ok: false,
      error: `MT5 not connected (${sidecarStatus.mode === 'offline' ? 'sidecar offline' : 'MT5 terminal not connected'}). Morning brief requires real market data — start the sidecar and connect your MT5 account first.`,
    }
  }

  const settings = await getSettings()
  const watchlist = settings.watchlist.length > 0 ? settings.watchlist : ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD']

  // Fetch all data in parallel
  const [account, positions, ticks] = await Promise.all([
    getAccountInfo(),
    getPositions(),
    getTicks(watchlist),
  ])

  // Fetch MTF + regime per symbol in parallel
  const perSymbolData = await Promise.all(
    watchlist.map(async (symbol) => {
      try {
        const [mtfRes, candlesRes] = await Promise.all([
          fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/smc/mtf?symbol=${symbol}`).then((r) => r.json()).catch(() => null),
          fetch(`${process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'}/api/mt5/candles?symbol=${symbol}&timeframe=H4&count=200`).then((r) => r.json()).catch(() => null),
        ])
        const tick = ticks.find((t) => t.symbol === symbol)
        const regime = candlesRes?.candles ? detectRegime(candlesRes.candles) : null
        return {
          symbol,
          price: tick?.bid || 0,
          changePct: tick?.changePct || 0,
          regime: regime?.regime || 'unknown',
          bias: mtfRes?.summary?.overallBias || 'neutral',
          confluence: mtfRes?.summary?.confluenceScore || 0,
          keyLevels: {
            support: candlesRes?.candles?.length > 0 ? Math.min(...candlesRes.candles.slice(-50).map((c: any) => c.low)) : 0,
            resistance: candlesRes?.candles?.length > 0 ? Math.max(...candlesRes.candles.slice(-50).map((c: any) => c.high)) : 0,
          },
        }
      } catch {
        return {
          symbol,
          price: 0,
          changePct: 0,
          regime: 'unknown',
          bias: 'neutral',
          confluence: 0,
          keyLevels: { support: 0, resistance: 0 },
        }
      }
    })
  )

  // Determine overall bias
  const bullCount = perSymbolData.filter((s) => s.bias === 'bullish').length
  const bearCount = perSymbolData.filter((s) => s.bias === 'bearish').length
  const overallBias: BriefSummary['overallBias'] = bullCount > bearCount ? 'bullish' : bearCount > bullCount ? 'bearish' : 'neutral'

  // Top setups: symbols with highest confluence
  const topSetups = perSymbolData
    .filter((s) => s.confluence >= 60)
    .sort((a, b) => b.confluence - a.confluence)
    .slice(0, 3)
    .map((s) => ({
      symbol: s.symbol,
      direction: s.bias === 'bullish' ? 'buy' as const : 'sell' as const,
      reason: `${s.regime} regime, ${s.confluence}/100 confluence, ${s.bias} bias`,
      confluence: s.confluence,
    }))

  // Risks: kill switch, drawdown, news
  const risks: string[] = []
  if (settings.killSwitchActive) risks.push('Kill switch is active — no new trades')
  if (account.balance > 0) {
    const dd = ((account.balance - account.equity) / account.balance) * 100
    if (dd > 2) risks.push(`Current drawdown ${dd.toFixed(1)}% — elevated`)
  }
  if (positions.length >= settings.maxConcurrentPositions - 1) {
    risks.push(`Near max positions (${positions.length}/${settings.maxConcurrentPositions})`)
  }

  const summary: BriefSummary = {
    briefDate: today,
    generatedAt: new Date().toISOString(),
    overallBias,
    topSetups,
    risks,
    perSymbol: perSymbolData,
    openPositionsSummary: {
      count: positions.length,
      totalPnl: positions.reduce((s, p) => s + p.profit, 0),
      symbols: positions.map((p) => p.symbol),
    },
    newsToday: 0,
  }

  // Build LLM prompt
  const systemPrompt = buildTradingSystemPrompt({
    accountType: settings.accountType,
    tradeMode: settings.tradeMode,
    watchlist,
    riskPctPerTrade: settings.riskPerTradePct,
    maxDailyDD: settings.maxDailyDrawdownPct,
    killSwitchActive: settings.killSwitchActive,
  })

  const userPrompt = `Write today's morning brief based on the data below.

TODAY: ${today}

ACCOUNT
- Balance: ${account.balance.toFixed(2)} ${account.currency}
- Equity: ${account.equity.toFixed(2)}
- Open positions: ${positions.length} (P&L: ${positions.reduce((s, p) => s + p.profit, 0).toFixed(2)})

WATCHLIST ANALYSIS:
${perSymbolData.map((s) => `- ${s.symbol}: price ${s.price.toFixed(s.symbol.includes('JPY') ? 3 : 5)}, 24h ${s.changePct >= 0 ? '+' : ''}${s.changePct.toFixed(2)}%, regime ${s.regime}, bias ${s.bias}, confluence ${s.confluence}/100, support ${s.keyLevels.support.toFixed(5)}, resistance ${s.keyLevels.resistance.toFixed(5)}`).join('\n')}

OVERALL BIAS: ${overallBias}
TOP SETUPS: ${topSetups.length > 0 ? topSetups.map((s) => `${s.symbol} ${s.direction} (${s.confluence}/100)`).join(', ') : 'none above 60 confluence'}
RISKS: ${risks.length > 0 ? risks.join('; ') : 'none'}

WRITE THE BRIEF IN THIS STRUCTURE:
1. **One-line headline**: market mood in 10 words or less (e.g. "Risk-on — gold and EUR lead, crypto consolidates")
2. **Open positions review** (1-2 sentences): what's working, what to watch
3. **Watchlist scan** (bullet per symbol): bias + key level + actionable idea
4. **Top setups** (if any): 1-2 sentence rationale each
5. **Risks to watch** (if any): news, drawdown, correlation
6. **Plan for today**: 2-3 bullet points — what to look for, what to avoid

Be concrete, cite actual numbers from the data. No fluff. The user will skim this over coffee.`

  // Call LLM
  const llmResult = await chatWithLLM(
    {
      provider: settings.llmProvider,
      apiKey: settings.llmApiKey ?? undefined,
      baseUrl: settings.llmBaseUrl ?? undefined,
      model: settings.llmModel ?? undefined,
    },
    [{ role: 'user', content: userPrompt }],
    { systemPrompt, temperature: 0.5, maxTokens: 1500 }
  )

  const content = llmResult.content

  // Persist
  const brief = await db.morningBrief.upsert({
    where: { briefDate: today },
    create: {
      briefDate: today,
      content,
      summaryJson: JSON.stringify(summary),
    },
    update: {
      content,
      summaryJson: JSON.stringify(summary),
    },
  })

  // Send Telegram alert if configured
  if (settings.telegramBotToken && settings.telegramChatId) {
    await sendTelegramAlert(`☀️ Morning Brief — ${today}\n\n${content.slice(0, 3500)}`)
  }

  await logAudit({
    category: 'system',
    action: 'morning_brief.generated',
    payloadJson: JSON.stringify({
      briefDate: today,
      overallBias,
      topSetupsCount: topSetups.length,
      contentLength: content.length,
      tokens: { prompt: llmResult.promptTokens, completion: llmResult.completionTokens },
    }),
    outcome: llmResult.finishReason === 'error' ? 'error' : 'success',
    durationMs: Date.now() - t0,
  })

  return {
    ok: true,
    brief: {
      id: brief.id,
      briefDate: brief.briefDate,
      content,
      summary,
      generatedAt: brief.generatedAt.toISOString(),
    },
  }
}

/**
 * Get the latest morning brief (today's, or most recent if today's not yet generated).
 */
export async function getLatestMorningBrief() {
  const today = new Date().toISOString().slice(0, 10)
  const brief = await db.morningBrief.findUnique({ where: { briefDate: today } })
  if (brief) {
    return {
      id: brief.id,
      briefDate: brief.briefDate,
      content: brief.content,
      summary: JSON.parse(brief.summaryJson),
      generatedAt: brief.generatedAt.toISOString(),
    }
  }
  // Fallback to most recent
  const latest = await db.morningBrief.findFirst({ orderBy: { briefDate: 'desc' } })
  if (!latest) return null
  return {
    id: latest.id,
    briefDate: latest.briefDate,
    content: latest.content,
    summary: JSON.parse(latest.summaryJson),
    generatedAt: latest.generatedAt.toISOString(),
  }
}

export async function listMorningBriefs(limit = 30) {
  const briefs = await db.morningBrief.findMany({
    orderBy: { briefDate: 'desc' },
    take: limit,
  })
  return briefs.map((b) => ({
    id: b.id,
    briefDate: b.briefDate,
    content: b.content,
    summary: JSON.parse(b.summaryJson),
    generatedAt: b.generatedAt.toISOString(),
  }))
}
