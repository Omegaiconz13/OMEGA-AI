'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Loader2, RefreshCw, TrendingUp, TrendingDown, Award, AlertCircle, Brain, Lightbulb } from 'lucide-react'
import { cn, fmtPnl, safeFixed } from '@/lib/utils'

type TradeJournalData = {
  period: string
  totalTrades: number
  wins: number
  losses: number
  winRate: number
  netProfit: number
  profitFactor: number
  bestTrade: { symbol: string; pnl: number; ticket: number } | null
  worstTrade: { symbol: string; pnl: number; ticket: number } | null
  consecutiveWins: number
  consecutiveLosses: number
  bySymbol: Array<{ symbol: string; trades: number; wins: number; pnl: number; winRate: number }>
  byDirection: {
    buys: { count: number; wins: number; pnl: number }
    sells: { count: number; wins: number; pnl: number }
  }
  journalEntries: Array<{
    id: string
    title: string
    content: string
    type: string
    tags: string[]
    createdAt: string
  }>
  insights: string[]
  avgTradePnl: number
} | null

const PERIODS = [
  { value: 'daily', label: 'Last 24h' },
  { value: 'weekly', label: 'Last 7 days' },
  { value: 'monthly', label: 'Last 30 days' },
  { value: 'all', label: 'All time' },
]

