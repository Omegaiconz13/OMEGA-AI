import { NextRequest, NextResponse } from 'next/server'
import { getAccountInfo, checkSidecar } from '@/lib/mt5/client'
import { withSidecarError } from '@/lib/api/helpers'
import { getSettings } from '@/lib/settings'

export const runtime = 'nodejs'

export async function GET(req: NextRequest) {
  return withSidecarError(async () => {
    const [account, sidecar, settings] = await Promise.all([
      getAccountInfo(),
      checkSidecar(),
      getSettings(),
    ])
    return {
      account,
      sidecar,
      accountType: settings.accountType,
      tradeMode: settings.tradeMode,
      killSwitchActive: settings.killSwitchActive,
      killSwitchUntil: settings.killSwitchUntil,
      watchlist: settings.watchlist,
    }
  })
}
