'use client'

import { useEffect, useState } from 'react'
import { io, type Socket } from 'socket.io-client'

type Tick = {
  symbol: string
  bid: number
  ask: number
  spread: number
  time: number
  change: number
  changePct: number
}

type Account = {
  login: number
  server: string
  currency: string
  balance: number
  equity: number
  margin: number
  marginFree: number
  marginLevel: number | null
  leverage: number
  name: string
  company: string
  profit: number
  isDemo: boolean
  connected: boolean
}

type Position = {
  ticket: number
  symbol: string
  type: 'buy' | 'sell'
  volume: number
  openPrice: number
  currentPrice: number
  sl: number | null
  tp: number | null
  profit: number
  swap: number
  openTime: number
  comment: string
  magic: number
}

type RealtimeState = {
  connected: boolean
  ticks: Tick[]
  account: Account | null
  positions: Position[]
  sidecarMode: 'sidecar' | 'mock' | 'error' | 'unknown'
  killSwitchActive: boolean
}

let socket: Socket | null = null

export function useRealtime(symbols: string[] = []): RealtimeState {
  const [state, setState] = useState<RealtimeState>({
    connected: false,
    ticks: [],
    account: null,
    positions: [],
    sidecarMode: 'unknown',
    killSwitchActive: false,
  })

  useEffect(() => {
    // Lazy-init socket with the gateway-friendly query param
    if (!socket) {
      try {
        socket = io('/?XTransformPort=3003', {
          path: '/',
          transports: ['polling'],  // gateway-friendly — websocket upgrade fails through the proxy
        })
      } catch (err) {
        console.error('[useRealtime] socket create error', err)
        return
      }
    }
    const s = socket
    const onConnect = () => setState((p) => ({ ...p, connected: true }))
    const onDisconnect = () => setState((p) => ({ ...p, connected: false }))
    const onTick = (ticks: Tick[]) => setState((p) => ({ ...p, ticks }))
    const onAccount = (data: { account: Account; killSwitchActive?: boolean; sidecar?: { mode: string } }) =>
      setState((p) => ({
        ...p,
        account: data.account,
        killSwitchActive: !!data.killSwitchActive,
        sidecarMode: (data.sidecar?.mode as any) || p.sidecarMode,
      }))
    const onPositions = (positions: Position[]) => setState((p) => ({ ...p, positions }))

    s.on('connect', onConnect)
    s.on('disconnect', onDisconnect)
    s.on('tick', onTick)
    s.on('account', onAccount)
    s.on('positions', onPositions)

    // Subscribe to requested symbols (or all)
    s.emit('subscribe', symbols)

    return () => {
      s.off('connect', onConnect)
      s.off('disconnect', onDisconnect)
      s.off('tick', onTick)
      s.off('account', onAccount)
      s.off('positions', onPositions)
    }
  }, [symbols.join(',')])

  return state
}

export function getSocket() {
  return socket
}
