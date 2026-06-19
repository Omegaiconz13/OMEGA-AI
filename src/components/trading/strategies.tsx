'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Loader2, Play, Activity, FlaskConical, Zap, TrendingUp, TrendingDown } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { cn, safeFixed, fmtPnl } from '@/lib/utils'

type StrategyManifest = {
  id: string
  name: string
  description: string
  allowedRegimes: string[]
  allowedSessions: string[]
  suitedFor: string[]
  defaultParams: Record<string, number | string | boolean>
  paramSchema: Array<{
    name: string
    type: 'number' | 'boolean' | 'select'
    label: string
    default: number | string | boolean
    min?: number
    max?: number
    step?: number
    options?: string[]
  }>
  riskPerTradePct: number
  timeframe: string
  expectedHoldHours: number
}

type AutoTradeState = {
  enabled: boolean
  activeStrategies: string[]
  symbols: string[]
  scanIntervalSec: number
  lastScanAt: string | null
  lastSignalAt: string | null
  signalsToday: number
  tradesToday: number
  maxSignalsPerDay: number
}

type BacktestMetrics = {
  totalTrades: number
  wins: number
  losses: number
  winRate: number
  netProfit: number
  netProfitPct: number
  avgWin: number
  avgLoss: number
  profitFactor: number
  expectancy: number
  maxDrawdown: number
  maxDrawdownPct: number
  sharpeRatio: number
  calmarRatio: number
  avgHoldBars: number
  avgRMultiple: number
}

type WalkForward = {
  windows: any[]
  trainAvgPct: number
  testAvgPct: number
  consistencyScore: number
  verdict: 'ROBUST' | 'MODERATE' | 'WEAK' | 'OVERFITTED'
  verdictReason: string
}

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD']
const TIMEFRAMES = ['M15', 'H1', 'H4', 'D1']

