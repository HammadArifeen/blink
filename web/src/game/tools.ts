import type { GameMap, NodeId, Pt } from './maps.ts'
import { detour } from './maps.ts'
import type { Gate, RoundPlan, Runner } from './sim.ts'
import { FLARE, heard, measure, runnerAt, travelled } from './sim.ts'

/**
 * What the player can do to a squad besides trapping it. Each tool turns a
 * round into a new one that is the same up to that moment, so everything
 * still follows from the seed and a short list of what was used.
 */

/** A shut bridge, before anybody has run into it. */
export type Shut = Pt & { a: NodeId; b: NodeId }

/** Gates stay clear of the junctions, so it is always plain which bridge is shut. */
const CLEAR = 34
/** Swipes that stop just short still count. */
const REACH = 34
/** Caught in the light, they run at this much more than their own pace, for this long. */
const BOLT = { extra: 1, seconds: 0.7 }

const gap = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** A bridge can be shut only if everybody still has a way on. */
export function canShut(map: GameMap, a: NodeId, b: NodeId): boolean {
  if (a[0] === 's' || b[0] === 's') return false
  return [a, b].every((n) => detour(map, n, `g${n[1]}` as NodeId, [a, b], 1) !== null)
}

function shutAt(map: GameMap, a: NodeId, b: NodeId, f: number): Shut {
  const p = map.nodes[a]
  const q = map.nodes[b]
  const edge = Math.min(0.5, CLEAR / gap(p, q))
  const at = Math.min(1 - edge, Math.max(edge, f))
  return { a, b, x: p.x + (q.x - p.x) * at, y: p.y + (q.y - p.y) * at }
}

/** The bridge a swipe crosses, nearest its middle. `ok` is false when that bridge is the only way on. */
export function swiped(map: GameMap, from: Pt, to: Pt): { shut: Shut; ok: boolean } | null {
  const len = gap(from, to)
  if (len < 1) return null
  const ux = (to.x - from.x) / len
  const uy = (to.y - from.y) / len
  const p = { x: from.x - ux * REACH, y: from.y - uy * REACH }
  const dx = ux * (len + REACH * 2)
  const dy = uy * (len + REACH * 2)
  let best: { shut: Shut; ok: boolean; off: number } | null = null
  for (const [a, b] of map.edges) {
    const q = map.nodes[a]
    const ex = map.nodes[b].x - q.x
    const ey = map.nodes[b].y - q.y
    const cross = dx * ey - dy * ex
    // Nearly along the bridge is not across it.
    if (Math.abs(cross) < 0.3 * Math.hypot(dx, dy) * Math.hypot(ex, ey)) continue
    const along = ((q.x - p.x) * ey - (q.y - p.y) * ex) / cross
    const f = ((q.x - p.x) * dy - (q.y - p.y) * dx) / cross
    if (along < 0 || along > 1 || f < 0 || f > 1) continue
    const off = Math.abs(along - 0.5)
    if (!best || off < best.off) best = { shut: shutAt(map, a, b, f), ok: canShut(map, a, b), off }
  }
  return best && { shut: best.shut, ok: best.ok }
}

/** The bridge under a point, for people playing with the keyboard. */
export function bridgeAt(map: GameMap, p: Pt): { shut: Shut; ok: boolean } | null {
  let best: { shut: Shut; ok: boolean; off: number } | null = null
  for (const [a, b] of map.edges) {
    const q = map.nodes[a]
    const ex = map.nodes[b].x - q.x
    const ey = map.nodes[b].y - q.y
    const f = Math.min(1, Math.max(0, ((p.x - q.x) * ex + (p.y - q.y) * ey) / (ex * ex + ey * ey)))
    const off = gap(p, { x: q.x + ex * f, y: q.y + ey * f })
    if (off < 60 && (!best || off < best.off)) best = { shut: shutAt(map, a, b, f), ok: canShut(map, a, b), off }
  }
  return best && { shut: best.shut, ok: best.ok }
}

