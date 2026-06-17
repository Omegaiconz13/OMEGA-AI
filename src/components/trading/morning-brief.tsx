'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Loader2, RefreshCw, Sunrise, TrendingUp, TrendingDown, Minus, AlertTriangle } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { cn } from '@/lib/utils'

type Brief = {
  id: string
  briefDate: string
  content: string
  summary: {
    briefDate: string
    generatedAt: string
    overallBias: 'bullish' | 'bearish' | 'neutral'
    topSetups: Array<{ symbol: string; direction: 'buy' | 'sell'; reason: string; confluence: number }>
    risks: string[]
    perSymbol: Array<{
      symbol: string
      price: number
      changePct: number
      regime: string
      bias: string
      confluence: number
      keyLevels: { support: number; resistance: number }
    }>
    openPositionsSummary: { count: number; totalPnl: number; symbols: string[] }
    newsToday: number
  }
  generatedAt: string
} | null

export function MorningBrief() {
  const { toast } = useToast()
  const [brief, setBrief] = useState<Brief>(null)
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [history, setHistory] = useState<Brief[]>([])

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/morning-brief')
      const d = await res.json()
      setBrief(d.brief)
    } finally {
      setLoading(false)
    }
  }

  async function loadHistory() {
    const res = await fetch('/api/morning-brief?list=true&limit=10')
    const d = await res.json()
    setHistory(d.briefs || [])
  }

  useEffect(() => {
    load()
    loadHistory()
  }, [])

  async function generate() {
    setGenerating(true)
    try {
      const res = await fetch('/api/morning-brief', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ force: true }),
      })
      const d = await res.json()
      if (d.ok && d.brief) {
        setBrief(d.brief)
        toast({ title: 'Morning brief generated', description: d.brief.briefDate })
        loadHistory()
      } else {
        toast({ title: 'Generation failed', description: d.error, variant: 'destructive' })
      }
    } catch (err: any) {
      toast({ title: 'Network error', description: err.message, variant: 'destructive' })
    } finally {
      setGenerating(false)
    }
  }

  if (loading) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  const biasBadge = (b: string) => {
    if (b === 'bullish') return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white text-xs"><TrendingUp className="h-3 w-3 mr-1" />{b}</Badge>
    if (b === 'bearish') return <Badge className="bg-red-600 hover:bg-red-600 text-white text-xs"><TrendingDown className="h-3 w-3 mr-1" />{b}</Badge>
    return <Badge variant="secondary" className="text-xs"><Minus className="h-3 w-3 mr-1" />{b}</Badge>
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Sunrise className="h-4 w-4" /> Morning Brief
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                {brief ? `For ${brief.briefDate} • Generated ${new Date(brief.generatedAt).toLocaleString()}` : 'No brief generated yet'}
              </CardDescription>
            </div>
            <Button onClick={generate} disabled={generating} size="sm">
              {generating ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <RefreshCw className="h-3 w-3 mr-1" />}
              {brief ? 'Regenerate' : 'Generate'}
            </Button>
          </div>
        </CardHeader>
        {brief && (
          <CardContent className="space-y-3">
            {/* Quick summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
              <div className="p-2 rounded bg-muted/50">
                <div className="text-muted-foreground">Overall Bias</div>
                <div>{biasBadge(brief.summary.overallBias)}</div>
              </div>
              <div className="p-2 rounded bg-muted/50">
                <div className="text-muted-foreground">Top Setups</div>
                <div className="font-mono">{brief.summary.topSetups.length}</div>
              </div>
              <div className="p-2 rounded bg-muted/50">
                <div className="text-muted-foreground">Open Positions</div>
                <div className="font-mono">{brief.summary.openPositionsSummary.count}</div>
              </div>
              <div className="p-2 rounded bg-muted/50">
                <div className="text-muted-foreground">Risks</div>
                <div className={cn('font-mono', brief.summary.risks.length > 0 && 'text-amber-600')}>
                  {brief.summary.risks.length}
                </div>
              </div>
            </div>

            {/* Risks */}
            {brief.summary.risks.length > 0 && (
              <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900">
                <div className="text-xs font-medium text-amber-700 dark:text-amber-400 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Risks
                </div>
                <ul className="text-xs mt-1 space-y-0.5 text-amber-700 dark:text-amber-400">
                  {brief.summary.risks.map((r, i) => <li key={i}>• {r}</li>)}
                </ul>
              </div>
            )}

            {/* Per-symbol table */}
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Watchlist Scan</div>
              <div className="border rounded overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="text-left p-1.5 font-medium">Symbol</th>
                      <th className="text-right p-1.5 font-medium">Price</th>
                      <th className="text-right p-1.5 font-medium">24h%</th>
                      <th className="text-left p-1.5 font-medium">Regime</th>
                      <th className="text-left p-1.5 font-medium">Bias</th>
                      <th className="text-right p-1.5 font-medium">Conf</th>
                    </tr>
                  </thead>
                  <tbody>
                    {brief.summary.perSymbol.map((s) => (
                      <tr key={s.symbol} className="border-t">
                        <td className="p-1.5 font-medium">{s.symbol}</td>
                        <td className="p-1.5 text-right font-mono">{s.price.toFixed(s.symbol.includes('JPY') ? 3 : s.symbol.startsWith('BTC') || s.symbol.startsWith('ETH') || s.symbol.startsWith('XAU') ? 2 : 5)}</td>
                        <td className={cn('p-1.5 text-right font-mono', s.changePct >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                          {s.changePct >= 0 ? '+' : ''}{s.changePct.toFixed(2)}%
                        </td>
                        <td className="p-1.5"><Badge variant="outline" className="text-[10px] py-0">{s.regime}</Badge></td>
                        <td className="p-1.5">{biasBadge(s.bias)}</td>
                        <td className={cn('p-1.5 text-right font-mono font-semibold', s.confluence >= 80 ? 'text-emerald-600' : s.confluence >= 60 ? 'text-amber-600' : 'text-muted-foreground')}>
                          {s.confluence}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Full content */}
            <div>
              <div className="text-xs font-medium text-muted-foreground mb-1">Full Brief</div>
              <div className="text-sm whitespace-pre-wrap bg-muted/30 rounded p-3 max-h-96 overflow-y-auto">
                {brief.content}
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* History */}
      {history.length > 1 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Recent Briefs</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-48 overflow-y-auto">
              <div className="divide-y">
                {history.map((b) => (
                  <button
                    key={b.id}
                    onClick={() => setBrief(b)}
                    className={cn(
                      'w-full text-left p-3 hover:bg-muted/50 transition-colors',
                      brief?.id === b.id && 'bg-muted/50'
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <div className="text-sm font-medium">{b.briefDate}</div>
                      {biasBadge(b.summary.overallBias)}
                    </div>
                    <div className="text-xs text-muted-foreground mt-0.5">
                      {new Date(b.generatedAt).toLocaleString()} • {b.summary.topSetups.length} setups
                    </div>
                  </button>
                ))}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
