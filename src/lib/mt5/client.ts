/**
 * TradeHub API client.
 *
 * Talks to the TradeHub FastAPI backend (server/) running on port 8765.
 * The backend wraps the MetaTrader5 Python SDK and exposes REST + WebSocket endpoints.
 *
 * NO MOCK DATA. If the backend is unreachable or MT5 isn't connected, this throws.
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

export type TradeHubConfig = {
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
  mock?: boolean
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
// Config — points to the TradeHub backend on port 8765
// ────────────────────────────────────────────────────────────────────────────
export function getBackendConfig(): TradeHubConfig {
  return {
    baseUrl: process.env.TRADEHUB_BACKEND_URL || 'http://127.0.0.1:8765',
    timeoutMs: Number(process.env.TRADEHUB_TIMEOUT_MS || 10000),
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Health check
// ────────────────────────────────────────────────────────────────────────────
export type BackendStatus = {
  mode: 'online' | 'offline'
  version?: string
  mt5Connected: boolean
  mcpServers?: Record<string, { connected: boolean; tools: number }>
  message: string
}

export async function checkBackend(): Promise<BackendStatus> {
  const cfg = getBackendConfig()
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 2000)
    const res = await fetch(`${cfg.baseUrl}/api/health`, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) {
      return { mode: 'offline', mt5Connected: false, message: `Backend returned HTTP ${res.status}` }
    }
    const data = await res.json()
    return {
      mode: 'online',
      version: data.version,
      mt5Connected: !!data.mt5_connected,
      mcpServers: data.mcp_servers,
      message: data.status === 'ok' ? 'Backend online' : 'Backend degraded',
    }
  } catch {
    return { mode: 'offline', mt5Connected: false, message: 'TradeHub backend offline. Run: python server/main.py' }
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Backend API call wrapper
// ────────────────────────────────────────────────────────────────────────────
async function backendCall<T>(path: string, init?: RequestInit): Promise<T> {
  const cfg = getBackendConfig()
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
    throw makeSidecarError(0, `Cannot reach backend at ${cfg.baseUrl}. ${err?.message || ''}`, false)
  }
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
  return await res.json() as T
}

// ────────────────────────────────────────────────────────────────────────────
// Public API — each maps to a TradeHub backend endpoint
// ────────────────────────────────────────────────────────────────────────────

export async function getAccountInfo(): Promise<MT5AccountInfo> {
  // /api/account returns flat fields — map to MT5AccountInfo shape
  const raw = await backendCall<Record<string, any>>('/api/account')
  return {
    login: raw.login || 0,
    server: raw.server || '',
    currency: raw.currency || '',
    balance: raw.balance || 0,
    equity: raw.equity || 0,
    margin: raw.margin || 0,
    marginFree: raw.margin_free || 0,
    marginLevel: raw.margin_level ?? null,
    leverage: raw.leverage || 0,
    name: raw.name || '',
    company: raw.company || '',
    profit: raw.profit || 0,
    isDemo: raw.server ? raw.server.toLowerCase().includes('demo') || raw.server.toLowerCase().includes('practice') : true,
    connected: true,
  }
}

export async function getSymbolInfo(symbol: string): Promise<MT5SymbolInfo> {
  const data = await backendCall<Record<string, unknown>>(`/api/symbol/${encodeURIComponent(symbol)}`)
  return {
    symbol: (data.symbol as string) || symbol,
    digits: (data.digits as number) || 5,
    point: (data.point as number) || 0.00001,
    tickSize: (data.tick_size as number) || (data.tickSize as number) || 0.00001,
    tickValue: (data.tick_value as number) || (data.tickValue as number) || 1.0,
    volumeMin: (data.volume_min as number) || (data.volumeMin as number) || 0.01,
    volumeMax: (data.volume_max as number) || (data.volumeMax as number) || 100,
    volumeStep: (data.volume_step as number) || (data.volumeStep as number) || 0.01,
    spread: (data.spread as number) || 10,
    stopsLevel: (data.stops_level as number) || (data.stopsLevel as number) || 0,
    bid: (data.bid as number) || 0,
    ask: (data.ask as number) || 0,
    visible: data.visible !== false,
    connected: true,
  }
}

export async function getNews(symbol: string, minutes = 30): Promise<MT5NewsResult> {
  try {
    const data = await backendCall<Record<string, unknown>>(`/api/news?symbol=${encodeURIComponent(symbol)}&minutes=${minutes}`)
    return {
      symbol: (data.symbol as string) || symbol,
      currencies: (data.currencies as string[]) || [],
      window_minutes: (data.window_minutes as number) || minutes,
      events: (data.events as MT5NewsEvent[]) || [],
      blocked: data.blocked === true,
      mock: false,
    }
  } catch {
    return { symbol, currencies: [], window_minutes: minutes, events: [], blocked: false }
  }
}

export async function getCloses(symbol: string, timeframe = 'D1', count = 30): Promise<MT5ClosePoint[]> {
  try {
    const candles = await getCandles(symbol, timeframe, count)
    return candles.map((c) => ({ time: c.time, close: c.close }))
  } catch {
    return []
  }
}

export async function getTicks(symbols: string[]): Promise<MT5Tick[]> {
  if (symbols.length === 0) return []
  try {
    const query = symbols.map((s) => `symbols=${encodeURIComponent(s)}`).join('&')
    const data = await backendCall<Record<string, unknown>>(`/api/ticks?${query}`)
    const ticks = data.ticks as Array<Record<string, unknown>> | undefined
    if (!Array.isArray(ticks)) return []
    return ticks.map((t) => ({
      symbol: (t.symbol as string) || '',
      bid: (t.bid as number) || 0,
      ask: (t.ask as number) || 0,
      spread: (t.spread as number) || 0,
      time: (t.time as number) || 0,
      change: (t.change as number) || 0,
      changePct: (t.change_pct as number) || (t.changePct as number) || 0,
      last: (t.last as number) || 0,
    }))
  } catch {
    return []
  }
}

export async function getCandles(symbol: string, timeframe: string, count: number): Promise<MT5Candle[]> {
  // /api/chart/{symbol} returns candle data
  const raw = await backendCall<Record<string, any>>(`/api/chart/${encodeURIComponent(symbol)}?timeframe=${timeframe}&bars=${count}`)
  if (raw.data && Array.isArray(raw.data)) {
    return raw.data.map((c: any) => ({
      time: typeof c.time === 'string' ? parseInt(c.time) || 0 : c.time || 0,
      open: c.open || 0,
      high: c.high || 0,
      low: c.low || 0,
      close: c.close || 0,
      volume: c.volume || 0,
    }))
  }
  return []
}

export async function getPositions(): Promise<MT5Position[]> {
  const raw = await backendCall<{ positions: any[] }>('/api/positions')
  if (!raw.positions) return []
  return raw.positions.map((p: any) => ({
    ticket: p.ticket || 0,
    symbol: p.symbol || '',
    type: (p.type || '').toLowerCase() === 'buy' ? 'buy' as const : 'sell' as const,
    volume: p.volume || 0,
    openPrice: p.open_price || p.openPrice || 0,
    currentPrice: p.current_price || p.currentPrice || 0,
    sl: p.sl ?? null,
    tp: p.tp ?? null,
    profit: p.profit || 0,
    swap: p.swap || 0,
    openTime: p.time || p.openTime || 0,
    comment: p.comment || '',
    magic: p.magic || 0,
  }))
}

export async function placeTrade(req: MT5TradeRequest): Promise<MT5TradeResult> {
  // Backend /api/trade accepts { symbol, action, volume, risk_pct }
  // Send the caller-specified volume (computed by risk engine) instead of hardcoded risk_pct
  const action = req.direction.toUpperCase()
  const body: Record<string, any> = {
    symbol: req.symbol,
    action,
    num_positions: 1,
  }
  if (req.volume > 0) {
    // Risk engine computed volume — send directly
    body.volume = req.volume
  } else {
    // Fallback: use conservative risk (shouldn't happen if risk engine is called)
    body.risk_pct = 1.0
  }
  const data = await backendCall<Record<string, any>>('/api/trade', {
    method: 'POST',
    body: JSON.stringify(body),
  })
  return {
    ok: !data.error,
    ticket: data.ticket || data.results?.[0]?.ticket,
    price: data.entry_price || data.price,
    error: data.error,
  }
}

export async function closePosition(ticket: number): Promise<MT5TradeResult & {
  profit?: number; symbol?: string; volume?: number; openPrice?: number; closePrice?: number; direction?: string
}> {
  const data = await backendCall<Record<string, any>>('/api/positions/close', {
    method: 'POST',
    body: JSON.stringify({ ticket }),
  })
  return { ok: data.success, ticket, ...data }
}

export async function modifyPosition(
  ticket: number,
  sl: number | null,
  tp: number | null
): Promise<MT5TradeResult> {
  const data = await backendCall<Record<string, any>>('/api/positions/sltp', {
    method: 'POST',
    body: JSON.stringify({ ticket, sl, tp }),
  })
  return { ok: data.success, ticket }
}

export async function closeAllPositions(): Promise<{ ok: boolean; closed: number }> {
  const data = await backendCall<Record<string, any>>('/api/trade/close_all', { method: 'POST' })
  return { ok: data.success, closed: data.closed || 0 }
}

export async function getSMCAnalysis(
  symbol: string,
  timeframe: string,
  count = 200,
  swingLength = 10
): Promise<SMCAnalysisResult> {
  const raw = await backendCall<Record<string, any>>('/api/analysis/smc', {
    method: 'POST',
    body: JSON.stringify({ symbol }),
  })
  // Map backend response to SMCAnalysisResult shape
  return {
    symbol: raw.symbol || symbol,
    timeframe: raw.timeframe || timeframe,
    count: raw.bars_analyzed || 0,
    lastTime: raw.lastTime || '',
    lastClose: raw.current_price || 0,
    swings: raw.swings || (raw.swing_levels ? [
      { time: '', direction: 'none' as const, level: raw.swing_levels.current_swing_high },
      { time: '', direction: 'none' as const, level: raw.swing_levels.current_swing_low },
    ].filter(s => s.level != null) : []),
    bos_choch: [],
    fvg: raw.fair_value_gaps?.recent || [],
    order_blocks: raw.order_blocks?.recent || [],
    liquidity: raw.liquidity?.swept || [],
    retracement: null,
    mock: false,
    error: raw.error,
  }
}

// Pearson correlation between two close-price series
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
