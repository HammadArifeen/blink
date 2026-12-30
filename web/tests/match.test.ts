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
