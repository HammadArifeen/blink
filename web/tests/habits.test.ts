import assert from 'node:assert/strict'
import { test } from 'node:test'
import { botMatch } from '../src/game/bots.ts'
import { randomName, wasFooled } from '../src/game/custom.ts'
import { ROUNDS, planRound, runnerAt } from '../src/game/sim.ts'
import type { Squad } from '../src/game/squads.ts'
import type { Made } from '../src/ui/made.ts'
import { SHELF, leaver } from '../src/ui/made.ts'
import { ALL, MADE, RECIPES, seeds } from './cast.ts'

test('learning the habit beats believing the glimpse, for every squad', () => {
  const total = (k: 'literal' | 'reader', q: Squad) => seeds.reduce((s, x) => s + botMatch(k, q, x).score, 0)
  for (const q of ALL) assert.ok(total('reader', q) > 1.4 * total('literal', q), q.id)
})

test('players can build fifteen habits, and no two end up in the same places', () => {
  assert.equal(MADE.length, 15)
  const ends = MADE.map((q) =>
    seeds.flatMap((s) => {
      const plan = planRound(q, s, 2, [0, 0, 0])
      return plan.runners.map((r) => runnerAt(r, plan.lock))
    }),
  )
  for (let a = 0; a < MADE.length; a++)
    for (let b = a + 1; b < MADE.length; b++) {
      const apart = ends[a].reduce((n, p, i) => n + Math.hypot(p.x - ends[b][i].x, p.y - ends[b][i].y), 0) / ends[a].length
      assert.ok(apart > 60, `${MADE[a].id} and ${MADE[b].id} are ${apart.toFixed(0)} apart`)
    }
})

test('a squad fools whoever wins fewer than half of the rounds, and names do not repeat', () => {
  const log = (wins: number) => Array.from({ length: ROUNDS }, (_, i) => ({ won: i < wins, caught: 0, score: 0, sweep: false, ghost: 0 }))
  assert.deepEqual([0, 2, 3, 6].map((n) => wasFooled(log(n))), [true, true, false, false])
  const names: string[] = []
  for (let i = 0; i < 9; i++) names.push(randomName(names))
  assert.equal(new Set(names).size, 9)
})

test('a full menu drops the squad that fooled fewest, but never one nobody has met', () => {
  const full = (scores: [number, number][]): Made[] =>
    scores.map(([fooled, faced], i) => ({ ...RECIPES[i], at: i, fooled, faced }))
  const rest = Array.from({ length: SHELF - 3 }, (): [number, number] => [4, 5])
  assert.equal(leaver(full([[0, 0], [1, 1]])), null)
  assert.equal(leaver(full([[0, 0], [1, 1], [1, 6], ...rest]))!.at, 2)
  assert.equal(leaver(full(Array.from({ length: SHELF }, () => [0, 0])))!.at, 0)
})
