/**
 * Realtime WebSocket mini-service — port 3003.
 *
 * Pushes live tick updates and position changes to all connected clients.
 * Polls the Next.js API every 2s for ticks, every 5s for positions.
 * In sandbox (no MT5), the Next.js API returns mock data so this still works.
 *
 * Client connects via: io("/?XTransformPort=3003")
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

async function fetchJson(url: string): Promise<any> {
  try {
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 3000)
    const res = await fetch(url, { signal: ctrl.signal })
    clearTimeout(t)
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

// Tick poll loop — 2s
let tickCache: any[] = []
async function tickLoop() {
  while (true) {
    const data = await fetchJson(`${NEXT_API}/api/mt5/ticks`)
    if (data?.ticks && Array.isArray(data.ticks)) {
      tickCache = data.ticks
      // Broadcast each tick to clients subscribed to that symbol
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
    const [acc, posData] = await Promise.all([
      fetchJson(`${NEXT_API}/api/mt5/account`),
      fetchJson(`${NEXT_API}/api/mt5/positions`),
    ])
    if (acc?.account) {
      io.emit('account', acc)
    }
    if (posData?.positions) {
      const hash = JSON.stringify(posData.positions)
      if (hash !== lastPositionsHash) {
        lastPositionsHash = hash
        io.emit('positions', posData.positions)
      }
    }
    await new Promise((r) => setTimeout(r, 5000))
  }
}

io.on('connection', (socket) => {
  clients.set(socket.id, { id: socket.id, symbols: [] })
  console.log(`[realtime] client connected: ${socket.id}`)

  socket.on('subscribe', (symbols: string[]) => {
    const client = clients.get(socket.id)
    if (client) {
      client.symbols = Array.isArray(symbols) ? symbols : []
      clients.set(socket.id, client)
    }
    // Send immediate snapshot
    if (tickCache.length > 0) {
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
