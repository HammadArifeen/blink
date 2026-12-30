import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botMatch } from '../src/game/bots.ts'
import { MAPS, WORLD, flipMap } from '../src/game/maps.ts'
import { POINTS, ROUNDS, TRAP, countLanes, mapForMatch, planRound, runnerAt, scoreRound, trapAfterHold } from '../src/game/sim.ts'
import { LESSONS, planLesson } from '../src/game/lesson.ts'
import { Match } from '../src/game/match.ts'
import { ROOKIES, SQUADS } from '../src/game/squads.ts'

const seeds = Array.from({ length: 60 }, (_, i) => (i + 1) * 104729)

test('the same seed replays the same match', () => {
  for (const q of SQUADS) assert.deepEqual(planRound(q, 42, 3, [1, 2, 0]), planRound(q, 42, 3, [1, 2, 0]))
})

test('every map comes up and runners stay in the world', () => {
  assert.equal(new Set(seeds.map((s) => mapForMatch(s).id)).size, MAPS.length)
  for (const q of SQUADS)
    for (const s of seeds)
      for (let i = 0; i < ROUNDS; i++) {
        const plan = planRound(q, s, i, [0, 2, 1])
        assert.equal(plan.runners.filter((r) => r.captain).length, 1)
        for (const r of plan.runners)
          for (let t = 0; t <= plan.lock; t += 0.4) {
            const p = runnerAt(r, t)
            assert.ok(p.x > 0 && p.x < WORLD.w && p.y > 0 && p.y < WORLD.h, `${q.id} left the map`)
          }
      }
})

test('runners never jump, even when their pace changes', () => {
  for (const q of SQUADS) {
    const plan = planRound(q, 7, 1, [0, 0, 3])
    for (const r of plan.runners)
      for (let t = 0; t < plan.lock; t += 1 / 60) {
        const a = runnerAt(r, t)
        const b = runnerAt(r, t + 1 / 60)
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 4)
      }
  }
})

test('squads are still on the move when the lights return, not parked at the gate', () => {
  for (const q of SQUADS) {
    let parked = 0
    for (const s of seeds)
      for (let n = 0; n < ROUNDS; n++) {
        const plan = planRound(q, s, n, [1, 0, 2])
        parked += plan.runners.filter((r) => {
          const a = runnerAt(r, plan.lock)
          const b = runnerAt(r, plan.lock + 0.05)
          return a.x === b.x && a.y === b.y
        }).length
      }
    assert.ok(parked / (seeds.length * ROUNDS * 5) < 0.03, `${q.id}: ${parked} parked`)
  }
})

test('the glimpse looks identical whether or not the habit is broken', () => {
  for (const q of SQUADS)
    for (const s of seeds)
      for (let n = 0; n < ROUNDS; n++) {
        const kept = planRound(q, s, n, [1, 0, 2], false)
        const broken = planRound(q, s, n, [1, 0, 2], true)
        kept.runners.forEach((r, i) =>
          assert.deepEqual(runnerAt(r, kept.glimpse), runnerAt(broken.runners[i], kept.glimpse), `${q.id} round ${n}`),
        )
      }
})

test('only the last round can break the habit', () => {
  for (const s of seeds) for (let i = 0; i < ROUNDS - 1; i++) assert.equal(planRound(SQUADS[0], s, i, [0, 0, 0]).twist, false)
  const n = seeds.filter((s) => planRound(SQUADS[0], s, ROUNDS - 1, [0, 0, 0]).twist).length
  assert.ok(n > 15 && n < 50)
})

test('Mirrormind runs to the least trapped lane, or the most trapped when it twists', () => {
  const q = SQUADS.find((x) => x.id === 'mirrormind')!
  const endLane = (twist: boolean) => {
    const path = planRound(q, 9, 5, [1, 2, 0], twist).runners[0].path
    return path[path.length - 1].y
  }
  const map = flipMap(mapForMatch(9))
  assert.equal(endLane(false), map.nodes.g2.y)
  assert.equal(endLane(true), map.nodes.g1.y)
})

