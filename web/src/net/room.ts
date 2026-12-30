/**
 * The relay: it passes messages between one big screen and two phones, and
 * understands nothing about the game. The same code runs on this computer and
 * online. It keeps no names, no history and nothing on disk.
 */

export type Peer = { send: (text: string) => void; close: () => void }
export type Seat = 0 | 1
/** Why somebody was turned away or sent off. */
export type No = 'none' | 'full' | 'taken' | 'moved' | 'over'

type Phone = { key: string; peer: Peer | null; spare: number; since: number }

/** Phones send short messages, never faster than somebody could play. */
const PHONE_BYTES = 1000
const HOST_BYTES = 24_000
const PER_SECOND = 40
const BURST = 80

/** Letters that nobody mixes up when reading them off a screen. */
export const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
export const isCode = (code: string) => code.length === 4 && [...code].every((c) => LETTERS.includes(c))
export const isKey = (key: string) => /^[a-z0-9]{8,40}$/.test(key)

const read = (text: string): Record<string, unknown> | null => {
  try {
    const m: unknown = JSON.parse(text)
    return m && typeof m === 'object' ? (m as Record<string, unknown>) : null
  } catch {
    return null
  }
}

export type Line = { hear: (text: string) => void; leave: () => void }

export class Room {
  private host: Peer | null = null
  private hostKey = ''
  private phones: [Phone | null, Phone | null] = [null, null]
  private now: () => number

  constructor(now: () => number = Date.now) {
    this.now = now
  }

  /** Nobody is connected. */
  get empty(): boolean {
    return !this.host && this.phones.every((p) => !p?.peer)
  }

  /** `wish` is the seat a phone had before the connection broke. */
  join(as: 'host' | 'phone', key: string, peer: Peer, wish?: Seat): Line {
    return as === 'host' ? this.joinHost(key, peer) : this.joinPhone(key, peer, wish)
  }

  private refuse(peer: Peer, no: No): Line {
    peer.send(JSON.stringify({ no }))
    peer.close()
    return { hear: () => {}, leave: () => {} }
  }

  private joinHost(key: string, peer: Peer): Line {
    if (this.hostKey && this.hostKey !== key) return this.refuse(peer, 'taken')
    this.hostKey = key
    this.host?.close()
    this.host = peer
    peer.send(JSON.stringify({ open: true }))
    this.phones.forEach((p, seat) => {
      if (!p?.peer) return
      peer.send(JSON.stringify({ seat, on: true }))
      p.peer.send(JSON.stringify({ host: true }))
    })
    return {
      hear: (text) => {
        if (this.host !== peer || text.length > HOST_BYTES) return
        const m = read(text)
        if (!m) return
        if (m.over) return this.end()
        if (m.free === 0 || m.free === 1) return this.free(m.free)
        if (m.to === 0 || m.to === 1) this.phones[m.to]?.peer?.send(JSON.stringify({ m: m.m }))
      },
      leave: () => {
        if (this.host !== peer) return
        this.host = null
        for (const p of this.phones) p?.peer?.send(JSON.stringify({ host: false }))
      },
    }
  }

  private joinPhone(key: string, peer: Peer, wish?: Seat): Line {
    if (!this.hostKey) return this.refuse(peer, 'none')
    const back = this.phones.findIndex((p) => p?.key === key)
    const free = wish !== undefined && !this.phones[wish] ? wish : this.phones.findIndex((p) => !p)
    const seat = (back >= 0 ? back : free) as Seat | -1
    if (seat < 0) return this.refuse(peer, 'full')
    const place = seat as Seat
    const old = this.phones[place]?.peer
    if (old) this.refuse(old, 'moved')
    const phone: Phone = { key, peer, spare: BURST, since: this.now() }
    this.phones[place] = phone
    peer.send(JSON.stringify({ seat: place, host: this.host !== null }))
    this.host?.send(JSON.stringify({ seat: place, on: true }))
    return {
      hear: (text) => {
        if (this.phones[place] !== phone || text.length > PHONE_BYTES) return
        const now = this.now()
        phone.spare = Math.min(BURST, phone.spare + ((now - phone.since) / 1000) * PER_SECOND)
        phone.since = now
        if (phone.spare < 1) return
        phone.spare--
        const m = read(text)
        if (m) this.host?.send(JSON.stringify({ seat: place, m: m.m }))
      },
      leave: () => {
        if (this.phones[place] !== phone) return
        phone.peer = null
        this.host?.send(JSON.stringify({ seat: place, on: false }))
      },
    }
  }

  /** Lets somebody else have this seat. */
  private free(seat: Seat) {
    const peer = this.phones[seat]?.peer
    this.phones[seat] = null
    if (peer) this.refuse(peer, 'over')
  }

  private end() {
    this.free(0)
    this.free(1)
    this.hostKey = ''
    this.host?.close()
    this.host = null
  }
}

/** What a connection asks for in its address, or null when it makes no sense. */
export function asked(query: URLSearchParams): { code: string; as: 'host' | 'phone'; key: string; wish?: Seat } | null {
  const code = query.get('room') ?? ''
  const as = query.get('as')
  const key = query.get('key') ?? ''
  if (!isCode(code) || !isKey(key) || (as !== 'host' && as !== 'phone')) return null
  const seat = query.get('seat')
  return { code, as, key, wish: seat === '0' ? 0 : seat === '1' ? 1 : undefined }
}
