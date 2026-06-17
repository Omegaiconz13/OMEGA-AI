/**
 * Realtime WebSocket mini-service — port 3003.
 *
 * Pushes live tick updates and position changes to all connected clients.
 * Polls the Next.js API every 2s for ticks, every 5s for positions/account.
 *
 * If the Next.js API returns sidecar_offline, broadcasts an 'offline' event
 * so clients can show the proper "Not connected" UI state.
 */
import { createServer } from 'http'
import { Server } from 'socket.io'

const PORT = 3003
const NEXT_API = 'http://localhost:3000'

const httpServer = createServer()
const io = new Server(httpServer, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
  path: '/',
})

interface SubscribedClient {
  id: string
  symbols: string[]
}
const clients: Map<string, SubscribedClient> = new Map()

async function fetchJson(url: string): Promise<{ data: any; offline: boolean }> {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 5000)
    const res = await fetch(url, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) return { data: null, offline: true }
    const json = await res.json()
    // Check if it's a sidecar_offline response
    if (json && typeof json === 'object' && json.error === 'sidecar_offline') {
      return { data: null, offline: true }
    }
    return { data: json, offline: false }
  } catch {
    return { data: null, offline: true }
  }
}

// Track offline state — only broadcast 'offline' events on state transitions
let isCurrentlyOffline = false

function broadcastOffline() {
  if (!isCurrentlyOffline) {
    isCurrentlyOffline = true
    io.emit('offline', { message: 'MT5 sidecar offline' })
    console.log('[realtime] sidecar offline — broadcasting offline event')
  }
}

function broadcastOnline() {
  if (isCurrentlyOffline) {
    isCurrentlyOffline = false
    io.emit('online', { message: 'MT5 sidecar online' })
    console.log('[realtime] sidecar back online')
  }
}

// Tick poll loop — 2s
let tickCache: any[] = []
async function tickLoop() {
  while (true) {
    const { data, offline } = await fetchJson(`${NEXT_API}/api/mt5/ticks?symbols=EURUSD,GBPUSD,USDJPY,XAUUSD,BTCUSD,ETHUSD`)
    if (offline || !data?.ticks) {
      broadcastOffline()
    } else {
      broadcastOnline()
      tickCache = data.ticks
      for (const [socketId, client] of clients.entries()) {
        const socket = io.sockets.sockets.get(socketId)
        if (!socket) continue
        const filtered = client.symbols.length === 0
          ? tickCache
          : tickCache.filter((t) => client.symbols.includes(t.symbol))
        socket.emit('tick', filtered)
      }
    }
    await new Promise((r) => setTimeout(r, 2000))
  }
}

// Account + positions poll — 5s
let lastPositionsHash = ''
async function accountLoop() {
  while (true) {
    const [accResult, posResult] = await Promise.all([
      fetchJson(`${NEXT_API}/api/mt5/account`),
      fetchJson(`${NEXT_API}/api/mt5/positions`),
    ])
    if (accResult.offline || posResult.offline) {
      broadcastOffline()
    } else {
      broadcastOnline()
      if (accResult.data?.account) {
        io.emit('account', accResult.data)
      }
      if (posResult.data?.positions) {
        const hash = JSON.stringify(posResult.data.positions)
        if (hash !== lastPositionsHash) {
          lastPositionsHash = hash
          io.emit('positions', posResult.data.positions)
        }
      }
    }
    await new Promise((r) => setTimeout(r, 5000))
  }
}

io.on('connection', (socket) => {
  clients.set(socket.id, { id: socket.id, symbols: [] })
  console.log(`[realtime] client connected: ${socket.id}`)

  // Send current offline/online state immediately
  if (isCurrentlyOffline) {
    socket.emit('offline', { message: 'MT5 sidecar offline' })
  } else {
    socket.emit('online', { message: 'MT5 sidecar online' })
  }

  socket.on('subscribe', (symbols: string[]) => {
    const client = clients.get(socket.id)
    if (client) {
      client.symbols = Array.isArray(symbols) ? symbols : []
      clients.set(socket.id, client)
    }
    // Send immediate snapshot if available
    if (tickCache.length > 0 && !isCurrentlyOffline) {
      const filtered = client?.symbols.length === 0
        ? tickCache
        : tickCache.filter((t) => client?.symbols.includes(t.symbol))
      socket.emit('tick', filtered)
    }
  })

  socket.on('disconnect', () => {
    clients.delete(socket.id)
    console.log(`[realtime] client disconnected: ${socket.id}`)
  })
})

httpServer.listen(PORT, () => {
  console.log(`[realtime] socket.io listening on :${PORT}`)
  tickLoop()
  accountLoop()
})
