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
  connected: boolean          // WebSocket connected to realtime service
  sidecarOnline: boolean      // MT5 sidecar is reachable and MT5 is connected
  sidecarMessage: string | null
  ticks: Tick[]
  account: Account | null
  positions: Position[]
  killSwitchActive: boolean
}

let socket: Socket | null = null

export function useRealtime(symbols: string[] = []): RealtimeState {
  const [state, setState] = useState<RealtimeState>({
    connected: false,
    sidecarOnline: false,
    sidecarMessage: null,
    ticks: [],
    account: null,
    positions: [],
    killSwitchActive: false,
  })

  useEffect(() => {
    if (!socket) {
      socket = io('/?XTransformPort=3003', {
        path: '/',
        transports: ['polling'],
      })
    }
    const s = socket
    const onConnect = () => setState((p) => ({ ...p, connected: true }))
    const onDisconnect = () => setState((p) => ({ ...p, connected: false }))
    const onTick = (ticks: Tick[]) => setState((p) => ({ ...p, ticks, sidecarOnline: true, sidecarMessage: null }))
    const onAccount = (data: { account: Account; killSwitchActive?: boolean }) =>
      setState((p) => ({
        ...p,
        account: data.account,
        killSwitchActive: !!data.killSwitchActive,
        sidecarOnline: true,
        sidecarMessage: null,
      }))
    const onPositions = (positions: Position[]) =>
      setState((p) => ({ ...p, positions, sidecarOnline: true }))
    const onOffline = (data: { message?: string }) =>
      setState((p) => ({
        ...p,
        sidecarOnline: false,
        sidecarMessage: data?.message || 'MT5 sidecar offline',
        ticks: [],
        positions: [],
      }))
    const onOnline = () =>
      setState((p) => ({ ...p, sidecarOnline: true, sidecarMessage: null }))

    s.on('connect', onConnect)
    s.on('disconnect', onDisconnect)
    s.on('tick', onTick)
    s.on('account', onAccount)
    s.on('positions', onPositions)
    s.on('offline', onOffline)
    s.on('online', onOnline)

    s.emit('subscribe', symbols)

    return () => {
      s.off('connect', onConnect)
      s.off('disconnect', onDisconnect)
      s.off('tick', onTick)
      s.off('account', onAccount)
      s.off('positions', onPositions)
      s.off('offline', onOffline)
      s.off('online', onOnline)
    }
  }, [symbols.join(',')])

  return state
}

export function getSocket() {
  return socket
}
