/**
 * LLM provider abstraction layer.
 *
 * Default: Z.ai via z-ai-web-dev-sdk (free for the user).
 * Switchable in Settings to: OpenRouter, Ollama, LM Studio, Google AI, NVIDIA, OpenAI, Anthropic.
 *
 * All providers implement the same interface: `chat(messages, opts) → stream of chunks`.
 * Tool-calling is supported where the underlying API supports it.
 *
 * CRITICAL: This file is server-only. Never import from a client component.
 */
import 'server-only'

export type LLMRole = 'system' | 'user' | 'assistant' | 'tool'
export type LLMMessage = {
  role: LLMRole
  content: string
  tool_call_id?: string
  name?: string
}

export type LLMTool = {
  type: 'function'
  function: {
    name: string
    description: string
    parameters: Record<string, unknown> // JSON Schema
  }
}

export type LLMChatOptions = {
  model?: string
  temperature?: number
  maxTokens?: number
  tools?: LLMTool[]
  systemPrompt?: string
  signal?: AbortSignal
  // Streaming callback — receives text deltas and tool_call deltas
  onText?: (delta: string) => void
  onToolCall?: (toolCall: { id: string; name: string; args: string }) => void
}

export type LLMChatResult = {
  content: string
  toolCalls: Array<{ id: string; name: string; args: string }>
  promptTokens?: number
  completionTokens?: number
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error'
}

export type LLMProviderId =
  | 'zai'
  | 'openrouter'
  | 'ollama'
  | 'lmstudio'
  | 'google'
  | 'nvidia'
  | 'openai'
  | 'anthropic'

export type LLMProviderConfig = {
  provider: LLMProviderId
  apiKey?: string
  baseUrl?: string
  model?: string
}

export type LLMProviderInfo = {
  id: LLMProviderId
  label: string
  description: string
  requiresApiKey: boolean
  requiresBaseUrl: boolean
  defaultModel: string
  freeForUser: boolean
  suggestedModels: string[]
}

export const LLM_PROVIDERS: Record<LLMProviderId, LLMProviderInfo> = {
  zai: {
    id: 'zai',
    label: 'Z.ai (me — default)',
    description: 'Free for you. GLM-4.6 powered. Best default for this app.',
    requiresApiKey: false,
    requiresBaseUrl: false,
    defaultModel: 'glm-4.6',
    freeForUser: true,
    suggestedModels: ['glm-4.6', 'glm-4.5', 'glm-4.6-air'],
  },
  openrouter: {
    id: 'openrouter',
    label: 'OpenRouter',
    description: 'Aggregate — has free tier (Gemini Flash, Mistral, etc.) and paid models.',
    requiresApiKey: true,
    requiresBaseUrl: false,
    defaultModel: 'google/gemini-flash-1.5',
    freeForUser: true,
    suggestedModels: [
      'google/gemini-flash-1.5',
      'mistralai/mistral-7b-instruct:free',
      'meta-llama/llama-3.1-8b-instruct:free',
      'anthropic/claude-3.5-sonnet',
      'openai/gpt-4o-mini',
    ],
  },
  ollama: {
    id: 'ollama',
    label: 'Ollama (local)',
    description: 'Runs locally on your PC. Free, private, but needs a decent GPU.',
    requiresApiKey: false,
    requiresBaseUrl: true,
    defaultModel: 'llama3.1:8b',
    freeForUser: true,
    suggestedModels: ['llama3.1:8b', 'qwen2.5:7b', 'gemma2:9b', 'mistral:7b'],
  },
  lmstudio: {
    id: 'lmstudio',
    label: 'LM Studio (local)',
    description: 'OpenAI-compatible local server. Free, private.',
    requiresApiKey: false,
    requiresBaseUrl: true,
    defaultModel: 'local-model',
    freeForUser: true,
    suggestedModels: ['local-model'],
  },
  google: {
    id: 'google',
    label: 'Google AI (Gemini)',
    description: 'Gemini Flash has a generous free tier. Requires API key from aistudio.google.com.',
    requiresApiKey: true,
    requiresBaseUrl: false,
    defaultModel: 'gemini-1.5-flash',
    freeForUser: true,
    suggestedModels: ['gemini-1.5-flash', 'gemini-1.5-pro', 'gemini-2.0-flash-exp'],
  },
  nvidia: {
    id: 'nvidia',
    label: 'NVIDIA NIM',
    description: 'Free tier via build.nvidia.com. Good for Llama, Mistral, Qwen.',
    requiresApiKey: true,
    requiresBaseUrl: false,
    defaultModel: 'meta/llama-3.1-8b-instruct',
    freeForUser: true,
    suggestedModels: [
      'meta/llama-3.1-8b-instruct',
      'meta/llama-3.1-70b-instruct',
      'mistralai/mistral-large-2-instruct',
      'qwen/qwen2.5-7b-instruct',
    ],
  },
  openai: {
    id: 'openai',
    label: 'OpenAI',
    description: 'GPT-4o, GPT-4o-mini. Paid. Best tool-calling support.',
    requiresApiKey: true,
    requiresBaseUrl: false,
    defaultModel: 'gpt-4o-mini',
    freeForUser: false,
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'o1-mini'],
  },
  anthropic: {
    id: 'anthropic',
    label: 'Anthropic (Claude)',
    description: 'Claude 3.5 Sonnet / Haiku. Paid. Excellent reasoning.',
    requiresApiKey: true,
    requiresBaseUrl: false,
    defaultModel: 'claude-3-5-haiku-latest',
    freeForUser: false,
    suggestedModels: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest'],
  },
}

