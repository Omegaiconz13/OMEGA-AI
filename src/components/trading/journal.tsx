'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BookOpen, Search, Loader2 } from 'lucide-react'
import { fmtPnl } from '@/lib/utils'

type Entry = {
  id: string
  type: string
  title: string
  content: string
  ticket: number | null
  pnl: number | null
  tagsJson: string
  createdAt: string
}

export function Journal() {
  const [entries, setEntries] = useState<Entry[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<string>('all')
  const [search, setSearch] = useState('')

  useEffect(() => {
    load()
  }, [filter])

  async function load() {
    setLoading(true)
    try {
      const url = filter === 'all' ? '/api/journal' : `/api/journal?type=${filter}`
      const res = await fetch(url)
      const data = await res.json()
      setEntries(data.entries || [])
    } finally {
      setLoading(false)
    }
  }

  const filtered = entries.filter((e) => {
    if (!search) return true
    const q = search.toLowerCase()
    return (
      e.title.toLowerCase().includes(q) ||
      e.content.toLowerCase().includes(q)
    )
  })

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <CardTitle className="text-sm font-medium flex items-center gap-2">
              <BookOpen className="h-4 w-4" /> Journal
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              AI-written observations and trade reviews.
            </CardDescription>
          </div>
          <div className="flex gap-2 items-center">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search…"
                className="pl-7 h-8 w-40 text-sm"
              />
            </div>
            <Select value={filter} onValueChange={setFilter}>
              <SelectTrigger className="h-8 w-32 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="trade_close">Trade closes</SelectItem>
                <SelectItem value="daily_summary">Daily summaries</SelectItem>
                <SelectItem value="ai_observation">AI observations</SelectItem>
                <SelectItem value="manual">Manual</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <ScrollArea className="max-h-[70vh] overflow-y-auto">
          <div className="divide-y">
            {loading ? (
              <div className="p-8 text-center text-muted-foreground">
                <Loader2 className="h-5 w-5 mx-auto animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <div className="p-12 text-center text-muted-foreground">
                <BookOpen className="h-8 w-8 mx-auto mb-2 opacity-50" />
                <div className="text-sm">No entries yet.</div>
                <div className="text-xs mt-1">Close a trade or ask the AI to review your session.</div>
              </div>
            ) : (
              filtered.map((e) => (
                <div key={e.id} className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-xs">{e.type.replace(/_/g, ' ')}</Badge>
                        {e.ticket && <Badge variant="secondary" className="text-xs">#{e.ticket}</Badge>}
                        {e.pnl !== null && (
                          <Badge
                            variant="secondary"
                            className={`text-xs ${e.pnl >= 0 ? 'text-emerald-600' : 'text-red-600'}`}
                          >
                            {fmtPnl(e.pnl)}
                          </Badge>
                        )}
                      </div>
                      <div className="font-medium text-sm mt-1">{e.title}</div>
                      <div className="text-sm text-muted-foreground whitespace-pre-wrap mt-1">
                        {e.content}
                      </div>
                    </div>
                    <div className="text-xs text-muted-foreground shrink-0">
                      {new Date(e.createdAt).toLocaleString()}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  )
}
