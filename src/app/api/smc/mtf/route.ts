import { NextRequest, NextResponse } from 'next/server'
import { getSMCAnalysis } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const { searchParams } = new URL(req.url)
    const symbol = searchParams.get('symbol') || 'EURUSD'
    const timeframes = ['W1', 'D1', 'H4', 'H1', 'M15']

    const results = await Promise.all(
      timeframes.map((tf) => getSMCAnalysis(symbol, tf, 200).catch(() => null))
    )

    const matrix = timeframes.map((tf, i) => {
      const r = results[i]
      if (!r) return { timeframe: tf, bias: 'unknown', error: true }
      const lastEvent = r.bos_choch[r.bos_choch.length - 1]
      const retr = r.retracement
      let bias: 'bullish' | 'bearish' | 'neutral' = 'neutral'
      if (lastEvent) bias = lastEvent.direction as 'bullish' | 'bearish'
      if (retr && retr.direction !== 'none' && retr.direction !== bias && retr.current_pct > 70) {
        bias = 'neutral'
      }
      return {
        timeframe: tf,
        bias,
        lastClose: r.lastClose,
        latestBOSChoCH: lastEvent,
        activeOBs: r.order_blocks.filter((o) => !o.mitigated).slice(-2),
        activeFVGs: r.fvg.filter((f) => !f.mitigated).slice(-2),
        retracement: retr,
        mock: false,
      }
    })

    const bullCount = matrix.filter((m) => m.bias === 'bullish').length
    const bearCount = matrix.filter((m) => m.bias === 'bearish').length
    const maxAgree = Math.max(bullCount, bearCount)
    const confluenceScore = Math.round((maxAgree / timeframes.length) * 100)
    const overallBias = bullCount > bearCount ? 'bullish' : bearCount > bullCount ? 'bearish' : 'neutral'

    return {
      symbol,
      matrix,
      summary: {
        bullishCount: bullCount,
        bearishCount: bearCount,
        neutralCount: matrix.filter((m) => m.bias === 'neutral').length,
        confluenceScore,
        overallBias,
        recommendation:
          confluenceScore >= 80 ? 'high-confluence setup — proceed if other checks pass'
          : confluenceScore >= 60 ? 'moderate confluence — proceed with caution'
          : 'low confluence — wait for better alignment',
      },
    }
  })
}
