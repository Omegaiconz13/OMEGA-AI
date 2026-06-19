'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Loader2, RefreshCw, Shield, ShieldAlert, TrendingUp, TrendingDown, AlertTriangle } from 'lucide-react'
import { cn, fmtPnl, safeFixed } from '@/lib/utils'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell } from 'recharts'

type RiskState = {
  state: string
  timestamp: string
  mt5Connected: boolean
  account: {
    balance: number
    equity: number
    margin: number
    marginFree: number
    marginLevel: number | null
    profit: number
    currency: string
    isDemo: boolean
  } | null
  drawdown: {
    dailyPct: number
    weeklyPct: number
    dailyLimitPct: number
    weeklyLimitPct: number
    riskBudgetUsedPct: number
    currentDrawdownAmount: number
  }
  positions: {
    count: number
    totalVolume: number
    maxConcurrent: number
    exposureBySymbol: Array<{
      symbol: string
      volume: number
      pnl: number
      direction: 'buy' | 'sell'
      pctOfEquity: number
    }>
  }
  correlationMatrix: Array<{ a: string; b: string; corr: number }>
  killSwitch: {
    active: boolean
    remainingMinutes: number
    until: string | null
  }
  config: {
    riskPerTradePct: number
    maxPositionsPerSymbol: number
    spreadFilterMult: number
    newsFilterMinutes: number
    fridayCloseHour: number
    tradeMode: string
    accountType: string
  }
} | null

