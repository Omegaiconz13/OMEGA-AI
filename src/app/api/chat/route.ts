/**
 * POST /api/chat
 * Body: { conversationId?: string, message: string }
 *
 * Streams the LLM response back. If the LLM returns tool calls, we execute them
 * server-side and feed the results back into the conversation (one round).
 *
 * Response is a single JSON object (not streamed over HTTP — the WebSocket service
 * handles live streaming; this endpoint is the simpler fallback).
 */
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { chatWithLLM, buildTradingSystemPrompt, type LLMMessage } from '@/lib/llm/provider'
import { TOOL_SPECS, dispatchTool } from '@/lib/tools/dispatcher'
import { logAudit } from '@/lib/risk/engine'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  const t0 = Date.now()
  try {
    const body = await req.json()
    const userText: string = (body?.message ?? '').toString().trim()
    if (!userText) {
      return NextResponse.json({ error: 'message is required' }, { status: 400 })
    }

    const settings = await getSettings()

    // 1. Get or create conversation
    let conversationId: string = body.conversationId
    if (!conversationId) {
      const conv = await db.conversation.create({
        data: { title: userText.slice(0, 60) },
      })
      conversationId = conv.id
    } else {
      // Verify it exists
      const existing = await db.conversation.findUnique({ where: { id: conversationId } })
      if (!existing) {
        const conv = await db.conversation.create({
          data: { title: userText.slice(0, 60) },
        })
        conversationId = conv.id
      }
    }

    // 2. Persist user message
    await db.message.create({
      data: {
        conversationId,
        role: 'user',
        content: userText,
      },
    })

    // 3. Load recent conversation history (last 12 messages)
    const history = await db.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: 12,
    })
    history.reverse()

    const messages: LLMMessage[] = history.map((m) => ({
      role: m.role as LLMMessage['role'],
      content: m.content,
    }))

    // 4. System prompt
    let systemPrompt = buildTradingSystemPrompt({
      accountType: settings.accountType,
      tradeMode: settings.tradeMode,
      watchlist: settings.watchlist,
      riskPctPerTrade: settings.riskPerTradePct,
      maxDailyDD: settings.maxDailyDrawdownPct,
      killSwitchActive: settings.killSwitchActive,
    })

    // Check sidecar status — if offline, append a clear instruction to the LLM
    // so it doesn't hallucinate market data when tools fail
    const { checkSidecar } = await import('@/lib/mt5/client')
    const sidecarStatus = await checkSidecar()
    if (!sidecarStatus.mt5Connected) {
      systemPrompt += `\n\n⚠ IMPORTANT — MT5 NOT CONNECTED\nThe MT5 sidecar is currently ${sidecarStatus.mode === 'offline' ? 'OFFLINE (not running)' : 'online but MT5 is not connected'}.\nAll MT5 tools (mt5_get_account, mt5_get_ticks, mt5_get_candles, mt5_get_positions, analyze_smc, multi_timeframe_analysis, check_news, get_correlation, detect_regime, run_strategy_scan, backtest_strategy) will return errors.\n\nWHEN A TOOL RETURNS AN ERROR:\n- DO NOT make up data, prices, or market analysis.\n- DO NOT cite specific numbers (bid/ask, P&L, confluence scores, etc.).\n- Tell the user clearly: "MT5 is not connected. I can't fetch real-time market data. Please start the MT5 sidecar and connect your account in Settings → MT5."\n- You CAN still answer general questions about trading concepts, strategies, or how the app works.\n- You CAN still use list_strategies (it doesn't need MT5).\n- For backtest_strategy: it will fail without MT5 candles — tell the user to connect first.`
    }

    // 5. Call LLM (with tools)
    const llmCfg = {
      provider: settings.llmProvider,
      apiKey: settings.llmApiKey ?? undefined,
      baseUrl: settings.llmBaseUrl ?? undefined,
      model: settings.llmModel ?? undefined,
    }

    let result = await chatWithLLM(llmCfg, messages, {
      systemPrompt,
      tools: TOOL_SPECS,
      temperature: 0.4,
      maxTokens: 1024,
    })

    // 6. If the LLM made tool calls, execute them and feed results back (1 round)
    let toolCallSummary: Array<{ name: string; args: string; ok: boolean }> = []
    if (result.toolCalls.length > 0) {
      // Add the assistant message with tool_calls to history
      const toolMessages: LLMMessage[] = [...messages, { role: 'assistant', content: result.content }]

      for (const tc of result.toolCalls) {
        let parsedArgs: Record<string, unknown> = {}
        try {
          parsedArgs = JSON.parse(tc.args)
        } catch {
          // leave empty
        }
        const toolResult = await dispatchTool(tc.name, parsedArgs, { conversationId })
        toolCallSummary.push({
          name: tc.name,
          args: tc.args,
          ok: toolResult.ok,
        })
        toolMessages.push({
          role: 'tool',
          content: JSON.stringify(toolResult),
          tool_call_id: tc.id,
          name: tc.name,
        })
      }

      // Second LLM round — let it summarize the tool results
      const followUp = await chatWithLLM(llmCfg, toolMessages, {
        systemPrompt,
        temperature: 0.4,
        maxTokens: 1024,
      })
      result = {
        ...followUp,
        toolCalls: result.toolCalls, // keep original tool calls for audit
      }
    }

    // 7. Persist assistant message
    const assistantMsg = await db.message.create({
      data: {
        conversationId,
        role: 'assistant',
        content: result.content,
        llmProvider: settings.llmProvider,
        llmModel: settings.llmModel,
        toolCallsJson: toolCallSummary.length > 0 ? JSON.stringify(toolCallSummary) : null,
        promptTokens: result.promptTokens,
        completionTokens: result.completionTokens,
        latencyMs: Date.now() - t0,
      },
    })

    await logAudit({
      category: 'llm',
      action: 'llm.chat',
      payloadJson: JSON.stringify({
        conversationId,
        messageId: assistantMsg.id,
        provider: settings.llmProvider,
        model: settings.llmModel,
        toolCalls: toolCallSummary,
        tokens: { prompt: result.promptTokens, completion: result.completionTokens },
      }),
      outcome: result.finishReason === 'error' ? 'error' : 'success',
      durationMs: Date.now() - t0,
    })

    return NextResponse.json({
      ok: true,
      conversationId,
      messageId: assistantMsg.id,
      content: result.content,
      toolCalls: toolCallSummary,
      provider: settings.llmProvider,
      model: settings.llmModel,
      tokens: { prompt: result.promptTokens, completion: result.completionTokens },
      latencyMs: Date.now() - t0,
    })
  } catch (err: any) {
    await logAudit({
      category: 'llm',
      action: 'llm.chat.error',
      payloadJson: JSON.stringify({ error: err?.message }),
      outcome: 'error',
      errorMsg: err?.message,
      durationMs: Date.now() - t0,
    })
    return NextResponse.json(
      { ok: false, error: err?.message ?? 'Unknown error' },
      { status: 500 }
    )
  }
}

// GET — list conversations
export async function GET() {
  const conversations = await db.conversation.findMany({
    orderBy: { updatedAt: 'desc' },
    take: 50,
    include: { _count: { select: { messages: true } } },
  })
  return NextResponse.json({ conversations })
}
