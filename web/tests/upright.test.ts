import assert from 'node:assert/strict'
import test from 'node:test'
import { sizeOf } from '../src/game/maps.ts'
import { Match } from '../src/game/match.ts'
import { runnerAt } from '../src/game/sim.ts'
import { SQUADS } from '../src/game/squads.ts'
import { turn, turnPlan, unturn } from '../src/game/upright.ts'

const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1e-6, `${JSON.stringify(a)} is not ${JSON.stringify(b)}`)

test('a touch on the turned map lands where the player sees it', () => {
  for (const p of [{ x: 0, y: 0 }, { x: 1000, y: 600 }, { x: 137, y: 512 }]) near(unturn(turn(p)), p)
})

test('a turned round shows every runner, eye and lane where the match has them', () => {
  for (const squad of SQUADS) {
    const { plan } = new Match(squad, 77)
    const up = turnPlan(plan)
    const { w, h } = sizeOf(up.map)
    plan.runners.forEach((r, i) => {
      for (let t = 0; t <= plan.lock; t += 0.21) near(runnerAt(up.runners[i], t), turn(runnerAt(r, t)))
    })
    plan.pings.forEach((p, i) => near(up.pings[i], turn(p)))
    for (const n of Object.values(up.map.nodes)) assert.ok(n.x >= 0 && n.x <= w && n.y >= 0 && n.y <= h)
  }
})

test('arrow keys move the aim the way they point on a turned map', () => {
  const m = new Match(SQUADS[0], 5)
  m.steer(0, 0)
  const from = turn(m.cursor!)
  m.upright = true
  m.steer(30, 0)
  near(turn(m.cursor!), { x: from.x + 30, y: from.y })
  m.steer(0, -40)
  near(turn(m.cursor!), { x: from.x + 30, y: from.y - 40 })
})
