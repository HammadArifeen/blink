import type { Pt } from './maps.ts'
import { MAPS } from './maps.ts'
import { makeRng } from './rng.ts'
import type { Coach, RoundPlan } from './sim.ts'
import { TRAP, build, runnerAt, trapAfterHold } from './sim.ts'
import { ROOKIES } from './squads.ts'
import { withGate } from './tools.ts'

/** Five tiny rounds: trap, gate, flare, get fooled, use what you learned. */
export const LESSONS = 5
const SEED = 11

const COACH: Coach[] = [
  {
    look: ['Look', 'Here they come.'],
    dark: ['They’re still running', 'Press and hold in the ring. Let go when your trap fits it.'],
    won: ['Got them', 'Small traps pay up to five times more. Three out of five wins a round.'],
    lost: ['Just missed', 'Aim for where they’ll be, not where they were.'],
    wait: 'trap',
    needMult: 3,
    traps: 1,
  },
  {
    look: ['Look again', 'This time, get in their way.'],
    dark: ['Shut a gate', 'Swipe across the bridge, along the line.'],
    then: ['Hear them knock?', 'Now they have to go round. Trap them in the ring.'],
    won: ['Cut them off', 'You get one gate a round.'],
    lost: ['They went round', 'After a knock, they take the shortest way on.'],
    wait: 'gate',
    traps: 1,
  },
  {
    look: ['They’re up to something', 'The one with the crown is the captain, worth triple.'],
    dark: ['Light a flare', 'Tap in the ring.'],
    then: ['There they are', 'But the light makes them bolt. Trap them further on.'],
    won: ['Well spotted', 'You get one flare a round.'],
    lost: ['They bolted', 'Anybody caught in the light runs ahead.'],
    wait: 'flare',
    waitAt: 0.9,
    traps: 3,
  },
  {
    look: ['No help now', 'Watch closely.'],
    dark: ['Where will they be?', 'Hold to trap, swipe to shut, tap to light.'],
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

const TOOLS = [
  { gate: false, flare: false },
  { gate: true, flare: false },
  { gate: false, flare: true },
  { gate: true, flare: true },
  { gate: true, flare: true },
]
const DARK = [2.4, 4.6, 3.8, 4.6, 4.6]

const middle = (points: Pt[]): Pt => ({
  x: points.reduce((s, p) => s + p.x, 0) / points.length,
  y: points.reduce((s, p) => s + p.y, 0) / points.length,
})

export function planLesson(index: number): RoundPlan {
  const plan = build(
    ROOKIES,
    { rng: makeRng(SEED), round: index, twist: false, matchSide: 0, lastTraps: [0, 0, 0], startLane: () => 1 },
    { map: MAPS[0], seed: SEED, glimpse: 1.3, dark: DARK[index], clues: index < 3 ? [] : [0.35, 0.68], tools: TOOLS[index] },
  )
  const coach = { ...COACH[index] }
  const ends = (p: RoundPlan) => middle(p.runners.map((r) => runnerAt(r, p.lock)))
  if (index === 0) coach.target = trapAfterHold(ends(plan), TRAP.holdSeconds * 0.5)
  if (index === 1) {
    const { e1, m1 } = plan.map.nodes
    coach.gate = { a: 'e1', b: 'm1', x: (e1.x + m1.x) / 2, y: (e1.y + m1.y) / 2 }
    // The clock stands still until the gate is up, so where they go next is known.
    coach.target = trapAfterHold(ends(withGate(plan, coach.gate, plan.glimpse)), TRAP.holdSeconds * 0.25)
  }
  if (index === 2) coach.light = middle(plan.runners.map((r) => runnerAt(r, plan.glimpse + coach.waitAt!)))
  return { ...plan, coach }
}