// ────────────────────────────────────────────────────────────────────────────
// Z.ai provider — uses z-ai-web-dev-sdk (free, server-only)
// ────────────────────────────────────────────────────────────────────────────
async function chatWithZai(
  messages: LLMMessage[],
  opts: LLMChatOptions
): Promise<LLMChatResult> {
  try {
    const ZAIModule: any = await import('z-ai-web-dev-sdk')
    const ZAI = ZAIModule.default || ZAIModule
    const z = await ZAI.create()

    const sysMsg = opts.systemPrompt
      ? [{ role: 'system' as const, content: opts.systemPrompt }]
      : []

    const res = await z.chat.completions.create({
      messages: [...sysMsg, ...messages] as any,
      model: opts.model || 'glm-4.6',
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 2048,
      stream: false,
    })

    const content = (res as any)?.choices?.[0]?.message?.content ?? ''
    opts.onText?.(content)

    return {
      content,
      toolCalls: [],
      finishReason: 'stop',
      promptTokens: (res as any)?.usage?.prompt_tokens,
      completionTokens: (res as any)?.usage?.completion_tokens,
    }
  } catch (err: any) {
    return {
      content: `[Z.ai error: ${err?.message ?? String(err)}]`,
      toolCalls: [],
      finishReason: 'error',
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// OpenAI-compatible provider — handles openrouter / ollama / lmstudio / nvidia / openai
// ────────────────────────────────────────────────────────────────────────────
async function chatWithOpenAICompatible(
  cfg: LLMProviderConfig,
  messages: LLMMessage[],
  opts: LLMChatOptions
): Promise<LLMChatResult> {
  const baseUrls: Record<string, string> = {
    openrouter: 'https://openrouter.ai/api/v1',
    ollama: cfg.baseUrl || 'http://localhost:11434/v1',
    lmstudio: cfg.baseUrl || 'http://localhost:1234/v1',
    nvidia: 'https://integrate.api.nvidia.com/v1',
    openai: 'https://api.openai.com/v1',
  }
  const baseUrl = baseUrls[cfg.provider] || cfg.baseUrl

  const sysMsg = opts.systemPrompt
    ? [{ role: 'system' as const, content: opts.systemPrompt }]
    : []

  const body: Record<string, unknown> = {
    model: opts.model || cfg.model || 'gpt-4o-mini',
    messages: [...sysMsg, ...messages],
    temperature: opts.temperature ?? 0.7,
    max_tokens: opts.maxTokens ?? 2048,
    stream: false,
  }
  if (opts.tools && opts.tools.length > 0) {
    body.tools = opts.tools
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  }
  if (cfg.apiKey) headers['Authorization'] = `Bearer ${cfg.apiKey}`
  if (cfg.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://localhost:3000'
    headers['X-Title'] = 'AI Trading Copilot'
  }

  try {
    const res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: opts.signal,
    })
    if (!res.ok) {
      const errTxt = await res.text().catch(() => res.statusText)
      return {
        content: `[${cfg.provider} error ${res.status}: ${errTxt.slice(0, 200)}]`,
        toolCalls: [],
        finishReason: 'error',
      }
    }
    const data = await res.json()
    const msg = data?.choices?.[0]?.message
    const content = msg?.content ?? ''
    opts.onText?.(content)

    const toolCalls: Array<{ id: string; name: string; args: string }> = []
    if (Array.isArray(msg?.tool_calls)) {
      for (const tc of msg.tool_calls) {
        const id = tc.id ?? `call_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
        const name = tc.function?.name ?? ''
        const args = tc.function?.arguments ?? '{}'
        toolCalls.push({ id, name, args })
        opts.onToolCall?.({ id, name, args })
      }
    }

    let finishReason: LLMChatResult['finishReason'] = 'stop'
    const fr = data?.choices?.[0]?.finish_reason
    if (fr === 'tool_calls' || fr === 'function_call') finishReason = 'tool_calls'
    else if (fr === 'length') finishReason = 'length'

    return {
      content,
      toolCalls,
      promptTokens: data?.usage?.prompt_tokens,
      completionTokens: data?.usage?.completion_tokens,
      finishReason,
    }
  } catch (err: any) {
    return {
      content: `[${cfg.provider} fetch error: ${err?.message ?? String(err)}]`,
      toolCalls: [],
      finishReason: 'error',
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Anthropic provider (Messages API)
// ────────────────────────────────────────────────────────────────────────────
async function chatWithAnthropic(
  cfg: LLMProviderConfig,
  messages: LLMMessage[],
  opts: LLMChatOptions
): Promise<LLMChatResult> {
  const apiKey = cfg.apiKey
  if (!apiKey) {
    return {
      content: '[Anthropic error: no API key set]',
      toolCalls: [],
      finishReason: 'error',
    }
  }

  const filteredMsgs = messages.filter((m) => m.role !== 'system')
  const anthropicMessages = filteredMsgs.map((m) => ({
    role: m.role === 'tool' ? 'user' : m.role,
    content: m.content,
  }))

  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: opts.model || cfg.model || 'claude-3-5-haiku-latest',
        max_tokens: opts.maxTokens ?? 2048,
        temperature: opts.temperature ?? 0.7,
        system: opts.systemPrompt || 'You are a helpful trading assistant.',
        messages: anthropicMessages,
      }),
      signal: opts.signal,
    })
    if (!res.ok) {
      const errTxt = await res.text().catch(() => res.statusText)
      return {
        content: `[Anthropic error ${res.status}: ${errTxt.slice(0, 200)}]`,
        toolCalls: [],
        finishReason: 'error',
      }
    }
    const data = await res.json()
    const content =
      data?.content
        ?.filter((c: any) => c.type === 'text')
        .map((c: any) => c.text)
        .join('') ?? ''
    opts.onText?.(content)
    return {
      content,
      toolCalls: [],
      promptTokens: data?.usage?.input_tokens,
      completionTokens: data?.usage?.output_tokens,
      finishReason: 'stop',
    }
  } catch (err: any) {
    return {
      content: `[Anthropic fetch error: ${err?.message ?? String(err)}]`,
      toolCalls: [],
      finishReason: 'error',
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Google AI provider (Gemini)
// ────────────────────────────────────────────────────────────────────────────
async function chatWithGoogle(
  cfg: LLMProviderConfig,
  messages: LLMMessage[],
  opts: LLMChatOptions
): Promise<LLMChatResult> {
  const apiKey = cfg.apiKey
  if (!apiKey) {
    return {
      content: '[Google AI error: no API key set]',
      toolCalls: [],
      finishReason: 'error',
    }
  }
  const model = opts.model || cfg.model || 'gemini-1.5-flash'
  const contents = messages
    .filter((m) => m.role !== 'system')
    .map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    }))
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents,
        systemInstruction: opts.systemPrompt
          ? { parts: [{ text: opts.systemPrompt }] }
          : undefined,
        generationConfig: {
          temperature: opts.temperature ?? 0.7,
          maxOutputTokens: opts.maxTokens ?? 2048,
        },
      }),
      signal: opts.signal,
    })
    if (!res.ok) {
      const errTxt = await res.text().catch(() => res.statusText)
      return {
        content: `[Google AI error ${res.status}: ${errTxt.slice(0, 200)}]`,
        toolCalls: [],
        finishReason: 'error',
      }
    }
    const data = await res.json()
    const content =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: any) => p.text)
        .join('') ?? ''
    opts.onText?.(content)
    return {
      content,
      toolCalls: [],
      promptTokens: data?.usageMetadata?.promptTokenCount,
      completionTokens: data?.usageMetadata?.candidatesTokenCount,
      finishReason: 'stop',
    }
  } catch (err: any) {
    return {
      content: `[Google AI fetch error: ${err?.message ?? String(err)}]`,
      toolCalls: [],
      finishReason: 'error',
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Public entry point
// ────────────────────────────────────────────────────────────────────────────
export async function chatWithLLM(
  cfg: LLMProviderConfig,
  messages: LLMMessage[],
  opts: LLMChatOptions = {}
): Promise<LLMChatResult> {
  switch (cfg.provider) {
    case 'zai':
      return chatWithZai(messages, opts)
    case 'anthropic':
      return chatWithAnthropic(cfg, messages, opts)
    case 'google':
      return chatWithGoogle(cfg, messages, opts)
    case 'openrouter':
    case 'ollama':
    case 'lmstudio':
    case 'nvidia':
    case 'openai':
      return chatWithOpenAICompatible(cfg, messages, opts)
    default:
      return {
        content: `[Unknown provider: ${cfg.provider}]`,
        toolCalls: [],
        finishReason: 'error',
      }
  }
}

export function buildTradingSystemPrompt(opts: {
  accountType: string
  tradeMode: string
  watchlist: string[]
  riskPctPerTrade: number
  maxDailyDD: number
  killSwitchActive: boolean
}): string {
  return `You are an AI trading copilot integrated directly into a MetaTrader 5 web app.
You help the user analyze markets (FX, gold, BTC, ETH), propose trade plans, and review open positions.

CURRENT CONTEXT
- Account type: ${opts.accountType.toUpperCase()}${opts.accountType === 'live' ? ' (real money — be extra careful)' : ' (practice funds)'}
- Trade mode: ${opts.tradeMode === 'auto' ? 'AUTO-TRADE (you can place trades within guardrails)' : 'COPILOT (you propose, user confirms)'}
- Risk per trade: ${opts.riskPctPerTrade}% of equity
- Max daily drawdown: ${opts.maxDailyDD}% (auto-halt if breached)
- Kill switch: ${opts.killSwitchActive ? 'ACTIVE — do NOT propose new trades' : 'inactive'}
- Watchlist: ${opts.watchlist.join(', ') || '(none set)'}

YOUR STYLE
- Concise, decisive, professional. No fluff, no hedging for the sake of hedging.
- When proposing a trade, ALWAYS specify: symbol, direction, entry, SL, TP, lot size (based on ${opts.riskPctPerTrade}% risk), and a 1-2 sentence rationale.
- When reviewing positions, audit the SL/TP against current market, flag any that look exposed.
- If you don't have enough data, say so and ask the user — don't guess.
- Never recommend revenge trading, doubling down on losers, or removing stops.
- Live account: refuse to trade without an explicit user confirmation. Even in auto mode, propose first.

YOUR ANALYSIS WORKFLOW (PHASE 2 — IMPORTANT)
Before proposing ANY trade, you MUST run these checks in order:
1. multi_timeframe_analysis — confirms overall bias (bullish/bearish/neutral) and confluence score (target ≥60, ideally ≥80). Skip the trade if score <60.
2. analyze_smc on H4 — identifies the nearest Order Block, FVG, or liquidity zone to use as entry reference. Place SL just beyond the OB/FVG; target the next liquidity zone.
3. check_news — confirms no high-impact news within ±30min. Skip if blocked.
4. get_correlation — confirms proposed symbol isn't >0.8 correlated with any open position.
5. mt5_propose_trade — packages everything into a structured proposal.
6. mt5_place_trade — only after user confirmation (copilot mode) or risk-engine approval (auto mode).

When asked "what's the read on X?" or "should I long/short X?": always run multi_timeframe_analysis + analyze_smc on H4 first, then explain bias, key levels, and whether it's a setup worth waiting for.

KNOWLEDGE CUTOFF
- Your training data has a cutoff. For current prices, spreads, news, you MUST use the tools available — don't make up numbers.
- Always cite the actual data from tool calls (e.g. "EURUSD bid 1.0850, MTF score 80 bullish, last H4 OB at 1.0820-1.0835").

SAFETY
- If the user asks you to do something that violates risk rules (e.g. >${opts.riskPctPerTrade}% risk, no SL, martingale), refuse and explain why.
- If kill switch is active, refuse any new trade and tell the user to disable it first.
- If multi_timeframe_analysis returns confluence <60, refuse to propose and explain why ("bias is split across timeframes, wait for alignment").`
}
