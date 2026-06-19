/**
 * POST /api/chat
 * Body: { conversationId?: string, message: string }
 *
 * Calls the configured LLM provider with trading context.
 * Supports conversation persistence and one round of tool execution.
 */
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { getSettings } from '@/lib/settings'
import { chatWithLLM, buildTradingSystemPrompt, type LLMMessage } from '@/lib/llm/provider'
import { TOOL_SPECS, dispatchTool } from '@/lib/tools/dispatcher'
import { logAudit } from '@/lib/risk/engine'
import { checkBackend } from '@/lib/mt5/client'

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
      data: { conversationId, role: 'user', content: userText },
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

    // 4. Build system prompt with current context
    let systemPrompt = buildTradingSystemPrompt({
      accountType: settings.accountType,
      tradeMode: settings.tradeMode,
      watchlist: settings.watchlist,
      riskPctPerTrade: settings.riskPerTradePct,
      maxDailyDD: settings.maxDailyDrawdownPct,
      killSwitchActive: settings.killSwitchActive,
    })

    // Check backend status — append instruction if MT5 is offline
    const backendStatus = await checkBackend()
    if (!backendStatus.mt5Connected) {
      systemPrompt += `\n\n⚠ IMPORTANT — MT5 NOT CONNECTED\nThe MT5 backend is currently ${backendStatus.mode === 'offline' ? 'OFFLINE (not running)' : 'online but MT5 is not connected'}.\nAll MT5 tools will return errors.\n\nWHEN A TOOL RETURNS AN ERROR:\n- DO NOT make up data, prices, or market analysis.\n- DO NOT cite specific numbers (bid/ask, P&L, confluence scores, etc.).\n- Tell the user clearly: "MT5 is not connected. Please start the backend and connect your account in Settings → MT5."\n- You CAN still answer general questions about trading concepts, strategies, or how the app works.`
    }

    // 5. Call LLM with tools
    const llmConfig = {
      provider: settings.llmProvider,
      apiKey: settings.llmApiKey ?? undefined,
      baseUrl: settings.llmBaseUrl ?? undefined,
      model: settings.llmModel ?? undefined,
    }

    let result = await chatWithLLM(llmConfig, messages, {
      systemPrompt,
      tools: TOOL_SPECS,
      temperature: 0.4,
      maxTokens: 1024,
    })

    // 6. If the LLM made tool calls, execute them and feed results back (1 round)
    let toolCallSummary: Array<{ name: string; args: string; ok: boolean }> = []
    if (result.toolCalls.length > 0) {
      const toolMessages: LLMMessage[] = [...messages, { role: 'assistant', content: result.content }]

      for (const tc of result.toolCalls) {
        let parsedArgs: Record<string, unknown> = {}
        try { parsedArgs = JSON.parse(tc.args) } catch { /* empty */ }
        const toolResult = await dispatchTool(tc.name, parsedArgs, { conversationId })
        toolCallSummary.push({ name: tc.name, args: tc.args, ok: toolResult.ok })
        toolMessages.push({
          role: 'tool',
          content: JSON.stringify(toolResult),
          tool_call_id: tc.id,
          name: tc.name,
        })
      }

      // Second LLM round — let it summarize tool results
      const followUp = await chatWithLLM(llmConfig, toolMessages, {
        systemPrompt,
        temperature: 0.4,
        maxTokens: 1024,
      })
      result = { ...followUp, toolCalls: result.toolCalls }
    }

    // 7. Persist assistant message
    await db.message.create({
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
        provider: settings.llmProvider,
        model: settings.llmModel,
        toolCalls: toolCallSummary,
      }),
      outcome: result.finishReason === 'error' ? 'error' : 'success',
      durationMs: Date.now() - t0,
    })

    return NextResponse.json({
      ok: true,
      conversationId,
      content: result.content,
      toolCalls: toolCallSummary,
      provider: settings.llmProvider,
      model: settings.llmModel,
      finishReason: result.finishReason,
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