export function TradeJournal() {
  const [period, setPeriod] = useState('all')
  const [data, setData] = useState<TradeJournalData>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch(`/api/trade-journal?period=${period}&limit=100`)
      if (res.ok) {
        const d = await res.json()
        setData(d)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [period])

  if (loading) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4" />
              <CardTitle className="text-sm font-medium">AI-Powered Trade Journal</CardTitle>
            </div>
            <div className="flex items-center gap-2">
              <Select value={period} onValueChange={setPeriod}>
                <SelectTrigger className="h-8 w-36 text-xs"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {PERIODS.map((p) => <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>)}
                </SelectContent>
              </Select>
              <Button size="sm" variant="ghost" onClick={load} className="h-7">
                <RefreshCw className="h-3 w-3" />
              </Button>
            </div>
          </div>
          <CardDescription className="text-xs">
            Auto-analyzed trade performance • {data?.totalTrades || 0} trades
          </CardDescription>
        </CardHeader>
      </Card>

      {!data || data.totalTrades === 0 ? (
        <div className="py-12 text-center text-muted-foreground">
          <Brain className="h-8 w-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">No closed trades found. Start trading to generate journal insights.</p>
        </div>
      ) : (
        <Tabs defaultValue="overview">
          <TabsList className="grid w-full grid-cols-3">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="insights">AI Insights</TabsTrigger>
            <TabsTrigger value="journal">Journal</TabsTrigger>
          </TabsList>

          {/* Overview tab */}
          <TabsContent value="overview" className="mt-4 space-y-4">
            {/* Metrics grid */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <MetricCard label="Win Rate" value={safeFixed(data.winRate, 1) + '%'} sub={`${data.wins}W / ${data.losses}L`} good={data.winRate >= 50} />
              <MetricCard label="Net P&L" value={fmtPnl(data.netProfit)} good={data.netProfit >= 0} />
              <MetricCard label="Profit Factor" value={data.profitFactor === Infinity ? '∞' : safeFixed(data.profitFactor, 2)} good={data.profitFactor >= 1.5} />
              <MetricCard label="Avg Trade" value={fmtPnl(data.avgTradePnl)} good={data.avgTradePnl >= 0} />
            </div>

            {/* Best/worst + streaks */}
            <div className="grid md:grid-cols-3 gap-4">
              {data.bestTrade && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <Award className="h-3 w-3 text-emerald-600" /> Best Trade
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-emerald-600">{fmtPnl(data.bestTrade.pnl)}</div>
                    <div className="text-xs text-muted-foreground mt-1">{data.bestTrade.symbol} • #{data.bestTrade.ticket}</div>
                  </CardContent>
                </Card>
              )}
              {data.worstTrade && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium flex items-center gap-2">
                      <AlertCircle className="h-3 w-3 text-red-600" /> Worst Trade
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="text-2xl font-bold text-red-600">{fmtPnl(data.worstTrade.pnl)}</div>
                    <div className="text-xs text-muted-foreground mt-1">{data.worstTrade.symbol} • #{data.worstTrade.ticket}</div>
                  </CardContent>
                </Card>
              )}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Longest Streaks</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-1">
                    <div className="flex justify-between text-sm">
                      <span className="text-emerald-600">Wins</span>
                      <span className="font-bold">{data.consecutiveWins}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-red-600">Losses</span>
                      <span className="font-bold">{data.consecutiveLosses}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* By symbol */}
            {data.bySymbol.length > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">Performance by Symbol</CardTitle>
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
                        {data.bySymbol.map((s) => (
                          <TableRow key={s.symbol}>
                            <TableCell className="text-xs font-medium">{s.symbol}</TableCell>
                            <TableCell className="text-xs text-right font-mono">{s.trades}</TableCell>
                            <TableCell className="text-xs text-right font-mono">{safeFixed(s.winRate, 0)}%</TableCell>
                            <TableCell className={cn('text-xs text-right font-mono', s.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                              {fmtPnl(s.pnl)}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </ScrollArea>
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
                    <div className="text-xl font-bold">{data.byDirection.buys.count}</div>
                    <div className="text-xs text-muted-foreground">
                      Win: {safeFixed(data.byDirection.buys.count > 0 ? (data.byDirection.buys.wins / data.byDirection.buys.count) * 100 : 0, 0)}%
                    </div>
                    <div className={cn('text-xs font-mono', data.byDirection.buys.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                      {fmtPnl(data.byDirection.buys.pnl)}
                    </div>
                  </div>
                  <div className="p-3 rounded bg-red-50 dark:bg-red-950/30">
                    <div className="text-xs text-muted-foreground">Sells</div>
                    <div className="text-xl font-bold">{data.byDirection.sells.count}</div>
                    <div className="text-xs text-muted-foreground">
                      Win: {safeFixed(data.byDirection.sells.count > 0 ? (data.byDirection.sells.wins / data.byDirection.sells.count) * 100 : 0, 0)}%
                    </div>
                    <div className={cn('text-xs font-mono', data.byDirection.sells.pnl >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                      {fmtPnl(data.byDirection.sells.pnl)}
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* AI Insights tab */}
          <TabsContent value="insights" className="mt-4 space-y-3">
            {data.insights.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <Lightbulb className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">Not enough data for insights. Keep trading!</p>
              </div>
            ) : (
              data.insights.map((insight, i) => (
                <Card key={i}>
                  <CardContent className="p-3 flex items-start gap-3">
                    <Lightbulb className="h-4 w-4 text-amber-500 mt-0.5 shrink-0" />
                    <div className="text-sm">{insight}</div>
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>

          {/* Journal entries tab */}
          <TabsContent value="journal" className="mt-4 space-y-3">
            {data.journalEntries.length === 0 ? (
              <div className="py-12 text-center text-muted-foreground">
                <Brain className="h-8 w-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No journal entries for this period.</p>
              </div>
            ) : (
              data.journalEntries.map((entry) => (
                <Card key={entry.id}>
                  <CardHeader className="pb-1">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-xs font-medium">{entry.title}</CardTitle>
                        <Badge variant="secondary" className="text-[10px] py-0">{entry.type.replace('_', ' ')}</Badge>
                      </div>
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(entry.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="text-xs text-muted-foreground whitespace-pre-wrap">{entry.content}</div>
                    {entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {entry.tags.map((tag, i) => (
                          <Badge key={i} variant="outline" className="text-[10px] py-0">{tag}</Badge>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}

function MetricCard({ label, value, sub, good }: { label: string; value: string; sub?: string; good?: boolean }) {
  return (
    <Card>
      <CardContent className="p-3">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className={cn('text-lg font-bold tabular-nums', good === true && 'text-emerald-600', good === false && 'text-red-600')}>
          {value}
        </div>
        {sub && <div className="text-[10px] text-muted-foreground mt-0.5">{sub}</div>}
      </CardContent>
    </Card>
  )
}
