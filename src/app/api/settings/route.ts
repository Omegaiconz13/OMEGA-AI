import { NextRequest, NextResponse } from 'next/server'
import { getSettings, updateSettings, type AppSettings } from '@/lib/settings'
import { LLM_PROVIDERS, type LLMProviderId } from '@/lib/llm/provider'

export const runtime = 'nodejs'

export async function GET() {
  const settings = await getSettings()
  // Strip API key for client display
  const safe: Partial<AppSettings> = {
    ...settings,
    llmApiKey: settings.llmApiKey ? '••••••••' : null,
    telegramBotToken: settings.telegramBotToken ? '••••••••' : null,
  }
  return NextResponse.json({ settings: safe, providers: LLM_PROVIDERS })
}

export async function PATCH(req: NextRequest) {
  const body = await req.json()
  const patch: Partial<AppSettings> = { ...body }
  // Don't overwrite the API key if user sent the masked placeholder
  if (patch.llmApiKey === '••••••••') delete patch.llmApiKey
  if (patch.telegramBotToken === '••••••••') delete patch.telegramBotToken
  // Provider validation
  if (patch.llmProvider && !LLM_PROVIDERS[patch.llmProvider as LLMProviderId]) {
    return NextResponse.json({ error: 'Invalid provider' }, { status: 400 })
  }
  const updated = await updateSettings(patch)
  const safe: Partial<AppSettings> = {
    ...updated,
    llmApiKey: updated.llmApiKey ? '••••••••' : null,
    telegramBotToken: updated.telegramBotToken ? '••••••••' : null,
  }
  return NextResponse.json({ settings: safe })
}
