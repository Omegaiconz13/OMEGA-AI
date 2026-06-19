'use client'

import { useEffect, useState, useRef, useCallback } from 'react'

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

export type RealtimeState = {
  connected: boolean          // WebSocket connected to backend
  sidecarOnline: boolean      // MT5 backend is reachable and MT5 is connected
  sidecarMessage: string | null
  ticks: Tick[]
  account: Account | null
  positions: Position[]
  killSwitchActive: boolean
}

const WS_URL = process.env.NEXT_PUBLIC_WS_URL || 'ws://127.0.0.1:8765/api/ws'

// ────────────────────────────────────────────────────────────────────────────
// Singleton WebSocket connection + polling — shared by all hook instances
// ────────────────────────────────────────────────────────────────────────────

type Listener = (state: RealtimeState) => void

let sharedState: RealtimeState = {
  connected: false,
  sidecarOnline: false,
  sidecarMessage: null,
  ticks: [],
  account: null,
  positions: [],
  killSwitchActive: false,
}

let listeners: Set<Listener> = new Set()
let ws: WebSocket | null = null
let reconnectTimer: ReturnType<typeof setTimeout> | null = null
let pollInterval: ReturnType<typeof setInterval> | null = null
let connectionAttempts = 0
const MAX_RECONNECT_DELAY = 15000

function notifyListeners() {
  listeners.forEach((fn) => fn(sharedState))
}

function updateState(patch: Partial<RealtimeState>) {
  sharedState = { ...sharedState, ...patch }
  notifyListeners()
}

function connectWebSocket() {
  if (ws?.readyState === WebSocket.OPEN || ws?.readyState === WebSocket.CONNECTING) return

  try {
    ws = new WebSocket(WS_URL)

    ws.onopen = () => {
      connectionAttempts = 0
      updateState({ connected: true })
    }

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(event.data)
        switch (msg.type) {
          case 'account':
            updateState({
              account: msg.data,
              sidecarOnline: true,
              sidecarMessage: null,
              killSwitchActive: !!msg.data?.killSwitchActive,
            })
            break
          case 'positions':
            updateState({ positions: msg.data || [], sidecarOnline: true })
            break
          case 'trade':
            // Refresh positions on trade update
            break
          case 'pong':
            break
        }
      } catch {
        // Ignore malformed messages
      }
    }

    ws.onclose = () => {
      updateState({ connected: false })
      scheduleReconnect()
    }

    ws.onerror = () => {
      // onclose will fire after onerror
    }
  } catch {
    scheduleReconnect()
  }
}

function scheduleReconnect() {
  if (reconnectTimer) clearTimeout(reconnectTimer)
  connectionAttempts++
  const delay = Math.min(1000 * Math.pow(2, connectionAttempts), MAX_RECONNECT_DELAY)
  reconnectTimer = setTimeout(connectWebSocket, delay)
}

function startPolling() {
  if (pollInterval) return
  pollInterval = setInterval(async () => {
    try {
      const res = await fetch('/api/mt5/account')
      if (res.ok) {
        const data = await res.json()
        updateState({ account: data, sidecarOnline: true, sidecarMessage: null })
      }
    } catch {
      // Polling fallback silent — WebSocket is primary channel
    }
    try {
      const res = await fetch('/api/mt5/positions')
      if (res.ok) {
        const data = await res.json()
        const positions = data?.positions || data || []
        if (Array.isArray(positions)) {
          updateState({ positions })
        }
      }
    } catch {
      // Polling fallback silent
    }
  }, 10000)
}

function startSingleton() {
  connectWebSocket()
  startPolling()
}

function stopSingleton() {
  if (ws) {
    ws.close()
    ws = null
  }
  if (reconnectTimer) {
    clearTimeout(reconnectTimer)
    reconnectTimer = null
  }
  if (pollInterval) {
    clearInterval(pollInterval)
    pollInterval = null
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Hook — subscribes to the singleton state
// ────────────────────────────────────────────────────────────────────────────

let singletonStarted = false

export function useRealtime(_symbols: string[] = []): RealtimeState {
  const [state, setState] = useState<RealtimeState>(sharedState)

  useEffect(() => {
    // Start singleton on first hook mount
    if (!singletonStarted) {
      singletonStarted = true
      startSingleton()
    }

    // Subscribe to shared state
    const listener: Listener = (newState) => setState(newState)
    listeners.add(listener)

    return () => {
      listeners.delete(listener)
      // Stop singleton when last hook unmounts
      if (listeners.size === 0) {
        singletonStarted = false
        stopSingleton()
      }
    }
  }, [])

  return state
}
