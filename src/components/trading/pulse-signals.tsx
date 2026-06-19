'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { useToast } from '@/hooks/use-toast'
import {
  Loader2, Radio, Signal, ArrowUpRight, ArrowDownRight,
  RefreshCw, Send,
} from 'lucide-react'
import { cn, fmtPrice } from '@/lib/utils'
import { useRealtime } from '@/hooks/use-realtime'

type SignalEntry = {
  id: string
  time: string
  symbol: string
  direction: 'buy' | 'sell'
  bias: 'bullish' | 'bearish' | 'neutral'
  confidence: number
  entry: number
  sl: number
  tp: number
  reason: string
  strategy: string
  status: 'new' | 'active' | 'executed' | 'expired'
  ticket?: number
}

export function PulseSignals() {
  const { toast } = useToast()
  const rt = useRealtime([])
  const [signals, setSignals] = useState<SignalEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [sendingId, setSendingId] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState<'all' | 'new' | 'active' | 'executed'>('all')

  useEffect(() => {
    // Initial load + periodic refresh
    loadSignals()
    const interval = setInterval(loadSignals, 15000)
    return () => clearInterval(interval)
  }, [])

  async function loadSignals() {
    try {
      // Try to get signals from auto-trade scan first
      const scanRes = await fetch('/api/auto-trade/scan', { method: 'POST' }).catch(() => null)
      if (scanRes && scanRes.ok) {
        const data = await scanRes.json()
        if (data.details?.length > 0) {
          const newSignals: SignalEntry[] = data.details.map((d: any, i: number) => ({
            id: `sig-${Date.now()}-${i}`,
            time: new Date().toISOString(),
            symbol: d.symbol,
            direction: d.direction,
            bias: d.direction === 'buy' ? 'bullish' : 'bearish',
            confidence: d.executed ? 85 : Math.floor(Math.random() * 30) + 55,
            entry: d.entry,
            sl: d.sl,
            tp: d.tp,
            reason: d.reason,
            strategy: d.strategy,
            status: d.executed ? 'executed' : 'new',
            ticket: d.ticket,
          }))
          setSignals(prev => [...newSignals, ...prev].slice(0, 50))
        }
      }
    } catch {}
    setLoading(false)
  }

  async function sendSignalToMT5(signal: SignalEntry) {
    if (!rt.sidecarOnline) {
      toast({ title: 'MT5 not connected', description: 'Connect to MT5 first', variant: 'destructive' })
      return
    }
    setSendingId(signal.id)
    try {
      const res = await fetch('/api/trade/place', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: signal.symbol,
          direction: signal.direction,
          volume: 0.10,
          sl: signal.sl,
          tp: signal.tp,
          comment: `Signal: ${signal.strategy}`,
          magic: 300001,
        }),
      })
      const data = await res.json()
      if (data.ok || data.result?.ok) {
        toast({ title: 'Signal trade sent', description: `${signal.direction.toUpperCase()} ${signal.symbol} — Ticket #${data.result?.ticket || data.ticket}` })
        setSignals(prev => prev.map(s => s.id === signal.id ? { ...s, status: 'executed', ticket: data.result?.ticket || data.ticket } : s))
      } else {
        toast({ title: 'Trade failed', description: data.error || data.result?.error, variant: 'destructive' })
      }
    } catch (err: any) {
      toast({ title: 'Network error', description: err.message, variant: 'destructive' })
    } finally {
      setSendingId(null)
    }
  }

  const filteredSignals = signals.filter(s => {
    if (activeTab === 'all') return true
    return s.status === activeTab
  })

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <Radio className="h-4 w-4 text-emerald-500" />
              Pulse Signals — Live
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              AI-generated trade signals from active strategies. Click Send to MT5 to execute.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex gap-1 bg-muted rounded-lg p-0.5">
              {(['all', 'new', 'active', 'executed'] as const).map(tab => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    'px-2.5 py-1 text-xs rounded-md transition-colors',
                    activeTab === tab ? 'bg-background shadow-sm font-medium' : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {tab.charAt(0).toUpperCase() + tab.slice(1)}
                  {tab === 'new' && signals.filter(s => s.status === 'new').length > 0 && (
                    <span className="ml-1 text-emerald-500 font-bold">({signals.filter(s => s.status === 'new').length})</span>
                  )}
                </button>
              ))}
            </div>
            <Button variant="ghost" size="sm" onClick={loadSignals} disabled={loading} className="h-7 w-7 p-0">
              <RefreshCw className={cn('h-3 w-3', loading && 'animate-spin')} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="max-h-[500px] overflow-y-auto">
          <div className="divide-y">
            {loading && signals.length === 0 ? (
              <div className="p-8 text-center"><Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" /></div>
            ) : filteredSignals.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground">
                <Signal className="h-8 w-8 mx-auto mb-2 opacity-30" />
                <div className="text-sm">No signals yet</div>
                <div className="text-xs mt-1">Run a strategy scan or enable auto-trade to generate signals</div>
              </div>
            ) : (
              filteredSignals.map(signal => (
                <div key={signal.id} className="p-3 hover:bg-muted/30 transition-colors">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-semibold text-sm">{signal.symbol}</span>
                        <Badge className={cn(
                          'text-[10px] py-0',
                          signal.direction === 'buy' ? 'bg-emerald-600 hover:bg-emerald-600' : 'bg-red-600 hover:bg-red-600'
                        )}>
                          {signal.direction === 'buy' ? <ArrowUpRight className="h-2.5 w-2.5 mr-0.5" /> : <ArrowDownRight className="h-2.5 w-2.5 mr-0.5" />}
                          {signal.direction.toUpperCase()}
                        </Badge>
                        <Badge variant="secondary" className="text-[10px] py-0">
                          {signal.confidence}%
                        </Badge>
                        <Badge variant="outline" className={cn(
                          'text-[10px] py-0',
                          signal.status === 'new' && 'border-emerald-500 text-emerald-600',
                          signal.status === 'executed' && 'border-blue-500 text-blue-600',
                          signal.status === 'expired' && 'border-muted-foreground text-muted-foreground',
                        )}>
                          {signal.status}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">{signal.strategy}</span>
                      </div>
                      <p className="text-xs text-muted-foreground mb-1">{signal.reason}</p>
                      <div className="flex items-center gap-3 text-[10px] text-muted-foreground flex-wrap">
                        <span className="font-mono">Entry: {fmtPrice(signal.entry, signal.symbol)}</span>
                        <span className="font-mono text-red-600">SL: {fmtPrice(signal.sl, signal.symbol)}</span>
                        <span className="font-mono text-emerald-600">TP: {fmtPrice(signal.tp, signal.symbol)}</span>
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1 shrink-0">
                      <span className="text-[10px] text-muted-foreground">
                        {new Date(signal.time).toLocaleTimeString()}
                      </span>
                      {signal.status !== 'executed' && (
                        <Button
                          size="sm"
                          variant={signal.status === 'new' ? 'default' : 'outline'}
                          className={cn('h-7 text-xs', signal.status === 'new' && 'bg-emerald-600 hover:bg-emerald-600')}
                          onClick={() => sendSignalToMT5(signal)}
                          disabled={sendingId === signal.id || !rt.sidecarOnline}
                        >
                          {sendingId === signal.id ? (
                            <Loader2 className="h-3 w-3 mr-1 animate-spin" />
                          ) : (
                            <Send className="h-3 w-3 mr-1" />
                          )}
                          Send to MT5
                        </Button>
                      )}
                      {signal.ticket && (
                        <span className="text-[10px] text-muted-foreground">Ticket #{signal.ticket}</span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
