'use client'

import { useState, useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { AlertTriangle, ShieldOff, Activity, DollarSign, TrendingUp, TrendingDown, Wifi, WifiOff, Zap } from 'lucide-react'
import { useRealtime } from '@/hooks/use-realtime'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import { WatchlistMTF } from './watchlist-mtf'
import { NotConnected } from './not-connected'
import { PulseSignals } from './pulse-signals'
import { QuickTools } from './quick-tools'
import { fmtPnl, fmtPct, fmtPrice, fmtMoney, safeFixed } from '@/lib/utils'

const DEFAULT_WATCHLIST = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD']

// TradingView symbol mapping
const TV_SYMBOL_MAP: Record<string, string> = {
  'EURUSD': 'FX:EURUSD',
  'GBPUSD': 'FX:GBPUSD',
  'USDJPY': 'FX:USDJPY',
  'XAUUSD': 'OANDA:XAUUSD',
  'BTCUSD': 'BITSTAMP:BTCUSD',
  'ETHUSD': 'BITSTAMP:ETHUSD',
}

// Mini TradingView chart — shows REAL candlestick data from TradingView's free feed
function MiniTVChart({ symbol, height = 180 }: { symbol: string; height?: number }) {
  const containerRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!containerRef.current) return
    containerRef.current.innerHTML = ''
    const wc = document.createElement('div')
    wc.className = 'tradingview-widget-container'
    wc.style.height = '100%'
    wc.style.width = '100%'
    containerRef.current.appendChild(wc)
    const wd = document.createElement('div')
    wd.className = 'tradingview-widget-container__widget'
    wd.style.height = '100%'
    wd.style.width = '100%'
    wc.appendChild(wd)
    const script = document.createElement('script')
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
    script.async = true
    script.type = 'text/javascript'
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: TV_SYMBOL_MAP[symbol] || `FX:${symbol}`,
      interval: '60',
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      enable_publishing: false,
      hide_side_toolbar: true,
      hide_top_toolbar: true,
      hide_legend: true,
      save_image: false,
      background_color: '#131722',
      grid_color: 'rgba(255,255,255,0.05)',
    })
    wc.appendChild(script)
    return () => { if (containerRef.current) containerRef.current.innerHTML = '' }
  }, [symbol])
  return <div ref={containerRef} className="w-full rounded overflow-hidden" style={{ height: `${height}px`, minHeight: `${height}px` }} />
}

