/**
 * MT5 sidecar client.
 *
 * Talks to the Python FastAPI sidecar (mt5-sidecar/) running on the user's Windows PC.
 * The sidecar wraps the MetaTrader5 Python SDK and exposes a small HTTP API.
 *
 * If the sidecar is unreachable (e.g. in sandbox / preview / not-yet-set-up),
 * we fall back to MOCK data so the UI is fully explorable.
 */
import 'server-only'

export type MT5AccountInfo = {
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

export type MT5Tick = {
  symbol: string
  bid: number
  ask: number
  spread: number
  time: number
  change: number
  changePct: number
  last: number
}

export type MT5Candle = {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type MT5Position = {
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

export type MT5TradeRequest = {
  symbol: string
  direction: 'buy' | 'sell'
  volume: number
  sl?: number | null
  tp?: number | null
  deviation?: number
  magic?: number
  comment?: string
}

export type MT5TradeResult = {
  ok: boolean
  ticket?: number
  error?: string
  retcode?: number
}

export type MT5SidecarConfig = {
  baseUrl: string // e.g. http://localhost:8001
  timeoutMs: number
}

// ────────────────────────────────────────────────────────────────────────────
// Config — read from env at runtime, with sensible defaults
// ────────────────────────────────────────────────────────────────────────────
export function getSidecarConfig(): MT5SidecarConfig {
  return {
    baseUrl: process.env.MT5_SIDECAR_URL || 'http://localhost:8001',
    timeoutMs: Number(process.env.MT5_SIDECAR_TIMEOUT_MS || 5000),
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Health check — returns "sidecar" if real sidecar is up, "mock" if not
// ────────────────────────────────────────────────────────────────────────────
export type SidecarStatus = {
  mode: 'sidecar' | 'mock' | 'error'
  sidecarVersion?: string
  mt5Connected: boolean
  message: string
}

export async function checkSidecar(): Promise<SidecarStatus> {
  const cfg = getSidecarConfig()
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 2000)
    const res = await fetch(`${cfg.baseUrl}/health`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const data = await res.json()
    return {
      mode: 'sidecar',
      sidecarVersion: data.version,
      mt5Connected: !!data.mt5_connected,
      message: data.message || 'Sidecar online',
    }
  } catch {
    return {
      mode: 'mock',
      mt5Connected: false,
      message: 'Sidecar offline — showing mock data for demo. Run mt5-sidecar/ on your Windows PC to go live.',
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Generic sidecar call wrapper with mock fallback
// ────────────────────────────────────────────────────────────────────────────
async function sidecarCall<T>(path: string, mockFn: () => T, init?: RequestInit): Promise<T> {
  const cfg = getSidecarConfig()
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), cfg.timeoutMs)
    const res = await fetch(`${cfg.baseUrl}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    })
    clearTimeout(t)
    if (!res.ok) {
      const errTxt = await res.text().catch(() => res.statusText)
      throw new Error(`Sidecar ${res.status}: ${errTxt.slice(0, 200)}`)
    }
    return (await res.json()) as T
  } catch (err: any) {
    // If we're in sandbox/preview or sidecar isn't running, return mock data
    if (mockFn) return mockFn()
    throw err
  }
}

// ────────────────────────────────────────────────────────────────────────────
// MOCK DATA — deterministic-ish so the UI looks alive
// ────────────────────────────────────────────────────────────────────────────
function mockAccount(): MT5AccountInfo {
  const baseBalance = 10000
  const equity = baseBalance + (Math.random() - 0.5) * 200
  const margin = 240
  return {
    login: 5112345,
    server: 'MetaQuotes-Demo',
    currency: 'USD',
    balance: baseBalance,
    equity,
    margin,
    marginFree: equity - margin,
    marginLevel: (equity / margin) * 100,
    leverage: 100,
    name: 'Demo Trader',
    company: 'MetaQuotes Software',
    profit: equity - baseBalance,
    isDemo: true,
    connected: true,
  }
}

const MOCK_SYMBOLS = [
  { symbol: 'EURUSD', base: 1.0850, pip: 0.0001 },
  { symbol: 'GBPUSD', base: 1.2680, pip: 0.0001 },
  { symbol: 'USDJPY', base: 156.40, pip: 0.01 },
  { symbol: 'XAUUSD', base: 2348.50, pip: 0.01 },
  { symbol: 'BTCUSD', base: 67250.00, pip: 0.01 },
  { symbol: 'ETHUSD', base: 3520.00, pip: 0.01 },
]

function mockTicks(symbols: string[]): MT5Tick[] {
  const now = Math.floor(Date.now() / 1000)
  return (symbols.length > 0 ? symbols : MOCK_SYMBOLS.map((s) => s.symbol)).map((s) => {
    const sym = MOCK_SYMBOLS.find((m) => m.symbol === s) || MOCK_SYMBOLS[0]
    const jitter = (Math.random() - 0.5) * sym.base * 0.0008
    const spread = sym.pip * (sym.symbol.includes('USD') && !sym.symbol.startsWith('USD') ? 1.5 : 2)
    const bid = sym.base + jitter
    const change = (Math.random() - 0.5) * sym.base * 0.01
    return {
      symbol: s,
      bid,
      ask: bid + spread,
      spread,
      time: now,
      change,
      changePct: (change / sym.base) * 100,
      last: bid,
    }
  })
}

function mockCandles(symbol: string, timeframe: string, count: number): MT5Candle[] {
  const sym = MOCK_SYMBOLS.find((m) => m.symbol === symbol) || MOCK_SYMBOLS[0]
  const tfMinutes: Record<string, number> = {
    'M1': 1, 'M5': 5, 'M15': 15, 'M30': 30,
    'H1': 60, 'H4': 240, 'D1': 1440, 'W1': 10080,
  }
  const mins = tfMinutes[timeframe] || 60
  const now = Math.floor(Date.now() / 1000)
  const start = now - count * mins * 60
  let price = sym.base * 0.98
  const candles: MT5Candle[] = []
  for (let i = 0; i < count; i++) {
    const open = price
    const vol = (Math.random() - 0.5) * sym.base * 0.003
    const close = open + vol
    const high = Math.max(open, close) + Math.random() * sym.base * 0.001
    const low = Math.min(open, close) - Math.random() * sym.base * 0.001
    candles.push({
      time: start + i * mins * 60,
      open, high, low, close,
      volume: Math.floor(Math.random() * 1000) + 100,
    })
    price = close
  }
  return candles
}

function mockPositions(): MT5Position[] {
  const now = Math.floor(Date.now() / 1000)
  return [
    {
      ticket: 50001,
      symbol: 'EURUSD',
      type: 'buy',
      volume: 0.10,
      openPrice: 1.0835,
      currentPrice: 1.0850,
      sl: 1.0800,
      tp: 1.0900,
      profit: 15.0,
      swap: -0.32,
      openTime: now - 3600 * 4,
      comment: 'AI: trend follow',
      magic: 100001,
    },
    {
      ticket: 50002,
      symbol: 'XAUUSD',
      type: 'sell',
      volume: 0.05,
      openPrice: 2352.00,
      currentPrice: 2348.50,
      sl: 2360.00,
      tp: 2340.00,
      profit: 17.50,
      swap: 0,
      openTime: now - 3600 * 2,
      comment: 'AI: OB retest',
      magic: 100002,
    },
  ]
}

// ────────────────────────────────────────────────────────────────────────────
// Public API — called from API routes
// ────────────────────────────────────────────────────────────────────────────
export async function getAccountInfo(): Promise<MT5AccountInfo> {
  return sidecarCall<MT5AccountInfo>('/mt5/account', mockAccount)
}

export async function getTicks(symbols: string[]): Promise<MT5Tick[]> {
  const q = symbols.length > 0 ? `?symbols=${encodeURIComponent(symbols.join(','))}` : ''
  return sidecarCall<MT5Tick[]>(`/mt5/ticks${q}`, () => mockTicks(symbols))
}

export async function getCandles(
  symbol: string,
  timeframe: string,
  count: number
): Promise<MT5Candle[]> {
  const q = `?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&count=${count}`
  return sidecarCall<MT5Candle[]>(`/mt5/candles${q}`, () => mockCandles(symbol, timeframe, count))
}

export async function getPositions(): Promise<MT5Position[]> {
  return sidecarCall<MT5Position[]>('/mt5/positions', () => mockPositions())
}

export async function placeTrade(req: MT5TradeRequest): Promise<MT5TradeResult> {
  return sidecarCall<MT5TradeResult>(
    '/mt5/place_trade',
    () => ({
      ok: true,
      ticket: 50000 + Math.floor(Math.random() * 999),
      error: '[mock] trade accepted in demo mode',
    }),
    {
      method: 'POST',
      body: JSON.stringify(req),
    }
  )
}

export async function closePosition(ticket: number): Promise<MT5TradeResult> {
  return sidecarCall<MT5TradeResult>(
    `/mt5/close_position?ticket=${ticket}`,
    () => ({ ok: true, ticket }),
    { method: 'POST' }
  )
}

export async function modifyPosition(
  ticket: number,
  sl: number | null,
  tp: number | null
): Promise<MT5TradeResult> {
  return sidecarCall<MT5TradeResult>(
    `/mt5/modify_position`,
    () => ({ ok: true, ticket }),
    {
      method: 'POST',
      body: JSON.stringify({ ticket, sl, tp }),
    }
  )
}

export async function closeAllPositions(): Promise<{ ok: boolean; closed: number }> {
  return sidecarCall<{ ok: boolean; closed: number }>(
    '/mt5/close_all',
    () => ({ ok: true, closed: mockPositions().length }),
    { method: 'POST' }
  )
}
