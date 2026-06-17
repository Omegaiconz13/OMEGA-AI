'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from '@/components/ui/table'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger,
} from '@/components/ui/dialog'
import { useRealtime } from '@/hooks/use-realtime'
import { useToast } from '@/hooks/use-toast'
import { X, Edit, Loader2 } from 'lucide-react'
import { NotConnected } from './not-connected'

export function Positions() {
  const rt = useRealtime([])
  const { toast } = useToast()
  const [closing, setClosing] = useState<number | null>(null)
  const [editTicket, setEditTicket] = useState<number | null>(null)
  const [editSl, setEditSl] = useState('')
  const [editTp, setEditTp] = useState('')
  const [editLoading, setEditLoading] = useState(false)

  if (!rt.sidecarOnline) {
    return <NotConnected />
  }

  async function closePosition(ticket: number) {
    setClosing(ticket)
    try {
      const res = await fetch('/api/trade/close', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket }),
      })
      const data = await res.json()
      if (data.ok) {
        toast({ title: 'Position closed', description: `#${ticket}` })
      } else {
        toast({ title: 'Close failed', description: data.error, variant: 'destructive' })
      }
    } finally {
      setClosing(null)
    }
  }

  function openEdit(ticket: number, sl: number | null, tp: number | null) {
    setEditTicket(ticket)
    setEditSl(sl ? String(sl) : '')
    setEditTp(tp ? String(tp) : '')
  }

  async function saveEdit() {
    if (editTicket === null) return
    setEditLoading(true)
    try {
      const res = await fetch('/api/trade/modify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ticket: editTicket,
          sl: editSl ? Number(editSl) : null,
          tp: editTp ? Number(editTp) : null,
        }),
      })
      const data = await res.json()
      if (data.ok) {
        toast({ title: 'Position modified', description: `#${editTicket}` })
        setEditTicket(null)
      } else {
        toast({ title: 'Modify failed', description: data.error, variant: 'destructive' })
      }
    } finally {
      setEditLoading(false)
    }
  }

  const totalPnl = rt.positions.reduce((sum, p) => sum + p.profit, 0)

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium">
              Open Positions ({rt.positions.length})
            </CardTitle>
            <div className="text-sm font-mono">
              Total P&L:{' '}
              <span className={totalPnl >= 0 ? 'text-emerald-600' : 'text-red-600'}>
                {totalPnl >= 0 ? '+' : ''}{totalPnl.toFixed(2)}
              </span>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <ScrollArea className="max-h-[70vh] overflow-y-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Ticket</TableHead>
                  <TableHead>Symbol</TableHead>
                  <TableHead>Side</TableHead>
                  <TableHead className="text-right">Vol</TableHead>
                  <TableHead className="text-right">Open</TableHead>
                  <TableHead className="text-right">Current</TableHead>
                  <TableHead className="text-right">SL</TableHead>
                  <TableHead className="text-right">TP</TableHead>
                  <TableHead className="text-right">P&L</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rt.positions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-center text-muted-foreground py-12">
                      No open positions
                    </TableCell>
                  </TableRow>
                ) : (
                  rt.positions.map((p) => (
                    <TableRow key={p.ticket}>
                      <TableCell className="font-mono text-xs">{p.ticket}</TableCell>
                      <TableCell className="font-medium">{p.symbol}</TableCell>
                      <TableCell>
                        <Badge
                          variant={p.type === 'buy' ? 'default' : 'secondary'}
                          className={p.type === 'buy' ? 'bg-emerald-600 hover:bg-emerald-600' : 'bg-red-600 hover:bg-red-600 text-white'}
                        >
                          {p.type === 'buy' ? 'BUY' : 'SELL'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right font-mono">{p.volume.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">
                        {p.openPrice.toFixed(p.symbol.includes('JPY') ? 3 : 5)}
                      </TableCell>
                      <TableCell className="text-right font-mono">
                        {p.currentPrice.toFixed(p.symbol.includes('JPY') ? 3 : 5)}
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {p.sl ? p.sl.toFixed(p.symbol.includes('JPY') ? 3 : 5) : '—'}
                      </TableCell>
                      <TableCell className="text-right font-mono text-muted-foreground">
                        {p.tp ? p.tp.toFixed(p.symbol.includes('JPY') ? 3 : 5) : '—'}
                      </TableCell>
                      <TableCell className={`text-right font-mono font-semibold ${p.profit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                        {p.profit >= 0 ? '+' : ''}{p.profit.toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <div className="flex gap-1 justify-end">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => openEdit(p.ticket, p.sl, p.tp)}
                          >
                            <Edit className="h-3 w-3" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => closePosition(p.ticket)}
                            disabled={closing === p.ticket}
                          >
                            {closing === p.ticket ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <X className="h-3 w-3 text-destructive" />
                            )}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>

      <Dialog open={editTicket !== null} onOpenChange={(o) => !o && setEditTicket(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Modify Position #{editTicket}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid gap-2">
              <Label>Stop Loss</Label>
              <Input
                type="number"
                step="0.00001"
                value={editSl}
                onChange={(e) => setEditSl(e.target.value)}
                placeholder="leave empty to remove"
                className="font-mono"
              />
            </div>
            <div className="grid gap-2">
              <Label>Take Profit</Label>
              <Input
                type="number"
                step="0.00001"
                value={editTp}
                onChange={(e) => setEditTp(e.target.value)}
                placeholder="leave empty to remove"
                className="font-mono"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditTicket(null)}>Cancel</Button>
            <Button onClick={saveEdit} disabled={editLoading}>
              {editLoading && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
