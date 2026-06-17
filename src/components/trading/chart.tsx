'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { SMCPanel } from './smc-panel'
import { MTFPanel } from './mtf-panel'
import { NotConnected } from './not-connected'
import { useRealtime } from '@/hooks/use-realtime'
import { RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'

declare global {
  interface Window {
    TradingView?: any
  }
}

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD']
const TIMEFRAMES: Record<string, string> = {
  'M15': '15',
  'H1': '60',
  'H4': '240',
  'D1': 'D',
  'W1': 'W',
}

export function Chart() {
  const [symbol, setSymbol] = useState('EURUSD')
  const [tf, setTf] = useState('H4')
  const containerRef = useRef<HTMLDivElement>(null)
  const widgetRef = useRef<any>(null)
  const rt = useRealtime([symbol])
  const sidecarOnline = rt.sidecarOnline

  // Load TradingView widget script once
  useEffect(() => {
    if (window.TradingView) return
    const script = document.createElement('script')
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
    script.async = true
    script.onload = () => console.log('[TV] widget script loaded')
    document.head.appendChild(script)
  }, [])

  // Re-create widget when symbol or timeframe changes
  useEffect(() => {
    if (!containerRef.current || !window.TradingView) return
    // Clear previous widget
    containerRef.current.innerHTML = ''
    const widgetContainer = document.createElement('div')
    widgetContainer.className = 'tradingview-widget-container'
    widgetContainer.style.height = '100%'
    widgetContainer.style.width = '100%'
    containerRef.current.appendChild(widgetContainer)

    const widget = document.createElement('div')
    widget.className = 'tradingview-widget-container__widget'
    widget.style.height = '100%'
    widget.style.width = '100%'
    widgetContainer.appendChild(widget)

    new window.TradingView.widget({
      autosize: true,
      symbol: `FX:${symbol}`,
      interval: TIMEFRAMES[tf] || '240',
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      toolbar_bg: '#f1f3f6',
      enable_publishing: false,
      allow_symbol_change: false,
      hide_side_toolbar: true,
      hide_top_toolbar: false,
      studies: ['STD;EMA', 'STD;RSI'],
      container_id: 'tv_chart',
      ...{ height: '100%', width: '100%' },
    })
    // The widget attaches itself to the container
    return () => {
      if (containerRef.current) containerRef.current.innerHTML = ''
    }
  }, [symbol, tf])

  const tick = rt.ticks.find((t) => t.symbol === symbol)

  return (
    <div className="space-y-4">
      {/* Symbol + timeframe selector */}
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Select value={symbol} onValueChange={setSymbol}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {SYMBOLS.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={tf} onValueChange={setTf}>
                <SelectTrigger className="w-24"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.keys(TIMEFRAMES).map((t) => (
                    <SelectItem key={t} value={t}>{t}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {tick && (
                <div className="flex items-center gap-3 ml-2">
                  <div className="text-sm font-mono">
                    <span className="text-emerald-600">{tick.bid.toFixed(symbol.includes('JPY') ? 3 : symbol.startsWith('BTC') || symbol.startsWith('ETH') || symbol.startsWith('XAU') ? 2 : 5)}</span>
                    <span className="text-muted-foreground mx-1">/</span>
                    <span className="text-red-600">{tick.ask.toFixed(symbol.includes('JPY') ? 3 : symbol.startsWith('BTC') || symbol.startsWith('ETH') || symbol.startsWith('XAU') ? 2 : 5)}</span>
                  </div>
                  <Badge variant={tick.changePct >= 0 ? 'default' : 'secondary'}
                    className={cn('text-xs', tick.changePct >= 0 ? 'bg-emerald-600 hover:bg-emerald-600' : 'bg-red-600 hover:bg-red-600 text-white')}>
                    {tick.changePct >= 0 ? '+' : ''}{tick.changePct.toFixed(2)}%
                  </Badge>
                </div>
              )}
            </div>
            <Button variant="ghost" size="sm" onClick={() => setTf(tf)} className="h-8">
              <RefreshCw className="h-3 w-3" />
            </Button>
          </div>
        </CardHeader>
      </Card>

      {/* TradingView chart + SMC panel side by side */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">TradingView Chart — {symbol} {tf}</CardTitle>
          </CardHeader>
          <CardContent>
            <div
              ref={containerRef}
              className="w-full h-[500px] rounded overflow-hidden bg-[#131722]"
              style={{ minHeight: '500px' }}
            />
            <p className="text-[10px] text-muted-foreground mt-2">
              Free TradingView widget — data may be delayed. For real-time, connect MT5 sidecar.
            </p>
          </CardContent>
        </Card>

        <div className="space-y-4">
          {sidecarOnline ? (
            <>
              <MTFPanel symbol={symbol} />
              <SMCPanel symbol={symbol} timeframe={tf} />
            </>
          ) : (
            <NotConnected
              title="SMC + MTF analysis unavailable"
              message="Connect to MT5 to see Smart Money Concepts + multi-timeframe confluence analysis."
            />
          )}
        </div>
      </div>
    </div>
  )
}
