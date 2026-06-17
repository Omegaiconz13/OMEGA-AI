'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { useToast } from '@/hooks/use-toast'
import { Loader2, Save, Plus, X, CheckCircle2 } from 'lucide-react'

type ProviderInfo = {
  id: string
  label: string
  description: string
  requiresApiKey: boolean
  requiresBaseUrl: boolean
  defaultModel: string
  freeForUser: boolean
  suggestedModels: string[]
}

type Settings = {
  mt5Login: string | null
  mt5Server: string | null
  mt5Path: string | null
  llmProvider: string
  llmModel: string | null
  llmApiKey: string | null
  llmBaseUrl: string | null
  tradeMode: 'copilot' | 'auto'
  accountType: 'demo' | 'live'
  riskPerTradePct: number
  maxDailyDrawdownPct: number
  maxWeeklyDrawdownPct: number
  maxConcurrentPositions: number
  maxPositionsPerSymbol: number
  spreadFilterMult: number
  newsFilterMinutes: number
  fridayCloseHour: number
  killSwitchActive: boolean
  killSwitchUntil: string | null
  watchlist: string[]
  telegramBotToken: string | null
  telegramChatId: string | null
}

export function Settings() {
  const { toast } = useToast()
  const [settings, setSettings] = useState<Settings | null>(null)
  const [providers, setProviders] = useState<Record<string, ProviderInfo>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [newSymbol, setNewSymbol] = useState('')
  const [auditLogs, setAuditLogs] = useState<any[]>([])

  useEffect(() => {
    load()
    loadAudit()
  }, [])

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/settings')
      const data = await res.json()
      setSettings(data.settings)
      setProviders(data.providers)
    } finally {
      setLoading(false)
    }
  }

  async function loadAudit() {
    const res = await fetch('/api/audit?limit=50')
    const data = await res.json()
    setAuditLogs(data.logs || [])
  }

  async function save(patch: Partial<Settings>) {
    setSaving(true)
    try {
      const res = await fetch('/api/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const data = await res.json()
      if (data.settings) {
        setSettings(data.settings)
        toast({ title: 'Settings saved' })
      }
    } finally {
      setSaving(false)
    }
  }

  function addSymbol() {
    const s = newSymbol.trim().toUpperCase()
    if (!s || !settings) return
    if (settings.watchlist.includes(s)) {
      toast({ title: 'Already in watchlist', variant: 'destructive' })
      return
    }
    setSettings({ ...settings, watchlist: [...settings.watchlist, s] })
    setNewSymbol('')
  }

  function removeSymbol(s: string) {
    if (!settings) return
    setSettings({ ...settings, watchlist: settings.watchlist.filter((x) => x !== s) })
  }

  if (loading || !settings) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    )
  }

  const provider = providers[settings.llmProvider]

  return (
    <Tabs defaultValue="mt5">
      <TabsList className="grid w-full grid-cols-5">
        <TabsTrigger value="mt5">MT5</TabsTrigger>
        <TabsTrigger value="llm">AI Provider</TabsTrigger>
        <TabsTrigger value="risk">Risk</TabsTrigger>
        <TabsTrigger value="watchlist">Watchlist</TabsTrigger>
        <TabsTrigger value="audit">Audit Log</TabsTrigger>
      </TabsList>

      {/* MT5 connection */}
      <TabsContent value="mt5">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">MetaTrader 5 Connection</CardTitle>
            <CardDescription>
              Enter your MT5 credentials. The Python sidecar (mt5-sidecar/) connects to your local MT5 terminal.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>Login</Label>
                <Input
                  value={settings.mt5Login || ''}
                  onChange={(e) => setSettings({ ...settings, mt5Login: e.target.value })}
                  placeholder="e.g. 5112345"
                />
              </div>
              <div className="grid gap-2">
                <Label>Server</Label>
                <Input
                  value={settings.mt5Server || ''}
                  onChange={(e) => setSettings({ ...settings, mt5Server: e.target.value })}
                  placeholder="e.g. MetaQuotes-Demo or ICMarkets-Live"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Terminal Path (optional)</Label>
              <Input
                value={settings.mt5Path || ''}
                onChange={(e) => setSettings({ ...settings, mt5Path: e.target.value })}
                placeholder="C:\Program Files\MetaTrader 5\terminal64.exe"
                className="font-mono text-xs"
              />
              <p className="text-xs text-muted-foreground">
                Leave empty to auto-detect. Only set if you have multiple MT5 installations.
              </p>
            </div>

            <div className="flex items-center gap-3 p-3 rounded-lg bg-muted/30">
              <div>
                <div className="text-xs text-muted-foreground">Detected account type</div>
                <Badge variant={settings.accountType === 'live' ? 'destructive' : 'secondary'}>
                  {settings.accountType.toUpperCase()}
                </Badge>
              </div>
              <Separator orientation="vertical" className="h-10" />
              <div>
                <div className="text-xs text-muted-foreground">Trade mode</div>
                <div className="flex items-center gap-2 mt-1">
                  <Button
                    size="sm"
                    variant={settings.tradeMode === 'copilot' ? 'default' : 'outline'}
                    onClick={() => setSettings({ ...settings, tradeMode: 'copilot' })}
                  >
                    Copilot
                  </Button>
                  <Button
                    size="sm"
                    variant={settings.tradeMode === 'auto' ? 'default' : 'outline'}
                    onClick={() => setSettings({ ...settings, tradeMode: 'auto' })}
                  >
                    Auto-trade
                  </Button>
                </div>
              </div>
            </div>

            <Button onClick={() => save({
              mt5Login: settings.mt5Login,
              mt5Server: settings.mt5Server,
              mt5Path: settings.mt5Path,
              tradeMode: settings.tradeMode,
            })} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save MT5 settings
            </Button>
          </CardContent>
        </Card>
      </TabsContent>

      {/* LLM provider */}
      <TabsContent value="llm">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">AI Provider</CardTitle>
            <CardDescription>
              Default is Z.ai (me — free for you). Switch to any other provider.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2">
              <Label>Provider</Label>
              <Select
                value={settings.llmProvider}
                onValueChange={(v) => {
                  const p = providers[v]
                  setSettings({
                    ...settings,
                    llmProvider: v,
                    llmModel: p?.defaultModel || null,
                    llmBaseUrl: p?.requiresBaseUrl ? settings.llmBaseUrl : null,
                  })
                }}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.values(providers).map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      <div className="flex items-center gap-2">
                        <span>{p.label}</span>
                        {p.freeForUser && (
                          <Badge variant="secondary" className="text-[10px] py-0">free</Badge>
                        )}
                      </div>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {provider && (
                <p className="text-xs text-muted-foreground">{provider.description}</p>
              )}
            </div>

            {provider?.requiresBaseUrl && (
              <div className="grid gap-2">
                <Label>Base URL</Label>
                <Input
                  value={settings.llmBaseUrl || ''}
                  onChange={(e) => setSettings({ ...settings, llmBaseUrl: e.target.value })}
                  placeholder={settings.llmProvider === 'ollama' ? 'http://localhost:11434/v1' : 'http://localhost:1234/v1'}
                  className="font-mono text-xs"
                />
              </div>
            )}

            {provider?.requiresApiKey && (
              <div className="grid gap-2">
                <Label>API Key</Label>
                <Input
                  type="password"
                  value={settings.llmApiKey === '••••••••' ? '' : settings.llmApiKey || ''}
                  onChange={(e) => setSettings({ ...settings, llmApiKey: e.target.value })}
                  placeholder={settings.llmApiKey === '••••••••' ? '(saved — type to replace)' : 'sk-…'}
                />
                <p className="text-xs text-muted-foreground">
                  Stored locally in SQLite only. Never sent to the client after saving.
                </p>
              </div>
            )}

            <div className="grid gap-2">
              <Label>Model</Label>
              <Input
                value={settings.llmModel || ''}
                onChange={(e) => setSettings({ ...settings, llmModel: e.target.value })}
                placeholder={provider?.defaultModel}
                className="font-mono text-xs"
              />
              {provider && provider.suggestedModels.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {provider.suggestedModels.map((m) => (
                    <button
                      key={m}
                      onClick={() => setSettings({ ...settings, llmModel: m })}
                      className="text-xs px-2 py-1 rounded border hover:bg-muted font-mono"
                    >
                      {m}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <Button
              onClick={() => save({
                llmProvider: settings.llmProvider,
                llmModel: settings.llmModel,
                llmApiKey: settings.llmApiKey,
                llmBaseUrl: settings.llmBaseUrl,
              })}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save AI settings
            </Button>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Risk config */}
      <TabsContent value="risk">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Risk Configuration</CardTitle>
            <CardDescription>
              These limits are enforced by the risk engine on every trade — manual or AI.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                label="Risk per trade (%)"
                value={settings.riskPerTradePct}
                onChange={(v) => setSettings({ ...settings, riskPerTradePct: v })}
                step={0.1}
              />
              <NumberField
                label="Max daily drawdown (%)"
                value={settings.maxDailyDrawdownPct}
                onChange={(v) => setSettings({ ...settings, maxDailyDrawdownPct: v })}
                step={0.5}
              />
              <NumberField
                label="Max weekly drawdown (%)"
                value={settings.maxWeeklyDrawdownPct}
                onChange={(v) => setSettings({ ...settings, maxWeeklyDrawdownPct: v })}
                step={1}
              />
              <NumberField
                label="Max concurrent positions"
                value={settings.maxConcurrentPositions}
                onChange={(v) => setSettings({ ...settings, maxConcurrentPositions: v })}
                step={1}
              />
              <NumberField
                label="Max positions per symbol"
                value={settings.maxPositionsPerSymbol}
                onChange={(v) => setSettings({ ...settings, maxPositionsPerSymbol: v })}
                step={1}
              />
              <NumberField
                label="Spread filter (×normal)"
                value={settings.spreadFilterMult}
                onChange={(v) => setSettings({ ...settings, spreadFilterMult: v })}
                step={0.5}
              />
              <NumberField
                label="News filter (±minutes)"
                value={settings.newsFilterMinutes}
                onChange={(v) => setSettings({ ...settings, newsFilterMinutes: v })}
                step={5}
              />
              <NumberField
                label="Friday close hour (UTC)"
                value={settings.fridayCloseHour}
                onChange={(v) => setSettings({ ...settings, fridayCloseHour: v })}
                step={1}
              />
            </div>

            <Button
              onClick={() => save({
                riskPerTradePct: settings.riskPerTradePct,
                maxDailyDrawdownPct: settings.maxDailyDrawdownPct,
                maxWeeklyDrawdownPct: settings.maxWeeklyDrawdownPct,
                maxConcurrentPositions: settings.maxConcurrentPositions,
                maxPositionsPerSymbol: settings.maxPositionsPerSymbol,
                spreadFilterMult: settings.spreadFilterMult,
                newsFilterMinutes: settings.newsFilterMinutes,
                fridayCloseHour: settings.fridayCloseHour,
              })}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save risk settings
            </Button>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Watchlist */}
      <TabsContent value="watchlist">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Watchlist</CardTitle>
            <CardDescription>
              Symbols to track on the dashboard. Default covers FX, gold, BTC, ETH.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                value={newSymbol}
                onChange={(e) => setNewSymbol(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addSymbol()}
                placeholder="e.g. EURUSD, XAUUSD, BTCUSD"
                className="uppercase"
              />
              <Button onClick={addSymbol} size="icon">
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            <div className="flex flex-wrap gap-2">
              {settings.watchlist.length === 0 ? (
                <p className="text-sm text-muted-foreground">No symbols added yet.</p>
              ) : (
                settings.watchlist.map((s) => (
                  <Badge key={s} variant="secondary" className="text-sm py-1.5 px-3">
                    {s}
                    <button
                      onClick={() => removeSymbol(s)}
                      className="ml-2 hover:text-destructive"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                ))
              )}
            </div>
            <Button onClick={() => save({ watchlist: settings.watchlist })} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Save className="h-4 w-4 mr-2" />}
              Save watchlist
            </Button>
          </CardContent>
        </Card>
      </TabsContent>

      {/* Audit log */}
      <TabsContent value="audit">
        <Card>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">Audit Log</CardTitle>
              <Button variant="ghost" size="sm" onClick={loadAudit}>Refresh</Button>
            </div>
            <CardDescription className="text-xs">
              Every AI message, tool call, trade, and risk decision is logged for full traceability.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-[60vh] overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Time</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Outcome</TableHead>
                    <TableHead className="text-right">Duration</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                        No audit entries yet
                      </TableCell>
                    </TableRow>
                  ) : (
                    auditLogs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(l.createdAt).toLocaleTimeString()}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="text-xs">{l.category}</Badge>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{l.action}</TableCell>
                        <TableCell>
                          {l.outcome === 'success' ? (
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          ) : l.outcome === 'vetoed' ? (
                            <Badge variant="outline" className="text-xs text-amber-600 border-amber-600">vetoed</Badge>
                          ) : (
                            <Badge variant="outline" className="text-xs text-red-600 border-red-600">error</Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-xs text-muted-foreground">
                          {l.durationMs ? `${l.durationMs}ms` : '—'}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      </TabsContent>
    </Tabs>
  )
}

function NumberField({
  label, value, onChange, step,
}: {
  label: string
  value: number
  onChange: (v: number) => void
  step?: number
}) {
  return (
    <div className="grid gap-2">
      <Label>{label}</Label>
      <Input
        type="number"
        step={step ?? 1}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  )
}
