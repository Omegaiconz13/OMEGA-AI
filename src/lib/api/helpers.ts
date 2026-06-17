import { NextResponse } from 'next/server'
import { isSidecarError } from '@/lib/mt5/client'

/**
 * Wrap an API route handler with proper SidecarError handling.
 * When the sidecar is offline or MT5 isn't connected, returns a structured
 * 503 response with { error: 'sidecar_offline', message, mt5Connected }.
 * The UI uses this to show "Not connected" state with a retry button.
 */
export async function withSidecarError<T>(
  handler: () => Promise<T>
): Promise<NextResponse> {
  try {
    const data = await handler()
    return NextResponse.json(data)
  } catch (err: unknown) {
    if (isSidecarError(err)) {
      return NextResponse.json(
        {
          error: 'sidecar_offline',
          message: err.message,
          mt5Connected: err.mt5Connected,
        },
        { status: err.status === 0 ? 503 : err.status }
      )
    }
    console.error('[api] unhandled error:', err)
    const message = err instanceof Error ? err.message : String(err)
    return NextResponse.json(
      { error: 'internal', message },
      { status: 500 }
    )
  }
}

export type SidecarOfflineResponse = {
  error: 'sidecar_offline'
  message: string
  mt5Connected: boolean
}

export function isSidecarOfflineResponse(body: unknown): body is SidecarOfflineResponse {
  return typeof body === 'object' && body !== null && (body as any).error === 'sidecar_offline'
}
