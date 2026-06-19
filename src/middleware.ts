/**
 * API Key authentication middleware.
 *
 * Protects state-changing endpoints (POST/PUT/PATCH/DELETE) from unauthorized access.
 * Localhost/loopback requests are allowed through without auth (same-machine trust).
 * External requests require an API key set via TRADEHUB_API_KEY env var.
 *
 * GET/HEAD/OPTIONS requests are allowed through (read-only).
 *
 * Usage:
 *   Set TRADEHUB_API_KEY in .env for external access protection.
 *   If not set, auth is disabled (local mode).
 */
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'

// Allow these paths through without auth (even on non-localhost)
const PUBLIC_PATHS = [
  '/api/health',
  '/api/settings/providers',  // public list of LLM providers
]

// Mutating methods that require auth
const MUTATING_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE']

export function middleware(req: NextRequest) {
  // Skip auth for non-mutating methods
  if (!MUTATING_METHODS.includes(req.method)) {
    return NextResponse.next()
  }

  // Skip auth for public paths
  if (PUBLIC_PATHS.some((p) => req.nextUrl.pathname.startsWith(p))) {
    return NextResponse.next()
  }

  // Allow localhost/loopback requests through (same-machine trust)
  const ip = req.headers.get('x-forwarded-for') || req.headers.get('x-real-ip') || ''
  const isLocal =
    ip === '127.0.0.1' ||
    ip === '::1' ||
    ip === 'localhost' ||
    ip === '' ||  // direct connection (no proxy headers)
    req.nextUrl.hostname === 'localhost' ||
    req.nextUrl.hostname === '127.0.0.1' ||
    req.nextUrl.hostname === '::1'

  if (isLocal) {
    return NextResponse.next()
  }

  // Check API key for external requests
  const apiKey = process.env.TRADEHUB_API_KEY
  if (!apiKey) {
    // No API key configured — allow through in local dev mode
    return NextResponse.next()
  }

  const providedKey = req.headers.get('x-api-key') || req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!providedKey || providedKey !== apiKey) {
    return NextResponse.json(
      { error: 'Unauthorized — valid x-api-key header required for external requests' },
      { status: 401 }
    )
  }

  return NextResponse.next()
}

export const config = {
  matcher: '/api/:path*',
}
