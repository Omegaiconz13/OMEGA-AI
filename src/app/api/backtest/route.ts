import { NextRequest, NextResponse } from 'next/server'
import { getBackendConfig } from '@/lib/mt5/client'

export const runtime = 'nodejs'
export const maxDuration = 60

// Pure TS backtest engine — runs locally without the Python backend
import { runBacktest } from '@/lib/backtest/engine'
import type { Candle } from '@/lib/strategies/generators'
import { SIGNAL_GENERATORS } from '@/lib/strategies/generators'

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { strategyId, symbol, timeframe = 'H1', count = 500, params = {}, initialBalance = 10000, riskPerTradePct = 1.0, walkForward, spread = 0.0002, commissionPerLot = 7.0, slippage = 0.0001 } = body

    // Validate strategy exists
    if (!SIGNAL_GENERATORS[strategyId]) {
      return NextResponse.json(
        { error: `Unknown strategy: ${strategyId}. Available: ${Object.keys(SIGNAL_GENERATORS).join(', ')}` },
        { status: 400 }
      )
    }

    // Fetch candles from MT5 backend
    const cfg = getBackendConfig()
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 15000)
    const barCount = Math.min(1000, Math.max(100, Number(count) || 500))

    let candles: Candle[] = []
    try {
      const res = await fetch(
        `${cfg.baseUrl}/api/chart/${encodeURIComponent(symbol)}?timeframe=${timeframe}&bars=${barCount}`,
        { signal: ctrl.signal }
      )
      clearTimeout(t)
      if (res.ok) {
        const data = await res.json()
        const raw = data.data || data.candles || data
        if (Array.isArray(raw)) {
          candles = raw.map((c: any) => ({
            time: typeof c.time === 'number' ? c.time : (typeof c.time === 'string' ? parseInt(c.time) : 0),
            open: Number(c.open) || 0,
            high: Number(c.high) || 0,
            low: Number(c.low) || 0,
            close: Number(c.close) || 0,
            volume: Number(c.volume) || 0,
          }))
        }
      }
    } catch {
      return NextResponse.json({ error: 'Cannot fetch candle data from MT5 backend. Is the backend running on port 8765?' }, { status: 503 })
    }

    if (candles.length < 30) {
      return NextResponse.json({ error: `Not enough candles (${candles.length}) — need at least 30` }, { status: 400 })
    }

    // Fetch SMC data if this is the SMC strategy
    let smcData: any = undefined
    if (strategyId === 'smc_ob_retest') {
      try {
        const smcRes = await fetch(`${cfg.baseUrl}/api/analysis/smc`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ symbol, timeframe, count: barCount }),
          signal: AbortSignal.timeout(10000),
        })
        if (smcRes.ok) {
          const raw = await smcRes.json()
          smcData = {
            order_blocks: raw.order_blocks?.recent || [],
            bos_choch: raw.bos_choch || [],
            fvg: raw.fair_value_gaps?.recent || [],
          }
        }
      } catch {
        // SMC data unavailable — strategy will return no signals
      }
    }

    // Merge SMC data into params
    const mergedParams = { ...params }
    if (smcData) (mergedParams as any).__smcData = smcData

    // Run backtest
    const result = runBacktest({
      strategyId,
      symbol,
      timeframe,
      params: mergedParams,
      candles,
      initialBalance: Number(initialBalance) || 10000,
      riskPerTradePct: Number(riskPerTradePct) || 1.0,
      spread: Number(spread) || 0.0002,
      commissionPerLot: Number(commissionPerLot) || 7.0,
      slippage: Number(slippage) || 0.0001,
      walkForward: walkForward ? {
        trainWindow: Number(walkForward.trainWindow) || 200,
        testWindow: Number(walkForward.testWindow) || 100,
      } : undefined,
    })

    return NextResponse.json(result)
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Backtest failed' },
      { status: 500 }
    )
  }
}
