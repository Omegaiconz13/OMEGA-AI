'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RefreshCw, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

type MatrixRow = {
  timeframe: string
  bias: 'bullish' | 'bearish' | 'neutral' | 'unknown'
  lastClose?: number
  latestBOSChoCH?: { kind: string; direction: string; level: number | null } | null
  activeOBs?: any[]
  activeFVGs?: any[]
  retracement?: { direction: string; current_pct: number; deepest_pct: number } | null
  mock?: boolean
  error?: boolean
}

type MTFResult = {
  symbol: string
  matrix: MatrixRow[]
  summary: {
    bullishCount: number
    bearishCount: number
    neutralCount: number
    confluenceScore: number
    overallBias: 'bullish' | 'bearish' | 'neutral'
    recommendation: string
  }
}

export function MTFPanel({ symbol }: { symbol: string }) {
  const [data, setData] = useState<MTFResult | null>(null)
  const [loading, setLoading] = useState(false)

  async function load() {
    if (!symbol) return
    setLoading(true)
    try {
      const res = await fetch(`/api/smc/mtf?symbol=${symbol}`)
      const d = await res.json()
      setData(d)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 120_000) // refresh every 2 min
    return () => clearInterval(t)
  }, [symbol])

  const fmtPrice = (n?: number) => {
    if (n === null || n === undefined) return '—'
    const digits = symbol.includes('JPY') ? 3 : symbol.startsWith('BTC') || symbol.startsWith('ETH') || symbol.startsWith('XAU') ? 2 : 5
    return n.toFixed(digits)
  }

  const biasColor = (b: string) => {
    if (b === 'bullish') return 'bg-emerald-500 text-white'
    if (b === 'bearish') return 'bg-red-500 text-white'
    if (b === 'neutral') return 'bg-amber-500 text-white'
    return 'bg-muted text-muted-foreground'
  }

  const biasIcon = (b: string) => {
    if (b === 'bullish') return <TrendingUp className="h-3 w-3" />
    if (b === 'bearish') return <TrendingDown className="h-3 w-3" />
    if (b === 'neutral') return <Minus className="h-3 w-3" />
    return null
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium">Multi-Timeframe Confluence</CardTitle>
            <CardDescription className="text-xs mt-1">{symbol} • W1 → D1 → H4 → H1 → M15</CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={load} disabled={loading} className="h-8">
            <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {data && (
          <>
            {/* Confluence score */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="text-xs text-muted-foreground">Confluence Score</div>
                <div className="text-2xl font-bold tabular-nums">{data.summary.confluenceScore}</div>
                <div className="text-xs text-muted-foreground">/100</div>
              </div>
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="text-xs text-muted-foreground">Overall Bias</div>
                <div className="flex items-center gap-2 mt-1">
                  <Badge className={cn('text-xs', biasColor(data.summary.overallBias))}>
                    {biasIcon(data.summary.overallBias)}
                    <span className="ml-1 capitalize">{data.summary.overallBias}</span>
                  </Badge>
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {data.summary.bullishCount}B / {data.summary.bearishCount}S / {data.summary.neutralCount}N
                </div>
              </div>
            </div>

            {/* Recommendation */}
            <div className={cn(
              'p-2 rounded text-xs',
              data.summary.confluenceScore >= 80 ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400'
              : data.summary.confluenceScore >= 60 ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400'
              : 'bg-muted text-muted-foreground'
            )}>
              {data.summary.recommendation}
            </div>

            {/* Timeframe matrix */}
            <div className="space-y-1">
              {data.matrix.map((row) => (
                <div key={row.timeframe} className="grid grid-cols-[60px_1fr_auto] items-center gap-2 p-2 rounded border bg-card text-xs">
                  <div className="font-semibold">{row.timeframe}</div>
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge className={cn('text-[10px] py-0', biasColor(row.bias))}>
                        {biasIcon(row.bias)}
                        <span className="ml-1 capitalize">{row.bias}</span>
                      </Badge>
                      <span className="font-mono text-muted-foreground">{fmtPrice(row.lastClose)}</span>
                    </div>
                    {row.latestBOSChoCH && (
                      <div className="text-[10px] text-muted-foreground mt-0.5">
                        {row.latestBOSChoCH.kind} → {row.latestBOSChoCH.direction}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    {row.retracement && (
                      <div className="text-[10px] text-muted-foreground">
                        retr: {row.retracement.current_pct.toFixed(0)}%
                      </div>
                    )}
                    {(row.activeOBs?.length || 0) > 0 && (
                      <div className="text-[10px] text-muted-foreground">
                        OBs: {row.activeOBs?.length}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
        {!data && loading && (
          <div className="text-center text-muted-foreground text-xs py-6">Loading analysis…</div>
        )}
      </CardContent>
    </Card>
  )
}
