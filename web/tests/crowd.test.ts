import assert from 'node:assert/strict'
import { test } from 'node:test'
import { autoplay } from '../src/game/autoplay.ts'
import { Mirror, liveOf } from '../src/game/live.ts'
import { Match } from '../src/game/match.ts'
import { runnerAt } from '../src/game/sim.ts'
import { ALL } from './cast.ts'

test('the crowd screen shows exactly what is happening in the match, for every squad', () => {
  for (const q of ALL) {
    const m = new Match(q, 777)
    const drive = autoplay()
    // Sent through JSON, as a reminder that only plain data crosses windows.
    const send = () => JSON.parse(JSON.stringify(liveOf(m, 'x')))
    const mirror = new Mirror(send())
    for (let i = 0; i < 60 * 120 && m.phase !== 'done'; i++) {
      drive(m)
      m.step(1 / 60)
      mirror.step(1 / 60)
      if (i % 6) continue
      mirror.apply(send())
      assert.equal(mirror.phase, m.phase)
      assert.equal(mirror.traps.length, m.traps.length)
      m.plan.runners.forEach((r, n) => {
        const a = runnerAt(r, m.clock)
        const b = runnerAt(mirror.plan.runners[n], mirror.clock)
        assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 60, `${q.id} round ${m.plan.index} ${m.phase}`)
      })
      if (m.phase === 'snap') assert.equal(mirror.result!.score, m.result!.score)
    }
    assert.equal(m.phase, 'done')
  }
})
