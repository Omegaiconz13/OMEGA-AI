'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import { NotConnected } from './not-connected'
import {
  Newspaper, TrendingUp, TrendingDown, Minus, AlertTriangle, Loader2,
  Zap, Target, Send, BarChart4, Calendar, Clock,
  Globe, Shield, ArrowUpRight, ArrowDownRight, RefreshCw,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type NewsEvent = {
  id: string
  name: string
  full: string
  impact: string
  currencies: string[]
  category: string
  date: string
  previous: string | null
  forecast: string | null
  actual: string | null
}

type AnalysisResult = {
  event: {
    name: string
    full: string
    impact: string
    currencies: string[]
    date: string
    previous: string | null
    forecast: string | null
  }
  bias: 'bullish' | 'bearish' | 'neutral'
  confidence: number
  direction: 'buy' | 'sell'
  summary: string
  keyLevels: {
    support: string
    resistance: string
    stopLoss: string
    takeProfit: string
  }
  suggestedSetup: {
    symbol: string
    direction: 'buy' | 'sell'
    suggestedLotSize: string
    suggestedPositions: number
    rationale: string
    riskNote?: string
  }
}

type TradeSetup = {
  symbol: string
  direction: 'buy' | 'sell'
  lotSize: string
  numPositions: number
  stopLoss: string
  takeProfit: string
  comment: string
}

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSDm', 'ETHUSDm']

export function NewsFundamentals() {
  const { toast } = useToast()
  const rt = useRealtime([])
  const [events, setEvents] = useState<NewsEvent[]>([])
  const [relevantEvents, setRelevantEvents] = useState<NewsEvent[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedEvent, setSelectedEvent] = useState<NewsEvent | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null)
  const [setup, setSetup] = useState<TradeSetup>({
    symbol: 'EURUSD',
    direction: 'buy',
    lotSize: '0.10',
    numPositions: 1,
    stopLoss: '',
    takeProfit: '',
    comment: '',
  })
  const [sending, setSending] = useState(false)

  useEffect(() => {
    loadEvents()
  }, [])

  async function loadEvents() {
    setLoading(true)
    try {
      const res = await fetch('/api/news/analyze?symbol=EURUSD')
      const data = await res.json()
      setEvents(data.events || [])
      setRelevantEvents(data.relevantEvents || [])
    } catch {}
    setLoading(false)
  }

  async function analyzeEvent(event: NewsEvent | null) {
    if (!event) {
      toast({ title: 'Select an event', description: 'Click an event from the calendar first', variant: 'destructive' })
      return
    }
    setSelectedEvent(event)
    setAnalyzing(true)
    setAnalysis(null)
    try {
      const res = await fetch('/api/news/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: setup.symbol,
          eventId: event.id,
          eventName: event.name,
        }),
      })
      const data = await res.json()
      if (data.analysis) {
        setAnalysis(data.analysis)
        // Pre-fill trade setup from analysis
        setSetup(prev => ({
          ...prev,
          symbol: data.analysis.suggestedSetup.symbol,
          direction: data.analysis.suggestedSetup.direction,
          lotSize: data.analysis.suggestedSetup.suggestedLotSize,
          numPositions: data.analysis.suggestedSetup.suggestedPositions,
          stopLoss: data.analysis.keyLevels.stopLoss,
          takeProfit: data.analysis.keyLevels.takeProfit,
          comment: `News: ${event.name} - ${data.analysis.bias.toUpperCase()}`,
        }))
        toast({
          title: 'Analysis complete',
          description: `${data.analysis.bias.toUpperCase()} bias, ${data.analysis.confidence}% confidence`,
        })
      }
    } catch (err: any) {
      toast({ title: 'Analysis failed', description: err.message, variant: 'destructive' })
    } finally {
      setAnalyzing(false)
    }
  }

  async function sendToMT5() {
    if (!rt.sidecarOnline) {
      toast({ title: 'MT5 not connected', description: 'Connect to MT5 first in Settings', variant: 'destructive' })
      return
    }
    setSending(true)
    try {
      const res = await fetch('/api/trade/place', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: setup.symbol,
          direction: setup.direction,
          volume: Number(setup.lotSize) || 0.10,
          sl: setup.stopLoss ? Number(setup.stopLoss) : null,
          tp: setup.takeProfit ? Number(setup.takeProfit) : null,
          comment: setup.comment || 'News trade',
          magic: 200001,
        }),
      })
      const data = await res.json()
      const tickets: number[] = []

      if (data.ok || data.result?.ok) {
        tickets.push(data.result?.ticket || data.ticket)
      }

      // Place additional positions if numPositions > 1
      for (let i = 1; i < Math.min(setup.numPositions, 10); i++) {
        try {
          const extraRes = await fetch('/api/trade/place', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              symbol: setup.symbol,
              direction: setup.direction,
              volume: Number(setup.lotSize) || 0.10,
              sl: setup.stopLoss ? Number(setup.stopLoss) : null,
              tp: setup.takeProfit ? Number(setup.takeProfit) : null,
              comment: `${setup.comment || 'News trade'} #${i + 1}`,
              magic: 200001 + i,
            }),
          })
          const extraData = await extraRes.json()
          if (extraData.ok || extraData.result?.ok) {
            tickets.push(extraData.result?.ticket || extraData.ticket)
          }
        } catch {}
      }

      if (tickets.length > 0) {
        toast({
          title: `${tickets.length} trade(s) sent to MT5`,
          description: tickets.length === 1
            ? `Ticket #${tickets[0]} — ${setup.direction.toUpperCase()} ${setup.symbol}`
            : `Tickets: ${tickets.join(', ')} — ${setup.direction.toUpperCase()} ${setup.symbol}`,
        })
      } else {
        toast({
          title: 'Trade failed',
          description: data.error || data.result?.error || 'Unknown error',
          variant: 'destructive',
        })
      }
    } catch (err: any) {      toast({
          title: 'Network error', description: err.message, variant: 'destructive'
        })
    } finally {
      setSending(false)
    }
  }

  const impactColor = (impact: string) => {
    switch (impact) {
      case 'high': return 'bg-red-100 text-red-700 dark:bg-red-950 dark:text-red-400 border-red-200 dark:border-red-900'
      case 'medium': return 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-400 border-amber-200 dark:border-amber-900'
      default: return 'bg-muted text-muted-foreground'
    }
  }

  const biasColor = (b: string) => {
    switch (b) {
      case 'bullish': return 'bg-emerald-600 hover:bg-emerald-600 text-white'
      case 'bearish': return 'bg-red-600 hover:bg-red-600 text-white'
      default: return 'bg-amber-600 hover:bg-amber-600 text-white'
    }
  }

  function formatDate(iso: string) {
    const d = new Date(iso)
    return d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
  }

  function isToday(iso: string) {
    const d = new Date(iso)
    const now = new Date()
    return d.toDateString() === now.toDateString()
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Newspaper className="h-4 w-4" /> News & Fundamentals
              </CardTitle>
              <CardDescription className="text-xs mt-1">
                AI-powered economic news analysis. Select an event, click Analyze, review the trade setup, and send to MT5.
              </CardDescription>
            </div>
            <Button variant="outline" size="sm" onClick={loadEvents} disabled={loading}>
              <RefreshCw className={cn('h-3 w-3 mr-1', loading && 'animate-spin')} />
              Refresh
            </Button>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Left column: Event Calendar */}
        <Card className="lg:col-span-1">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Calendar className="h-3 w-3" /> Economic Calendar
            </CardTitle>
            <CardDescription className="text-xs">Upcoming high-impact events</CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-[600px] overflow-y-auto">
              <div className="divide-y">
                {loading ? (
                  <div className="p-8 text-center"><Loader2 className="h-5 w-5 animate-spin mx-auto" /></div>
                ) : relevantEvents.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground text-sm">
                    <Calendar className="h-6 w-6 mx-auto mb-2 opacity-50" />
                    No upcoming events
                  </div>
                ) : (
                  relevantEvents.map((evt) => (
                    <button
                      key={evt.id}
                      onClick={() => {
                        setSelectedEvent(evt)
                        analyzeEvent(evt)
                      }}
                      className={cn(
                        'w-full text-left p-3 hover:bg-muted/50 transition-colors',
                        selectedEvent?.id === evt.id && 'bg-muted'
                      )}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={cn(
                            'w-1.5 h-1.5 rounded-full shrink-0',
                            evt.impact === 'high' ? 'bg-red-500' : evt.impact === 'medium' ? 'bg-amber-500' : 'bg-muted-foreground'
                          )} />
                          <span className="text-xs font-semibold">{evt.name}</span>
                        </div>
                        <Badge variant="outline" className={cn('text-[10px] py-0', impactColor(evt.impact))}>
                          {evt.impact}
                        </Badge>
                      </div>
                      <div className="text-[10px] text-muted-foreground flex items-center gap-2">
                        <span>{formatDate(evt.date)}</span>
                        <span>{evt.currencies.join('/')}</span>
                      </div>
                      <div className="flex gap-2 mt-1 text-[10px]">
                        {evt.previous !== null && <span className="text-muted-foreground">Prev: {evt.previous}</span>}
                        {evt.forecast !== null && <span className="text-muted-foreground">Fcst: {evt.forecast}</span>}
                      </div>
                    </button>
                  ))
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Right column: Analysis + Trade Setup */}
        <div className="lg:col-span-2 space-y-4">
          {/* Selected event + Analyze button */}
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-medium">
                    {selectedEvent ? selectedEvent.name : 'Select an Event'}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {selectedEvent ? selectedEvent.full : 'Click an event from the calendar to analyze'}
                  </CardDescription>
                </div>
                <div className="flex gap-2">
                  <Button
                    onClick={() => analyzeEvent(selectedEvent)}
                    disabled={analyzing || !selectedEvent}
                  >
                    {analyzing ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Zap className="h-3 w-3 mr-1" />}
                    Analyze News
                  </Button>
                </div>
              </div>
            </CardHeader>
            {selectedEvent && (
              <CardContent>
                <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                  <Badge variant="outline" className="text-[10px] py-0">
                    <Clock className="h-2.5 w-2.5 mr-1" /> {formatDate(selectedEvent.date)}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] py-0">
                    <Globe className="h-2.5 w-2.5 mr-1" /> {selectedEvent.currencies.join('/')}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] py-0">
                    <BarChart4 className="h-2.5 w-2.5 mr-1" /> {selectedEvent.category}
                  </Badge>
                  <Badge variant="outline" className={cn('text-[10px] py-0', impactColor(selectedEvent.impact))}>
                    {selectedEvent.impact.toUpperCase()} Impact
                  </Badge>
                  {selectedEvent.previous && (
                    <Badge variant="outline" className="text-[10px] py-0">Prev: {selectedEvent.previous}</Badge>
                  )}
                  {selectedEvent.forecast && (
                    <Badge variant="outline" className="text-[10px] py-0">Fcst: {selectedEvent.forecast}</Badge>
                  )}
                </div>
              </CardContent>
            )}
          </Card>

          {/* Analysis Results */}
          {analyzing && (
            <Card>
              <CardContent className="py-8 text-center">
                <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                <div className="text-sm">AI analyzing {selectedEvent?.name}...</div>
                <div className="text-xs text-muted-foreground mt-1">Evaluating historical impact, market positioning, and potential setups</div>
              </CardContent>
            </Card>
          )}

          {analysis && !analyzing && (
            <>
              {/* Analysis Summary Card */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Zap className="h-4 w-4" /> Analysis Results
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {/* Bias + confidence header */}
                  <div className="flex items-center gap-3 flex-wrap">
                    <Badge className={cn('text-xs', biasColor(analysis.bias))}>
                      {analysis.bias === 'bullish' ? <TrendingUp className="h-3 w-3 mr-1" />
                        : analysis.bias === 'bearish' ? <TrendingDown className="h-3 w-3 mr-1" />
                        : <Minus className="h-3 w-3 mr-1" />}
                      {analysis.bias.toUpperCase()} Bias
                    </Badge>
                    <Badge variant="secondary" className="text-xs">
                      {analysis.confidence}% Confidence
                    </Badge>
                    <Badge variant="outline" className="text-xs">
                      {analysis.suggestedSetup.symbol}
                    </Badge>
                  </div>

                  {/* Summary */}
                  <div className="p-3 rounded bg-muted/30 border text-sm">
                    {analysis.summary}
                  </div>

                  {/* Key Levels */}
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30">
                      <div className="text-xs text-muted-foreground">Support</div>
                      <div className="font-mono font-semibold text-emerald-600">{analysis.keyLevels.support}</div>
                    </div>
                    <div className="p-2 rounded bg-red-50 dark:bg-red-950/30">
                      <div className="text-xs text-muted-foreground">Resistance</div>
                      <div className="font-mono font-semibold text-red-600">{analysis.keyLevels.resistance}</div>
                    </div>
                    <div className="p-2 rounded bg-amber-50 dark:bg-amber-950/30">
                      <div className="text-xs text-muted-foreground">Suggested SL</div>
                      <div className="font-mono font-semibold text-amber-600">{analysis.keyLevels.stopLoss}</div>
                    </div>
                    <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30">
                      <div className="text-xs text-muted-foreground">Suggested TP</div>
                      <div className="font-mono font-semibold text-emerald-600">{analysis.keyLevels.takeProfit}</div>
                    </div>
                  </div>

                  {/* Risk note */}
                  {analysis.suggestedSetup.riskNote && (
                    <div className="flex items-start gap-2 text-xs text-red-600 bg-red-50 dark:bg-red-950/30 p-2 rounded">
                      <AlertTriangle className="h-3 w-3 shrink-0 mt-0.5" />
                      <span>{analysis.suggestedSetup.riskNote}</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Trade Setup Card */}
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium flex items-center gap-2">
                    <Target className="h-4 w-4" /> Trade Setup
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Configure your trade and send to MT5. Adjust lot size, positions, and SL/TP as needed.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Symbol</Label>
                      <Select value={setup.symbol} onValueChange={(v) => setSetup(p => ({ ...p, symbol: v }))}>
                        <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {SYMBOLS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Direction</Label>
                      <div className="grid grid-cols-2 gap-1">
                        <Button
                          type="button"
                          size="sm"
                          variant={setup.direction === 'buy' ? 'default' : 'outline'}
                          className={cn('h-8 text-xs', setup.direction === 'buy' && 'bg-emerald-600 hover:bg-emerald-600')}
                          onClick={() => setSetup(p => ({ ...p, direction: 'buy' }))}
                        >
                          <ArrowUpRight className="h-3 w-3 mr-1" /> Buy
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={setup.direction === 'sell' ? 'default' : 'outline'}
                          className={cn('h-8 text-xs', setup.direction === 'sell' && 'bg-red-600 hover:bg-red-600')}
                          onClick={() => setSetup(p => ({ ...p, direction: 'sell' }))}
                        >
                          <ArrowDownRight className="h-3 w-3 mr-1" /> Sell
                        </Button>
                      </div>
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Lot Size</Label>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        value={setup.lotSize}
                        onChange={(e) => setSetup(p => ({ ...p, lotSize: e.target.value }))}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Positions</Label>
                      <Input
                        type="number"
                        min="1"
                        max="10"
                        value={setup.numPositions}
                        onChange={(e) => setSetup(p => ({ ...p, numPositions: Number(e.target.value) || 1 }))}
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Stop Loss (pips or price)</Label>
                      <Input
                        value={setup.stopLoss}
                        onChange={(e) => setSetup(p => ({ ...p, stopLoss: e.target.value }))}
                        placeholder="e.g. 30 or 1.0500"
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="grid gap-1.5">
                      <Label className="text-xs">Take Profit (pips or price)</Label>
                      <Input
                        value={setup.takeProfit}
                        onChange={(e) => setSetup(p => ({ ...p, takeProfit: e.target.value }))}
                        placeholder="e.g. 60 or 1.0600"
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid gap-1.5">
                    <Label className="text-xs">Comment (optional)</Label>
                    <Input
                      value={setup.comment}
                      onChange={(e) => setSetup(p => ({ ...p, comment: e.target.value }))}
                      placeholder="News trade"
                      maxLength={31}
                      className="h-8 text-xs"
                    />
                  </div>

                  {/* Rationale */}
                  <div className="bg-muted/20 p-2 rounded text-xs text-muted-foreground">
                    {analysis.suggestedSetup.rationale}
                  </div>
                </CardContent>
                <CardFooter className="flex justify-between border-t pt-3">
                  <Button variant="outline" size="sm" onClick={() => analyzeEvent(selectedEvent)}>
                    <RefreshCw className="h-3 w-3 mr-1" /> Re-analyze
                  </Button>
                  {!rt.sidecarOnline ? (
                    <Button size="sm" variant="outline" disabled>
                      <Shield className="h-3 w-3 mr-1" /> MT5 Offline
                    </Button>
                  ) : (
                    <Button size="sm" onClick={sendToMT5} disabled={sending} className="bg-emerald-600 hover:bg-emerald-600">
                      {sending ? <Loader2 className="h-3 w-3 mr-1 animate-spin" /> : <Send className="h-3 w-3 mr-1" />}
                      Send to MT5
                    </Button>
                  )}
                </CardFooter>
              </Card>
            </>
          )}

          {/* No analysis yet */}
          {!analysis && !analyzing && !selectedEvent && (
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                <Newspaper className="h-10 w-10 mx-auto mb-3 opacity-30" />
                <div className="text-sm font-medium">Select an economic event</div>
                <div className="text-xs mt-1">Click any event from the calendar to analyze its potential market impact</div>
                <div className="text-xs text-muted-foreground mt-4">
                  <span className="font-medium">How it works:</span><br />
                  1. Click an event from the Economic Calendar<br />
                  2. Click "Analyze News" for AI-powered analysis<br />
                  3. Review the setup and adjust lot size / positions<br />
                  4. Click "Send to MT5" to execute the trade
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}
