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

function turnMap(map: GameMap): GameMap {
  const nodes = { ...map.nodes }
  for (const id of Object.keys(nodes) as NodeId[]) nodes[id] = turn(nodes[id])
  return { ...map, nodes, upright: true }
}

const turnRunner = (r: Runner): Runner => ({
  ...r,
  path: r.path.map(turn),
  offset: { x: r.offset.y, y: -r.offset.x },
  track: r.track?.map(turn),
})

const plans = new WeakMap<RoundPlan, RoundPlan>()

/** A plan is turned once and kept, so give this only rounds that no longer change. */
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
    plans.set(plan, out)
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
