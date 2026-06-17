import { NextRequest, NextResponse } from 'next/server'
import { getSidecarConfig, checkSidecar } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'
import { updateSettings } from '@/lib/settings'

export const runtime = 'nodejs'

/**
 * POST /api/mt5/connect
 * Body: { login, password, server, path? }
 *
 * Calls the sidecar's /mt5/connect endpoint to (re)initialize the MT5 connection.
 * Also persists credentials to Settings so they're used on next sidecar restart.
 */
export async function POST(req: NextRequest) {
  return withSidecarError(async () => {
    const body = await req.json().catch(() => ({}))
    const { login, password, server, path } = body

    // Persist credentials to Settings (without overwriting if not provided)
    const patch: any = {}
    if (login !== undefined) patch.mt5Login = String(login)
    if (server !== undefined) patch.mt5Server = server
    if (path !== undefined) patch.mt5Path = path
    if (Object.keys(patch).length > 0) {
      await updateSettings(patch)
    }

    // Call the sidecar
    const cfg = getSidecarConfig()
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 15000)
    try {
      const res = await fetch(`${cfg.baseUrl}/mt5/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ login, password, server, path }),
        signal: ctrl.signal,
      })
      clearTimeout(t)
      if (!res.ok) {
        const errTxt = await res.text().catch(() => res.statusText)
        return { ok: false, error: `Sidecar returned ${res.status}: ${errTxt.slice(0, 200)}` }
      }
      const data = await res.json()
      if (data.error) {
        return { ok: false, error: data.message }
      }
      // Refresh status
      const status = await checkSidecar()
      return { ok: true, status, message: data.message }
    } catch (err: any) {
      clearTimeout(t)
      return { ok: false, error: `Cannot reach sidecar: ${err?.message || String(err)}` }
    }
  })
}
