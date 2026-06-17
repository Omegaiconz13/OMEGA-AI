/**
 * MT5 sidecar client.
 *
 * Talks to the Python FastAPI sidecar (mt5-sidecar/) running on the user's Windows PC.
 * The sidecar wraps the MetaTrader5 Python SDK and exposes HTTP endpoints that return
 * the metatrader-mcp-server envelope: { error, message, data }.
 *
 * NO MOCK DATA. If the sidecar is unreachable or MT5 isn't connected, this throws.
 * UI components must handle the thrown error and show "Not connected" states.
 */
import 'server-only'

export type SidecarError = {
  sidecar: true
  status: number
  message: string
  mt5Connected: boolean
}

export function isSidecarError(err: unknown): err is SidecarError {
  return typeof err === 'object' && err !== null && (err as any).sidecar === true
}

export function makeSidecarError(status: number, message: string, mt5Connected = false): SidecarError {
  return { sidecar: true, status, message, mt5Connected }
}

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
  price?: number
  error?: string
  retcode?: number
}

export type MT5SidecarConfig = {
  baseUrl: string
  timeoutMs: number
}

export type MT5SymbolInfo = {
  symbol: string
  digits: number
  point: number
  tickSize: number
  tickValue: number
  volumeMin: number
  volumeMax: number
  volumeStep: number
  spread: number
  stopsLevel: number
  bid: number
  ask: number
  visible: boolean
  connected: boolean
}

export type MT5NewsEvent = {
  event_id: string
  time: string
  country: string
  importance: number
  impact: string
}

export type MT5NewsResult = {
  symbol: string
  currencies: string[]
  window_minutes: number
  events: MT5NewsEvent[]
  blocked: boolean
}

export type MT5ClosePoint = {
  time: number
  close: number
}

export type SMCEvent = {
  time: string
  direction: 'bullish' | 'bearish' | 'none'
  level?: number | null
  top?: number
  bottom?: number
  volume?: number
  percentage?: number
  mitigated?: boolean
  swept?: boolean
  kind?: string
  type?: string
}

export type SMCAnalysisResult = {
  symbol: string
  timeframe: string
  count: number
  lastTime: string
  lastClose: number
  swings: SMCEvent[]
  bos_choch: SMCEvent[]
  fvg: SMCEvent[]
  order_blocks: SMCEvent[]
  liquidity: SMCEvent[]
  retracement: {
    direction: string
    current_pct: number
    deepest_pct: number
  } | null
  mock: boolean
  error?: string
}

// ────────────────────────────────────────────────────────────────────────────
// Config — read from env at runtime
// ────────────────────────────────────────────────────────────────────────────
export function getSidecarConfig(): MT5SidecarConfig {
  return {
    baseUrl: process.env.MT5_SIDECAR_URL || 'http://localhost:8001',
    timeoutMs: Number(process.env.MT5_SIDECAR_TIMEOUT_MS || 10000),
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Health check — returns the actual sidecar + MT5 connection state
// ────────────────────────────────────────────────────────────────────────────
export type SidecarStatus = {
  mode: 'sidecar' | 'offline'
  sidecarVersion?: string
  mt5Available?: boolean
  smcAvailable?: boolean
  mt5Connected: boolean
  login?: number | null
  server?: string | null
  lastError?: string | null
  message: string
}

export async function checkSidecar(): Promise<SidecarStatus> {
  const cfg = getSidecarConfig()
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 2000)
    const res = await fetch(`${cfg.baseUrl}/health`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) {
      return {
        mode: 'offline',
        mt5Connected: false,
        message: `Sidecar returned HTTP ${res.status}`,
      }
    }
    const data = await res.json()
    return {
      mode: 'sidecar',
      sidecarVersion: data.version,
      mt5Available: data.mt5_available,
      smcAvailable: data.smc_available,
      mt5Connected: !!data.mt5_connected,
      login: data.login,
      server: data.server,
      lastError: data.last_error,
      message: data.message || 'Sidecar online',
    }
  } catch {
    return {
      mode: 'offline',
      mt5Connected: false,
      message: 'Sidecar offline. Run mt5-sidecar/ on your Windows PC alongside MT5 Terminal.',
    }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Sidecar call wrapper — throws on any error, never returns mock data
// ────────────────────────────────────────────────────────────────────────────
async function sidecarCall<T>(path: string, init?: RequestInit): Promise<T> {
  const cfg = getSidecarConfig()
  let res: Response
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), cfg.timeoutMs)
    res = await fetch(`${cfg.baseUrl}${path}`, {
      ...init,
      signal: ctrl.signal,
      headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    })
    clearTimeout(t)
  } catch (err: any) {
    // Sidecar unreachable — throw a typed error
    throw makeSidecarError(0, `Cannot reach sidecar at ${cfg.baseUrl}. Is the Python sidecar running? ${err?.message || ''}`, false)
  }
  // Non-2xx — try to parse the error envelope
  if (!res.ok) {
    let detail = res.statusText
    let mt5Connected = false
    try {
      const body = await res.json()
      detail = body.detail || body.message || detail
      mt5Connected = body.mt5_connected || false
    } catch {}
    throw makeSidecarError(res.status, detail, mt5Connected)
  }
  // Parse envelope
  const body = await res.json()
  // Sidecar returns { error, message, data } — unwrap
  if (body && typeof body === 'object' && 'error' in body) {
    if (body.error) {
      throw makeSidecarError(res.status, body.message || 'Sidecar error', body.mt5_connected)
    }
    return body.data as T
  }
  // Backward compat: some legacy endpoints return data directly
  return body as T
}

