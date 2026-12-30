import type { Recipe } from './custom.ts'
import { squadFrom } from './custom.ts'
import type { Match, Player } from './match.ts'
import type { Phase, Scene } from './scene.ts'
import { clockAt, isLit } from './scene.ts'
import type { Flare, LaneCount, Ping, RoundPlan, RoundResult, Trap } from './sim.ts'
import { FLARE, countLanes, planRound, scoreRound } from './sim.ts'
import type { Squad } from './squads.ts'
import type { Order } from './steer.ts'
import { planDuel } from './steer.ts'
import { squadById } from './squads.ts'
import type { Shut } from './tools.ts'
import { withFlare, withGate } from './tools.ts'

/**
 * A match, small enough to send ten times a second. The other window rebuilds
 * the squad's movement from the seed, so no positions are sent.
 */
export type Live = {
  id: string
  squad: string
  /** A player's squad travels whole. The other window may not know it. */
  made?: Recipe
  seed: number
  round: number
  lanes: LaneCount
  phase: Phase
  t: number
  traps: Trap[]
  ghostTraps: Trap[]
  aim: Scene['aim']
  slash: Scene['slash']
  gate?: Shut & { t: number }
  flare?: Flare
  score: number
  wins: boolean[]
  duel?: LiveDuel
}

/** What a duel adds. Orders are enough to rebuild where a steered squad went. */
export type LiveDuel = {
  squads: [Sent, Sent]
  hunter: Player
  scores: [number, number]
  committed: boolean
  orders: Order[]
  /** Footsteps and knocks so far. Sent, because a hunter's phone cannot work them out. */
  heard: Ping[]
  knocks: number[]
}
type Sent = { id: string; made?: Recipe }

export function received({ id, made }: Sent): Squad {
  const squad = made ? squadFrom(made) : squadById(id)
  if (!squad) throw new Error(`Unknown squad: ${id}`)
  return squad
}

const CHANNEL = 'blink.live'
const EVERY = 0.1

export function liveOf(m: Match, id: string): Live {
  const round = m.plan.index
  const before = m.recording.traps[round - 1]
  const { duel } = m.hud
  const { gate, flare } = m.plan
  const sent = (s: Squad): Sent => ({ id: s.id, made: s.made })
  return {
    id,
    squad: m.squad.id,
    made: m.squad.made,
    seed: m.seed,
    round,
    lanes: before ? countLanes(m.plans[round - 1].map, before) : [0, 0, 0],
    phase: m.phase,
    t: m.t,
    traps: m.traps,
    ghostTraps: m.ghostTraps,
    aim: m.aim,
    slash: m.slash,
    gate: gate && { a: gate.a, b: gate.b, x: gate.x, y: gate.y, t: gate.t },
    flare,
    score: m.hud.score,
    wins: m.hud.log.map((r) => r.won),
    duel: duel
      ? {
          squads: [sent(duel.squads[0]), sent(duel.squads[1])],
          hunter: duel.hunter,
          scores: duel.scores,
          committed: duel.committed,
          orders: m.plan.herd!.orders,
          heard: m.plan.pings,
          knocks: m.plan.herd!.knocks,
        }
      : undefined,
  }
}

/** What the hunter's phone may know. Where the squad really is stays out of it, except in the light. */
export function veil(live: Live): Live {
  const { duel, flare, phase } = live
  if (!duel || (phase !== 'glimpse' && phase !== 'dark')) return live
  const since = flare ? planDuel(live.seed, live.round).glimpse + live.t - flare.t : Infinity
  return {
    ...live,
    duel: {
      ...duel,
      orders: since < FLARE.seconds ? duel.orders : duel.orders.filter((o) => o.gate),
      heard: duel.heard.map(({ t, x, y }) => ({ t, x, y })),
    },
  }
}

/** Sends a match to any scoreboard window in the same browser. No network. */
export function sender(id: string) {
  const channel = new BroadcastChannel(CHANNEL)
  let wait = 0
  return {
    step(m: Match, dt: number) {
      wait -= dt
      if (wait > 0) return
      wait = EVERY
      channel.postMessage(liveOf(m, id))
    },
    stop() {
      channel.postMessage(null)
      channel.close()
    },
  }
}

export function receive(on: (live: Live | null) => void): () => void {
  const channel = new BroadcastChannel(CHANNEL)
  channel.onmessage = (e: MessageEvent<Live | null>) => on(e.data)
  return () => channel.close()
}

/** Rebuilds the match on the other screen and keeps it moving between messages. */
export class Mirror implements Scene {
  readonly id: string
  squad: Squad
  plan: RoundPlan
  phase: Phase
  t: number
  age = 0
  traps: Trap[] = []
  landed: number[] = []
  ghostTraps: Trap[] = []
  aim: Scene['aim'] = null
  slash: Scene['slash'] = null
  result: RoundResult | null = null

  constructor(live: Live) {
    this.id = live.id
    this.squad = received({ id: live.squad, made: live.made })
    this.plan = this.planFor(live)
    this.phase = live.phase
    this.t = live.t
    this.apply(live)
  }

  apply(live: Live) {
    const newRound = live.round !== this.plan.index
    if (newRound) this.landed = []
    // Squads change at half time in a duel, and while the players are still choosing.
    if (live.squad !== this.squad.id) this.squad = received({ id: live.squad, made: live.made })
    // A new order may belong to a moment we already drew, so the round is run again with it.
    const herd = this.plan.herd
    const used = !live.gate !== !this.plan.gate || !live.flare !== !this.plan.flare
    if (newRound || used || (herd && herd.orders.length !== live.duel!.orders.length)) this.plan = this.planFor(live)
    if (live.duel) {
      this.plan.pings = live.duel.heard
      if (this.plan.gate) this.plan.gate.knocks = live.duel.knocks
    }
    // Our own clock runs on between messages. Only correct it when it has drifted.
    if (live.phase !== this.phase || Math.abs(live.t - this.t) > 0.25) this.t = live.t
    this.phase = live.phase
    this.traps = live.traps
    this.landed = live.traps.map((_, i) => this.landed[i] ?? this.age)
    this.ghostTraps = live.ghostTraps
    this.aim = live.aim
    this.slash = live.slash
    this.follow()
    this.result = this.phase === 'replay' || this.phase === 'snap' ? scoreRound(this.plan, this.traps) : null
  }

  step(dt: number) {
    this.age += dt
    this.t += dt
    this.follow()
  }

  private planFor(live: Live): RoundPlan {
    let plan = live.duel
      ? planDuel(live.seed, live.round, live.duel.orders)
      : planRound(this.squad, live.seed, live.round, live.lanes)
    const { gate, flare } = live
    const lit = () => {
      if (flare) plan = withFlare(plan, flare, flare.t)
    }
    // Whichever was used first changed what the other one met.
    const first = !!flare && !!gate && flare.t < gate.t
    if (first) lit()
    if (gate && !live.duel) plan = withGate(plan, gate, gate.t)
    if (!first) lit()
    return plan
  }

  /** Runs a steered squad up to now, and to the end once every order is in. */
  private follow() {
    const over = this.phase === 'replay' || this.phase === 'snap'
    this.plan.herd?.until(over ? this.plan.lock + 2 : this.clock)
  }

  get clock(): number {
    return Math.min(this.plan.lock, clockAt(this.phase, this.t, this.plan))
  }

  get lit(): boolean {
    return isLit(this.phase)
  }
}
