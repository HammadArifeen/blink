import type { Hud, Match, Player } from '../game/match.ts'
import type { Move } from '../game/steer.ts'
import type { LinkOptions, Relay } from './link.ts'
import { Link, newCode, newKey } from './link.ts'
import type { Seat } from './room.ts'
import type { View } from './wire.ts'
import { actOf, perform, viewOf } from './wire.ts'

/** Views go out this often while a round runs. Phones keep moving in between. */
const EVERY = 0.1
/** A phone says it is there every two seconds. After this long without a word, it is gone. */
const SILENT_MS = 6500
/** Once everybody is back, a paused round gives them this long to look up. */
const BREATH = 1.5

type Wire = Pick<Link, 'send' | 'close'>
type Connect = (url: string, options: LinkOptions) => Wire

export type Phones = {
  code: string
  /** The address in the QR code. */
  url: string
  /** Which players have a phone connected. */
  here: [boolean, boolean]
  /** The big screen itself cannot reach the relay. */
  lost: boolean
  /** Everybody is back, and the round is about to go on. */
  soon: boolean
}

/** The big screen's end: it runs the match, and the phones are its controllers. */
export class Host {
  phones: Phones
  /** When a player last did anything. */
  active = performance.now()
  private link: Wire
  private relay: Relay
  private key = newKey()
  private heard: [number, number] = [0, 0]
  private views: [View | null, View | null] = [null, null]
  private moves: [Move, Move] = ['jog', 'jog']
  /** Players trade places after a match, and phones keep their seats. */
  private flipped = false
  private match: Match | null = null
  private onAgain: (() => void) | null = null
  private wait = 0
  private breath = 0
  private lastHud: Hud | null = null
  private watchers = new Set<() => void>()
  private beat: ReturnType<typeof setInterval>
  private connect: Connect

  constructor(relay: Relay, connect: Connect = (url, options) => new Link(url, options)) {
    this.relay = relay
    this.connect = connect
    this.phones = { ...this.room(newCode()), here: [false, false], lost: true, soon: false }
    this.link = this.open()
    // Also keeps phones up to date on screens where no match is running.
    this.beat = setInterval(() => this.check(), 1000)
  }

  private room(code: string) {
    return { code, url: `${this.relay.page}?join=${code}` }
  }

  private open() {
    return this.connect(this.relay.url, {
      as: 'host',
      code: this.phones.code,
      key: this.key,
      state: (up) => this.set({ lost: !up }),
      hear: (m) => {
        if (m.no === 'taken') {
          // Somebody else has this code, so take another.
          this.set(this.room(newCode()))
          this.link = this.open()
        } else if (m.seat !== undefined && m.on !== undefined) this.seat(m.seat, m.on)
        else if (m.seat !== undefined && m.m !== undefined) this.act(m.seat, m.m)
      },
    })
  }

  private player = (seat: Seat): Player => (this.flipped ? (seat === 0 ? 1 : 0) : seat)

  private seat(seat: Seat, on: boolean) {
    const who = this.player(seat)
    this.heard[seat] = performance.now()
    this.moves[who] = 'jog'
    this.active = performance.now()
    if (!on && this.match?.hud.duel?.hunter === who) this.match.cancel()
    const here: [boolean, boolean] = [...this.phones.here]
    here[who] = on
    this.set({ here })
    // Until the first round begins, a phone that left makes room for another.
    if (!on && (!this.match || (this.match.phase === 'ready' && this.match.plan.index === 0))) this.link.send({ free: seat })
    if (on) this.show()
  }

  private act(seat: Seat, raw: unknown) {
    const act = actOf(raw)
    if (!act) return
    if (act.k !== 'here') this.active = performance.now()
    const who = this.player(seat)
    this.heard[seat] = performance.now()
    if (!this.phones.here[who]) this.seat(seat, true)
    if (act.k === 'again') return this.onAgain?.()
    if (!this.match) return
    if (act.k === 'move') {
      this.moves[who] = act.move
      return
    }
    perform(this.match, who, act)
    this.wait = 0
  }

  private check() {
    const now = performance.now()
    for (const seat of [0, 1] as Seat[])
      if (this.phones.here[this.player(seat)] && now - this.heard[seat] > SILENT_MS) this.seat(seat, false)
    // Views from a match that is over, or paused, still reach a phone that comes back.
    this.send()
  }

  /** Both phones are connected, so the match can go on. */
  get complete(): boolean {
    return this.phones.here[0] && this.phones.here[1]
  }

  /** The round may move on. */
  get running(): boolean {
    return this.complete && !this.phones.lost && !this.phones.soon
  }

  /** Runs this match from the phones. After a rematch, whoever hunted first steers first. */
  play(match: Match, flipped: boolean) {
    this.match = match
    if (flipped !== this.flipped) {
      this.flipped = flipped
      const [a, b] = this.phones.here
      this.set({ here: [b, a] })
    }
    this.moves = ['jog', 'jog']
    this.lastHud = null
    this.show()
  }

  /** Call once a frame, before the match moves on. */
  step(dt: number) {
    const { match } = this
    if (!match) return
    this.pause(match, dt)
    const { duel } = match.hud
    if (duel && match.phase === 'dark') match.steerMove(this.moves[duel.runner])
    this.wait -= dt
    if (match.hud === this.lastHud && this.wait > 0) return
    this.lastHud = match.hud
    this.wait = match.phase === 'ready' ? 0.5 : EVERY
    this.show()
  }

  private pause(match: Match, dt: number) {
    if (match.phase !== 'ready' && (!this.complete || this.phones.lost)) {
      this.breath = BREATH
      if (!this.phones.soon) this.set({ soon: true })
    } else if (this.phones.soon) {
      this.breath = match.phase === 'ready' ? 0 : this.breath - dt
      if (this.breath > 0) return
      this.set({ soon: false })
      this.show()
    }
  }

  /** Sends both phones what they should see now. */
  show() {
    const { match } = this
    if (!match) return
    const paused = !this.complete || this.phones.lost ? 'away' : this.phones.soon ? 'soon' : false
    this.views = [viewOf(match, 0, this.key, paused), viewOf(match, 1, this.key, paused)]
    this.send()
  }

  private send() {
    for (const seat of [0, 1] as Seat[]) {
      const who = this.player(seat)
      if (this.phones.here[who] && this.views[who]) this.link.send({ to: seat, m: this.views[who] })
    }
  }

  private set(next: Partial<Phones>) {
    this.phones = { ...this.phones, ...next }
    for (const tell of this.watchers) tell()
  }

  watch = (tell: () => void) => {
    this.watchers.add(tell)
    return () => this.watchers.delete(tell)
  }

  /** Asks to hear when a phone wants another match. */
  again(tell: () => void) {
    this.onAgain = tell
    return () => {
      this.onAgain = null
    }
  }

  close() {
    clearInterval(this.beat)
    this.link.send({ over: true })
    this.link.close()
  }
}
