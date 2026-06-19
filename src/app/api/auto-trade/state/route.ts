import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

const DEFAULT_STATE = {
  enabled: false,
  activeStrategiesJson: '["macd_ema_trend"]',
  symbolsJson: '["EURUSD","GBPUSD","USDJPY","XAUUSD","BTCUSD","ETHUSD"]',
  scanIntervalSec: 300,
  maxSignalsPerDay: 20,
  signalsToday: 0,
  tradesToday: 0,
}

function formatState(row: any) {
  return {
    enabled: row.enabled ?? false,
    activeStrategies: JSON.parse(row.activeStrategiesJson || '[]'),
    symbols: JSON.parse(row.symbolsJson || '[]'),
    scanIntervalSec: row.scanIntervalSec ?? 300,
    lastScanAt: row.lastScanAt ? row.lastScanAt.toISOString() : null,
    lastSignalAt: row.lastSignalAt ? row.lastSignalAt.toISOString() : null,
    signalsToday: row.signalsToday ?? 0,
    tradesToday: row.tradesToday ?? 0,
    maxSignalsPerDay: row.maxSignalsPerDay ?? 20,
  }
}

export async function GET() {
  try {
    let row = await db.autoTradeState.findUnique({ where: { id: 'default' } })
    if (!row) {
      row = await db.autoTradeState.create({
        data: { id: 'default', ...DEFAULT_STATE },
      })
    }
    return NextResponse.json(formatState(row))
  } catch (err: any) {
    return NextResponse.json({
      enabled: false,
      activeStrategies: ['macd_ema_trend'],
      symbols: ['EURUSD', 'GBPUSD', 'USDJPY', 'XAUUSD', 'BTCUSD', 'ETHUSD'],
      scanIntervalSec: 300,
      lastScanAt: null,
      lastSignalAt: null,
      signalsToday: 0,
      tradesToday: 0,
      maxSignalsPerDay: 20,
    })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const data: any = {}
    if (body.enabled !== undefined) data.enabled = Boolean(body.enabled)
    if (body.activeStrategies !== undefined) data.activeStrategiesJson = JSON.stringify(body.activeStrategies)
    if (body.symbols !== undefined) data.symbolsJson = JSON.stringify(body.symbols)
    if (body.scanIntervalSec !== undefined) data.scanIntervalSec = body.scanIntervalSec
    if (body.signalsToday !== undefined) data.signalsToday = body.signalsToday
    if (body.tradesToday !== undefined) data.tradesToday = body.tradesToday
    if (body.maxSignalsPerDay !== undefined) data.maxSignalsPerDay = body.maxSignalsPerDay
    if (body.lastScanAt !== undefined) data.lastScanAt = body.lastScanAt ? new Date(body.lastScanAt) : null
    if (body.lastSignalAt !== undefined) data.lastSignalAt = body.lastSignalAt ? new Date(body.lastSignalAt) : null

    const row = await db.autoTradeState.upsert({
      where: { id: 'default' },
      create: { id: 'default', ...DEFAULT_STATE, ...data },
      update: data,
    })

    return NextResponse.json(formatState(row))
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function POST() {
  // Reset daily counters
  const row = await db.autoTradeState.upsert({
    where: { id: 'default' },
    create: { id: 'default', ...DEFAULT_STATE, signalsToday: 0, tradesToday: 0 },
    update: { signalsToday: 0, tradesToday: 0 },
  })
  return NextResponse.json(formatState(row))
}
