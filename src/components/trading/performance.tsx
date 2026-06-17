'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { Loader2, RefreshCw, TrendingUp, TrendingDown, Award, AlertCircle } from 'lucide-react'
import {
  LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, Area, AreaChart, ReferenceLine,
} from 'recharts'
import { cn } from '@/lib/utils'

type PerformanceMetrics = {
  period: string
  snapshotDate: string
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
  maxDrawdownPct: number
  sharpeRatio: number
  calmarRatio: number
  avgRMultiple: number
  avgHoldHours: number
  equityCurve: Array<{ time: string; equity: number; drawdown: number }>
  tradeDistribution: {
    bySymbol: Array<{ symbol: string; trades: number; pnl: number; winRate: number }>
    byStrategy: Array<{ strategy: string; trades: number; pnl: number; winRate: number }>
    byDirection: { buys: number; sells: number; buysPnl: number; sellsPnl: number }
    byExitReason: Array<{ reason: string; count: number; pnl: number }>
  }
  bestTrade: { symbol: string; pnl: number; ticket: number } | null
  worstTrade: { symbol: string; pnl: number; ticket: number } | null
  longestStreak: { type: 'win' | 'loss'; count: number }
} | null

const PERIODS = [
  { value: 'daily', label: 'Last 24h' },
  { value: 'weekly', label: 'Last 7 days' },
  { value: 'monthly', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
]

export function Performance() {
  const [period, setPeriod] = useState('all')
  const [metrics, setMetrics] = useState<PerformanceMetrics>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch(`/api/performance?period=${period}`)
      const d = await res.json()
      setMetrics(d)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [period])

  if (loading) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  if (!metrics) {
    return <div className="py-12 text-center text-muted-foreground">No performance data</div>
  }

  // Equity curve data — format for recharts
  const equityData = metrics.equityCurve.map((p) => ({
    time: new Date(p.time).toLocaleDateString(),
    equity: Math.round(p.equity * 100) / 100,
    drawdown: Math.round(p.drawdown * 100) / 100,
  }))

  const fmtMoney = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`
  const isProfit = (n: number) => n >= 0

  return (
    <div className="space-y-4">
      {/* Period selector */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium">Performance Dashboard</CardTitle>
            <div className="flex gap-2">
              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PERIODS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="ghost" onClick={load} className="h-8">
                <RefreshCw className="h-3 w-3" />
              </Button>
            </div>
          </div>
          <CardDescription className="text-xs">
            {metrics.totalTrades} trades • snapshot {metrics.snapshotDate}
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Metrics grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <MetricCard label="Net P&L" value={fmtMoney(metrics.netProfit)} sub={`${metrics.netProfitPct.toFixed(2)}%`} good={isProfit(metrics.netProfit)} />
        <MetricCard label="Win Rate" value={`${metrics.winRate.toFixed(1)}%`} sub={`${metrics.wins}W / ${metrics.losses}L`} good={metrics.winRate >= 50} />
        <MetricCard label="Profit Factor" value={isFinite(metrics.profitFactor) ? metrics.profitFactor.toFixed(2) : '∞'} good={metrics.profitFactor >= 1.5} />
        <MetricCard label="Expectancy" value={fmtMoney(metrics.expectancy)} good={isProfit(metrics.expectancy)} />
        <MetricCard label="Max DD" value={`${metrics.maxDrawdownPct.toFixed(2)}%`} good={metrics.maxDrawdownPct < 15} />
        <MetricCard label="Sharpe" value={metrics.sharpeRatio.toFixed(2)} good={metrics.sharpeRatio >= 1} />
        <MetricCard label="Calmar" value={metrics.calmarRatio.toFixed(2)} good={metrics.calmarRatio >= 1} />
        <MetricCard label="Avg R" value={`${metrics.avgRMultiple.toFixed(2)}R`} good={isProfit(metrics.avgRMultiple)} />
      </div>

      {/* Equity curve */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Equity Curve</CardTitle>
        </CardHeader>
        <CardContent>
          {equityData.length > 1 ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={equityData}>
                <defs>
                  <linearGradient id="equityGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#10b981" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
                <Tooltip
                  contentStyle={{ fontSize: 12, padding: '4px 8px' }}
                  formatter={(v: any) => [`$${v}`, 'Equity']}
                />
                <Area
                  type="monotone"
                  dataKey="equity"
                  stroke="#10b981"
                  strokeWidth={2}
                  fill="url(#equityGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-center text-muted-foreground py-8 text-sm">
              Need at least 2 closed trades to chart equity curve
            </div>
          )}
        </CardContent>
      </Card>

      {/* Drawdown chart */}
      {equityData.length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Drawdown</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={140}>
              <AreaChart data={equityData}>
                <defs>
                  <linearGradient id="ddGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ef4444" stopOpacity={0} />
                    <stop offset="100%" stopColor="#ef4444" stopOpacity={0.4} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                <YAxis tick={{ fontSize: 10 }} />
                <Tooltip
                  contentStyle={{ fontSize: 12, padding: '4px 8px' }}
                  formatter={(v: any) => [`$${v}`, 'Drawdown']}
                />
                <Area
                  type="monotone"
                  dataKey="drawdown"
                  stroke="#ef4444"
                  strokeWidth={1.5}
                  fill="url(#ddGradient)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Best/worst + streak */}
      <div className="grid md:grid-cols-3 gap-4">
        {metrics.bestTrade && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Award className="h-3 w-3 text-emerald-600" /> Best Trade
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-emerald-600">+{metrics.bestTrade.pnl.toFixed(2)}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {metrics.bestTrade.symbol} • #{metrics.bestTrade.ticket}
              </div>
            </CardContent>
          </Card>
        )}
        {metrics.worstTrade && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <AlertCircle className="h-3 w-3 text-red-600" /> Worst Trade
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold text-red-600">{metrics.worstTrade.pnl.toFixed(2)}</div>
              <div className="text-xs text-muted-foreground mt-1">
                {metrics.worstTrade.symbol} • #{metrics.worstTrade.ticket}
              </div>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Longest Streak</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {metrics.longestStreak.count}{' '}
              <span className={cn('text-sm', metrics.longestStreak.type === 'win' ? 'text-emerald-600' : 'text-red-600')}>
                {metrics.longestStreak.type === 'win' ? 'wins' : 'losses'}
              </span>
            </div>
            <div className="text-xs text-muted-foreground mt-1">
              Avg hold: {metrics.avgHoldHours.toFixed(1)}h
            </div>
          </CardContent>
        </Card>
      </div>

      {/* By symbol */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">By Symbol</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="max-h-64 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-7 text-xs">Symbol</TableHead>
                  <TableHead className="h-7 text-xs text-right">Trades</TableHead>
                  <TableHead className="h-7 text-xs text-right">Win%</TableHead>
                  <TableHead className="h-7 text-xs text-right">P&L</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.tradeDistribution.bySymbol.length === 0 ? (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-4 text-xs">No closed trades yet</TableCell></TableRow>
                ) : (
                  metrics.tradeDistribution.bySymbol.map((s) => (
                    <TableRow key={s.symbol}>
                      <TableCell className="text-xs font-medium">{s.symbol}</TableCell>
                      <TableCell className="text-xs text-right font-mono">{s.trades}</TableCell>
                      <TableCell className="text-xs text-right font-mono">{s.winRate.toFixed(0)}%</TableCell>
                      <TableCell className={cn('text-xs text-right font-mono', s.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                        {s.pnl >= 0 ? '+' : ''}{s.pnl.toFixed(2)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* By strategy */}
      {metrics.tradeDistribution.byStrategy.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">By Strategy</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-7 text-xs">Strategy</TableHead>
                  <TableHead className="h-7 text-xs text-right">Trades</TableHead>
                  <TableHead className="h-7 text-xs text-right">Win%</TableHead>
                  <TableHead className="h-7 text-xs text-right">P&L</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {metrics.tradeDistribution.byStrategy.map((s) => (
                  <TableRow key={s.strategy}>
                    <TableCell className="text-xs font-medium">{s.strategy}</TableCell>
                    <TableCell className="text-xs text-right font-mono">{s.trades}</TableCell>
                    <TableCell className="text-xs text-right font-mono">{s.winRate.toFixed(0)}%</TableCell>
                    <TableCell className={cn('text-xs text-right font-mono', s.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                      {s.pnl >= 0 ? '+' : ''}{s.pnl.toFixed(2)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Direction split */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Direction Split</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3">
            <div className="p-3 rounded bg-emerald-50 dark:bg-emerald-950/30">
              <div className="text-xs text-muted-foreground">Buys</div>
              <div className="text-xl font-bold">{metrics.tradeDistribution.byDirection.buys}</div>
              <div className={cn('text-xs font-mono', metrics.tradeDistribution.byDirection.buysPnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                {metrics.tradeDistribution.byDirection.buysPnl >= 0 ? '+' : ''}{metrics.tradeDistribution.byDirection.buysPnl.toFixed(2)}
              </div>
            </div>
            <div className="p-3 rounded bg-red-50 dark:bg-red-950/30">
              <div className="text-xs text-muted-foreground">Sells</div>
              <div className="text-xl font-bold">{metrics.tradeDistribution.byDirection.sells}</div>
              <div className={cn('text-xs font-mono', metrics.tradeDistribution.byDirection.sellsPnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                {metrics.tradeDistribution.byDirection.sellsPnl >= 0 ? '+' : ''}{metrics.tradeDistribution.byDirection.sellsPnl.toFixed(2)}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function MetricCard({
  label, value, sub, good,
}: {
  label: string
  value: string
  sub?: string
  good?: boolean
}) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={cn(
          'text-xl font-bold tabular-nums mt-0.5',
          good === true && 'text-emerald-600',
          good === false && 'text-red-600'
        )}>
          {value}
        </div>
        {sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  )
}
