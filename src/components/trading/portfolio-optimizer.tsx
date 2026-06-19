'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, RefreshCw, PieChart, BarChart3, TrendingDown, TrendingUp } from 'lucide-react'
import { cn, safeFixed } from '@/lib/utils'
import { ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, Cell } from 'recharts'

type OptimizerResult = {
  strategies: Array<{
    id: string
    name: string
    timeframe: string
    riskPerTrade: number
    avgCorrelation: number
    weight: number
    suggestedAllocation: string
  }>
  strategyCorrelation: Array<{
    a: string
    b: string
    aName: string
    bName: string
    corr: number
    regimeOverlap: number
    sessionOverlap: number
  }>
  symbolCorrelation: Array<{ a: string; b: string; corr: number }>
  portfolioMetrics: {
    totalStrategies: number
    avgDiversification: number
    recommendedMode: string
  }
} | null

const ALLOCATION_COLORS: Record<string, string> = {
  'Aggressive': '#10b981',
  'Moderate': '#f59e0b',
  'Conservative': '#ef4444',
}

export function PortfolioOptimizer() {
  const [result, setResult] = useState<OptimizerResult>(null)
  const [loading, setLoading] = useState(true)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/portfolio-optimizer')
      if (res.ok) {
        const d = await res.json()
        setResult(d)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  if (loading) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  if (!result) {
    return <div className="py-12 text-center text-muted-foreground"><BarChart3 className="h-8 w-8 mx-auto mb-2 opacity-40" />No portfolio data</div>
  }

  const { strategies, strategyCorrelation, portfolioMetrics } = result

  const barData = strategies.map((s) => ({
    name: s.name.split(' ')[0] + (s.name.includes('MACD') ? ' MACD' : s.name.includes('BB') ? ' BBR' : s.name.includes('SMC') ? ' SMC' : ' ORB'),
    weight: s.weight,
    fill: ALLOCATION_COLORS[s.suggestedAllocation] || '#6366f1',
  }))

  return (
    <div className="space-y-4">
      {/* Header */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <PieChart className="h-4 w-4" />
              <CardTitle className="text-sm font-medium">Strategy Portfolio Optimizer</CardTitle>
            </div>
            <Button size="sm" variant="ghost" onClick={load} className="h-7">
              <RefreshCw className="h-3 w-3" />
            </Button>
          </div>
          <CardDescription className="text-xs">
            Optimal allocation based on strategy correlation • {portfolioMetrics.totalStrategies} strategies analyzed
          </CardDescription>
        </CardHeader>
      </Card>

      {/* Portfolio mode */}
      <Card>
        <CardContent className="p-4 flex items-center justify-between">
          <div>
            <div className="text-xs text-muted-foreground">Recommended Portfolio Mode</div>
            <div className="text-lg font-bold">{portfolioMetrics.recommendedMode}</div>
            <div className="text-[10px] text-muted-foreground mt-0.5">
              Diversification score: {safeFixed(portfolioMetrics.avgDiversification * 100, 0)}%
            </div>
          </div>
          <Badge className={
            portfolioMetrics.recommendedMode.includes('Aggressive') ? 'bg-emerald-600' :
            portfolioMetrics.recommendedMode.includes('Balanced') ? 'bg-amber-600' : 'bg-blue-600'
          }>
            {portfolioMetrics.recommendedMode.toUpperCase()}
          </Badge>
        </CardContent>
      </Card>

      {/* Strategy allocation chart */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Optimal Allocation</CardTitle>
          <CardDescription className="text-xs">
            Lower correlation = higher allocation (diversification benefit)
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData} layout="vertical">
                <XAxis type="number" tick={{ fontSize: 10 }} domain={[0, 'auto']} />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={100} />
                <Tooltip
                  contentStyle={{ fontSize: 12, padding: '4px 8px' }}
                  formatter={(v: any) => [`${safeFixed(v, 1)}%`, 'Allocation']}
                />
                <Bar dataKey="weight" radius={[0, 4, 4, 0]}>
                  {barData.map((entry, idx) => (
                    <Cell key={idx} fill={entry.fill} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Strategy allocation table */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Strategy Allocations</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 text-xs">Strategy</TableHead>
                <TableHead className="h-7 text-xs">TF</TableHead>
                <TableHead className="h-7 text-xs text-right">Risk/Trade</TableHead>
                <TableHead className="h-7 text-xs text-right">Avg Corr</TableHead>
                <TableHead className="h-7 text-xs text-right">Weight</TableHead>
                <TableHead className="h-7 text-xs">Style</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {strategies.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="text-xs font-medium">{s.name}</TableCell>
                  <TableCell className="text-xs font-mono">{s.timeframe}</TableCell>
                  <TableCell className="text-xs text-right font-mono">{s.riskPerTrade}%</TableCell>
                  <TableCell className="text-xs text-right font-mono">{safeFixed(s.avgCorrelation, 2)}</TableCell>
                  <TableCell className="text-xs text-right font-mono font-semibold">{safeFixed(s.weight, 1)}%</TableCell>
                  <TableCell>
                    <Badge
                      variant="outline"
                      className={cn(
                        'text-[10px] py-0',
                        s.suggestedAllocation === 'Aggressive' && 'text-emerald-600 border-emerald-600',
                        s.suggestedAllocation === 'Moderate' && 'text-amber-600 border-amber-600',
                        s.suggestedAllocation === 'Conservative' && 'text-red-600 border-red-600'
                      )}
                    >
                      {s.suggestedAllocation}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Strategy correlation matrix */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Strategy Correlation Matrix</CardTitle>
          <CardDescription className="text-xs">
            Lower correlation (closer to 0) = better diversification
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="max-h-64 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="h-7 text-xs">Strategy A</TableHead>
                  <TableHead className="h-7 text-xs">Strategy B</TableHead>
                  <TableHead className="h-7 text-xs text-right">Corr</TableHead>
                  <TableHead className="h-7 text-xs text-right">Regime</TableHead>
                  <TableHead className="h-7 text-xs text-right">Session</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {strategyCorrelation.map((c, i) => (
                  <TableRow key={i}>
                    <TableCell className="text-xs">{c.aName}</TableCell>
                    <TableCell className="text-xs">{c.bName}</TableCell>
                    <TableCell className="text-xs text-right">
                      <Badge
                        variant={c.corr < 0.3 ? 'default' : c.corr < 0.6 ? 'secondary' : 'destructive'}
                        className={`text-[10px] py-0 ${c.corr < 0.3 ? 'bg-emerald-600' : ''}`}
                      >
                        {safeFixed(c.corr, 2)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-right font-mono">{safeFixed(c.regimeOverlap * 100, 0)}%</TableCell>
                    <TableCell className="text-xs text-right font-mono">{safeFixed(c.sessionOverlap * 100, 0)}%</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Legend */}
      <Card>
        <CardContent className="p-3 flex items-center gap-4 text-[10px] text-muted-foreground">
          <div className="flex items-center gap-1"><div className="h-2 w-2 rounded bg-emerald-600" /> Aggressive (corr &lt; 0.3)</div>
          <div className="flex items-center gap-1"><div className="h-2 w-2 rounded bg-amber-600" /> Moderate (corr 0.3–0.6)</div>
          <div className="flex items-center gap-1"><div className="h-2 w-2 rounded bg-red-600" /> Conservative (corr &gt; 0.6)</div>
        </CardContent>
      </Card>
    </div>
  )
}
