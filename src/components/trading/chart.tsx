'use client'

import { useState, useEffect, useRef } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { SMCPanel } from './smc-panel'
import { MTFPanel } from './mtf-panel'
import { NotConnected } from './not-connected'
import { useRealtime } from '@/hooks/use-realtime'
import { cn } from '@/lib/utils'

const SYMBOLS = ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD']
const TIMEFRAMES: Record<string, string> = {
  'M15': '15',
  'H1': '60',
  'H4': '240',
  'D1': 'D',
  'W1': 'W',
}

// Map our symbols to TradingView-compatible symbols
const TV_SYMBOL_MAP: Record<string, string> = {
  'EURUSD': 'FX:EURUSD',
  'GBPUSD': 'FX:GBPUSD',
  'USDJPY': 'FX:USDJPY',
  'XAUUSD': 'OANDA:XAUUSD',
  'BTCUSD': 'BITSTAMP:BTCUSD',
  'ETHUSD': 'BITSTAMP:ETHUSD',
}

/**
 * TradingView embed widget — shows REAL candlestick data from TradingView's free feed.
 * Uses the embed-widget-advanced-chart.js script which reads its own innerHTML as JSON config.
 */
function TradingViewWidget({ symbol, timeframe, height = 500, hideToolbar = false }: {
  symbol: string
  timeframe: string
  height?: number
  hideToolbar?: boolean
}) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!containerRef.current) return
    containerRef.current.innerHTML = ''

    const widgetContainer = document.createElement('div')
    widgetContainer.className = 'tradingview-widget-container'
    widgetContainer.style.height = '100%'
    widgetContainer.style.width = '100%'
    containerRef.current.appendChild(widgetContainer)

    const widgetDiv = document.createElement('div')
    widgetDiv.className = 'tradingview-widget-container__widget'
    widgetDiv.style.height = '100%'
    widgetDiv.style.width = '100%'
    widgetContainer.appendChild(widgetDiv)

    const script = document.createElement('script')
    script.src = 'https://s3.tradingview.com/external-embedding/embed-widget-advanced-chart.js'
    script.async = true
    script.type = 'text/javascript'
    script.innerHTML = JSON.stringify({
      autosize: true,
      symbol: TV_SYMBOL_MAP[symbol] || `FX:${symbol}`,
      interval: TIMEFRAMES[timeframe] || '240',
      timezone: 'Etc/UTC',
      theme: 'dark',
      style: '1',
      locale: 'en',
      enable_publishing: false,
      hide_side_toolbar: true,
      hide_top_toolbar: hideToolbar,
      hide_legend: false,
      save_image: false,
      allow_symbol_change: true,
      studies: hideToolbar ? [] : ['STD;EMA', 'STD;RSI'],
      background_color: '#131722',
      grid_color: 'rgba(255,255,255,0.05)',
    })
    widgetContainer.appendChild(script)

    return () => {
      if (containerRef.current) containerRef.current.innerHTML = ''
    }
  }, [symbol, timeframe, hideToolbar])

  return (
    <div
      ref={containerRef}
      className="w-full rounded overflow-hidden"
      style={{ height: `${height}px`, minHeight: `${height}px` }}
    />
  )
}

export function Chart() {
  const [symbol, setSymbol] = useState('EURUSD')
  const [tf, setTf] = useState('H4')
  const rt = useRealtime([symbol])
  const sidecarOnline = rt.sidecarOnline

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
              {tick && sidecarOnline && (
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
            <TradingViewWidget symbol={symbol} timeframe={tf} height={500} />
            <p className="text-[10px] text-muted-foreground mt-2">
              Real-time data from TradingView. For MT5 data (SMC analysis, multi-timeframe confluence), connect the sidecar.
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

      {/* Mini watchlist charts — always visible (TradingView free data) */}
      <div>
        <h3 className="text-sm font-medium text-muted-foreground mb-3">Watchlist Mini Charts</h3>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {SYMBOLS.map((s) => (
            <Card key={s}>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">{s}</CardTitle>
              </CardHeader>
              <CardContent>
                <TradingViewWidget symbol={s} timeframe="H1" height={200} hideToolbar />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </div>
  )
}
