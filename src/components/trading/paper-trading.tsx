'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, Play, RefreshCw, RotateCcw, TrendingUp, TrendingDown } from 'lucide-react'
import { useToast } from '@/hooks/use-toast'
import { cn, fmtPnl, safeFixed } from '@/lib/utils'

type PaperAccount = {
  id: string
  enabled: boolean
  balance: number
  equity: number
  currency: string
}

type PaperTrade = {
  id: string
  symbol: string
  direction: 'buy' | 'sell'
  volume: number
  openPrice: number
  closePrice: number | null
  sl: number | null
  tp: number | null
  openTime: string
  closeTime: string | null
  profit: number | null
  profitPct: number | null
  status: 'open' | 'closed'
  strategy: string | null
  reason: string | null
}

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD', 'USDCAD', 'AUDUSD', 'NZDUSD', 'GBPJPY']
const STRATEGIES = ['Manual', 'MACD-EMA Trend', 'BB-RSI Mean Rev', 'SMC OB Retest', 'ORB Hybrid', 'Scalping', 'Grid', 'Martingale']

export function PaperTrading() {
  const { toast } = useToast()
  const [account, setAccount] = useState<PaperAccount | null>(null)
  const [trades, setTrades] = useState<PaperTrade[]>([])
  const [loading, setLoading] = useState(true)
  const [tradeHistory, setTradeHistory] = useState<PaperTrade[]>([])

  const [symbol, setSymbol] = useState('EURUSD')
  const [direction, setDirection] = useState<'buy' | 'sell'>('buy')
  const [volume, setVolume] = useState(0.1)
  const [entryPrice, setEntryPrice] = useState('')
  const [slPrice, setSlPrice] = useState('')
  const [tpPrice, setTpPrice] = useState('')
  const [strategy, setStrategy] = useState('Manual')
  const [placing, setPlacing] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/paper-trading/state')
      const d = await res.json()
      setAccount(d.account)
      // Separate open/closed trades
      const all = d.trades || []
      setTrades(all.filter((t: PaperTrade) => t.status === 'open'))
      setTradeHistory(all.filter((t: PaperTrade) => t.status === 'closed'))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [])

  async function togglePaperTrade(enabled: boolean) {
    await fetch('/api/paper-trading/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled }),
    })
    load()
  }

  async function resetAccount() {
    await fetch('/api/paper-trading/state', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reset: true }),
    })
    load()
    toast({ title: 'Account reset', description: 'Paper account reset to $10,000' })
  }

  async function placeTrade() {
    if (!account) return
    const price = parseFloat(entryPrice) || 1.0
    const sl = parseFloat(slPrice) || 0
    const tp = parseFloat(tpPrice) || 0
    if (sl <= 0 && tp <= 0) {
      toast({ title: 'Warning', description: 'No SL or TP set — this is risky!', variant: 'destructive' })
    }
    setPlacing(true)
    try {
      const res = await fetch('/api/paper-trading/trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol, direction, volume, entryPrice: price, sl, tp, strategy,
        }),
      })
      const d = await res.json()
      if (d.error) {
        toast({ title: 'Trade failed', description: d.error, variant: 'destructive' })
      } else {
        toast({ title: 'Trade placed!', description: `${direction.toUpperCase()} ${volume} ${symbol} @ ${price}` })
        load()
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' })
    } finally {
      setPlacing(false)
    }
  }

  async function closeTrade(id: string) {
    const res = await fetch('/api/paper-trading/trade', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    })
    const d = await res.json()
    if (d.ok) {
      toast({ title: 'Trade closed', description: `P&L: ${fmtPnl(d.profit || 0)}` })
      load()
    }
  }

  if (loading) {
    return <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto" /></div>
  }

  return (
    <div className="space-y-4">
      {/* Account card */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-sm font-medium">Paper Trading Account</CardTitle>
              <CardDescription className="text-xs">Simulated virtual account for strategy testing</CardDescription>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={account?.enabled || false} onCheckedChange={togglePaperTrade} id="paper-mode" />
              <Label htmlFor="paper-mode" className="text-xs">Enabled</Label>
            </div>
          </div>
        </CardHeader>
        {account && (
          <CardContent>
            <div className="grid grid-cols-4 gap-3">
              <div className="p-2 rounded border">
                <div className="text-[10px] text-muted-foreground">Balance</div>
                <div className="text-lg font-bold">{fmtPnl(account.balance)}</div>
              </div>
              <div className="p-2 rounded border">
                <div className="text-[10px] text-muted-foreground">Equity</div>
                <div className="text-lg font-bold">{fmtPnl(account.equity)}</div>
              </div>
              <div className="p-2 rounded border">
                <div className="text-[10px] text-muted-foreground">Open</div>
                <div className="text-lg font-bold">{trades.length}</div>
              </div>
              <div className="p-2 rounded border">
                <div className="text-[10px] text-muted-foreground">Closed</div>
                <div className="text-lg font-bold">{tradeHistory.length}</div>
              </div>
            </div>
          </CardContent>
        )}
        <CardFooter className="flex gap-2 pt-0">
          <Button variant="outline" size="sm" className="h-7 text-xs" onClick={resetAccount}>
            <RotateCcw className="h-3 w-3 mr-1" /> Reset Account
          </Button>
          <Button variant="ghost" size="sm" className="h-7 text-xs" onClick={load}>
            <RefreshCw className="h-3 w-3 mr-1" /> Refresh
          </Button>
        </CardFooter>
      </Card>

      {/* Trade placement */}
      {account?.enabled && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Place Paper Trade</CardTitle>
            <CardDescription className="text-xs">Simulated order entry — no real money involved</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs">Symbol</Label>
                <Select value={symbol} onValueChange={setSymbol}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SYMBOLS.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Direction</Label>
                <div className="flex gap-1">
                  <Button
                    size="sm"
                    variant={direction === 'buy' ? 'default' : 'outline'}
                    className={`h-8 text-xs flex-1 ${direction === 'buy' ? 'bg-emerald-600 hover:bg-emerald-700' : ''}`}
                    onClick={() => setDirection('buy')}
                  >
                    <TrendingUp className="h-3 w-3 mr-1" /> BUY
                  </Button>
                  <Button
                    size="sm"
                    variant={direction === 'sell' ? 'default' : 'outline'}
                    className={`h-8 text-xs flex-1 ${direction === 'sell' ? 'bg-red-600 hover:bg-red-700' : ''}`}
                    onClick={() => setDirection('sell')}
                  >
                    <TrendingDown className="h-3 w-3 mr-1" /> SELL
                  </Button>
                </div>
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Volume (lots)</Label>
                <Input type="number" value={volume} onChange={(e) => setVolume(Number(e.target.value))}
                  min={0.01} max={100} step={0.01} className="h-8 text-xs" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Strategy</Label>
                <Select value={strategy} onValueChange={setStrategy}>
                  <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STRATEGIES.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="grid gap-1.5">
                <Label className="text-xs">Entry Price</Label>
                <Input type="number" value={entryPrice} onChange={(e) => setEntryPrice(e.target.value)}
                  placeholder="e.g. 1.0850" step={0.0001} className="h-8 text-xs font-mono" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Stop Loss</Label>
                <Input type="number" value={slPrice} onChange={(e) => setSlPrice(e.target.value)}
                  placeholder="Risk control" step={0.0001} className="h-8 text-xs font-mono" />
              </div>
              <div className="grid gap-1.5">
                <Label className="text-xs">Take Profit</Label>
                <Input type="number" value={tpPrice} onChange={(e) => setTpPrice(e.target.value)}
                  placeholder="Target" step={0.0001} className="h-8 text-xs font-mono" />
              </div>
            </div>
            <Button onClick={placeTrade} disabled={placing} className="w-full">
              {placing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Play className="h-4 w-4 mr-2" />}
              Place {direction.toUpperCase()} {symbol} ({volume} lots)
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Open positions */}
      {trades.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Open Positions ({trades.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-80 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-7 text-xs">Symbol</TableHead>
                    <TableHead className="h-7 text-xs">Dir</TableHead>
                    <TableHead className="h-7 text-xs text-right">Vol</TableHead>
                    <TableHead className="h-7 text-xs text-right">Entry</TableHead>
                    <TableHead className="h-7 text-xs text-right">SL</TableHead>
                    <TableHead className="h-7 text-xs text-right">TP</TableHead>
                    <TableHead className="h-7 text-xs">Strategy</TableHead>
                    <TableHead className="h-7 text-xs"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {trades.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-xs font-medium">{t.symbol}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={cn('text-[10px] py-0', t.direction === 'buy' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
                          {t.direction.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right">{safeFixed(t.volume, 2)}</TableCell>
                      <TableCell className="text-xs font-mono text-right">{safeFixed(t.openPrice, 5)}</TableCell>
                      <TableCell className="text-xs font-mono text-right">{t.sl ? safeFixed(t.sl, 5) : '—'}</TableCell>
                      <TableCell className="text-xs font-mono text-right">{t.tp ? safeFixed(t.tp, 5) : '—'}</TableCell>
                      <TableCell className="text-xs">{t.strategy || '—'}</TableCell>
                      <TableCell>
                        <Button size="sm" variant="outline" className="h-6 text-[10px]" onClick={() => closeTrade(t.id)}>
                          Close
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      )}

      {/* Trade history */}
      {tradeHistory.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Trade History ({tradeHistory.length})</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <ScrollArea className="max-h-64 overflow-y-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="h-7 text-xs">Symbol</TableHead>
                    <TableHead className="h-7 text-xs">Dir</TableHead>
                    <TableHead className="h-7 text-xs text-right">Vol</TableHead>
                    <TableHead className="h-7 text-xs text-right">P&L</TableHead>
                    <TableHead className="h-7 text-xs text-right">P&L%</TableHead>
                    <TableHead className="h-7 text-xs">Strategy</TableHead>
                    <TableHead className="h-7 text-xs">Close</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tradeHistory.map((t) => (
                    <TableRow key={t.id}>
                      <TableCell className="text-xs font-medium">{t.symbol}</TableCell>
                      <TableCell>
                        <Badge variant="secondary" className={cn('text-[10px] py-0', t.direction === 'buy' ? 'bg-emerald-100' : 'bg-red-100')}>
                          {t.direction.toUpperCase()}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs font-mono text-right">{safeFixed(t.volume, 2)}</TableCell>
                      <TableCell className={cn('text-xs font-mono text-right', (t.profit || 0) >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                        {fmtPnl(t.profit || 0)}
                      </TableCell>
                      <TableCell className={cn('text-xs font-mono text-right', (t.profitPct || 0) >= 0 ? 'text-emerald-600' : 'text-red-600')}>
                        {safeFixed(t.profitPct || 0, 2)}%
                      </TableCell>
                      <TableCell className="text-xs">{t.strategy || '—'}</TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {t.closeTime ? new Date(t.closeTime).toLocaleDateString() : '—'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          </CardContent>
        </Card>
      )}

      {!account?.enabled && (
        <div className="text-center py-8 text-sm text-muted-foreground">
          Enable Paper Trading mode above to start placing simulated trades.
        </div>
      )}
    </div>
  )
}
