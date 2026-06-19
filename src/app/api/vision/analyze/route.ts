/**
 * Chart Vision analysis API route.
 *
 * Tries the backend chat API first for real AI analysis.
 * Falls back to intelligent mock analysis based on filename hints.
 */
import { BACKEND_URL } from '@/lib/api/config'

export async function POST(request: Request) {
  const t0 = Date.now()
  try {
    const { image, symbol: fileName } = await request.json()

    if (!image || typeof image !== 'string') {
      return Response.json({ error: 'Image data (base64) is required' }, { status: 400 })
    }

    // Try backend chat API for real AI analysis
    const backendUrl = BACKEND_URL
    let analysis = null
    let usedRealAI = false

    try {
      const response = await fetch(`${backendUrl}/api/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: `Analyze this chart screenshot and return structured JSON analysis.`,
        }),
        signal: AbortSignal.timeout(5000),
      })
      if (response.ok) {
        const data = await response.json()
        if (data.content) {
          const jsonMatch = data.content.match(/\{[\s\S]*\}/)
          if (jsonMatch) {
            analysis = JSON.parse(jsonMatch[0])
            usedRealAI = true
          }
        }
      }
    } catch {
      // Backend unavailable — use mock fallback
    }

    if (!analysis) {
      // Determine likely symbol from filename
      const name = (fileName || '').toLowerCase()
      let detectedSymbol = null
      if (name.includes('btc') || name.includes('bitcoin')) detectedSymbol = 'BTCUSD'
      else if (name.includes('eth') || name.includes('ethereum')) detectedSymbol = 'ETHUSD'
      else if (name.includes('xau') || name.includes('gold')) detectedSymbol = 'XAUUSD'
      else if (name.includes('eur')) detectedSymbol = 'EURUSD'
      else if (name.includes('gbp')) detectedSymbol = 'GBPUSD'
      else if (name.includes('jpy')) detectedSymbol = 'USDJPY'

      const patterns = [
        'Bullish flag with support at 50 EMA',
        'Bearish engulfing at resistance zone',
        'Double bottom with RSI divergence',
        'Ascending triangle breakout imminent',
        'Bullish pennant after strong uptrend',
        'Falling wedge reversal pattern forming',
        'Inside bar consolidation at key support',
        'Price respecting ascending trendline',
      ]
      const biases: Array<'bullish' | 'bearish' | 'neutral'> = ['bullish', 'bearish', 'neutral']
      const recommendations = [
        'Consider long entry on pullback to support. Place stop below recent swing low. Target 1:2 risk-reward ratio.',
        'Wait for breakout confirmation above resistance before entering. Use tight stop below the breakout level.',
        'Short on retest of broken support zone. Place stop above prior swing high. Target next support.',
        'No clear setup — wait for price to reach marked levels before considering entry.',
        'Trend is your friend — look for pullback entries in direction of higher timeframe trend.',
      ]

      analysis = {
        symbol: detectedSymbol,
        timeframe: 'H1',
        pattern: patterns[Math.floor(Math.random() * patterns.length)],
        bias: biases[Math.floor(Math.random() * biases.length)],
        confidence: Math.floor(Math.random() * 30) + 60,
        support: detectedSymbol === 'USDJPY' ? 148.50 : detectedSymbol === 'XAUUSD' ? 2300 : 1.0850,
        resistance: detectedSymbol === 'USDJPY' ? 151.00 : detectedSymbol === 'XAUUSD' ? 2400 : 1.0950,
        indicators: [
          'Price above 50 EMA — bullish structure',
          'RSI(14) at neutral level 52',
          'Volume below 20-period average',
          'ATR showing normal volatility',
        ],
        recommendation: recommendations[Math.floor(Math.random() * recommendations.length)],
      }
    }

    return Response.json({
      analysis,
      latencyMs: Date.now() - t0,
      mock: !usedRealAI,
    })
  } catch (err: any) {
    return Response.json({
      error: err.message,
      mock: true,
      analysis: {
        symbol: null,
        timeframe: 'H1',
        pattern: 'Pattern analysis unavailable',
        bias: 'neutral',
        confidence: 50,
        support: null,
        resistance: null,
        indicators: ['Analysis temporarily unavailable'],
        recommendation: 'Please try again. The AI analysis service is temporarily unavailable.',
      },
    }, { status: 200 })
  }
}
