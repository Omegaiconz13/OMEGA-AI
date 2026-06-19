'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog'
import { useToast } from '@/hooks/use-toast'
import {
  Plus, Trash2, Play, Square, Cpu, BarChart4, Activity,
  Loader2, Settings2, Download, Pencil,
} from 'lucide-react'
import { cn } from '@/lib/utils'

type CustomStrategy = {
  id: string
  name: string
  type: 'strategy' | 'ea' | 'indicator'
  description: string | null
  symbol: string | null
  timeframe: string | null
  status: string
  params: Record<string, any>
  backtestResults: any
  createdAt: string
  updatedAt: string
}

const SYMBOLS = ['BTCUSDm', 'ETHUSDm', 'XAUUSD', 'EURUSD', 'GBPUSD', 'USDJPY']
const TIMEFRAMES = ['M1', 'M5', 'M15', 'M30', 'H1', 'H4', 'D1', 'W1']

export function CustomStrategies() {
  const { toast } = useToast()
  const [items, setItems] = useState<CustomStrategy[]>([])
  const [loading, setLoading] = useState(true)
  const [showAdd, setShowAdd] = useState(false)
  const [saving, setSaving] = useState<string | null>(null)
  const [tab, setTab] = useState('all')

  // Form state
  const [formName, setFormName] = useState('')
  const [formType, setFormType] = useState<'strategy' | 'ea' | 'indicator'>('strategy')
  const [formDesc, setFormDesc] = useState('')
  const [formSymbol, setFormSymbol] = useState('EURUSD')
  const [formTF, setFormTF] = useState('H1')
  const [formParams, setFormParams] = useState('{}')

  useEffect(() => { load() }, [])

  async function load() {
    setLoading(true)
    try {
      const res = await fetch('/api/custom-strategies')
      const data = await res.json()
      setItems(data.strategies || [])
    } catch {
      setItems([])
    } finally {
      setLoading(false)
    }
  }

  function resetForm() {
    setFormName('')
    setFormType('strategy')
    setFormDesc('')
    setFormSymbol('EURUSD')
    setFormTF('H1')
    setFormParams('{}')
  }

  async function addItem() {
    if (!formName.trim()) {
      toast({ title: 'Name required', variant: 'destructive' })
      return
    }
    let parsedParams = {}
    try { parsedParams = JSON.parse(formParams || '{}') } catch {
      toast({ title: 'Invalid params JSON', variant: 'destructive' })
      return
    }

    setSaving('add')
    try {
      const res = await fetch('/api/custom-strategies', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formName.trim(),
          type: formType,
          description: formDesc.trim() || undefined,
          symbol: formSymbol,
          timeframe: formTF,
          params: parsedParams,
        }),
      })
      const data = await res.json()
      if (data.ok) {
        toast({ title: 'Added', description: `${formName} saved to your library` })
        setShowAdd(false)
        resetForm()
        await load()
      } else {
        toast({ title: 'Failed', description: data.error, variant: 'destructive' })
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' })
    } finally {
      setSaving(null)
    }
  }

  async function deleteItem(id: string, name: string) {
    if (!confirm(`Delete "${name}"? This cannot be undone.`)) return
    try {
      const res = await fetch(`/api/custom-strategies?id=${id}`, { method: 'DELETE' })
      const data = await res.json()
      if (data.ok) {
        toast({ title: 'Deleted', description: name })
        await load()
      } else {
        toast({ title: 'Failed', description: data.error, variant: 'destructive' })
      }
    } catch (err: any) {
      toast({ title: 'Error', description: err.message, variant: 'destructive' })
    }
  }

  const filtered = items.filter(i => {
    if (tab === 'all') return true
    if (tab === 'strategies') return i.type === 'strategy'
    if (tab === 'eas') return i.type === 'ea'
    if (tab === 'indicators') return i.type === 'indicator'
    return true
  })

  const counts = {
    all: items.length,
    strategies: items.filter(i => i.type === 'strategy').length,
    eas: items.filter(i => i.type === 'ea').length,
    indicators: items.filter(i => i.type === 'indicator').length,
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-3">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
              <TabsTrigger value="strategies"><Cpu className="h-3 w-3 mr-1" /> Strategies ({counts.strategies})</TabsTrigger>
              <TabsTrigger value="eas"><Activity className="h-3 w-3 mr-1" /> EAs ({counts.eas})</TabsTrigger>
              <TabsTrigger value="indicators"><BarChart4 className="h-3 w-3 mr-1" /> Indicators ({counts.indicators})</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <Button size="sm" onClick={() => { resetForm(); setShowAdd(true) }}>
          <Plus className="h-3 w-3 mr-1" /> Add New
        </Button>
      </div>

      {/* List */}
      {loading ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <Loader2 className="h-5 w-5 animate-spin mx-auto" />
            <div className="text-sm mt-2">Loading your library…</div>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card>
          <CardContent className="p-8 text-center text-muted-foreground">
            <Cpu className="h-8 w-8 mx-auto mb-2 opacity-50" />
            <div className="text-sm">
              {tab === 'all'
                ? 'No custom strategies, EAs, or indicators yet.'
                : `No ${tab} in your library yet.`}
            </div>
            <div className="text-xs mt-1">Click "Add New" to create your own.</div>
            <Button variant="outline" size="sm" className="mt-3" onClick={() => { resetForm(); setShowAdd(true) }}>
              <Plus className="h-3 w-3 mr-1" /> Create First
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {filtered.map(item => (
            <Card key={item.id} className="hover:border-primary/30 transition-colors">
              <CardHeader className="pb-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <CardTitle className="text-sm font-medium">{item.name}</CardTitle>
                      <Badge variant="outline" className="text-[10px] py-0 font-mono">
                        {item.type}
                      </Badge>
                      <Badge className={cn(
                        'text-[10px] py-0',
                        item.status === 'active' && 'bg-emerald-600',
                        item.status === 'paused' && 'bg-amber-600',
                        item.status === 'archived' && 'bg-muted-foreground',
                      )}>
                        {item.status}
                      </Badge>
                    </div>
                    {item.description && (
                      <CardDescription className="text-xs mt-1">{item.description}</CardDescription>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-7 w-7 p-0 shrink-0 text-destructive hover:text-destructive"
                    onClick={() => deleteItem(item.id, item.name)}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {item.symbol && <Badge variant="secondary" className="text-[10px] py-0">{item.symbol}</Badge>}
                  {item.timeframe && <Badge variant="outline" className="text-[10px] py-0">{item.timeframe}</Badge>}
                </div>
                {Object.keys(item.params).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(item.params).map(([k, v]) => (
                      <Badge key={k} variant="outline" className="text-[10px] py-0 font-mono">
                        {k}: {String(v)}
                      </Badge>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add Dialog */}
      <Dialog open={showAdd} onOpenChange={(open) => { setShowAdd(open); if (!open) resetForm() }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Add to Library</DialogTitle>
            <DialogDescription>
              Create a custom strategy, EA, or indicator that gets saved to your database.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <div className="grid gap-2">
              <Label>Type</Label>
              <Select value={formType} onValueChange={(v: any) => setFormType(v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="strategy">Trading Strategy</SelectItem>
                  <SelectItem value="ea">Expert Advisor (EA)</SelectItem>
                  <SelectItem value="indicator">Technical Indicator</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label>Name *</Label>
              <Input value={formName} onChange={e => setFormName(e.target.value)} placeholder="My Strategy Name" />
            </div>
            <div className="grid gap-2">
              <Label>Description</Label>
              <Textarea value={formDesc} onChange={e => setFormDesc(e.target.value)} placeholder="Describe what this does…" rows={2} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-2">
                <Label>Symbol (optional)</Label>
                <Select value={formSymbol} onValueChange={setFormSymbol}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SYMBOLS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>Timeframe (optional)</Label>
                <Select value={formTF} onValueChange={setFormTF}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {TIMEFRAMES.map(t => <SelectItem key={t} value={t}>{t}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label>Parameters (JSON)</Label>
              <Textarea
                value={formParams}
                onChange={e => setFormParams(e.target.value)}
                placeholder='{"period": 14, "threshold": 0.5}'
                rows={3}
                className="font-mono text-xs"
              />
            </div>
            <div className="text-xs text-muted-foreground bg-muted/30 p-2 rounded">
              Parameters are stored as JSON and can be used by the strategy engine or when deploying to MT5.
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowAdd(false)}>Cancel</Button>
            <Button onClick={addItem} disabled={saving === 'add'}>
              {saving === 'add' ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Plus className="h-4 w-4 mr-1" />}
              Save to Library
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
