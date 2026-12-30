import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mirror, liveOf } from '../src/game/live.ts'
import { MAPS, laneOf } from '../src/game/maps.ts'
import { Match } from '../src/game/match.ts'
import { HALF, ROUNDS, runnerAt } from '../src/game/sim.ts'
import { SQUADS } from '../src/game/squads.ts'
import type { Move } from '../src/game/steer.ts'
import { Herd, planDuel, tellOf } from '../src/game/steer.ts'
import { seeds } from './cast.ts'

const DT = 1 / 60
const duel = (seed = 5) => new Match(SQUADS[0], seed, { rival: SQUADS[2] })
const until = (m: Match, phase: string) => {
  for (let i = 0; i < 60 * 60 && m.phase !== phase; i++) m.step(DT)
  assert.equal(m.phase, phase)
}
const both = (m: Match) => {
  m.setReady('hunter')
  m.setReady('runner')
}

test('a duel waits for both players, at the start and at the swap', () => {
  const m = duel()
  for (let i = 0; i < 600; i++) m.step(DT)
  assert.equal(m.phase, 'ready')
  m.setReady('runner')
  m.setReady('runner')
  assert.equal(m.phase, 'ready')
  m.setReady('hunter')
  assert.equal(m.phase, 'card')
  until(m, 'ready')
  assert.equal(m.plan.index, HALF)
  assert.deepEqual(m.hud.duel!.ready, { runner: false, hunter: false })
  assert.equal(m.squad, SQUADS[2])
  both(m)
  until(m, 'done')
  assert.equal(m.hud.log.length, ROUNDS)
})

test('points go to whoever is hunting', () => {
  const m = duel()
  both(m)
  while (m.phase !== 'done') {
    if (m.phase === 'ready') both(m)
    // Only the second half catches anybody.
    if (m.phase === 'dark' && m.plan.index >= HALF && m.hud.duel!.committed && !m.traps.length) {
      const soon = m.plan.runners[0].track!.at(-1)!
      m.press(soon)
      m.release()
    }
    m.step(DT)
  }
  const { scores } = m.hud.duel!
  assert.equal(scores[1], 0)
  assert.ok(scores[0] > 0)
  assert.equal(scores[0], m.hud.log.slice(HALF).reduce((s, r) => s + r.score, 0))
})

test('orders work in the dark until the squad commits, and never in the light', () => {
  const m = duel()
  both(m)
  until(m, 'glimpse')
  m.steerMove('sprint')
  assert.equal(m.plan.herd!.orders.length, 0)
  m.steerLane(1)
  assert.equal(m.plan.herd!.orders[0].t, m.plan.glimpse)
  until(m, 'dark')
  m.steerMove('sprint')
  m.steerMove('sprint')
  assert.equal(m.plan.herd!.orders.length, 2)
  while (!m.hud.duel!.committed) m.step(DT)
  m.steerMove('back')
  m.steerLane(-1)
  assert.equal(m.plan.herd!.orders.length, 2)
  assert.ok(m.plan.lock - m.clock > 1.4)
})

test('every order does what it says', () => {
  const end = (move: Move) => {
    const h = new Herd(MAPS[0], 1, 3)
    h.order({ t: 1, move })
    h.until(4)
    return h.runners[0].track!.at(-1)!.x
  }
  const [jog, sprint, freeze, back] = (['jog', 'sprint', 'freeze', 'back'] as const).map(end)
  assert.ok(sprint > jog + 80 && jog > freeze + 80 && freeze > back + 20, `${[sprint, jog, freeze, back]}`)
})

test('a squad reaches any lane on every map, and always stays on the bridges', () => {
  for (const map of MAPS)
    for (const from of [0, 1, 2] as const)
      for (const to of [0, 1, 2] as const) {
        const h = new Herd(map, from, 9)
        for (let k = from; k !== to; k += Math.sign(to - from)) h.order({ t: 0.5, lane: Math.sign(to - from) as 1 | -1 })
        // Turning back on the way must not break the route.
        h.order({ t: 3, move: 'back' })
        h.order({ t: 4.2, move: 'sprint' })
        h.until(16)
        assert.ok(h.arrived, `${map.id} ${from} to ${to}`)
        assert.equal(laneOf(map, h.runners[0].track!.at(-1)!), to, `${map.id} ${from} to ${to}`)
        for (const r of h.runners)
          for (let i = 1; i < r.track!.length; i++) {
            const a = r.track![i - 1]
            const b = r.track![i]
            assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 4, `${map.id} jumped at ${i}`)
          }
      }
})

test('both halves are mirror images, so neither player has it easier', () => {
  for (const seed of seeds)
    for (let i = 0; i < HALF; i++) {
      const [a, b] = [planDuel(seed, i), planDuel(seed, i + HALF)]
      assert.equal(a.map.id, b.map.id)
      assert.equal(a.herd!.start, b.herd!.start)
      assert.equal(a.lock, b.lock)
    }
  assert.equal(new Set([0, 1, 2].map((i) => planDuel(8, i).map.id)).size, 3)
})

test('the crowd sees a steered squad exactly where it is', () => {
  const m = duel(31)
  both(m)
  const send = () => JSON.parse(JSON.stringify(liveOf(m, 'x')))
  const mirror = new Mirror(send())
  for (let i = 0; m.phase !== 'done'; i++) {
    if (m.phase === 'ready') both(m)
    if (m.phase === 'dark') {
      if (i % 47 === 0) m.steerLane(i % 2 ? 1 : -1)
      if (i % 31 === 0) m.steerMove((['sprint', 'back', 'freeze', 'jog'] as const)[(i / 31) % 4])
      if (i % 90 === 0) {
        m.press({ x: 400, y: 300 })
        m.release()
      }
    }
    m.step(DT)
    mirror.step(DT)
    if (i % 6) continue
    mirror.apply(send())
    assert.equal(mirror.squad.id, m.squad.id)
    m.plan.runners.forEach((r, n) => {
      const a = runnerAt(r, m.clock)
      const b = runnerAt(mirror.plan.runners[n], mirror.clock)
      assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 45, `round ${m.plan.index} ${m.phase}`)
    })
    if (m.phase === 'snap') assert.equal(mirror.result!.score, m.result!.score)
  }
})

test('a duel fits a booth visit', () => {
  const m = duel()
  both(m)
  while (m.phase !== 'done') {
    if (m.phase === 'ready') both(m)
    m.step(DT)
  }
  assert.ok(m.age > 60 && m.age < 95, `${m.age}s`)
})

test('it finds a habit only when there is one', () => {
  const run = (...orders: { lane?: 1 | -1; move?: Move }[]) => {
    const h = new Herd(MAPS[0], 1, 3)
    orders.forEach((o, i) => h.order({ t: 1 + i / 10, ...o }))
    h.until(5)
    return h
  }
  assert.equal(tellOf([run({ lane: 1 }), run({ lane: -1 }), run({ lane: 1 })]), 'They changed lane every time.')
  assert.equal(
    tellOf([run({ move: 'sprint' }), run({ move: 'sprint' }), run({ move: 'sprint' })]),
    'They finished in the lane they started from and sprinted every time.',
  )
  assert.equal(tellOf([run({ lane: 1 }), run({ move: 'sprint' }), run({ move: 'back' })]), 'No habit to find. They were hard to read.')
})