export function Strategies() {
  return (
    <Tabs defaultValue="library">
      <TabsList className="grid w-full grid-cols-3">
        <TabsTrigger value="library"><Activity className="h-3 w-3 mr-1" />Strategy Library</TabsTrigger>
        <TabsTrigger value="backtest"><FlaskConical className="h-3 w-3 mr-1" />Backtester</TabsTrigger>
        <TabsTrigger value="auto"><Zap className="h-3 w-3 mr-1" />Auto-Trade</TabsTrigger>
      </TabsList>
      <TabsContent value="library" className="mt-4"><StrategyLibrary /></TabsContent>
      <TabsContent value="backtest" className="mt-4"><Backtester /></TabsContent>
      <TabsContent value="auto" className="mt-4"><AutoTradePanel /></TabsContent>
    </Tabs>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Strategy Library
// ────────────────────────────────────────────────────────────────────────────
function StrategyLibrary() {
  const [strategies, setStrategies] = useState<StrategyManifest[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/strategies')
      .then((r) => r.json())
      .then((d) => {
        setStrategies(d.strategies || [])
        setLoading(false)
      })
  }, [])

  if (loading) return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>

  return (
    <div className="grid gap-4 md:grid-cols-2">
      {strategies.map((s) => (
        <Card key={s.id}>
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-sm font-medium">{s.name}</CardTitle>
              <Badge variant="outline" className="text-xs">{s.timeframe}</Badge>
            </div>
            <CardDescription className="text-xs mt-1">{s.description}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-muted-foreground">Regimes</div>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {s.allowedRegimes.map((r) => (
                    <Badge key={r} variant="secondary" className="text-[10px] py-0">{r}</Badge>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Sessions</div>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {s.allowedSessions.map((r) => (
                    <Badge key={r} variant="secondary" className="text-[10px] py-0">{r}</Badge>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Suited for</div>
                <div className="flex flex-wrap gap-1 mt-0.5">
                  {s.suitedFor.map((r) => (
                    <Badge key={r} variant="secondary" className="text-[10px] py-0">{r}</Badge>
                  ))}
                </div>
              </div>
              <div>
                <div className="text-muted-foreground">Risk per trade</div>
                <div className="font-mono">{s.riskPerTradePct}%</div>
              </div>
            </div>
            <div className="text-xs text-muted-foreground">
              Expected hold: ~{s.expectedHoldHours}h • {Object.keys(s.defaultParams).length} params
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Backtester
// ────────────────────────────────────────────────────────────────────────────
function Backtester() {
  const { toast } = useToast()
  const [strategies, setStrategies] = useState<StrategyManifest[]>([])
  const [strategyId, setStrategyId] = useState('macd_ema_trend')
  const [symbol, setSymbol] = useState('EURUSD')
  const [timeframe, setTimeframe] = useState('H1')
  const [count, setCount] = useState(500)
  const [walkForward, setWalkForward] = useState(true)
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{
    metrics: BacktestMetrics
    walkForward?: WalkForward
    trades: any[]
    equityCurve: any[]
  } | null>(null)

  useEffect(() => {
    fetch('/api/strategies')
      .then((r) => r.json())
      .then((d) => setStrategies(d.strategies || []))
  }, [])

  async function runBacktest() {
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch('/api/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategyId, symbol, timeframe, count,
          walkForward: walkForward ? { trainWindow: 200, testWindow: 100 } : undefined,
        }),
      })
      const data = await res.json()
      if (data.error) {
        toast({ title: 'Backtest failed', description: data.error, variant: 'destructive' })
      } else {
        setResult(data)
      }
    } catch (err: any) {
      toast({ title: 'Network error', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const selectedStrategy = strategies.find((s) => s.id === strategyId)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Backtest Configuration</CardTitle>
          <CardDescription className="text-xs">
            Test a strategy on historical data. Walk-forward validation splits data into train/test windows
            and computes an overfitting verdict.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="grid gap-1.5">
              <Label className="text-xs">Strategy</Label>
              <Select value={strategyId} onValueChange={setStrategyId}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {strategies.map((s) => (
                    <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Symbol</Label>
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Timeframe</Label>
              <Select value={timeframe} onValueChange={setTimeframe}>
                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {TIMEFRAMES.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label className="text-xs">Bars</Label>
              <Input type="number" value={count} onChange={(e) => setCount(Number(e.target.value))}
                min={100} max={1000} step={50} className="h-8 text-xs" />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Switch checked={walkForward} onCheckedChange={setWalkForward} id="wf" />
            <Label htmlFor="wf" className="text-xs">Walk-forward validation (overfitting verdict)</Label>
          </div>
          <Button onClick={runBacktest} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
            Run Backtest
          </Button>
          {selectedStrategy && (
            <p className="text-xs text-muted-foreground">
              Strategy default timeframe: {selectedStrategy.timeframe} • Risk per trade: {selectedStrategy.riskPerTradePct}%
            </p>
          )}
        </CardContent>
      </Card>

      {result && (
        <>
          {/* Metrics grid */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Metrics</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                <Metric label="Net Profit" value={'$' + safeFixed(result.metrics.netProfit, 2)} sub={safeFixed(result.metrics.netProfitPct, 2) + '%'} good={result.metrics.netProfit >= 0} />
                <Metric label="Win Rate" value={safeFixed(result.metrics.winRate, 1) + '%'} sub={`${result.metrics.wins}W / ${result.metrics.losses}L`} good={result.metrics.winRate >= 50} />
                <Metric label="Profit Factor" value={isFinite(result.metrics.profitFactor) ? safeFixed(result.metrics.profitFactor, 2) : '∞'} good={result.metrics.profitFactor >= 1.5} />
                <Metric label="Expectancy" value={'$' + safeFixed(result.metrics.expectancy, 2)} good={result.metrics.expectancy >= 0} />
                <Metric label="Max DD" value={safeFixed(result.metrics.maxDrawdownPct, 2) + '%'} sub={'$' + safeFixed(result.metrics.maxDrawdown, 2)} good={result.metrics.maxDrawdownPct < 15} />
                <Metric label="Sharpe" value={safeFixed(result.metrics.sharpeRatio, 2)} good={result.metrics.sharpeRatio >= 1} />
                <Metric label="Calmar" value={safeFixed(result.metrics.calmarRatio, 2)} good={result.metrics.calmarRatio >= 1} />
                <Metric label="Avg R" value={safeFixed(result.metrics.avgRMultiple, 2) + 'R'} good={result.metrics.avgRMultiple >= 0} />
              </div>
            </CardContent>
          </Card>

          {/* Walk-forward verdict */}
          {result.walkForward && (
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Walk-Forward Verdict</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <div className="flex items-center gap-3">
                  <Badge className={cn(
                    'text-sm',
                    result.walkForward.verdict === 'ROBUST' && 'bg-emerald-600 hover:bg-emerald-600'
                  , result.walkForward.verdict === 'MODERATE' && 'bg-amber-600 hover:bg-amber-600'
                  , result.walkForward.verdict === 'WEAK' && 'bg-orange-600 hover:bg-orange-600'
                  , result.walkForward.verdict === 'OVERFITTED' && 'bg-red-600 hover:bg-red-600'
                  )}>
                    {result.walkForward.verdict}
                  </Badge>
                  <span className="text-xs text-muted-foreground">
                    Consistency: {result.walkForward.consistencyScore}/100
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{result.walkForward.verdictReason}</p>
                <div className="grid grid-cols-3 gap-2 mt-2">
                  <div className="text-xs p-2 rounded bg-muted/50">
                    <div className="text-muted-foreground">Train avg</div>
                    <div className="font-mono font-semibold">{safeFixed(result.walkForward.trainAvgPct, 2)}%</div>
                  </div>
                  <div className="text-xs p-2 rounded bg-muted/50">
                    <div className="text-muted-foreground">Test avg</div>
                    <div className="font-mono font-semibold">{safeFixed(result.walkForward.testAvgPct, 2)}%</div>
                  </div>
                  <div className="text-xs p-2 rounded bg-muted/50">
                    <div className="text-muted-foreground">Windows</div>
                    <div className="font-mono font-semibold">{result.walkForward.windows.length}</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Trade log */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Trade Log ({result.trades.length})</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <ScrollArea className="max-h-80 overflow-y-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="h-7 text-xs">Dir</TableHead>
                      <TableHead className="h-7 text-xs">Entry</TableHead>
                      <TableHead className="h-7 text-xs">Exit</TableHead>
                      <TableHead className="h-7 text-xs text-right">P&L</TableHead>
                      <TableHead className="h-7 text-xs text-right">R</TableHead>
                      <TableHead className="h-7 text-xs">Reason</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.trades.slice(0, 50).map((t, i) => (
                      <TableRow key={i}>
                        <TableCell>
                          <Badge variant="secondary" className={cn('text-[10px] py-0', t.direction === 'buy' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400')}>
                            {t.direction === 'buy' ? <TrendingUp className="h-2.5 w-2.5 mr-1" /> : <TrendingDown className="h-2.5 w-2.5 mr-1" />}
                            {t.direction.toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-mono">{safeFixed(t.entryPrice, 5)}</TableCell>
                        <TableCell className="text-xs font-mono">{safeFixed(t.exitPrice, 5)}</TableCell>
                        <TableCell className={cn('text-xs font-mono text-right', t.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                          {fmtPnl(t.pnl)}
                        </TableCell>
                        <TableCell className="text-xs font-mono text-right">{safeFixed(t.rMultiple, 2)}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">{t.exitReason}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  )
}

function Metric({
  label, value, sub, good,
}: {
  label: string
  value: string
  sub?: string
  good?: boolean
}) {
  return (
    <div className="p-2 rounded border">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className={cn('text-lg font-semibold tabular-nums', good === true && 'text-emerald-600', good === false && 'text-red-600')}>
        {value}
      </div>
      {sub && <div className="text-[10px] text-muted-foreground">{sub}</div>}
    </div>
  )
}

// ────────────────────────────────────────────────────────────────────────────
// Auto-Trade Panel
// ────────────────────────────────────────────────────────────────────────────
function AutoTradePanel() {
  const { toast } = useToast()
  const [state, setState] = useState<AutoTradeState | null>(null)
  const [loading, setLoading] = useState(true)
  const [scanning, setScanning] = useState(false)
  const [scanResult, setScanResult] = useState<any>(null)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/auto-trade/state')
      const d = await res.json()
      setState(d)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function toggleStrategy(id: string) {
    if (!state) return
    const next = state.activeStrategies.includes(id)
      ? state.activeStrategies.filter((s) => s !== id)
      : [...state.activeStrategies, id]
    await fetch('/api/auto-trade/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activeStrategies: next }),
    })
    load()
  }

  async function runScan() {
    setScanning(true)
    setScanResult(null)
    try {
      const res = await fetch('/api/auto-trade/scan', { method: 'POST' })
      const data = await res.json()
      setScanResult(data)
      toast({
        title: 'Scan complete',
        description: `${data.signalsFound} signals found, ${data.signalsExecuted} executed, ${data.signalsVetoed} vetoed`,
      })
      load()
    } catch (err: any) {
      toast({ title: 'Scan error', description: err.message, variant: 'destructive' })
    } finally {
      setScanning(false)
    }
  }

  if (loading || !state) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  return (
    <div className="space-y-4">
      {/* Status card */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-medium">Auto-Trade Engine</CardTitle>
              <CardDescription className="text-xs mt-1">
                Scans every {Math.round(state.scanIntervalSec / 60)} min • Today: {state.signalsToday} signals / {state.tradesToday} trades
              </CardDescription>
            </div>
            <Badge variant={state.enabled ? 'default' : 'secondary'}
              className={state.enabled ? 'bg-emerald-600 hover:bg-emerald-600' : ''}>
              {state.enabled ? 'ACTIVE' : 'PAUSED'}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
            <div>
              <div className="text-muted-foreground">Last scan</div>
              <div className="font-mono">{state.lastScanAt ? new Date(state.lastScanAt).toLocaleTimeString() : 'never'}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Last signal</div>
              <div className="font-mono">{state.lastSignalAt ? new Date(state.lastSignalAt).toLocaleTimeString() : 'never'}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Daily limit</div>
              <div className="font-mono">{state.signalsToday} / {state.maxSignalsPerDay}</div>
            </div>
            <div>
              <div className="text-muted-foreground">Symbols</div>
              <div className="font-mono">{state.symbols.length}</div>
            </div>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button onClick={runScan} disabled={scanning}>
              {scanning ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Zap className="h-4 w-4 mr-2" />}
              Run Scan Now
            </Button>
            <Button variant="outline" onClick={() => window.open('/settings', '_blank')}>
              Configure in Settings
            </Button>
          </div>
          <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded">
            Toggle auto-trade mode in Settings → MT5 (Copilot/Auto-trade switch).
            All trades pass through Phase 2 risk engine (kill switch, DD, correlation, news).
          </div>
        </CardContent>
      </Card>

      {/* Active strategies */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Active Strategies</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            {[
              { id: 'macd_ema_trend', name: 'MACD-EMA Trend Follow' },
              { id: 'bb_rsi_mean_reversion', name: 'BB-RSI Mean Reversion' },
              { id: 'smc_ob_retest', name: 'SMC Order Block Retest' },
              { id: 'orb_hybrid', name: 'Opening Range Breakout' },
            ].map((s) => {
              const active = state.activeStrategies.includes(s.id)
              return (
                <div key={s.id} className="flex items-center justify-between p-2 rounded border">
                  <div className="text-sm">{s.name}</div>
                  <Switch checked={active} onCheckedChange={() => toggleStrategy(s.id)} />
                </div>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Scan results */}
      {scanResult && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Last Scan Result</CardTitle>
            <CardDescription className="text-xs">
              {new Date(scanResult.timestamp).toLocaleString()} — {scanResult.signalsFound} found, {scanResult.signalsExecuted} executed, {scanResult.signalsVetoed} vetoed
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-7 text-xs">Strategy</TableHead>
                    <TableHead className="h-7 text-xs">Symbol</TableHead>
                    <TableHead className="h-7 text-xs">Dir</TableHead>
                    <TableHead className="h-7 text-xs text-right">Entry</TableHead>
                    <TableHead className="h-7 text-xs">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scanResult.details.length === 0 ? (
                    <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6 text-xs">No signals generated</TableCell></TableRow>
                  ) : (
                    scanResult.details.map((d: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell className="text-xs">{d.strategy}</TableCell>
                        <TableCell className="text-xs font-medium">{d.symbol}</TableCell>
                        <TableCell>
                          <Badge variant="secondary" className={cn('text-[10px] py-0', d.direction === 'buy' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
                            {d.direction.toUpperCase()}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs font-mono text-right">{safeFixed(d.entry, 5)}</TableCell>
                        <TableCell className="text-xs">
                          {d.executed ? (
                            <span className="text-emerald-600">✓ #{d.ticket}</span>
                          ) : (
                            <span className="text-red-600">✗ {d.vetoReasons?.[0]}</span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
