/**
 * Backend proxy helper — Next.js API routes use this to proxy requests to the
 * TradeHub Python backend (port 8765). All routes that depend on Prisma,
 * server-only, or complex import chains should use this instead.
 */

import { BACKEND_URL, BACKEND_TIMEOUT_MS } from '@/lib/api/config'

type ProxyOptions = {
  path: string
  method?: string
  body?: unknown
  timeoutMs?: number
}

export type ProxyResult<T = any> = {
  ok: boolean
  status: number
  data: T | null
  error?: string
}

/**
 * Proxy a request to the backend. Returns null data on failure (no throw).
 */
export async function proxyBackend<T = any>(opts: ProxyOptions): Promise<ProxyResult<T>> {
  try {
    const ctrl = new AbortController()
    const timeout = setTimeout(() => ctrl.abort(), opts.timeoutMs || BACKEND_TIMEOUT_MS)
    
    const headers: Record<string, string> = {}
    if (opts.body !== undefined) headers['Content-Type'] = 'application/json'
    
    const res = await fetch(`${BACKEND_URL}${opts.path}`, {
      method: opts.method || 'GET',
      headers,
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
      signal: ctrl.signal,
    })
    clearTimeout(timeout)
    
    if (!res.ok) {
      let detail = res.statusText
      try { const body = await res.json(); detail = body.detail || body.message || detail } catch (e) {
        console.warn('[backend-proxy] failed to parse error body:', e instanceof Error ? e.message : e)
      }
      return { ok: false, status: res.status, data: null, error: detail }
    }
    
    const data = await res.json() as T
    return { ok: true, status: res.status, data }
  } catch (err: any) {
    const msg = err?.name === 'AbortError' ? 'Backend timeout' : err?.message || 'Backend unreachable'
    return { ok: false, status: 0, data: null, error: msg }
  }
}

/**
 * Proxy GET request to backend (returns data or null).
 */
export async function proxyGet<T = any>(path: string): Promise<T | null> {
  const result = await proxyBackend<T>({ path, method: 'GET' })
  return result.data
}

/**
 * Proxy POST request to backend (returns data or null).
 */
export async function proxyPost<T = any>(path: string, body?: unknown): Promise<T | null> {
  const result = await proxyBackend<T>({ path, method: 'POST', body })
  return result.data
}

export default proxyBackend
