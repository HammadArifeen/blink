import type { GameMap, Lane, NodeId, Pt } from './maps.ts'
import { MAPS, flipMap, laneOf, route } from './maps.ts'
import { makeRng, mix, pick, range } from './rng.ts'
import type { HabitContext, Squad } from './squads.ts'
import type { Herd } from './steer.ts'

export const ROUNDS = 6
export const HALF = 3
export const TRAPS = 3
export const RUNNERS = 5
export const WIN_CATCHES = 3

export const TRAP = { max: 95, min: 28, holdSeconds: 0.9, maxMult: 5 }
export const POINTS = { runner: 100, captain: 300, sweep: 500 }

/** A runner this close to a trap was a near miss. */
const NEAR = 26
const TWIST_CHANCE = 0.6
const SPEED = 97

export type Trap = Pt & { r: number; mult: number }
export type LaneCount = [number, number, number]

export type Runner = {
  captain: boolean
  lane: Lane
  path: Pt[]
  cum: number[]
  speed: number
  lead: number
  offset: Pt
  pace: { from: number; to: number; mult: number }[]
  /** Where they were at every tick, when a person steers them. It replaces the path. */
  track?: Pt[]
  /** Where a gate stops them, as a distance along their path. `back` when they run into it on the way back. */
  stop?: { d: number; from: number; back: boolean }
}

/** `by` says whose footstep it was, so it can move when they do. */
export type Ping = Pt & { t: number; by?: { runner: number; dx: number; dy: number }; /** Planted by the runner in a duel. */ fake?: true }

/** A shut bridge. `knocks` are the moments somebody ran into it. */
export type Gate = Pt & { a: NodeId; b: NodeId; t: number; knocks: number[] }
/** A small light in the dark, for a moment. */
export type Flare = Pt & { t: number }
/** Let go sooner than this and it was a tap. */
export const TAP = 0.16
/** Go this far before this long and it is a swipe. Later than that, the trap is being dragged. */
export const SWIPE = { far: 55, soon: 0.28 }
export const FLARE = { r: 118, seconds: 0.95 }

/** Lesson rounds carry their own words and can wait for the player. */
export type Coach = {
  look: [string, string]
  dark: [string, string]
  won: [string, string]
  lost: [string, string]
  /** Said once the player has done what the clock waits for. */
  then?: [string, string]
  /** Hold the clock at `waitAt` until this has been used. */
  wait?: 'trap' | 'gate' | 'flare'
  waitAt?: number
  /** The only bridge that can be shut, and where to swipe. */
  gate?: Pt & { a: NodeId; b: NodeId }
  /** Where to tap. */
  light?: Pt
  /** Reject traps that pay less than this. */
  needMult?: number
  target?: Trap
  traps: number
}

export type RoundPlan = {
  index: number
  map: GameMap
  twist: boolean
  /** Seconds of light, then seconds of dark. Traps close when both have passed. */
  glimpse: number
  dark: number
  lock: number
  runners: Runner[]
  pings: Ping[]
  /** What the player may use this round, besides traps. */
  tools: { gate: boolean; flare: boolean }
  gate?: Gate
  flare?: Flare
  /** The round as it would have gone if the player had not interfered. */
  free?: RoundPlan
  /** Which way they go round a gate when both are as short. It never changes during a match. */
  lean: 1 | -1
  coach?: Coach
  /** Set when a person steers the squad. */
  herd?: Herd
  /** When a steered squad stops taking orders, on the round's clock. */
  commit?: number
}

/** A clue is a faint footstep. There are fewer as the match goes on. */
const CLUES: number[][] = [[0.35, 0.68], [0.35, 0.68], [0.45], [0.45], [0.35], [0.3, 0.6]]
const GLIMPSE = [1.1, 1.0, 0.9, 0.85, 0.8, 0.8]
const DARK = [5, 5, 5, 4.8, 4.8, 5]
/** New tools arrive one round at a time. */
const GATE_FROM = 1
const FLARE_FROM = 2

export function mapForMatch(seed: number): GameMap {
  return MAPS[mix(seed, 77) % MAPS.length]
}

export function measure(path: Pt[]): number[] {
  const cum = [0]
  for (let i = 1; i < path.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y))
  }
  return cum
}

export function planRound(
  squad: Squad,
  seed: number,
  index: number,
  lastTraps: LaneCount,
  forceTwist?: boolean,
): RoundPlan {
  const base = mapForMatch(seed)
  const map = index >= HALF ? flipMap(base) : base
  const final = index === ROUNDS - 1
  const twist = forceTwist ?? (final && makeRng(mix(seed, 991))() < TWIST_CHANCE)
  const ctx: HabitContext = {
    rng: makeRng(mix(seed, index, 13)),
    round: index,
    twist,
    matchSide: (mix(seed, 5) & 1) as 0 | 1,
    lastTraps,
    startLane: (round) => pick(makeRng(mix(seed, round, 57)), [0, 1, 2] as const),
  }
  return build(squad, ctx, { map, seed, glimpse: GLIMPSE[index], dark: DARK[index], clues: CLUES[index], tools: { gate: index >= GATE_FROM, flare: index >= FLARE_FROM } })
}

