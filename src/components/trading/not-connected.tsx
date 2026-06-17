'use client'

import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { useState } from 'react'

/**
 * Shown when the MT5 sidecar is offline or MT5 isn't connected.
 * Provides a retry button that re-checks the sidecar status.
 */
export function NotConnected({
  title = 'Not connected to MT5',
  message = 'Run the Python sidecar (mt5-sidecar/) on your Windows PC alongside MT5 Terminal.',
  onRetry,
}: {
  title?: string
  message?: string
  onRetry?: () => void
}) {
  const [retrying, setRetrying] = useState(false)
  async function handleRetry() {
    setRetrying(true)
    try {
      // Hit the sidecar status endpoint to trigger a fresh check
      await fetch('/api/sidecar', { cache: 'no-store' })
      onRetry?.()
    } finally {
      setTimeout(() => setRetrying(false), 1000)
    }
  }
  return (
    <Card className="border-amber-200 dark:border-amber-900 bg-amber-50/50 dark:bg-amber-950/20">
      <CardContent className="p-6 flex flex-col items-center text-center gap-3">
        <div className="h-12 w-12 rounded-full bg-amber-100 dark:bg-amber-950 flex items-center justify-center">
          <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400" />
        </div>
        <div>
          <div className="font-semibold text-sm">{title}</div>
          <div className="text-xs text-muted-foreground mt-1 max-w-md">{message}</div>
        </div>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={handleRetry} disabled={retrying}>
            <RefreshCw className={`h-3 w-3 mr-1 ${retrying ? 'animate-spin' : ''}`} />
            Retry
          </Button>
        </div>
        <div className="text-[10px] text-muted-foreground mt-2 max-w-md">
          Setup: <code>cd mt5-sidecar</code> → fill <code>.env</code> with MT5 credentials → <code>pip install -r requirements.txt</code> → <code>python main.py</code>
        </div>
      </CardContent>
    </Card>
  )
}
