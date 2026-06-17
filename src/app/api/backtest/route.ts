import { NextRequest, NextResponse } from 'next/server'
import { runBacktest, type BacktestConfig } from '@/lib/backtest/engine'
import { getStrategyManifest } from '@/lib/strategies/manifest'
import { getCandles, getSMCAnalysis, type Candle } from '@/lib/mt5/client'
import { logAudit } from '@/lib/risk/engine'
import { withSidecarError, isSidecarOfflineResponse } from '@/lib/api/helpers'

export const runtime = 'nodejs'
export const maxDuration = 60

export async function POST(req: NextRequest) {
  return withSidecarError(async () => {
    const t0 = Date.now()
    const body = await req.json()
    const strategyId = body.strategyId as string
    const symbol = body.symbol as string
    const timeframe = (body.timeframe as string) || 'H1'
    const count = Math.min(1000, Math.max(100, body.count || 500))
    const params = body.params || {}
    const initialBalance = body.initialBalance || 10000
    const riskPerTradePct = body.riskPerTradePct || 1.0
    const spread = body.spread || 0.0002
    const commissionPerLot = body.commissionPerLot || 7.0
    const slippage = body.slippage || 0
    const walkForward = body.walkForward || undefined

    const manifest = getStrategyManifest(strategyId)
    if (!manifest) {
      return NextResponse.json({ error: `Unknown strategy: ${strategyId}` }, { status: 400 })
    }

    // Merge default params with overrides
    const mergedParams = { ...manifest.defaultParams, ...params }

    // Fetch candles from MT5
    const candles: Candle[] = await getCandles(symbol, timeframe, count)
    if (candles.length < 50) {
      return NextResponse.json({ error: 'Not enough candles from MT5' }, { status: 400 })
    }

    // For SMC strategy, fetch real SMC analysis from sidecar (no fabrication)
    if (strategyId === 'smc_ob_retest') {
      try {
        const smcData = await getSMCAnalysis(symbol, timeframe, count, Number(mergedParams.swingLength) || 10)
        mergedParams.__smcData = smcData
      } catch (err) {
        // SMC analysis failed — backtest will run with no SMC signals
        console.warn('[backtest] SMC analysis fetch failed:', err)
      }
    }

    const cfg: BacktestConfig = {
      strategyId,
      symbol,
      timeframe,
      params: mergedParams,
      candles,
      initialBalance,
      riskPerTradePct,
      spread,
      commissionPerLot,
      slippage,
      walkForward,
    }

    const result = runBacktest(cfg)

    await logAudit({
      category: 'tool',
      action: 'backtest.run',
      payloadJson: JSON.stringify({
        strategyId, symbol, timeframe, count,
        trades: result.metrics.totalTrades,
        netPct: result.metrics.netProfitPct,
        walkForwardVerdict: result.walkForward?.verdict,
      }),
      outcome: 'success',
      durationMs: Date.now() - t0,
    })

    return result
  })
}
