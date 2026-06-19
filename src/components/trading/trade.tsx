'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { useRealtime } from '@/hooks/use-realtime'
import { useToast } from '@/hooks/use-toast'
import { AlertTriangle, Loader2, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import { NotConnected } from './not-connected'
import { fmtPrice, fmtPct } from '@/lib/utils'

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD']

export function Trade() {
  const rt = useRealtime([])
  const { toast } = useToast()
  const [symbol, setSymbol] = useState('EURUSD')
  const [direction, setDirection] = useState<'buy' | 'sell'>('buy')
  const [volume, setVolume] = useState('0.10')
  const [sl, setSl] = useState('')
  const [tp, setTp] = useState('')
  const [comment, setComment] = useState('')
  const [loading, setLoading] = useState(false)

  if (!rt.sidecarOnline) {
    return <NotConnected />
  }

  const tick = rt.ticks.find((t) => t.symbol === symbol)
  const isLive = rt.account && !rt.account.isDemo

  async function submit() {
    setLoading(true)
    try {
      // Use Next.js API route (server-side proxy) instead of direct backend call
      const res = await fetch('/api/trade/place', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol,
          direction,  // 'buy' or 'sell'
          volume: Number(volume) || 0.01,
          sl: sl ? Number(sl) : null,
          tp: tp ? Number(tp) : null,
          comment: comment || 'Manual trade',
        }),
      })
      const data = await res.json()
      if (data.ok || data.result?.ok) {
        const ticket = data.result?.ticket || data.ticket
        toast({
          title: 'Trade placed',
          description: ticket ? `Ticket #${ticket}` : 'Order sent',
        })
        setSl('')
        setTp('')
        setComment('')
      } else {
        toast({
          title: 'Trade failed',
          description: data.error || data.result?.error || 'Unknown error',
          variant: 'destructive',
        })
      }
    } catch (err: any) {
      toast({ title: 'Network error', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  function suggestSlTp() {
    if (!tick) {
      toast({ title: 'No tick for symbol', variant: 'destructive' })
      return
    }
    const price = direction === 'buy' ? tick.ask : tick.bid
    if (!price) {
      toast({ title: 'No valid price for SL/TP calculation', variant: 'destructive' })
      return
    }
    // Heuristic: 0.5% SL, 1.0% TP based on risk-reward
    const slDist = price * 0.005
    const tpDist = price * 0.01
    const decimals = symbol.includes('JPY') ? 3 : 5
    if (direction === 'buy') {
      setSl((price - slDist).toFixed(decimals))
      setTp((price + tpDist).toFixed(decimals))
    } else {
      setSl((price + slDist).toFixed(decimals))
      setTp((price - tpDist).toFixed(decimals))
    }
    toast({ title: 'Suggested SL/TP', description: '0.5% SL, 1.0% TP — adjust as needed' })
  }

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Place Trade</CardTitle>
          <CardDescription>
            Manual entry — passes through the risk engine before submission.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-2">
            <Label>Symbol</Label>
            <Select value={symbol} onValueChange={setSymbol}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {SYMBOLS.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid gap-2">
            <Label>Direction</Label>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant={direction === 'buy' ? 'default' : 'outline'}
                className={direction === 'buy' ? 'bg-emerald-600 hover:bg-emerald-600' : ''}
                onClick={() => setDirection('buy')}
              >
                <ArrowUpRight className="h-4 w-4 mr-1" /> BUY
              </Button>
              <Button
                type="button"
                variant={direction === 'sell' ? 'default' : 'outline'}
                className={direction === 'sell' ? 'bg-red-600 hover:bg-red-600 text-white' : ''}
                onClick={() => setDirection('sell')}
              >
                <ArrowDownRight className="h-4 w-4 mr-1" /> SELL
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>Volume (lots)</Label>
              <Input
                type="number"
                step="0.01"
                min="0.01"
                value={volume}
                onChange={(e) => setVolume(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label>Current Price</Label>
              <Input
                value={tick ? `${direction === 'buy' ? tick.ask : tick.bid}` : '—'}
                disabled
                className="font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="grid gap-2">
              <Label>Stop Loss</Label>
              <Input
                type="number"
                step="0.00001"
                value={sl}
                onChange={(e) => setSl(e.target.value)}
                placeholder="required on live"
                className="font-mono"
              />
            </div>
            <div className="grid gap-2">
              <Label>Take Profit</Label>
              <Input
                type="number"
                step="0.00001"
                value={tp}
                onChange={(e) => setTp(e.target.value)}
                placeholder="optional"
                className="font-mono"
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label>Comment</Label>
            <Input value={comment} onChange={(e) => setComment(e.target.value)} placeholder="optional" maxLength={31} />
          </div>

          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={suggestSlTp}>
              Suggest SL/TP
            </Button>
          </div>

          {isLive && (
            <div className="flex items-start gap-2 text-xs text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>This is a <strong>LIVE</strong> account. Real money will be at risk.</span>
            </div>
          )}
          {rt.killSwitchActive && (
            <div className="flex items-start gap-2 text-xs text-destructive bg-destructive/10 p-2 rounded">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>Kill switch is active — trade will be vetoed by the risk engine.</span>
            </div>
          )}

          <Button className="w-full" onClick={submit} disabled={loading}>
            {loading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {direction === 'buy' ? 'Place BUY Order' : 'Place SELL Order'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Live Quote</CardTitle>
          <CardDescription>Real-time bid/ask for the selected symbol.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {tick ? (
            <div className="space-y-3">
              <div className="text-3xl font-bold tabular-nums">
                {symbol}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1 p-3 rounded-lg bg-emerald-50 dark:bg-emerald-950/30">
                  <div className="text-xs text-muted-foreground">BID</div>
                  <div className="text-xl font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {fmtPrice(tick.bid, symbol)}
                  </div>
                </div>
                <div className="space-y-1 p-3 rounded-lg bg-red-50 dark:bg-red-950/30">
                  <div className="text-xs text-muted-foreground">ASK</div>
                  <div className="text-xl font-mono font-semibold text-red-700 dark:text-red-400">
                    {fmtPrice(tick.ask, symbol)}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="text-xs">
                  <span className="text-muted-foreground">Spread:</span>{' '}
                  <span className="font-mono">{fmtPrice(tick.spread, symbol)}</span>
                </div>
                <div className="text-xs text-right">
                  <span className="text-muted-foreground">24h:</span>{' '}
                  <span className={`font-mono ${tick.changePct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {fmtPct(tick.changePct)}
                  </span>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center text-muted-foreground py-8 text-sm">
              Waiting for tick data…
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