export function Dashboard({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const rt = useRealtime(DEFAULT_WATCHLIST)
  const [now, setNow] = useState(Date.now())
  const [retryKey, setRetryKey] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])

  // If sidecar is offline, show not-connected + TradingView mini-charts (real data)
  if (!rt.sidecarOnline) {
    return (
      <div className="space-y-4">
        <NotConnected
          onRetry={() => setRetryKey((k) => k + 1)}
          key={retryKey}
        />
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Watchlist Charts (TradingView)</CardTitle>
            <CardDescription className="text-xs">Real-time data from TradingView's free feed</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
              {DEFAULT_WATCHLIST.map((s) => (
                <div key={s} className="space-y-1">
                  <div className="text-xs font-medium">{s}</div>
                  <MiniTVChart symbol={s} height={180} />
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Remove duplicate fmtMoney/fmtPrice - using imports from utils

  const acc = rt.account
  const equityPct = acc && acc.balance > 0 ? ((acc.equity - acc.balance) / acc.balance) * 100 : null
  const floatingPnl = acc?.profit ?? 0
  const isProfit = floatingPnl >= 0

  return (
    <div className="space-y-4">
      {/* Top row: account + kill switch */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-sm font-medium text-muted-foreground">Account</CardTitle>
                <CardDescription className="text-base font-mono mt-1">
                  {acc ? `#${acc.login} • ${acc.server}` : '—'}
                </CardDescription>
              </div>
              <div className="flex flex-col items-end gap-1">
                <Badge variant={acc?.isDemo ? 'secondary' : 'destructive'}>
                  {acc?.isDemo ? 'DEMO' : 'LIVE'}
                </Badge>
                <Badge variant={rt.sidecarOnline ? 'default' : 'outline'} className="text-xs">
                  {rt.sidecarOnline ? (
                    <><Wifi className="h-3 w-3 mr-1" /> Live</>
                  ) : (
                    <><WifiOff className="h-3 w-3 mr-1" /> Offline</>
                  )}
                </Badge>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Metric label="Balance" value={fmtMoney(acc?.balance, acc?.currency || 'USD')} />
            <Metric
              label="Equity"
              value={fmtMoney(acc?.equity, acc?.currency || 'USD')}
              trend={equityPct !== null && equityPct >= 0 ? 'up' : 'down'}
              trendValue={fmtPct(equityPct)}
            />
            <Metric label="Free Margin" value={fmtMoney(acc?.marginFree, acc?.currency || 'USD')} />
            <Metric label="Total P&L" value={fmtMoney(floatingPnl, acc?.currency || 'USD')} trend={isProfit ? 'up' : 'down'} />
          </CardContent>
        </Card>

        <Card className={rt.killSwitchActive ? 'border-destructive bg-destructive/5' : ''}>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <ShieldOff className="h-4 w-4" />
              Kill Switch
            </CardTitle>
          </CardHeader>
          <CardContent>
            {rt.killSwitchActive ? (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="h-5 w-5" />
                  <span className="font-semibold">ACTIVE</span>
                </div>
                <p className="text-xs text-muted-foreground">All trading locked. New trades refused.</p>
                <Button
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={async () => {
                    await fetch('/api/settings', {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ killSwitchActive: false }),
                    })
                  }}
                >
                  Deactivate
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2 text-emerald-600">
                  <Activity className="h-5 w-5" />
                  <span className="font-semibold">Inactive</span>
                </div>
                <p className="text-xs text-muted-foreground">Close all + lock for 30 min.</p>
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={async () => {
                    if (!confirm('Close ALL positions and lock trading for 30 minutes?')) return
                    await fetch('/api/trade/close-all', { method: 'POST' })
                  }}
                >
                  Activate Kill Switch
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Watchlist ticks */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium">Watchlist</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('settings')}>
              Edit
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="max-h-72 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  <TableHead className="text-right">Bid</TableHead>
                  <TableHead className="text-right">Ask</TableHead>
                  <TableHead className="text-right">Spread</TableHead>
                  <TableHead className="text-right">Change</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rt.ticks.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-6">
                      Waiting for ticks…
                    </TableCell>
                  </TableRow>
                ) : (
                  rt.ticks.map((t) => (
                    <TableRow key={t.symbol}>
                      <TableCell className="font-medium">{t.symbol}</TableCell>
                      <TableCell className="text-right font-mono">{fmtPrice(t.bid, t.symbol)}</TableCell>
                      <TableCell className="text-right font-mono">{fmtPrice(t.ask, t.symbol)}</TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {safeFixed(t.spread, t.symbol.includes('JPY') ? 3 : 5)}
                      </TableCell>
                      <TableCell className={`text-right font-mono ${t.changePct >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        <span className="inline-flex items-center gap-1">
                          {t.changePct >= 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
                          {fmtPct(t.changePct)}
                        </span>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>

      {/* Quick Access Tools */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-500" /> Quick Access Tools
          </CardTitle>
          <CardDescription className="text-xs">One-click actions for common tasks</CardDescription>
        </CardHeader>
        <CardContent>
          <QuickTools />
        </CardContent>
      </Card>

      {/* Multi-Timeframe Confluence Snapshot */}
      <WatchlistMTF symbols={DEFAULT_WATCHLIST} />

      {/* Pulse Signals */}
      <PulseSignals />

      {/* Open positions */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium">Open Positions ({rt.positions.length})</CardTitle>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('positions')}>
              Manage →
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="max-h-80 overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead className="text-right">Vol</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                  <TableHead className="text-right">Current</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rt.positions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                      No open positions
                    </TableCell>
                  </TableRow>
                ) : (
                  rt.positions.map((p) => (
                    <TableRow key={p.ticket}>
                      <TableCell className="font-medium">{p.symbol}</TableCell>
                      <TableCell>
                        <Badge variant={p.type === 'buy' ? 'default' : 'secondary'} className={p.type === 'buy' ? 'bg-emerald-600 hover:bg-emerald-600' : 'bg-red-600 hover:bg-red-600 text-white'}>
                          {p.type === 'buy' ? 'BUY' : 'SELL'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono">{safeFixed(p.volume, 2)}</TableCell>
                      <TableCell className="text-right font-mono">{fmtPrice(p.openPrice, p.symbol)}</TableCell>
                      <TableCell className="text-right font-mono">{fmtPrice(p.currentPrice, p.symbol)}</TableCell>
                      <TableCell className={`text-right font-mono ${p.profit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {fmtPnl(p.profit)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  )
}

function Metric({
  label, value, trend, trendValue,
}: {
  label: string
  value: string
  trend?: 'up' | 'down'
  trendValue?: string
}) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-lg font-semibold tabular-nums">{value}</div>
      {trendValue && (
        <div className={`text-xs flex items-center gap-1 ${trend === 'up' ? 'text-emerald-600' : 'text-red-600'}`}>
          {trend === 'up' ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          {trendValue}
        </div>
      )}
    </div>
  )
}
