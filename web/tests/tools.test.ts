import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Mirror, liveOf } from '../src/game/live.ts'
import type { GameMap, NodeId } from '../src/game/maps.ts'
import { MAPS, WORLD, flipMap } from '../src/game/maps.ts'
import { Match } from '../src/game/match.ts'
import { FLARE, ROUNDS, planRound, runnerAt } from '../src/game/sim.ts'
import { SQUADS } from '../src/game/squads.ts'
import { Herd, TICK } from '../src/game/steer.ts'
import { bridgeAt, canShut, swiped, withFlare, withGate } from '../src/game/tools.ts'
import { ALL, seeds } from './cast.ts'

const mid = (map: GameMap, a: NodeId, b: NodeId) => ({
  a,
  b,
  x: (map.nodes[a].x + map.nodes[b].x) / 2,
  y: (map.nodes[a].y + map.nodes[b].y) / 2,
})
const open = (map: GameMap) => map.edges.filter(([a, b]) => canShut(map, a, b)).map(([a, b]) => mid(map, a, b))

/** Plays up to `t` seconds into the dark of a round. */
function darkOf(round: number, t: number, squad = SQUADS[0], seed = 5) {
  const m = new Match(squad, seed)
  while (!(m.plan.index === round && m.phase === 'dark' && m.t >= t)) m.step(1 / 60)
  return m
}

test('every map has bridges to shut, and never one that would lock the squad in', () => {
  for (const map of [...MAPS, ...MAPS.map(flipMap)]) {
    assert.ok(open(map).length >= 5, map.id)
    for (const [a, b] of map.edges) if (a[0] === 's' || b[0] === 's') assert.equal(canShut(map, a, b), false)
  }
})

test('a gate changes only what happens after it, and nobody jumps or crosses it', () => {
  for (const q of ALL)
    for (const s of seeds.slice(0, 5)) {
      const plan = planRound(q, s, 3, [1, 0, 2])
      const t = plan.glimpse + 0.6
      for (const shut of open(plan.map)) {
        const after = withGate(plan, shut, t)
        const n0 = plan.map.nodes[shut.a]
        const len = Math.hypot(shut.x - n0.x, shut.y - n0.y)
        const ux = (shut.x - n0.x) / len
        const uy = (shut.y - n0.y) / len
        after.runners.forEach((r, i) => {
          for (let k = 0; k <= 12; k++) {
            const p = runnerAt(r, (t * k) / 12)
            const o = runnerAt(plan.runners[i], (t * k) / 12)
            assert.ok(Math.hypot(p.x - o.x, p.y - o.y) < 1e-6, `${q.id} moved before the gate`)
          }
          let was = runnerAt(r, t)
          for (let at = t; at < plan.lock; at += 1 / 30) {
            const p = runnerAt(r, at)
            assert.ok(Math.hypot(p.x - was.x, p.y - was.y) < 8, `${q.id} jumped`)
            assert.ok(p.x > 0 && p.x < WORLD.w && p.y > 0 && p.y < WORLD.h, `${q.id} left the map`)
            const side = (o: typeof p) => (o.x - r.offset.x - shut.x) * ux + (o.y - r.offset.y - shut.y) * uy
            const off = Math.abs((p.x - r.offset.x - shut.x) * uy - (p.y - r.offset.y - shut.y) * ux)
            if (off < 1) assert.ok(side(p) * side(was) >= -1e-6, `${q.id} went through the gate on ${plan.map.id}`)
            was = p
          }
        })
      }
    }
})

test('whoever runs into a gate knocks, then ends up somewhere else', () => {
  let knocked = 0
  for (const s of seeds) {
    const plan = planRound(SQUADS[0], s, 1, [0, 0, 0])
    for (const shut of open(plan.map)) {
      const after = withGate(plan, shut, plan.glimpse + 0.3)
      const stopped = after.runners.filter((r) => r.stop).length
      assert.ok(after.gate!.knocks.length <= stopped)
      knocked += after.gate!.knocks.length
      for (const k of after.gate!.knocks) assert.ok(k >= after.gate!.t && k <= plan.lock)
    }
  }
  assert.ok(knocked > 100)
})

test('a flare makes exactly the runners it lights run further', () => {
  for (const q of ALL) {
    const plan = planRound(q, 77, 2, [0, 1, 0])
    const t = plan.glimpse + 1
    const at = runnerAt(plan.runners[0], t)
    const after = withFlare(plan, at, t)
    plan.runners.forEach((r, i) => {
      const p = runnerAt(r, t)
      const lit = Math.hypot(p.x - at.x, p.y - at.y) <= FLARE.r
      assert.equal(after.runners[i] !== r, lit, q.id)
    })
    assert.deepEqual(after.free, plan)
  }
})