export function RiskDashboard() {
  const [state, setState] = useState<RiskState>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/risk/state')
      if (res.ok) {
        const d = await res.json()
        setState(d)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  if (loading) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  if (!state || state.state === 'no_config') {
    return (
      <div className="py-12 text-center text-muted-foreground">
        <Shield className="h-8 w-8 mx-auto mb-2 opacity-40" />
        <p className="text-sm">No risk configuration found. Open Settings to configure risk parameters.</p>
      </div>
    )
  }

  const { drawdown, positions, killSwitch, correlationMatrix, account, config, mt5Connected } = state
  const ddColor = drawdown.dailyPct < drawdown.dailyLimitPct * 0.5
    ? 'text-emerald-600'
    : drawdown.dailyPct < drawdown.dailyLimitPct * 0.8
      ? 'text-amber-600'
      : 'text-red-600'

  const budgetColor = drawdown.riskBudgetUsedPct < 50
    ? 'bg-emerald-600'
    : drawdown.riskBudgetUsedPct < 80
      ? 'bg-amber-600'
      : 'bg-red-600'

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Shield className="h-4 w-4" />
              <CardTitle className="text-sm font-medium">Risk Management Dashboard</CardTitle>
            </div>
            <div className="flex items-center gap-2">
              {killSwitch.active && (
                <Badge variant="destructive" className="animate-pulse">
                  KILL SWITCH ACTIVE ({killSwitch.remainingMinutes}min)
                </Badge>
              )}
              <Badge variant={mt5Connected ? 'default' : 'secondary'} className={mt5Connected ? 'bg-emerald-600' : ''}>
                {mt5Connected ? 'MT5 Live' : 'Offline'}
              </Badge>
              <Button size="sm" variant="ghost" onClick={load} className="h-7">
                <RefreshCw className="h-3 w-3" />
              </Button>
            </div>
          </div>
          <CardDescription className="text-xs">
            {account ? `${account.currency} ${fmtPnl(account.equity)} equity • ${config.tradeMode.toUpperCase()} mode` : 'No account data'}
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Drawdown cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground">Daily Drawdown</div>
            <div className={cn('text-xl font-bold tabular-nums', ddColor)}>
              {safeFixed(drawdown.dailyPct, 2)}%
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              Limit: {drawdown.dailyLimitPct}%
            </div>
            <Progress
              value={Math.min(100, (drawdown.dailyPct / drawdown.dailyLimitPct) * 100)}
              className="h-1 mt-2"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground">Weekly Drawdown</div>
            <div className={cn('text-xl font-bold tabular-nums', drawdown.weeklyPct < drawdown.weeklyLimitPct * 0.5 ? 'text-emerald-600' : 'text-red-600')}>
              {safeFixed(drawdown.weeklyPct, 2)}%
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              Limit: {drawdown.weeklyLimitPct}%
            </div>
            <Progress
              value={Math.min(100, (drawdown.weeklyPct / drawdown.weeklyLimitPct) * 100)}
              className="h-1 mt-2"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground">Risk Budget Used</div>
            <div className={cn('text-xl font-bold tabular-nums', budgetColor.includes('red') ? 'text-red-600' : budgetColor.includes('amber') ? 'text-amber-600' : 'text-emerald-600')}>
              {safeFixed(drawdown.riskBudgetUsedPct, 1)}%
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              $ {safeFixed(drawdown.currentDrawdownAmount, 2)} of ${account ? safeFixed(account.balance * drawdown.dailyLimitPct / 100, 0) : '—'}
            </div>
            <Progress
              value={Math.min(100, drawdown.riskBudgetUsedPct)}
              className="h-1 mt-2"
            />
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3">
            <div className="text-xs text-muted-foreground">Open Positions</div>
            <div className="text-xl font-bold tabular-nums">
              {positions.count} / {positions.maxConcurrent}
            </div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              Volume: {safeFixed(positions.totalVolume, 2)} lots
            </div>
            <Progress
              value={positions.maxConcurrent > 0 ? (positions.count / positions.maxConcurrent) * 100 : 0}
              className="h-1 mt-2"
            />
          </CardContent>
        </Card>
      </div>

      {/* Exposure by symbol */}
      {positions.exposureBySymbol.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Exposure by Symbol</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {positions.exposureBySymbol.map((e) => {
                const isLong = e.direction === 'buy'
                return (
                  <div key={e.symbol} className="flex items-center justify-between p-2 rounded border text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold">{e.symbol}</span>
                      <span className={isLong ? 'text-emerald-600' : 'text-red-600'}>
                        {isLong ? <TrendingUp className="h-3 w-3 inline" /> : <TrendingDown className="h-3 w-3 inline" />}
                        {e.direction.toUpperCase()}
                      </span>
                      <span className="text-muted-foreground">{safeFixed(e.volume, 2)} lots</span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className={cn('font-mono', e.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                        {fmtPnl(e.pnl)}
                      </span>
                      <span className="text-muted-foreground">
                        {safeFixed(e.pctOfEquity, 2)}% of equity
                      </span>
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Correlation matrix */}
      {correlationMatrix.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Symbol Correlation</CardTitle>
            <CardDescription className="text-xs">
              Daily close correlation — |corr| &gt; 0.8 indicates concentration risk
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-1.5">
              {correlationMatrix.map((c, i) => {
                const absCorr = Math.abs(c.corr)
                const isHigh = absCorr > 0.8
                const isMedium = absCorr > 0.5
                return (
                  <div key={i} className="flex items-center justify-between text-xs p-2 rounded border">
                    <span className="font-medium">{c.a} ↔ {c.b}</span>
                    <div className="flex items-center gap-2">
                      <Badge
                        variant={isHigh ? 'destructive' : isMedium ? 'secondary' : 'outline'}
                        className="text-[10px] py-0"
                      >
                        {c.corr >= 0 ? '+' : ''}{safeFixed(c.corr, 2)}
                      </Badge>
                      {isHigh && (
                        <AlertTriangle className="h-3 w-3 text-red-500" />
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Kill switch section */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            {killSwitch.active ? (
              <ShieldAlert className="h-4 w-4 text-red-500" />
            ) : (
              <Shield className="h-4 w-4 text-emerald-500" />
            )}
            <CardTitle className="text-sm font-medium">Kill Switch</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-2">
          <div className="flex items-center gap-3">
            <Badge variant={killSwitch.active ? 'destructive' : 'outline'}>
              {killSwitch.active ? 'ACTIVE' : 'INACTIVE'}
            </Badge>
            {killSwitch.active && killSwitch.remainingMinutes > 0 && (
              <span className="text-xs text-muted-foreground">
                Auto-deactivates in ~{killSwitch.remainingMinutes} min
              </span>
            )}
          </div>
          <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded">
            When active, ALL trading is blocked — no new positions, no modifications, no auto-trade signals.
            Activation via AI command ("kill switch on") or Settings.
          </div>
        </CardContent>
      </Card>

      {/* Config summary */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Risk Config</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
            <div className="p-2 rounded bg-muted/30">
              <div className="text-muted-foreground">Risk per trade</div>
              <div className="font-mono font-medium">{config.riskPerTradePct}%</div>
            </div>
            <div className="p-2 rounded bg-muted/30">
              <div className="text-muted-foreground">Max/symbol</div>
              <div className="font-mono font-medium">{config.maxPositionsPerSymbol}</div>
            </div>
            <div className="p-2 rounded bg-muted/30">
              <div className="text-muted-foreground">News window</div>
              <div className="font-mono font-medium">{config.newsFilterMinutes}min</div>
            </div>
            <div className="p-2 rounded bg-muted/30">
              <div className="text-muted-foreground">Spread filter</div>
              <div className="font-mono font-medium">{config.spreadFilterMult}×</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Risk alerts */}
      {(drawdown.riskBudgetUsedPct >= 80 || positions.count >= positions.maxConcurrent) && (
        <Card className="border-amber-500 bg-amber-50/30 dark:bg-amber-950/20">
          <CardContent className="p-3 flex items-start gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <div className="text-xs">
              <span className="font-semibold">Risk Warning:</span>{' '}
              {drawdown.riskBudgetUsedPct >= 80 && `You've used ${safeFixed(drawdown.riskBudgetUsedPct, 0)}% of your daily risk budget. `}
              {positions.count >= positions.maxConcurrent && `You're at max position count (${positions.count}/${positions.maxConcurrent}). `}
              Consider tightening risk or closing positions.
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
