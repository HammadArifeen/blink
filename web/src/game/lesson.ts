import { MAPS } from './maps.ts'
import { makeRng } from './rng.ts'
import type { Coach, RoundPlan } from './sim.ts'
import { TRAP, build, runnerAt, trapAfterHold } from './sim.ts'
import { ROOKIES } from './squads.ts'

/** Four tiny rounds: press, hold, get fooled, use what you learned. */
export const LESSONS = 4
const SEED = 11

const COACH: Coach[] = [
  {
    look: ['Look', 'Here they come.'],
    dark: ['They’re still running', 'Press inside the ring. That’s where they’ll be.'],
    won: ['Got them', 'Three out of five wins a round.'],
    lost: ['Just missed', 'Aim for where they’ll be, not where they were.'],
    wait: true,
    traps: 1,
  },
  {
    look: ['Look again', 'The one with the crown is the captain, worth triple.'],
    dark: ['Press and hold', 'Shrink your trap to fit the ring. Small traps pay up to five times more.'],
    won: ['Big payout', 'Smaller is riskier. You choose.'],
    lost: ['That pays', 'A small trap catches fewer, but each one is worth more.'],
    wait: true,
    needMult: 4,
    traps: 1,
  },
  {
    look: ['No help now', 'Three traps. Watch closely.'],
    dark: ['Where will they be?', 'Listen for footsteps. Look for eyes.'],
    won: ['You saw that coming', 'They switched sides in the dark. That’s their habit.'],
    lost: ['They switched sides', 'Every squad has a habit. That one is theirs.'],
    traps: 3,
  },
  {
    look: ['Same squad', 'So, same habit.'],
    dark: ['Where will they be?', 'You know what they do.'],
    won: ['Now you’re reading them', 'Find the habit, win the match.'],
    lost: ['They switched again', 'Find the habit, win the match.'],
    traps: 3,
  },
]

export function planLesson(index: number): RoundPlan {
  const plan = build(
    ROOKIES,
    { rng: makeRng(SEED), round: index, twist: false, matchSide: 0, lastTraps: [0, 0, 0], startLane: () => 1 },
    { map: MAPS[0], seed: SEED, glimpse: 1.3, dark: index < 2 ? 2.4 : 4.4, clues: index < 2 ? [] : [0.35, 0.68] },
  )
  const coach = { ...COACH[index] }
  const ends = plan.runners.map((r) => runnerAt(r, plan.lock))
  if (index === 0) {
    const mid = {
      x: ends.reduce((s, p) => s + p.x, 0) / ends.length,
      y: ends.reduce((s, p) => s + p.y, 0) / ends.length,
    }
    coach.target = trapAfterHold(mid, 0)
  }
  if (index === 1) coach.target = trapAfterHold(ends[0], TRAP.holdSeconds * 0.8)
  return { ...plan, coach }
}
