import type { No, Seat } from './room.ts'
import { LETTERS } from './room.ts'

/** Where the relay is, and the address phones should open. */
export type Relay = { url: string; page: string }

const random = (n: number, from: string) =>
  [...crypto.getRandomValues(new Uint32Array(n))].map((x) => from[x % from.length]).join('')
export const newKey = () => random(20, 'abcdefghijklmnopqrstuvwxyz0123456789')
export const newCode = () => random(4, LETTERS)

const socketUrl = (page: string) => page.replace(/^http/, 'ws')

/**
 * A computer that serves the game itself also relays for phones on the same
 * Wi-Fi. Otherwise the relay is online, if this build was told about one.
 */
export async function findRelay(): Promise<Relay | null> {
  const here = new URL('.', location.href).href
  if (location.protocol === 'http:') {
    try {
      const info = (await (await fetch(`${here}relay/info`)).json()) as { page: string | null }
      return { url: `${socketUrl(here)}relay`, page: info.page ?? here }
    } catch {
      // Any other local server answers with a page or an error.
    }
  }
  const url: string | undefined = import.meta.env.VITE_RELAY
  return url ? { url, page: here } : null
}

/**
 * A phone cannot open "localhost" on somebody else's computer, so there is
 * nothing to scan. `?phones` shows the join screen anyway, to try it in tabs.
 */
export const phonesCanReach = ({ page }: Relay) =>
  !/^https?:\/\/(localhost|127\.|\[::1\])/.test(page) || new URLSearchParams(location.search).has('phones')

export type Heard = { open?: true; seat?: Seat; on?: boolean; host?: boolean; m?: unknown; no?: No }
export type LinkOptions = { as: 'host' | 'phone'; code: string; key: string; hear: (m: Heard) => void; state: (up: boolean) => void }

/** A connection that mends itself, until it is closed or turned away. */
export class Link {
  private socket: WebSocket | null = null
  private timer = 0
  private tries = 0
  private over = false
  private seat: Seat | null = null
  private relay: string
  private options: LinkOptions

  constructor(relay: string, options: LinkOptions) {
    this.relay = relay
    this.options = options
    this.connect()
  }

  private connect() {
    const { as, code, key, hear, state } = this.options
    const query = new URLSearchParams({ room: code, as, key })
    if (this.seat !== null) query.set('seat', String(this.seat))
    const socket = new WebSocket(`${this.relay}?${query}`)
    this.socket = socket
    socket.onmessage = (e) => {
      if (this.over || this.socket !== socket) return
      const m = JSON.parse(String(e.data)) as Heard
      this.tries = 0
      if (m.no) this.over = true
      if (as === 'phone' && m.seat !== undefined) this.seat = m.seat
      if (m.open || (as === 'phone' && m.seat !== undefined)) state(true)
      hear(m)
    }
    socket.onclose = () => {
      if (this.over || this.socket !== socket) return
      state(false)
      this.timer = window.setTimeout(() => this.connect(), Math.min(4000, 300 * 2 ** this.tries++))
    }
  }

  send(m: object) {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(m))
  }

  close() {
    this.over = true
    clearTimeout(this.timer)
    this.socket?.close()
  }
}
