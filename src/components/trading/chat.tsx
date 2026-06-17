'use client'

import { useState, useRef, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Send, Loader2, Bot, User, Wrench, ChevronDown, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToast } from '@/hooks/use-toast'

type Msg = {
  id: string
  role: 'user' | 'assistant' | 'tool'
  content: string
  toolCalls?: Array<{ name: string; args: string; ok: boolean }>
  provider?: string
  model?: string
  latencyMs?: number
  ts: number
}

export function Chat({ conversationId }: { conversationId?: string }) {
  const [messages, setMessages] = useState<Msg[]>([])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [convId, setConvId] = useState<string | undefined>(conversationId)
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({})
  const scrollRef = useRef<HTMLDivElement>(null)
  const { toast } = useToast()

  useEffect(() => {
    if (conversationId) {
      setConvId(conversationId)
      loadConversation(conversationId)
    } else {
      // Load most recent conversation on mount
      loadLatestConversation()
    }
  }, [conversationId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  async function loadLatestConversation() {
    try {
      const res = await fetch('/api/conversations')
      const data = await res.json()
      if (data.conversations && data.conversations.length > 0) {
        const latest = data.conversations[0]
        setConvId(latest.id)
        loadConversation(latest.id)
      }
    } catch {}
  }

  async function loadConversation(id: string) {
    try {
      const res = await fetch(`/api/conversations?id=${id}`)
      const data = await res.json()
      if (data.conversation?.messages) {
        setMessages(
          data.conversation.messages.map((m: any) => ({
            id: m.id,
            role: m.role,
            content: m.content,
            toolCalls: m.toolCallsJson ? JSON.parse(m.toolCallsJson) : undefined,
            provider: m.llmProvider,
            model: m.llmModel,
            latencyMs: m.latencyMs,
            ts: new Date(m.createdAt).getTime(),
          }))
        )
      }
    } catch {}
  }

  async function send() {
    const text = input.trim()
    if (!text || loading) return
    setInput('')
    setLoading(true)
    const userMsg: Msg = {
      id: `tmp-${Date.now()}`,
      role: 'user',
      content: text,
      ts: Date.now(),
    }
    setMessages((p) => [...p, userMsg])

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId: convId, message: text }),
      })
      const data = await res.json()
      if (!data.ok) {
        toast({ title: 'Chat error', description: data.error, variant: 'destructive' })
        return
      }
      setConvId(data.conversationId)
      const aiMsg: Msg = {
        id: data.messageId,
        role: 'assistant',
        content: data.content,
        toolCalls: data.toolCalls?.length > 0 ? data.toolCalls : undefined,
        provider: data.provider,
        model: data.model,
        latencyMs: data.latencyMs,
        ts: Date.now(),
      }
      setMessages((p) => [...p, aiMsg])
    } catch (err: any) {
      toast({ title: 'Network error', description: err.message, variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      send()
    }
  }

  return (
    <Card className="h-[calc(100vh-12rem)] flex flex-col">
      <CardHeader className="pb-2 shrink-0">
        <div className="flex items-center justify-between">
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <Bot className="h-4 w-4" />
            AI Copilot
          </CardTitle>
          <Badge variant="outline" className="text-xs">
            {convId ? 'Active session' : 'New session'}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col gap-3 min-h-0 p-3">
        <ScrollArea className="flex-1 min-h-0" ref={scrollRef as any}>
          <div className="space-y-3 pr-2">
            {messages.length === 0 && (
              <div className="text-center text-muted-foreground py-12 space-y-2">
                <Bot className="h-10 w-10 mx-auto opacity-50" />
                <div className="text-sm">Ask me about the markets.</div>
                <div className="text-xs">Try: "What's EURUSD doing?" or "Should I long gold?"</div>
              </div>
            )}
            {messages.map((m) => (
              <MessageBubble
                key={m.id}
                msg={m}
                expanded={expandedTools[m.id]}
                onToggle={() => setExpandedTools((p) => ({ ...p, [m.id]: !p[m.id] }))}
              />
            ))}
            {loading && (
              <div className="flex items-center gap-2 text-muted-foreground text-sm pl-2">
                <Loader2 className="h-4 w-4 animate-spin" />
                Thinking…
              </div>
            )}
          </div>
        </ScrollArea>
        <div className="shrink-0 flex gap-2 items-end">
          <Textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder="Ask me about the markets, propose a trade, audit your positions…"
            className="min-h-[60px] max-h-[120px] resize-none"
            disabled={loading}
          />
          <Button onClick={send} disabled={loading || !input.trim()} size="icon" className="h-[60px]">
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function MessageBubble({
  msg, expanded, onToggle,
}: {
  msg: Msg
  expanded?: boolean
  onToggle: () => void
}) {
  const isUser = msg.role === 'user'
  return (
    <div className={cn('flex gap-2', isUser ? 'justify-end' : 'justify-start')}>
      {!isUser && <Bot className="h-6 w-6 shrink-0 mt-1 text-primary" />}
      <div className={cn('max-w-[85%] space-y-1', isUser && 'order-2')}>
        <div
          className={cn(
            'rounded-lg px-3 py-2 text-sm whitespace-pre-wrap',
            isUser
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted text-foreground'
          )}
        >
          {msg.content}
        </div>
        {msg.toolCalls && msg.toolCalls.length > 0 && (
          <div className="border rounded-md bg-background p-2 space-y-1">
            <button
              onClick={onToggle}
              className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            >
              {expanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
              <Wrench className="h-3 w-3" />
              {msg.toolCalls.length} tool call{msg.toolCalls.length > 1 ? 's' : ''}
            </button>
            {expanded && (
              <div className="space-y-1 pt-1">
                {msg.toolCalls.map((tc, i) => (
                  <div key={i} className="text-xs font-mono bg-muted/50 rounded px-2 py-1">
                    <span className={tc.ok ? 'text-emerald-600' : 'text-red-600'}>
                      {tc.ok ? '✓' : '✗'}
                    </span>{' '}
                    <span className="font-semibold">{tc.name}</span>
                    <div className="text-muted-foreground mt-1 break-all">
                      {tc.args.length > 200 ? tc.args.slice(0, 200) + '…' : tc.args}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
        <div className="text-[10px] text-muted-foreground flex items-center gap-2">
          {isUser ? <User className="h-3 w-3" /> : <Bot className="h-3 w-3" />}
          {msg.provider && <span>{msg.provider}</span>}
          {msg.latencyMs && <span>· {msg.latencyMs}ms</span>}
          <span>· {new Date(msg.ts).toLocaleTimeString()}</span>
        </div>
      </div>
      {isUser && <User className="h-6 w-6 shrink-0 mt-1 text-muted-foreground" />}
    </div>
  )
}
