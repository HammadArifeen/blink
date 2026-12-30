import type { Recipe } from './custom.ts'
import { squadFrom } from './custom.ts'
import type { Match } from './match.ts'
import type { Phase, Scene } from './scene.ts'
import { clockAt, isLit } from './scene.ts'
import type { LaneCount, RoundPlan, RoundResult, Trap } from './sim.ts'
import { countLanes, planRound, scoreRound } from './sim.ts'
import type { Squad } from './squads.ts'
import { squadById } from './squads.ts'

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
  score: number
  wins: boolean[]
}

const CHANNEL = 'blink.live'
const EVERY = 0.1

export function liveOf(m: Match, id: string): Live {
  const round = m.plan.index
  const before = m.recording.traps[round - 1]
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
    score: m.hud.score,
    wins: m.hud.log.map((r) => r.won),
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
  readonly squad: Squad
  plan: RoundPlan
  phase: Phase
  t: number
  age = 0
  traps: Trap[] = []
  landed: number[] = []
  ghostTraps: Trap[] = []
  aim: Scene['aim'] = null
  result: RoundResult | null = null

  constructor(live: Live) {
    const squad = live.made ? squadFrom(live.made) : squadById(live.squad)
    if (!squad) throw new Error(`Unknown squad: ${live.squad}`)
    this.id = live.id
    this.squad = squad
    this.plan = planRound(squad, live.seed, live.round, live.lanes)
    this.phase = live.phase
    this.t = live.t
    this.apply(live)
  }

  apply(live: Live) {
    if (live.round !== this.plan.index) {
      this.plan = planRound(this.squad, live.seed, live.round, live.lanes)
      this.landed = []
    }
    // Our own clock runs on between messages. Only correct it when it has drifted.
    if (live.phase !== this.phase || Math.abs(live.t - this.t) > 0.25) this.t = live.t
    this.phase = live.phase
    this.traps = live.traps
    this.landed = live.traps.map((_, i) => this.landed[i] ?? this.age)
    this.ghostTraps = live.ghostTraps
    this.aim = live.aim
    this.result = this.phase === 'replay' || this.phase === 'snap' ? scoreRound(this.plan, this.traps) : null
  }

  step(dt: number) {
    this.age += dt
    this.t += dt
  }

  get clock(): number {
    return Math.min(this.plan.lock, clockAt(this.phase, this.t, this.plan))
  }

  get lit(): boolean {
    return isLit(this.phase)
  }
}