type Setup = { map: GameMap; seed: number; glimpse: number; dark: number; clues: number[]; tools?: RoundPlan['tools'] }

export function build(squad: Squad, ctx: HabitContext, setup: Setup): RoundPlan {
  const { map, seed, glimpse, dark } = setup
  const index = ctx.round
  const intents = squad.plan(ctx)
  // Body details use their own stream, so breaking the habit changes only the habit.
  const body = makeRng(mix(seed, index, 29))
  const speed = SPEED * range(body, 0.93, 1.07)
  // A loose zigzag, so five runners can be counted in one look.
  const slots = [2, 0, 1, 3, 4]
  const sway = [0, -11, 12, -12, 11]
  const lock = glimpse + dark

  const runners = intents.map((intent, i): Runner => {
    const path = route(map, intent.waypoints)
    return {
      captain: i === 0,
      lane: intent.lane,
      path,
      cum: measure(path),
      speed,
      lead: 12 + slots[i] * 27 + range(body, -4, 4),
      offset: { x: range(body, -4, 4), y: sway[i] + range(body, -3, 3) },
      pace: (intent.pace ?? []).map((p) => ({ ...p, from: p.from + glimpse, to: p.to + glimpse })),
    }
  })

  const noise = makeRng(mix(seed, index, 43))
  const pings = setup.clues.map((f): Ping => {
    const t = glimpse + dark * f
    const by = { runner: Math.floor(noise() * RUNNERS), dx: range(noise, -16, 16), dy: range(noise, -16, 16) }
    return heard(runners, t, by)
  })

  const { tools = { gate: false, flare: false } } = setup
  return { index, map, twist: ctx.twist, glimpse, dark, lock, runners, pings, tools, lean: ctx.matchSide ? 1 : -1 }
}

export function heard(runners: Runner[], t: number, by: NonNullable<Ping['by']>): Ping {
  const p = runnerAt(runners[by.runner], t)
  return { t, x: p.x + by.dx, y: p.y + by.dy, by }
}

/** How far along their path somebody is. */
export function travelled(r: Runner, t: number): number {
  let moved = t
  for (const p of r.pace) {
    const overlap = Math.max(0, Math.min(t, p.to) - p.from)
    moved += overlap * (p.mult - 1)
  }
  const total = r.cum[r.cum.length - 1]
  const least = r.stop?.back && t > r.stop.from ? r.stop.d : 0
  return Math.min(total, Math.max(least, r.lead + r.speed * moved))
}

/** Position is a pure function of time, so replays are exact. */
export function runnerAt(r: Runner, t: number): Pt {
  if (r.track) {
    const at = Math.min(r.track.length - 1, Math.max(0, t * 60))
    const a = r.track[Math.floor(at)]
    const b = r.track[Math.ceil(at)]
    return { x: a.x + (b.x - a.x) * (at % 1), y: a.y + (b.y - a.y) * (at % 1) }
  }
  const d = travelled(r, t)
  let i = 1
  while (i < r.cum.length - 1 && r.cum[i] < d) i++
  const a = r.path[i - 1]
  const b = r.path[i]
  const f = (d - r.cum[i - 1]) / (r.cum[i] - r.cum[i - 1] || 1)
  return { x: a.x + (b.x - a.x) * f + r.offset.x, y: a.y + (b.y - a.y) * f + r.offset.y }
}

/** The longer you hold, the smaller the trap and the bigger the payout. */
export function trapAfterHold(p: Pt, seconds: number): Trap {
  const f = Math.min(1, Math.max(0, seconds / TRAP.holdSeconds))
  return { ...p, r: TRAP.max + (TRAP.min - TRAP.max) * f, mult: 1 + Math.floor(f * (TRAP.maxMult - 1) + 1e-6) }
}

export type Catch = Pt & { runner: number; trap: number; points: number }
export type RoundResult = { catches: Catch[]; caught: number; score: number; won: boolean; sweep: boolean; near: number[] }

export function scoreRound(plan: RoundPlan, traps: Trap[]): RoundResult {
  const catches: Catch[] = []
  const near: number[] = []
  plan.runners.forEach((r, runner) => {
    const p = runnerAt(r, plan.lock)
    let best = -1
    traps.forEach((t, i) => {
      if (Math.hypot(t.x - p.x, t.y - p.y) <= t.r && (best < 0 || t.mult > traps[best].mult)) best = i
    })
    if (best < 0) {
      if (traps.some((t) => Math.hypot(t.x - p.x, t.y - p.y) - t.r <= NEAR)) near.push(runner)
      return
    }
    const value = r.captain ? POINTS.captain : POINTS.runner
    catches.push({ ...p, runner, trap: best, points: value * traps[best].mult })
  })
  const caught = catches.length
  const sweep = caught === RUNNERS
  const score = catches.reduce((s, c) => s + c.points, 0) + (sweep ? POINTS.sweep : 0)
  return { catches, caught, score, won: caught >= WIN_CATCHES, sweep, near }
}

export function countLanes(map: GameMap, traps: Trap[]): LaneCount {
  const out: LaneCount = [0, 0, 0]
  for (const t of traps) out[laneOf(map, t)]++
  return out
}
