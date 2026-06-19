/**
 * Custom Strategies API — CRUD for user-created strategies, EAs, and indicators.
 * All data is persisted to the CustomStrategy table via Prisma.
 */
import { NextRequest, NextResponse } from 'next/server'
import { db } from '@/lib/db'

export const runtime = 'nodejs'

export async function GET() {
  try {
    const strategies = await db.customStrategy.findMany({
      orderBy: { createdAt: 'desc' },
    })
    return NextResponse.json({
      strategies: strategies.map(s => ({
        ...s,
        params: JSON.parse(s.paramsJson || '{}'),
        backtestResults: s.backtestResultsJson ? JSON.parse(s.backtestResultsJson) : null,
      }))
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message, strategies: [] }, { status: 500 })
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()
    const { name, type, description, symbol, timeframe, params } = body

    if (!name || !type) {
      return NextResponse.json({ error: 'name and type are required' }, { status: 400 })
    }
    if (!['strategy', 'ea', 'indicator'].includes(type)) {
      return NextResponse.json({ error: 'type must be strategy, ea, or indicator' }, { status: 400 })
    }

    const strategy = await db.customStrategy.create({
      data: {
        name,
        type,
        description: description || '',
        symbol: symbol || null,
        timeframe: timeframe || null,
        status: 'active',
        paramsJson: JSON.stringify(params || {}),
      },
    })

    return NextResponse.json({
      ok: true,
      strategy: {
        ...strategy,
        params: JSON.parse(strategy.paramsJson),
        backtestResults: null,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const body = await req.json()
    const { id, ...updates } = body
    if (!id) return NextResponse.json({ error: 'id required' }, { status: 400 })

    const data: any = {}
    if (updates.name !== undefined) data.name = updates.name
    if (updates.type !== undefined) data.type = updates.type
    if (updates.description !== undefined) data.description = updates.description
    if (updates.symbol !== undefined) data.symbol = updates.symbol
    if (updates.timeframe !== undefined) data.timeframe = updates.timeframe
    if (updates.status !== undefined) data.status = updates.status
    if (updates.params !== undefined) data.paramsJson = JSON.stringify(updates.params)
    if (updates.backtestResults !== undefined) data.backtestResultsJson = JSON.stringify(updates.backtestResults)

    const strategy = await db.customStrategy.update({
      where: { id },
      data,
    })

    return NextResponse.json({
      ok: true,
      strategy: {
        ...strategy,
        params: JSON.parse(strategy.paramsJson),
        backtestResults: strategy.backtestResultsJson ? JSON.parse(strategy.backtestResultsJson) : null,
      },
    })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url)
    const id = searchParams.get('id')
    if (!id) return NextResponse.json({ error: 'id query param required' }, { status: 400 })

    await db.customStrategy.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 })
  }
}
