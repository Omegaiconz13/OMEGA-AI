'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { RefreshCw, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { cn } from '@/lib/utils'

type MTFResult = {
  symbol: string
  summary: {
    bullishCount: number
    bearishCount: number
    neutralCount: number
    confluenceScore: number
    overallBias: 'bullish' | 'bearish' | 'neutral'
    recommendation: string
  }
}

export function WatchlistMTF({ symbols }: { symbols: string[] }) {
  const [rows, setRows] = useState<Array<MTFResult | null>>([])
  const [loading, setLoading] = useState(false)

  async function load() {
    if (symbols.length === 0) return
    setLoading(true)
    try {
      const results = await Promise.all(
        symbols.map(async (s) => {
          try {
            const r = await fetch(`/api/smc/mtf?symbol=${s}`)
            return await r.json()
          } catch {
            return null
          }
        })
      )
      setRows(results)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    const t = setInterval(load, 120_000)
    return () => clearInterval(t)
  }, [symbols.join(',')])

  const biasBadge = (b: string) => {
    if (b === 'bullish') return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-[10px] py-0"><TrendingUp className="h-2.5 w-2.5 mr-1" />{b}</Badge>
    if (b === 'bearish') return <Badge className="bg-red-600 hover:bg-red-600 text-white text-[10px] py-0"><TrendingDown className="h-2.5 w-2.5 mr-1" />{b}</Badge>
    return <Badge variant="secondary" className="text-[10px] py-0"><Minus className="h-2.5 w-2.5 mr-1" />{b}</Badge>
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium">MTF Confluence Snapshot</CardTitle>
            <CardDescription className="text-xs mt-1">Multi-timeframe bias per watchlist symbol</CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={load} disabled={loading} className="h-8">
            <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
          </Button>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="max-h-72 overflow-y-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-8 text-xs">Symbol</TableHead>
                <TableHead className="h-8 text-xs">Bias</TableHead>
                <TableHead className="h-8 text-xs text-right">Score</TableHead>
                <TableHead className="h-8 text-xs text-right hidden sm:table-cell">B/S/N</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={symbols[i]}>
                  <TableCell className="font-medium text-sm">{symbols[i]}</TableCell>
                  <TableCell>{r ? biasBadge(r.summary.overallBias) : '—'}</TableCell>
                  <TableCell className="text-right font-mono text-sm">
                    {r ? (
                      <span className={cn(
                        r.summary.confluenceScore >= 80 ? 'text-emerald-600 font-semibold'
                        : r.summary.confluenceScore >= 60 ? 'text-amber-600'
                        : 'text-muted-foreground'
                      )}>
                        {r.summary.confluenceScore}
                      </span>
                    ) : '—'}
                  </TableCell>
                  <TableCell className="text-right font-mono text-xs text-muted-foreground hidden sm:table-cell">
                    {r ? `${r.summary.bullishCount}/${r.summary.bearishCount}/${r.summary.neutralCount}` : '—'}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