test('tap, hold and swipe are told apart', () => {
  const m = darkOf(2, 0.5)
  const spot = { x: 200, y: 300 }
  m.press(spot)
  for (let i = 0; i < 4; i++) m.step(1 / 60)
  m.release()
  assert.ok(m.plan.flare && !m.plan.gate && !m.traps.length, 'a tap is a flare')
  m.press(spot)
  for (let i = 0; i < 24; i++) m.step(1 / 60)
  m.point({ x: 420, y: 300 })
  m.release()
  assert.ok(!m.plan.gate, 'dragging a trap that is already set up is not a swipe')
  assert.deepEqual([m.traps.length, m.traps[0].x], [1, 420])
  const shut = open(m.plan.map)[0]
  const n = m.plan.map.nodes[shut.a]
  const len = Math.hypot(shut.x - n.x, shut.y - n.y)
  const [px, py] = [-(shut.y - n.y) / len, (shut.x - n.x) / len]
  m.press({ x: shut.x - px * 50, y: shut.y - py * 50 })
  for (let i = 1; i <= 5; i++) {
    m.step(1 / 60)
    m.point({ x: shut.x + px * (i * 20 - 50), y: shut.y + py * (i * 20 - 50) })
  }
  m.release()
  assert.ok(m.plan.gate, 'a quick move across a bridge is a gate')
  assert.deepEqual([m.plan.gate!.a, m.plan.gate!.b], [shut.a, shut.b])
  assert.equal(m.traps.length, 1)
})

test('with the flare used, or no time left, a tap still sets a trap', () => {
  const m = darkOf(2, 0.5)
  const tap = () => {
    m.press({ x: 500, y: 300 })
    m.step(1 / 60)
    m.release()
  }
  tap()
  tap()
  assert.deepEqual([!!m.plan.flare, m.traps.length], [true, 1])
  const late = darkOf(2, 4.6)
  late.press({ x: 500, y: 300 })
  late.step(1 / 60)
  late.release()
  assert.deepEqual([!!late.plan.flare, late.traps.length], [false, 1])
})

test('a match with tools still replays the same, and its notes show what really happened', () => {
  const m = darkOf(1, 0.4)
  m.shut({ shut: open(m.plan.map)[0], ok: true })
  assert.equal(m.plans[1], m.plan)
  assert.ok(m.plans[1].gate && m.plans[1].free)
  assert.equal(m.hud.gate, false)
  assert.equal(m.hud.flare, null)
  assert.equal(m.plans[0].tools.gate, false)
})

test('swipes and the keyboard find the bridge they are on, and refuse the only way on', () => {
  const yard = MAPS.find((x) => x.id === 'switchyard')!
  const only = mid(yard, 'e1', 'm1')
  assert.equal(swiped(yard, { x: only.x, y: only.y - 60 }, { x: only.x, y: only.y + 60 })!.ok, false)
  assert.equal(bridgeAt(yard, { x: 850, y: 150 })!.shut.a, 'l0')
  assert.equal(swiped(yard, { x: 600, y: 10 }, { x: 640, y: 20 }), null)
})

test('a steered squad that meets a gate turns back and finds another way, on every map', () => {
  for (const map of MAPS)
    for (const lane of [0, 1, 2] as const)
      for (const shut of open(map)) {
        const herd = new Herd(map, lane, 9)
        herd.order({ t: 0.5, gate: shut })
        herd.order({ t: 0.6, move: 'sprint' })
        herd.until(25)
        assert.ok(herd.arrived, `${map.id} lane ${lane} is stuck at ${shut.a}-${shut.b}`)
        const { track } = herd.runners[0]
        for (let i = 1; i < track!.length; i++)
          assert.ok(Math.hypot(track![i].x - track![i - 1].x, track![i].y - track![i - 1].y) < 200 * TICK * 1.6)
      }
})

test('rounds bring the tools in one at a time', () => {
  const kit = Array.from({ length: ROUNDS }, (_, i) => planRound(SQUADS[0], 1, i, [0, 0, 0]).tools)
  assert.deepEqual(kit.map((k) => Number(k.gate) + Number(k.flare)), [0, 1, 2, 2, 2, 2])
})

test('what the crowd sees matches a duel with a gate in it', () => {
  for (const s of seeds.slice(0, 8)) {
    const m = new Match(SQUADS[0], s, { rival: SQUADS[1] })
    m.setReady('runner')
    m.setReady('hunter')
    const send = () => JSON.parse(JSON.stringify(liveOf(m, 'x')))
    const mirror = new Mirror(send())
    for (let i = 0; i < 60 * 20 && m.phase !== 'snap'; i++) {
      if (m.phase === 'dark' && !m.plan.gate && m.t > 0.3) m.shut({ shut: open(m.plan.map)[s % 5], ok: true })
      if (m.phase === 'dark' && !m.plan.flare && m.t > 1.2) m.light({ x: 500, y: 300 })
      if (m.phase === 'dark' && m.t > 1) m.steerMove('sprint')
      m.step(1 / 60)
      mirror.step(1 / 60)
      if (i % 6) continue
      mirror.apply(send())
      m.plan.runners.forEach((r, n) => {
        const a = runnerAt(r, m.clock)
        const b = runnerAt(mirror.plan.runners[n], mirror.clock)
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 60, `seed ${s} ${m.phase}`)
      })
    }
    assert.equal(m.phase, 'snap')
    assert.equal(mirror.plan.gate?.a, m.plan.gate!.a)
    assert.deepEqual(mirror.plan.flare, m.plan.flare)
  }
})
