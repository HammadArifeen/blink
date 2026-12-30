import type { GameMap, NodeId, Pt } from './maps.ts'
import { WORLD } from './maps.ts'
import type { Scene } from './scene.ts'
import type { RoundPlan, Runner } from './sim.ts'

/**
 * On a phone held upright, the map is shown a quarter turn round, so squads run up the screen.
 * Only what is drawn turns. The match itself never knows, so scores and replays stay the same everywhere.
 */
export const turn = (p: Pt): Pt => ({ x: p.y, y: WORLD.w - p.x })
export const unturn = (p: Pt): Pt => ({ x: WORLD.w - p.y, y: p.x })

const turned = <T extends Pt>(p: T): T => ({ ...p, ...turn(p) })

const maps = new WeakMap<GameMap, GameMap>()

export function turnMap(map: GameMap): GameMap {
  const known = maps.get(map)
  if (known) return known
  const nodes = { ...map.nodes }
  for (const id of Object.keys(nodes) as NodeId[]) nodes[id] = turn(nodes[id])
  const out = { ...map, nodes, upright: true }
  maps.set(map, out)
  return out
}

const tracks = new WeakMap<Pt[], Pt[]>()

/** A steered squad's track grows as it runs, so only the new part is turned. */
function turnTrack(track: Pt[]): Pt[] {
  const out = tracks.get(track) ?? []
  tracks.set(track, out)
  for (let i = out.length; i < track.length; i++) out.push(turn(track[i]))
  return out
}

export const turnRunner = (r: Runner): Runner => ({
  ...r,
  path: r.path.map(turn),
  offset: { x: r.offset.y, y: -r.offset.x },
  track: r.track && turnTrack(r.track),
})

const plans = new WeakMap<RoundPlan, RoundPlan>()

/** A plan is turned once and kept, except for a steered squad, which changes as it runs. */
export function turnPlan(plan: RoundPlan): RoundPlan {
  let out = plans.get(plan)
  if (!out) {
    out = {
      ...plan,
      map: turnMap(plan.map),
      runners: plan.runners.map(turnRunner),
      pings: plan.pings.map(turned),
      gate: plan.gate && turned(plan.gate),
      flare: plan.flare && turned(plan.flare),
      coach: plan.coach && {
        ...plan.coach,
        target: plan.coach.target && turned(plan.coach.target),
        gate: plan.coach.gate && turned(plan.coach.gate),
        light: plan.coach.light && turn(plan.coach.light),
      },
    }
    if (!plan.herd) plans.set(plan, out)
  }
  return out
}

export const turnScene = (m: Scene): Scene => ({
  squad: m.squad,
  plan: turnPlan(m.plan),
  phase: m.phase,
  t: m.t,
  age: m.age,
  clock: m.clock,
  lit: m.lit,
  traps: m.traps.map(turned),
  landed: m.landed,
  ghostTraps: m.ghostTraps.map(turned),
  result: m.result,
  aim: m.aim && { ...m.aim, at: turn(m.aim.at) },
  cursor: m.cursor && turn(m.cursor),
  slash: m.slash && { from: turn(m.slash.from), to: turn(m.slash.to) },
})
