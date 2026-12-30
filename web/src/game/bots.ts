import type { Pt } from './maps.ts'
import { WORLD, route } from './maps.ts'
import type { Rng } from './rng.ts'
import { makeRng, mix, range } from './rng.ts'
import type { LaneCount, RoundPlan, Runner, Trap } from './sim.ts'
import { ROUNDS, TRAP, TRAPS, countLanes, planRound, runnerAt, scoreRound, trapAfterHold } from './sim.ts'
import type { Squad } from './squads.ts'

/**
 * Scripted players. They balance the game in tests, and one of them stands in
 * as the sample ghost until a real person records a run.
 */
export type BotKind = 'random' | 'literal' | 'reader'

const wobble = (rng: Rng, n: number) => (rng() + rng() + rng() - 1.5) * n

/** Believes what the glimpse showed: same lane, same speed. */
function takenLiterally(plan: RoundPlan): Pt[] {
  return plan.runners.map((r) => {
    const l = r.lane
    const path = route(plan.map, [`s${l}`, `e${l}`, `m${l}`, `g${l}`])
    const cum = [0]
    for (let i = 1; i < path.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y))
    }
    const asSeen: Runner = { ...r, path, cum, pace: [] }
    return runnerAt(asSeen, plan.lock)
  })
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
  // A reader needs two rounds of evidence before trusting the habit.
  const believes =
    kind === 'reader' && plan.index >= 2
      ? planRound(squad, seed, plan.index, lastTraps, false).runners.map((r) => runnerAt(r, plan.lock))
      : takenLiterally(plan)
  return cover(believes, Math.min(hold, TRAP.holdSeconds), rng, error)
}

export function botMatch(kind: BotKind, squad: Squad, seed: number, hold?: number, error?: number) {
  let last: LaneCount = [0, 0, 0]
  let score = 0
  let wins = 0
  const rounds = []
  for (let i = 0; i < ROUNDS; i++) {
    const plan = planRound(squad, seed, i, last)
    const traps = botTraps(kind, squad, seed, plan, last, hold, error)
    const res = scoreRound(plan, traps)
    last = countLanes(plan.map, traps)
    score += res.score
    if (res.won) wins++
    rounds.push(res)
  }
  return { score, wins, rounds }
}
