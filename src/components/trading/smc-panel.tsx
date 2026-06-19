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
import { RefreshCw, TrendingUp, TrendingDown, Layers, Droplet, Target, Activity } from 'lucide-react'
import { cn, safeFixed } from '@/lib/utils'

type SMCEvent = {
  time: string
  direction?: 'bullish' | 'bearish' | 'none'
  level?: number | null
  top?: number
  bottom?: number
  volume?: number
  percentage?: number
  mitigated?: boolean
  swept?: boolean
  kind?: string
  type?: string
}

type SMCResult = {
  symbol: string
  timeframe: string
  lastTime: string
  lastClose: number
  swings: SMCEvent[]
  bos_choch: SMCEvent[]
  fvg: SMCEvent[]
  order_blocks: SMCEvent[]
  liquidity: SMCEvent[]
  retracement: { direction: string; current_pct: number; deepest_pct: number } | null
  mock: boolean
  error?: string
}

export function SMCPanel({ symbol, timeframe = 'H4' }: { symbol: string; timeframe?: string }) {
  const [tf, setTf] = useState(timeframe)
  const [data, setData] = useState<SMCResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function load() {
    if (!symbol) return
    setLoading(true)
    setError(null)
    try {
      const res = await fetch(`/api/smc/analyze?symbol=${symbol}&timeframe=${tf}`)
      const d = await res.json()
      if (d.error) setError(d.error)
      setData(d)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // Refresh every 60s
    const t = setInterval(load, 60_000)
    return () => clearInterval(t)
  }, [symbol, tf])

  // using safeFixed for price formatting

  const fmtTime = (iso: string) => {
    try {
      const d = new Date(iso)
      return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    } catch { return iso }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Layers className="h-4 w-4" /> Smart Money Concepts
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              {symbol} • {tf}{data?.mock ? ' • mock data' : ''}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Select value={tf} onValueChange={setTf}>
              <SelectTrigger className="h-8 w-24 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['M15', 'M30', 'H1', 'H4', 'D1', 'W1'].map((t) => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Button size="sm" variant="ghost" onClick={load} disabled={loading} className="h-8">
              <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {error && (
          <div className="text-xs text-red-600 bg-red-50 dark:bg-red-950/30 p-2 rounded">{error}</div>
        )}

        {/* Bias summary */}
        {data?.retracement && (
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2 rounded bg-muted/50">
              <div className="text-muted-foreground">Last close</div>
              <div className="font-mono font-semibold">{safeFixed(data.lastClose, symbol.includes('JPY') ? 3 : 5)}</div>
            </div>
            <div className="p-2 rounded bg-muted/50">
              <div className="text-muted-foreground">Retracement</div>
              <div className={cn('font-mono font-semibold', data.retracement.direction === 'bullish' ? 'text-emerald-600' : 'text-red-600')}>
                {safeFixed(data.retracement.current_pct, 1)}% {data.retracement.direction}
              </div>
            </div>
            <div className="p-2 rounded bg-muted/50">
              <div className="text-muted-foreground">Deepest</div>
              <div className="font-mono">{safeFixed(data.retracement.deepest_pct, 1)}%</div>
            </div>
          </div>
        )}

        {/* BOS / CHoCH */}
        <Section
          title="BOS / CHoCH"
          icon={<Activity className="h-3 w-3" />}
          count={data?.bos_choch?.length || 0}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 text-xs">Time</TableHead>
                <TableHead className="h-7 text-xs">Type</TableHead>
                <TableHead className="h-7 text-xs">Dir</TableHead>
                <TableHead className="h-7 text-xs text-right">Level</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.bos_choch || []).slice(-3).reverse().map((e, i) => (
                <TableRow key={i}>
                  <TableCell className="text-xs py-1">{fmtTime(e.time)}</TableCell>
                  <TableCell className="text-xs py-1 font-medium">{e.kind}</TableCell>
                  <TableCell className="py-1">
                    <Badge variant="secondary" className={cn('text-[10px] py-0', e.direction === 'bullish' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400')}>
                      {e.direction}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.level, symbol.includes('JPY') ? 3 : 5)}</TableCell>
                </TableRow>
              ))}
              {(!data?.bos_choch || data.bos_choch.length === 0) && (
                <TableRow><TableCell colSpan={4} className="text-xs text-muted-foreground text-center py-2">No BOS/CHoCH detected</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Section>

        {/* Order Blocks */}
        <Section
          title="Active Order Blocks"
          icon={<Target className="h-3 w-3" />}
          count={(data?.order_blocks || []).filter((o) => !o.mitigated).length}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 text-xs">Time</TableHead>
                <TableHead className="h-7 text-xs">Dir</TableHead>
                <TableHead className="h-7 text-xs text-right">Top</TableHead>
                <TableHead className="h-7 text-xs text-right">Bottom</TableHead>
                <TableHead className="h-7 text-xs text-right">Str%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.order_blocks || []).filter((o) => !o.mitigated).slice(-3).reverse().map((e, i) => (
                <TableRow key={i}>
                  <TableCell className="text-xs py-1">{fmtTime(e.time)}</TableCell>
                  <TableCell className="py-1">
                    <Badge variant="secondary" className={cn('text-[10px] py-0', e.direction === 'bullish' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400')}>
                      {e.direction}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.top, symbol.includes('JPY') ? 3 : 5)}</TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.bottom, symbol.includes('JPY') ? 3 : 5)}</TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.percentage, 0)}%</TableCell>
                </TableRow>
              ))}
              {(!data?.order_blocks || data.order_blocks.filter((o) => !o.mitigated).length === 0) && (
                <TableRow><TableCell colSpan={5} className="text-xs text-muted-foreground text-center py-2">No active OBs</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Section>

        {/* FVGs */}
        <Section
          title="Active FVGs"
          icon={<Layers className="h-3 w-3" />}
          count={(data?.fvg || []).filter((f) => !f.mitigated).length}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 text-xs">Time</TableHead>
                <TableHead className="h-7 text-xs">Dir</TableHead>
                <TableHead className="h-7 text-xs text-right">Top</TableHead>
                <TableHead className="h-7 text-xs text-right">Bottom</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.fvg || []).filter((f) => !f.mitigated).slice(-3).reverse().map((e, i) => (
                <TableRow key={i}>
                  <TableCell className="text-xs py-1">{fmtTime(e.time)}</TableCell>
                  <TableCell className="py-1">
                    <Badge variant="secondary" className={cn('text-[10px] py-0', e.direction === 'bullish' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400')}>
                      {e.direction}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.top, symbol.includes('JPY') ? 3 : 5)}</TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.bottom, symbol.includes('JPY') ? 3 : 5)}</TableCell>
                </TableRow>
              ))}
              {(!data?.fvg || data.fvg.filter((f) => !f.mitigated).length === 0) && (
                <TableRow><TableCell colSpan={4} className="text-xs text-muted-foreground text-center py-2">No active FVGs</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Section>

        {/* Liquidity */}
        <Section
          title="Liquidity Zones"
          icon={<Droplet className="h-3 w-3" />}
          count={(data?.liquidity || []).filter((l) => !l.swept).length}
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="h-7 text-xs">Time</TableHead>
                <TableHead className="h-7 text-xs">Type</TableHead>
                <TableHead className="h-7 text-xs text-right">Level</TableHead>
                <TableHead className="h-7 text-xs">Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(data?.liquidity || []).slice(-3).reverse().map((e, i) => (
                <TableRow key={i}>
                  <TableCell className="text-xs py-1">{fmtTime(e.time)}</TableCell>
                  <TableCell className="py-1">
                    <Badge variant="secondary" className={cn('text-[10px] py-0', e.direction === 'bullish' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-400' : 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400')}>
                      {e.direction === 'bullish' ? 'EQH' : 'EQL'}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-xs py-1 text-right font-mono">{safeFixed(e.level, symbol.includes('JPY') ? 3 : 5)}</TableCell>
                  <TableCell className="text-xs py-1">
                    {e.swept ? (
                      <span className="text-amber-600">swept</span>
                    ) : (
                      <span className="text-emerald-600">active</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {(!data?.liquidity || data.liquidity.length === 0) && (
                <TableRow><TableCell colSpan={4} className="text-xs text-muted-foreground text-center py-2">No liquidity zones</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </Section>
      </CardContent>
    </Card>
  )
}

function Section({
  title, icon, count, children,
}: {
  title: string
  icon: React.ReactNode
  count: number
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        {icon}
        {title}
        <Badge variant="outline" className="text-[10px] py-0">{count}</Badge>
      </div>
      {children}
    </div>
  )
}
