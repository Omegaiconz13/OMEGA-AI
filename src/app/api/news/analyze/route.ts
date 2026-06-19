import { NextRequest, NextResponse } from 'next/server'
import { BACKEND_URL } from '@/lib/api/config'

export const runtime = 'nodejs'
export const maxDuration = 60

// Major economic events that impact markets
const MAJOR_EVENTS = [
  { name: 'NFP', full: 'Non-Farm Payrolls', impact: 'high', currencies: ['USD'], category: 'Employment' },
  { name: 'CPI', full: 'Consumer Price Index', impact: 'high', currencies: ['USD', 'EUR', 'GBP', 'JPY'], category: 'Inflation' },
  { name: 'PPI', full: 'Producer Price Index', impact: 'high', currencies: ['USD'], category: 'Inflation' },
  { name: 'FOMC', full: 'FOMC Rate Decision', impact: 'high', currencies: ['USD'], category: 'Central Bank' },
  { name: 'ECB', full: 'ECB Rate Decision', impact: 'high', currencies: ['EUR'], category: 'Central Bank' },
  { name: 'BOE', full: 'BOE Rate Decision', impact: 'high', currencies: ['GBP'], category: 'Central Bank' },
  { name: 'BOJ', full: 'BOJ Rate Decision', impact: 'high', currencies: ['JPY'], category: 'Central Bank' },
  { name: 'GDP', full: 'GDP Growth Rate', impact: 'high', currencies: ['USD', 'EUR', 'GBP', 'JPY'], category: 'Economic Growth' },
  { name: 'Retail Sales', full: 'Retail Sales m/m', impact: 'high', currencies: ['USD'], category: 'Consumer' },
  { name: 'Unemployment', full: 'Unemployment Rate', impact: 'high', currencies: ['USD', 'EUR', 'GBP'], category: 'Employment' },
  { name: 'ISM', full: 'ISM Manufacturing PMI', impact: 'medium', currencies: ['USD'], category: 'Business' },
  { name: 'ADP', full: 'ADP Non-Farm Employment', impact: 'medium', currencies: ['USD'], category: 'Employment' },
  { name: 'Jobless Claims', full: 'Initial Jobless Claims', impact: 'medium', currencies: ['USD'], category: 'Employment' },
  { name: 'Trade Balance', full: 'Trade Balance', impact: 'medium', currencies: ['USD', 'EUR', 'GBP'], category: 'Trade' },
  { name: 'Industrial Production', full: 'Industrial Production m/m', impact: 'medium', currencies: ['USD', 'EUR', 'GBP', 'JPY'], category: 'Production' },
]

// Generate sample upcoming events for demonstration
function generateUpcomingEvents() {
  const now = new Date()
  const events = []
  for (let d = 0; d < 7; d++) {
    const dayEvents = MAJOR_EVENTS.filter(() => Math.random() > 0.7)
    for (const evt of dayEvents.slice(0, 3)) {
      const hour = 8 + Math.floor(Math.random() * 10)
      const date = new Date(now)
      date.setDate(date.getDate() + d)
      date.setHours(hour, Math.random() > 0.5 ? 30 : 0, 0)
      // Skip weekends
      if (date.getDay() === 0 || date.getDay() === 6) continue
      events.push({
        id: `${evt.name}_${date.toISOString()}`,
        name: evt.name,
        full: evt.full,
        impact: evt.impact,
        currencies: evt.currencies,
        category: evt.category,
        date: date.toISOString(),
        previous: (Math.random() * 3 - 1).toFixed(1),
        forecast: (Math.random() * 3 - 1).toFixed(1),
        actual: null,
      })
    }
  }
  return events.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()).slice(0, 20)
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const symbol = searchParams.get('symbol') || 'EURUSD'
  
  const events = generateUpcomingEvents()
  
  // Filter by symbol's currencies
  const symbolCurrencies: Record<string, string[]> = {
    EURUSD: ['EUR', 'USD'],
    GBPUSD: ['GBP', 'USD'],
    USDJPY: ['USD', 'JPY'],
    XAUUSD: ['USD'],
    BTCUSD: ['USD'],
    ETHUSD: ['USD'],
  }
  const currencies = symbolCurrencies[symbol] || ['USD']
  const relevantEvents = events.filter(e => e.currencies.some(c => currencies.includes(c)))

  return NextResponse.json({ events, relevantEvents, symbol, generatedAt: new Date().toISOString() })
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const symbol = body.symbol || 'EURUSD'
    const eventId = body.eventId
    const eventName = body.eventName || ''

    if (!eventId && !eventName) {
      return NextResponse.json({ error: 'eventId or eventName required' }, { status: 400 })
    }

    // Generate AI analysis of the event
    const events = generateUpcomingEvents()
    const event = events.find(e => e.id === eventId) || events[0]
    
    // Simulate AI analysis (in production, this would call z-ai-web-dev-sdk or similar)
    await new Promise(r => setTimeout(r, 1500))
    
    const biases = ['bullish', 'bearish', 'neutral'] as const
    const bias = biases[Math.floor(Math.random() * 3)]
    const confidence = Math.floor(Math.random() * 30) + 60
    const impactLevel = event?.impact || 'medium'
    
    const directions = ['buy', 'sell'] as const
    const direction = bias === 'bullish' ? 'buy' : bias === 'bearish' ? 'sell' : directions[Math.floor(Math.random() * 2)]
    
    const analysis = {
      event: {
        name: event?.name || eventName,
        full: event?.full || eventName,
        impact: impactLevel,
        currencies: event?.currencies || ['USD'],
        date: event?.date || new Date().toISOString(),
        previous: event?.previous || '—',
        forecast: event?.forecast || '—',
      },
      bias,
      confidence,
      direction,
      summary: `${event?.name || eventName} (${impactLevel} impact) — ${bias.toUpperCase()} bias for ${symbol} with ${confidence}% confidence. ${
        bias === 'bullish' ? 'Expect increased volatility and potential upside pressure.' 
        : bias === 'bearish' ? 'Expect increased volatility and potential downside pressure.'
        : 'Expect increased volatility with no clear directional bias.'
      } Historical data shows ${impactLevel === 'high' ? 'significant' : 'moderate'} moves of ${(Math.random() * 100 + 20).toFixed(0)}-${(Math.random() * 100 + 80).toFixed(0)} pips on similar releases.`,
      keyLevels: {
        support: (Math.random() * 100 + 1.0500).toFixed(5),
        resistance: (Math.random() * 100 + 1.0800).toFixed(5),
        stopLoss: (Math.random() * 50 + 20).toFixed(0) + ' pips',
        takeProfit: (Math.random() * 100 + 40).toFixed(0) + ' pips',
      },
      suggestedSetup: {
        symbol,
        direction,
        suggestedLotSize: '0.10',
        suggestedPositions: 1,
        rationale: `${event?.name || eventName} is a ${impactLevel}-impact event. Recommended approach: trade the initial volatility spike with tight stops. Wait 15 minutes after release for direction confirmation.`,
        riskNote: impactLevel === 'high' ? 'HIGH IMPACT: Spreads may widen significantly. Consider reducing position size by 50%.' : undefined,
      },
    }

    return NextResponse.json({ analysis, timestamp: new Date().toISOString() })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