test('holding shrinks the trap and raises the payout', () => {
  const p = { x: 1, y: 1 }
  assert.deepEqual([trapAfterHold(p, 0).r, trapAfterHold(p, 0).mult], [TRAP.max, 1])
  assert.deepEqual([trapAfterHold(p, 9).r, trapAfterHold(p, 9).mult], [TRAP.min, TRAP.maxMult])
})

test('a runner in two traps pays once, at the better rate', () => {
  const plan = planRound(SQUADS[0], 3, 0, [0, 0, 0])
  const at = runnerAt(plan.runners[0], plan.lock)
  const res = scoreRound(plan, [trapAfterHold(at, 0), trapAfterHold(at, 9)])
  assert.equal(res.catches.filter((c) => c.runner === 0).length, 1)
  assert.equal(res.catches.find((c) => c.runner === 0)!.points, POINTS.captain * TRAP.maxMult)
  assert.deepEqual(scoreRound(plan, []), { catches: [], caught: 0, score: 0, won: false, sweep: false, near: [] })
  assert.deepEqual(countLanes(MAPS[0], [{ x: 5, y: 100, r: 1, mult: 1 }, { x: 5, y: 500, r: 1, mult: 1 }]), [1, 0, 1])
})

test('learning the habit beats believing the glimpse, for every squad', () => {
  const total = (k: 'literal' | 'reader', q: (typeof SQUADS)[number]) => seeds.reduce((s, x) => s + botMatch(k, q, x).score, 0)
  for (const q of SQUADS) assert.ok(total('reader', q) > 1.4 * total('literal', q), q.name)
})

/** Runs a match to the end, pressing where `aim` says as soon as it goes dark. */
function finish(m: Match, aim: (m: Match) => { x: number; y: number; hold: number }[]) {
  let queue: { x: number; y: number; hold: number }[] = []
  let round = -1
  for (let i = 0; i < 60 * 200 && m.phase !== 'done'; i++) {
    if (m.phase === 'dark' && round !== m.plan.index) {
      round = m.plan.index
      queue = aim(m)
    }
    if (m.phase === 'dark' && !m.aim && queue.length) m.press(queue[0])
    m.step(1 / 60)
    if (m.aim && queue.length && m.aim.held >= queue[0].hold) {
      m.release()
      queue.shift()
    }
  }
  assert.equal(m.phase, 'done')
}

test('following the lesson rings wins the first round and pays in the second', () => {
  const m = new Match(ROOKIES, 1, { lesson: { rounds: LESSONS, plan: planLesson } })
  finish(m, (x) => {
    const t = x.plan.coach!.target
    return t ? [{ ...t, hold: x.plan.index === 0 ? 0 : 0.8 }] : []
  })
  assert.equal(m.hud.log.length, LESSONS)
  assert.ok(m.hud.log[0].won)
  assert.ok(m.hud.log[1].score >= 1200)
  assert.equal(m.hud.ghostScore, 0)
})

test('the lesson waits for a trap and refuses one that is too big', () => {
  const m = new Match(ROOKIES, 1, { lesson: { rounds: LESSONS, plan: planLesson } })
  for (let i = 0; i < 60 * 30; i++) m.step(1 / 60)
  assert.equal(m.phase, 'dark')
  assert.equal(m.plan.index, 0)
  m.press(m.plan.coach!.target!)
  m.release()
  for (let i = 0; i < 60 * 15; i++) m.step(1 / 60)
  assert.equal(m.plan.index, 1)
  m.press(m.plan.coach!.target!)
  m.release()
  assert.ok(m.hud.nudge)
  assert.equal(m.traps.length, 0)
})

test('a recorded run plays back as a ghost with the score it earned', () => {
  const q = SQUADS[0]
  const first = new Match(q, 99)
  finish(first, (x) => [{ ...runnerAt(x.plan.runners[0], x.plan.lock), hold: 0.5 }])
  assert.ok(first.hud.score > 0)
  const second = new Match(q, 99, { ghost: { name: 'AAA', run: first.recording } })
  finish(second, () => [])
  assert.equal(second.hud.ghostScore, first.hud.score)
  assert.equal(second.hud.score, 0)
})

test('a full match fits a booth visit', () => {
  const m = new Match(SQUADS[0], 5)
  finish(m, () => [])
  assert.ok(m.age > 50 && m.age < 90, `${m.age}s`)
})
