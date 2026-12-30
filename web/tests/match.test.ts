import assert from 'node:assert/strict'
import { test } from 'node:test'
import { autoplay } from '../src/game/autoplay.ts'
import { LESSONS, planLesson } from '../src/game/lesson.ts'
import { Match } from '../src/game/match.ts'
import { readOf } from '../src/game/read.ts'
import { ROUNDS, planRound, runnerAt } from '../src/game/sim.ts'
import { ROOKIES, SQUADS } from '../src/game/squads.ts'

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

test('doing what the lesson asks wins each round that has a ring', () => {
  const m = new Match(ROOKIES, 1, { lesson: { rounds: LESSONS, plan: planLesson } })
  finish(m, (x) => {
    const { target, gate, light } = x.plan.coach!
    if (gate) x.shut({ shut: gate, ok: true })
    if (light) x.light(light)
    return target ? [{ ...target, hold: 0.45 }] : []
  })
  assert.equal(m.hud.log.length, LESSONS)
  assert.ok(m.hud.log[0].won, 'the trap round')
  assert.ok(m.hud.log[1].won, 'the gate round')
  assert.ok(m.plans[1].gate!.knocks.length >= 3)
  assert.ok(m.plans[2].flare)
  assert.equal(m.hud.ghostScore, 0)
})

test('the lesson waits for each move and refuses the wrong one', () => {
  const m = new Match(ROOKIES, 1, { lesson: { rounds: LESSONS, plan: planLesson } })
  for (let i = 0; i < 60 * 30; i++) m.step(1 / 60)
  assert.equal(m.phase, 'dark')
  assert.equal(m.plan.index, 0)
  const wait = (seconds: number) => {
    for (let i = 0; i < 60 * seconds; i++) m.step(1 / 60)
  }
  const hold = (at: { x: number; y: number }, seconds: number) => {
    m.press(at)
    wait(seconds)
    m.release()
  }
  hold(m.plan.coach!.target!, 0)
  assert.ok(m.hud.nudge)
  assert.equal(m.traps.length, 0)
  hold(m.plan.coach!.target!, 0.5)
  wait(20)
  assert.equal(m.plan.index, 1)
  assert.equal(m.phase, 'dark')
  hold(m.plan.coach!.target!, 0.5)
  assert.deepEqual([m.hud.nudge, m.traps.length], [true, 0])
  const { x, y } = m.plan.coach!.gate!
  m.press({ x, y: y - 60 })
  m.point({ x, y: y + 60 })
  m.release()
  assert.deepEqual([m.hud.nudge, m.hud.followed], [false, true])
  wait(20)
  assert.equal(m.plan.index, 2)
  assert.equal(m.phase, 'dark')
  hold(m.plan.coach!.light!, 0.5)
  assert.deepEqual([m.hud.nudge, m.traps.length], [true, 0])
  hold(m.plan.coach!.light!, 0.05)
  assert.ok(m.hud.followed && m.plan.flare)
  wait(20)
  assert.equal(m.plan.index, 4)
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

test('the demo plays a whole match by itself and reads the squad, for every squad', () => {
  for (const q of SQUADS) {
    const m = new Match(q, 4242)
    const drive = autoplay()
    for (let i = 0; i < 60 * 120 && m.phase !== 'done'; i++) {
      drive(m)
      m.step(1 / 60)
    }
    assert.equal(m.phase, 'done', q.id)
    assert.ok(m.recording.traps.every((t) => t.length > 0), q.id)
    assert.ok(m.hud.log.slice(2, 5).some((r) => r.won), q.id)
  }
})

test('the read says when the habit was cracked, and leaves the twist out of it', () => {
  const q = SQUADS[0]
  const log = (wins: string) => [...wins].map((w) => ({ won: w === '1', caught: w === '1' ? 4 : 0, score: 0, sweep: false, ghost: 0 }))
  const plans = (seed: number, twist: boolean) =>
    Array.from({ length: ROUNDS }, (_, i) => planRound(q, seed, i, [0, 0, 0], twist && i === ROUNDS - 1))
  const at = (wins: string, twist = false) => readOf(q, 8, plans(8, twist), log(wins))
  assert.equal(at('001111').cracked, 2)
  assert.equal(at('111111').cracked, 0)
  assert.equal(at('111101').cracked, null)
  assert.equal(at('001110').cracked, null)
  assert.equal(at('001110', true).cracked, 2)
  assert.equal(at('001110', true).sawTwist, false)
  assert.equal(at('001111').sawTwist, null)
  assert.equal(at('001111').caught, 16)
})

test('keyboard aim moves the trap being held and stays on the map', () => {
  const m = new Match(SQUADS[0], 5)
  while (m.phase !== 'dark') m.step(1 / 60)
  m.steer(-120, 0)
  m.press(m.cursor!)
  m.steer(0, 50)
  m.release()
  assert.deepEqual([m.traps[0].x, m.traps[0].y], [380, 350])
  m.steer(-9999, 9999)
  assert.deepEqual(m.cursor, { x: 0, y: 600 })
})
