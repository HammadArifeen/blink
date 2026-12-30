// Usage: node tests/balance.report.ts <squadId>. Run one process per squad.
import { botMatch, type BotKind } from '../src/game/bots.ts'
import { squadById } from '../src/game/squads.ts'
import { ROUNDS } from '../src/game/sim.ts'

const N = 400
const q = squadById(process.argv[2])!
const run = (k: BotKind, hold?: number, error?: number) => {
  let score = 0
  const wins = Array(ROUNDS).fill(0)
  for (let i = 1; i <= N; i++) {
    const m = botMatch(k, q, i * 7919, hold, error)
    score += m.score / N
    m.rounds.forEach((r, j) => (wins[j] += r.won ? 100 / N : 0))
  }
  return { score: Math.round(score), wins: wins.map(Math.round).join(' ') }
}
const lit = run('literal')
const read = run('reader')
console.log(`${q.name.padEnd(12)} score random ${run('random').score} | literal ${lit.score} | reader ${read.score}
  round win %  literal ${lit.wins} | reader ${read.wins}
  reader score by hold 0/.22/.45/.67/.9: ${[0, 0.225, 0.45, 0.675, 0.9].map((h) => run('reader', h).score).join(' / ')}
  same, shaky aim (error 90):            ${[0, 0.225, 0.45, 0.675, 0.9].map((h) => run('reader', h, 90).score).join(' / ')}`)
