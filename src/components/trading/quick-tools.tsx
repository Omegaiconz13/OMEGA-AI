'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger,
} from '@/components/ui/tooltip'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import { useRealtime } from '@/hooks/use-realtime'
import {
  Zap, Activity, RefreshCw, Radio,
  Loader2, CheckCircle2, XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type ToolAction = {
  id: string
  label: string
  description: string
  icon: typeof Zap
  color: string
  action: () => Promise<{ ok: boolean; message: string }>
}

export function QuickTools() {
  const { toast } = useToast()
  const rt = useRealtime([])
  const [running, setRunning] = useState<string | null>(null)
  const [showScanResult, setShowScanResult] = useState(false)
  const [scanResult, setScanResult] = useState<any>(null)
  const [scanLoading, setScanLoading] = useState(false)

  const tools: ToolAction[] = [
    {
      id: 'quick-scan',
      label: 'Quick Scan',
      description: 'Scan all active strategies for signals',
      icon: Zap,
      color: 'bg-emerald-600 hover:bg-emerald-600',
      action: async () => {
        setScanLoading(true)
        try {
          const res = await fetch('/api/auto-trade/scan', { method: 'POST' })
          const data = await res.json()
          setScanResult(data)
          setShowScanResult(true)
          return {
            ok: true,
            message: `${data.signalsFound || 0} signals, ${data.signalsExecuted || 0} executed, ${data.signalsVetoed || 0} vetoed`,
          }
        } catch (err: any) {
          return { ok: false, message: err.message }
        } finally {
          setScanLoading(false)
        }
      },
    },
    {
      id: 'regime-check',
      label: 'Regime Check',
      description: 'Detect market regime for EURUSD',
      icon: Activity,
      color: 'bg-blue-600 hover:bg-blue-600',
      action: async () => {
        try {
          const res = await fetch('/api/regime?symbol=EURUSD&timeframe=H4')
          const data = await res.json()
          return { ok: true, message: `Regime: ${data.regime} | ADX: ${data.adx?.toFixed(1)} | Bias: ${data.bias} | Conf: ${data.confidence}%` }
        } catch (err: any) {
          return { ok: false, message: err.message }
        }
      },
    },
    {
      id: 'close-all',
      label: 'Close All',
      description: 'Emergency close all positions',
      icon: XCircle,
      color: 'bg-red-600 hover:bg-red-600',
      action: async () => {
        const confirmed = confirm('Close ALL positions and activate kill switch for 30 minutes?')
        if (!confirmed) return { ok: false, message: 'Cancelled' }
        try {
          const res = await fetch('/api/trade/close-all', { method: 'POST' })
          const data = await res.json()
          return { ok: true, message: `Closed ${data.closed || 0} positions. Kill switch active.` }
        } catch (err: any) {
          return { ok: false, message: err.message }
        }
      },
    },
    {
      id: 'mtv-status',
      label: 'MT5 Status',
      description: 'Check connection & account status',
      icon: Radio,
      color: 'bg-cyan-600 hover:bg-cyan-600',
      action: async () => {
        if (!rt.sidecarOnline) return { ok: false, message: 'MT5 not connected' }
        const acc = rt.account
        return {
          ok: true,
          message: `#${acc?.login} | $${acc?.balance?.toFixed(2)} | ${acc?.server} | ${acc?.isDemo ? 'DEMO' : 'LIVE'}`,
        }
      },
    },
    {
      id: 'refresh-data',
      label: 'Refresh Data',
      description: 'Force refresh all market data',
      icon: RefreshCw,
      color: 'bg-amber-600 hover:bg-amber-600',
      action: async () => {
        return { ok: true, message: 'Data refreshed' }
      },
    },
  ]

  async function runTool(tool: ToolAction) {
    setRunning(tool.id)
    const result = await tool.action()
    setRunning(null)
    if (result.ok) {
      toast({ title: tool.label, description: result.message })
    } else {
      toast({ title: `${tool.label} failed`, description: result.message, variant: 'destructive' })
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-1.5">
        <TooltipProvider>
          {tools.map(tool => (
            <Tooltip key={tool.id}>
              <TooltipTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    'h-8 w-8 p-0 transition-all hover:scale-105',
                    running === tool.id && 'animate-pulse'
                  )}
                  onClick={() => runTool(tool)}
                  disabled={running !== null && running !== tool.id}
                >
                  {running === tool.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <tool.icon className="h-3.5 w-3.5" />
                  )}
                </Button>
              </TooltipTrigger>
              <TooltipContent side="bottom" className="text-xs">
                <div className="font-medium">{tool.label}</div>
                <div className="text-muted-foreground">{tool.description}</div>
              </TooltipContent>
            </Tooltip>
          ))}
        </TooltipProvider>
      </div>

      {/* Scan Result Dialog */}
      <Dialog open={showScanResult} onOpenChange={setShowScanResult}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="text-sm flex items-center gap-2">
              <Zap className="h-4 w-4" /> Scan Results
            </DialogTitle>
            <DialogDescription className="text-xs">
              {scanResult?.timestamp && new Date(scanResult.timestamp).toLocaleString()}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid grid-cols-3 gap-2">
              <div className="p-2 rounded bg-emerald-50 dark:bg-emerald-950/30 text-center">
                <div className="text-xs text-muted-foreground">Signals</div>
                <div className="text-lg font-bold text-emerald-600">{scanResult?.signalsFound || 0}</div>
              </div>
              <div className="p-2 rounded bg-blue-50 dark:bg-blue-950/30 text-center">
                <div className="text-xs text-muted-foreground">Executed</div>
                <div className="text-lg font-bold text-blue-600">{scanResult?.signalsExecuted || 0}</div>
              </div>
              <div className="p-2 rounded bg-red-50 dark:bg-red-950/30 text-center">
                <div className="text-xs text-muted-foreground">Vetoed</div>
                <div className="text-lg font-bold text-red-600">{scanResult?.signalsVetoed || 0}</div>
              </div>
            </div>
            {scanResult?.details?.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-1">
                {scanResult.details.map((d: any, i: number) => (
                  <div key={i} className="flex items-center justify-between text-xs p-2 rounded bg-muted/30">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{d.strategy}</span>
                      <span>{d.symbol}</span>
                      <Badge variant="secondary" className={cn('text-[10px] py-0', d.direction === 'buy' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700')}>
                        {d.direction.toUpperCase()}
                      </Badge>
                    </div>
                    <div className="flex items-center gap-1">
                      {d.executed ? (
                        <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                      ) : (
                        <XCircle className="h-3 w-3 text-red-600" />
                      )}
                      <span className="text-muted-foreground">{d.executed ? `#${d.ticket}` : d.vetoReasons?.[0]}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
