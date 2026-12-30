import type { IncomingMessage, Server, ServerResponse } from 'node:http'
import { networkInterfaces } from 'node:os'
import type { Duplex } from 'node:stream'
import type { Plugin } from 'vite'
import { WebSocketServer } from 'ws'
import { Room, asked } from '../src/net/room.ts'

const VIRTUAL = /virtual|vethernet|wsl|vmware|vbox|hyper|docker|loopback|tailscale|vpn/i
/** Home and event Wi-Fi mostly hands out these, most common first. */
const LIKELY = [/^192\.168\./, /^10\./, /^172\./]

/** This computer's address on the Wi-Fi. Phones cannot open "localhost". */
export function wifiAddress(all = networkInterfaces()): string | null {
  const found = Object.entries(all)
    .filter(([name]) => !VIRTUAL.test(name))
    .flatMap(([, list]) => list ?? [])
    .filter((a) => a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.'))
    .map((a) => a.address)
  const rank = (a: string) => LIKELY.findIndex((r) => r.test(a)) + 1 || 9
  return found.sort((a, b) => rank(a) - rank(b))[0] ?? null
}

/** An empty room is kept this long, so a page that reloads finds its way back. */
const KEEP_MS = 60_000

export function relayOn(server: Pick<Server, 'on'>) {
  const rooms = new Map<string, Room>()
  const sockets = new WebSocketServer({ noServer: true, maxPayload: 32_000 })
  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const url = new URL(req.url ?? '/', 'http://local')
    if (!url.pathname.endsWith('/relay')) return
    const want = asked(url.searchParams)
    // Only pages from this same server may connect.
    const from = req.headers.origin
    if (!want || (from && new URL(from).host !== req.headers.host)) return void socket.destroy()
    sockets.handleUpgrade(req, socket, head, (ws) => {
      const room = rooms.get(want.code) ?? new Room()
      rooms.set(want.code, room)
      const line = room.join(want.as, want.key, { send: (t) => ws.send(t), close: () => ws.close() }, want.wish)
      ws.on('message', (data) => line.hear(String(data)))
      ws.on('error', () => ws.terminate())
      ws.on('close', () => {
        line.leave()
        setTimeout(() => {
          if (room.empty && rooms.get(want.code) === room) rooms.delete(want.code)
        }, KEEP_MS).unref()
      })
    })
  })
}

/** Lets phones on the same Wi-Fi join a duel, whenever this computer serves the game. */
export function localRelay(): Plugin {
  type Local = {
    httpServer: Pick<Server, 'on' | 'address'> | null
    middlewares: { use: (path: string, fn: (req: IncomingMessage, res: ServerResponse) => void) => void }
    config: { server: { host?: string | boolean }; preview: { host?: string | boolean } }
  }
  const serve = (server: Local, shared: boolean) => {
    if (!server.httpServer) return
    relayOn(server.httpServer)
    server.middlewares.use('/relay/info', (_req, res) => {
      const at = server.httpServer!.address()
      const ip = shared && at && typeof at === 'object' ? wifiAddress() : null
      res.setHeader('content-type', 'application/json')
      res.end(JSON.stringify({ page: ip && at && typeof at === 'object' ? `http://${ip}:${at.port}/` : null }))
    })
  }
  return {
    name: 'blink-relay',
    configureServer: (s) => serve(s as unknown as Local, !!s.config.server.host),
    configurePreviewServer: (s) => serve(s as unknown as Local, !!s.config.preview.host),
  }
}
