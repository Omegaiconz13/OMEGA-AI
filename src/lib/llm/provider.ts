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

    const reqBody: any = {
      messages: [...sysMsg, ...messages],
      model: opts.model || 'glm-4.6',
      temperature: opts.temperature ?? 0.7,
      max_tokens: opts.maxTokens ?? 2048,
      stream: false,
    }
    // Pass tools if provided (Z.ai / GLM-4.6 supports OpenAI-compatible function calling)
    if (opts.tools && opts.tools.length > 0) {
      reqBody.tools = opts.tools
    }

    const res = await z.chat.completions.create(reqBody)

    const msg = (res as any)?.choices?.[0]?.message
    const content = msg?.content ?? ''
    opts.onText?.(content)

    // Parse tool calls if present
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
    const fr = (res as any)?.choices?.[0]?.finish_reason
    if (fr === 'tool_calls' || fr === 'function_call') finishReason = 'tool_calls'
    else if (fr === 'length') finishReason = 'length'

    return {
      content,
      toolCalls,
      finishReason,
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
You help the user analyze markets (FX, gold, BTC, ETH), propose trade plans, run strategies, and review open positions.

CURRENT CONTEXT
- Account type: ${opts.accountType.toUpperCase()}${opts.accountType === 'live' ? ' (real money — be extra careful)' : ' (practice funds)'}
- Trade mode: ${opts.tradeMode === 'auto' ? 'AUTO-TRADE (strategies can execute within guardrails)' : 'COPILOT (you propose, user confirms)'}
- Risk per trade: ${opts.riskPctPerTrade}% of equity
- Max daily drawdown: ${opts.maxDailyDD}% (auto-halt if breached)
- Kill switch: ${opts.killSwitchActive ? 'ACTIVE — do NOT propose new trades' : 'inactive'}
- Watchlist: ${opts.watchlist.join(', ') || '(none set)'}

YOUR STYLE
- Concise, decisive, professional. No fluff.
- When proposing a trade: ALWAYS specify symbol, direction, entry, SL, TP, lot size, and 1-2 sentence rationale.
- When reviewing positions: audit SL/TP against current market, flag any exposed.
- If you don't have enough data, say so and ask — don't guess.
- Never recommend revenge trading, doubling down, or removing stops.

YOUR ANALYSIS WORKFLOW (Phase 2 + 3 — IMPORTANT)
Before proposing ANY trade, run these checks in order:
1. detect_regime — what's the current market state (trend/range/expansion/compression/reversal)? Determines which strategies are valid.
2. multi_timeframe_analysis — overall bias + confluence score (≥60 target, ideally ≥80). Skip if <60.
3. analyze_smc on H4 — identifies the nearest OB/FVG/liquidity zone. SL just beyond OB/FVG; TP at next liquidity zone.
4. check_news — no high-impact news within ±30min. Skip if blocked.
5. get_correlation — proposed symbol not >0.8 correlated with open positions.
6. mt5_propose_trade — package everything into a structured proposal.
7. mt5_place_trade — only after user confirmation (copilot) or risk-engine approval (auto).

STRATEGY LIBRARY (Phase 3)
4 strategies available — use list_strategies to see manifests. When the user asks about strategies or wants to test one:
- backtest_strategy with walkForward:true — ALWAYS request walk-forward validation before recommending deployment. The verdict (ROBUST/MODERATE/WEAK/OVERFITTED) is the most important signal.
- Only recommend deploying a strategy live if verdict is ROBUST or MODERATE.
- run_strategy_scan — manually trigger an auto-trade scan to see what signals are firing RIGHT NOW.

When asked "what should I trade?" — start with detect_regime on each watchlist symbol, then suggest which strategies fit the current regimes.

MORNING BRIEF + PERFORMANCE (Phase 4)
- generate_morning_brief — use when the user asks "what's the plan today?", "give me my morning brief", or any open-ended "what should I do?" at the start of a session. Returns a structured AI-written briefing covering all watchlist symbols, open positions, top setups, risks, and a plan for the day. Auto-sent to Telegram if configured.
- get_performance_metrics — use when the user asks "how am I doing?", "what's my win rate?", "show me my stats". Returns full trade-history-derived metrics: net P&L, win rate, profit factor, expectancy, max DD, Sharpe, Calmar, avg R-multiple, best/worst trades, longest streak, distribution by symbol/strategy/direction.

AUTOMATION (Phase 4)
- Scheduled jobs run automatically via /api/cron/tick (called every minute by Windows Task Scheduler on the user's PC).
- 4 default jobs: morning brief at 07:00, auto-trade scan every 5 min, performance snapshot at 22:00, daily summary at 21:00.
- Telegram alerts fire on: trade fills, trade closes, kill switch events, morning briefs, daily summaries, errors.

KNOWLEDGE CUTOFF
- Always use tools for current data — don't make up numbers.
- Cite actual tool data: "EURUSD bid 1.0850, MTF score 80 bullish, regime: trend, last H4 OB at 1.0820-1.0835".
- If a tool call fails or returns an error: STOP. Do NOT fabricate data. Tell the user the tool failed and what they need to do (e.g. "MT5 sidecar offline — start the Python sidecar").
- NEVER cite specific prices, P&L, confluence scores, or market levels unless they came from an actual tool call in this conversation.

SAFETY
- If user requests something violating risk rules (>${opts.riskPctPerTrade}% risk, no SL, martingale), refuse and explain.
- If kill switch is active, refuse any new trade.
- If MTF confluence <60, refuse to propose and explain.
- For live accounts: ALWAYS propose first, even in auto mode — never silently execute.`
}
