/**
 * Shared API configuration — single source of truth for backend URLs.
 *
 * All API route files and utility modules should import from here
 * instead of hardcoding 'http://127.0.0.1:8765' or 'http://localhost:3000'.
 */

/** TradeHub Python backend URL (FastAPI on port 8765 by default) */
export const BACKEND_URL: string =
  process.env.TRADEHUB_BACKEND_URL || 'http://127.0.0.1:8765'

/** Next.js self-referencing URL for internal API calls */
export const APP_URL: string =
  process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

/** Backend request timeout in milliseconds */
export const BACKEND_TIMEOUT_MS: number =
  Number(process.env.TRADEHUB_TIMEOUT_MS) || 10000