/** The nearest place on a bridge, where a footstep could be. */
export function onBridge(map: GameMap, p: Pt): Pt {
  let best = { x: p.x, y: p.y }
  let off = Infinity
  for (const [a, b] of map.edges) {
    const q = map.nodes[a]
    const ex = map.nodes[b].x - q.x
    const ey = map.nodes[b].y - q.y
    const f = Math.min(1, Math.max(0, ((p.x - q.x) * ex + (p.y - q.y) * ey) / (ex * ex + ey * ey)))
    const at = { x: q.x + ex * f, y: q.y + ey * f }
    if (gap(p, at) >= off) continue
    off = gap(p, at)
    best = at
  }
  return best
}

/** Which way the shut bridge runs, as one step along it. */
export function along(map: GameMap, { a, b }: { a: NodeId; b: NodeId }): Pt {
  const p = map.nodes[a]
  const q = map.nodes[b]
  const d = gap(p, q)
  return { x: (q.x - p.x) / d, y: (q.y - p.y) / d }
}

/** When each stopped runner reaches the gate, in order. */
function knocksOf(runners: Runner[], until: number): number[] {
  const out: number[] = []
  for (const { stop, ...r } of runners) {
    if (!stop) continue
    for (let t = stop.from; t <= until; t += 1 / 60) {
      const d = travelled(r, t)
      if (stop.back ? d > stop.d : d < stop.d) continue
      out.push(t)
      break
    }
  }
  return out.sort((a, b) => a - b)
}

/** Footsteps not heard yet move with whoever makes them. */
const rehear = (plan: RoundPlan, runners: Runner[], t: number) =>
  plan.pings.map((p) => (p.t > t && p.by ? heard(runners, p.t, p.by) : p))

/** Shuts a bridge at time `t`. Whoever runs into the gate turns back and takes the shortest way round. */
export function withGate(plan: RoundPlan, shut: Shut, t: number): RoundPlan {
  const { map } = plan
  const names = new Map(Object.entries(map.nodes).map(([id, p]) => [p, id as NodeId]))
  const runners = plan.runners.map((r): Runner => {
    const now = travelled(r, t)
    for (let i = 1; i < r.path.length; i++) {
      const from = names.get(r.path[i - 1])
      const to = names.get(r.path[i])
      if (!((from === shut.a && to === shut.b) || (from === shut.b && to === shut.a))) continue
      const d = r.cum[i - 1] + gap(r.path[i - 1], shut)
      // Already past it. It can still stop them on the way back.
      if (d <= now) return { ...r, stop: { d, from: t, back: true } }
      const goal = names.get(r.path[r.path.length - 1])!
      const round = detour(map, from!, goal, [shut.a, shut.b], plan.lean)!
      const path = [...r.path.slice(0, i), { x: shut.x, y: shut.y }, ...round.map((n) => map.nodes[n])]
      return { ...r, path, cum: measure(path), stop: { d, from: t, back: false } }
    }
    return r
  })
  const gate: Gate = { ...shut, t, knocks: knocksOf(runners, plan.lock) }
  return { ...plan, runners, gate, pings: rehear(plan, runners, t), free: plan.free ?? plan }
}

/** Lights up a spot at time `t`. Whoever is caught in it bolts ahead. */
export function withFlare(plan: RoundPlan, at: Pt, t: number): RoundPlan {
  const flare = { x: at.x, y: at.y, t }
  // A person steers this squad, so only that person decides what it does next.
  if (plan.herd) return { ...plan, flare }
  const runners = plan.runners.map((r) =>
    gap(runnerAt(r, t), at) > FLARE.r ? r : { ...r, pace: [...r.pace, { from: t, to: t + BOLT.seconds, mult: 1 + BOLT.extra }] },
  )
  const gate = plan.gate && { ...plan.gate, knocks: knocksOf(runners, plan.lock) }
  return { ...plan, runners, gate, flare, pings: rehear(plan, runners, t), free: plan.free ?? plan }
}