// ────────────────────────────────────────────────────────────────────────────
// Public API — called from API routes. Each throws SidecarError on failure.
// ────────────────────────────────────────────────────────────────────────────
export async function getAccountInfo(): Promise<MT5AccountInfo> {
  return sidecarCall<MT5AccountInfo>('/mt5/account')
}

export async function getSymbolInfo(symbol: string): Promise<MT5SymbolInfo> {
  return sidecarCall<MT5SymbolInfo>(`/mt5/symbol_info?symbol=${encodeURIComponent(symbol)}`)
}

export async function getNews(symbol: string, minutes = 30): Promise<MT5NewsResult> {
  return sidecarCall<MT5NewsResult>(`/mt5/news?symbol=${encodeURIComponent(symbol)}&minutes=${minutes}`)
}

export async function getCloses(symbol: string, timeframe = 'D1', count = 30): Promise<MT5ClosePoint[]> {
  return sidecarCall<MT5ClosePoint[]>(`/mt5/closes?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&count=${count}`)
}

export async function getTicks(symbols: string[]): Promise<MT5Tick[]> {
  if (symbols.length === 0) return []
  const q = `?symbols=${encodeURIComponent(symbols.join(','))}`
  return sidecarCall<MT5Tick[]>(`/mt5/ticks${q}`)
}

export async function getCandles(
  symbol: string,
  timeframe: string,
  count: number
): Promise<MT5Candle[]> {
  const q = `?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&count=${count}`
  return sidecarCall<MT5Candle[]>(`/mt5/candles${q}`)
}

export async function getPositions(): Promise<MT5Position[]> {
  return sidecarCall<MT5Position[]>('/mt5/positions')
}

export async function placeTrade(req: MT5TradeRequest): Promise<MT5TradeResult> {
  const data = await sidecarCall<{ ok: boolean; ticket?: number; price?: number }>(
    '/mt5/place_trade',
    {
      method: 'POST',
      body: JSON.stringify(req),
    }
  )
  return {
    ok: data.ok,
    ticket: data.ticket,
    price: data.price,
  }
}

export async function closePosition(ticket: number): Promise<MT5TradeResult & {
  profit?: number; symbol?: string; volume?: number; openPrice?: number; closePrice?: number; direction?: string
}> {
  const data = await sidecarCall<any>(`/mt5/close_position?ticket=${ticket}`, { method: 'POST' })
  return data
}

export async function modifyPosition(
  ticket: number,
  sl: number | null,
  tp: number | null
): Promise<MT5TradeResult> {
  const data = await sidecarCall<{ ok: boolean; ticket?: number }>(
    `/mt5/modify_position`,
    {
      method: 'POST',
      body: JSON.stringify({ ticket, sl, tp }),
    }
  )
  return { ok: data.ok, ticket: data.ticket }
}

export async function closeAllPositions(): Promise<{ ok: boolean; closed: number }> {
  const data = await sidecarCall<{ ok: boolean; closed: number }>(`/mt5/close_all`, { method: 'POST' })
  return data
}

export async function getSMCAnalysis(
  symbol: string,
  timeframe: string,
  count = 200,
  swingLength = 10
): Promise<SMCAnalysisResult> {
  return sidecarCall<SMCAnalysisResult>(
    `/smc/analyze?symbol=${encodeURIComponent(symbol)}&timeframe=${timeframe}&count=${count}&swing_length=${swingLength}`
  )
}

// Pearson correlation between two close-price series (returns to common length)
export function pearsonCorrelation(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length)
  if (n < 3) return 0
  const aa = a.slice(a.length - n)
  const bb = b.slice(b.length - n)
  const ra: number[] = []
  const rb: number[] = []
  for (let i = 1; i < n; i++) {
    ra.push(aa[i] / aa[i - 1] - 1)
    rb.push(bb[i] / bb[i - 1] - 1)
  }
  const ma = ra.reduce((s, x) => s + x, 0) / ra.length
  const mb = rb.reduce((s, x) => s + x, 0) / rb.length
  let num = 0, da = 0, db = 0
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i] - ma) * (rb[i] - mb)
    da += (ra[i] - ma) ** 2
    db += (rb[i] - mb) ** 2
  }
  if (da === 0 || db === 0) return 0
  return num / Math.sqrt(da * db)
}
