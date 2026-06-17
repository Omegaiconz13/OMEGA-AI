import { NextResponse } from 'next/server'
import { getPositions } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'

export const runtime = 'nodejs'

export async function GET() {
  return withSidecarError(async () => {
    const positions = await getPositions()
    return { positions }
  })
}
