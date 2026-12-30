import type { NodeId, Pt } from './maps.ts'
import { WORLD, route } from './maps.ts'
import type { Rng } from './rng.ts'
import { makeRng, mix, range } from './rng.ts'
import type { LaneCount, RoundPlan, Runner, Trap } from './sim.ts'
import { ROUNDS, TRAP, TRAPS, countLanes, measure, planRound, runnerAt, scoreRound, trapAfterHold, travelled } from './sim.ts'
import type { Squad } from './squads.ts'
import type { Shut } from './tools.ts'
import { canShut, withGate } from './tools.ts'

/**
 * Scripted players. They balance the game in tests, and one of them stands in
 * as the sample ghost until a real person records a run.
 */
export type BotKind = 'random' | 'literal' | 'reader'

const wobble = (rng: Rng, n: number) => (rng() + rng() + rng() - 1.5) * n

/** Believes what the glimpse showed: same lane, same speed. */
function takenLiterally(plan: RoundPlan): Runner[] {
  return plan.runners.map((r) => {
    const l = r.lane
    const path = route(plan.map, [`s${l}`, `e${l}`, `m${l}`, `g${l}`])
    return { ...r, path, cum: measure(path), pace: [] }
  })
}

/** What a scripted player expects to happen. A reader needs two rounds of evidence before trusting the habit. */
export function botView(kind: BotKind, squad: Squad, seed: number, plan: RoundPlan, lastTraps: LaneCount): RoundPlan {
  if (kind === 'reader' && plan.index >= 2) return planRound(squad, seed, plan.index, lastTraps, false)
  return { ...plan, runners: takenLiterally(plan) }
}

/** A bridge the captain is about to cross, at time `t`, that can be shut. */
export function botGate(view: RoundPlan, t: number): Shut | null {
  const r = view.runners[0]
  const now = travelled(r, t)
  const names = new Map(Object.entries(view.map.nodes).map(([id, p]) => [p, id as NodeId]))
  for (let i = 1; i < r.path.length; i++) {
    const a = names.get(r.path[i - 1])!
    const b = names.get(r.path[i])!
    const len = r.cum[i] - r.cum[i - 1]
    // Everybody is behind the captain's mark by about four body lengths.
    const d = Math.max(r.cum[i - 1] + 40, now + 90)
    if (d > r.cum[i] - 40 || len < 80 || !canShut(view.map, a, b)) continue
    const f = (d - r.cum[i - 1]) / len
    return { a, b, x: r.path[i - 1].x + (r.path[i].x - r.path[i - 1].x) * f, y: r.path[i - 1].y + (r.path[i].y - r.path[i - 1].y) * f }
  }
  return null
}

/** Traps for where a view says everybody will be. */
export function trapsFor(view: RoundPlan, seed: number, hold: number, error: number): Trap[] {
  const rng = makeRng(mix(seed, view.index, 71))
  return cover(view.runners.map((r) => runnerAt(r, view.lock)), Math.min(hold, TRAP.holdSeconds), rng, error)
}

function cover(points: Pt[], hold: number, rng: Rng, error: number): Trap[] {
  const left = [...points]
  const traps: Trap[] = []
  const r = trapAfterHold({ x: 0, y: 0 }, hold).r
  while (left.length && traps.length < TRAPS) {
    let best: Pt[] = []
    for (const p of left) {
      const near = left.filter((q) => Math.hypot(p.x - q.x, p.y - q.y) < r * 0.95)
      if (near.length > best.length) best = near
    }
    const c = {
      x: best.reduce((s, p) => s + p.x, 0) / best.length + wobble(rng, error),
      y: best.reduce((s, p) => s + p.y, 0) / best.length + wobble(rng, error),
    }
    traps.push(trapAfterHold(c, hold))
    for (const p of best) left.splice(left.indexOf(p), 1)
  }
  return traps
}

export function botTraps(
  kind: BotKind,
  squad: Squad,
  seed: number,
  plan: RoundPlan,
  lastTraps: LaneCount,
  hold = 0.45,
  error = 45,
): Trap[] {
  const rng = makeRng(mix(seed, plan.index, 71))
  if (kind === 'random') {
    return Array.from({ length: TRAPS }, () =>
      trapAfterHold({ x: range(rng, 80, WORLD.w - 80), y: range(rng, 80, WORLD.h - 80) }, hold),
    )
  }
  return trapsFor(botView(kind, squad, seed, plan, lastTraps), seed, hold, error)
}

/** With `gates`, it also shuts a bridge early in every round that allows it. */
export function botMatch(kind: BotKind, squad: Squad, seed: number, hold = 0.45, error = 45, gates = false) {
  let last: LaneCount = [0, 0, 0]
  let score = 0
  let wins = 0
  const rounds = []
  for (let i = 0; i < ROUNDS; i++) {
    let plan = planRound(squad, seed, i, last)
    let traps = botTraps(kind, squad, seed, plan, last, hold, error)
    if (gates && plan.tools.gate) {
      const view = botView(kind, squad, seed, plan, last)
      const at = plan.glimpse + 0.5
      const shut = botGate(view, at)
      if (shut) {
        plan = withGate(plan, shut, at)
        traps = trapsFor(withGate(view, shut, at), seed, hold, error)
      }
    }
    const res = scoreRound(plan, traps)
    last = countLanes(plan.map, traps)
    score += res.score
    if (res.won) wins++
    rounds.push(res)
  }
  return { score, wins, rounds }
}
