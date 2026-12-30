import type { Lane } from './maps.ts'
import type { RoundLog } from './match.ts'
import { mix, pick } from './rng.ts'
import type { Shape } from './shapes.ts'
import type { Intent, Squad } from './squads.ts'
import { EDGE_LANES, LANES, five, opposite, straight, swing } from './squads.ts'

/** Where a player's squad goes, and how it moves once nobody can see it. */
export type RouteKey = 'stay' | 'swing' | 'split' | 'bait'
export type PaceKey = 'steady' | 'sprint' | 'freeze' | 'back'

/** A squad made by a player. Plain data, so it can be saved and sent to the crowd's screen. */
export type Recipe = {
  id: string
  name: string
  /** The maker's initials. */
  by: string
  shape: Shape
  color: string
  route: RouteKey
  pace: PaceKey
}

type Choice<K> = { key: K; label: string; tell: string }

export const ROUTES: Choice<RouteKey>[] = [
  { key: 'stay', label: 'Stay in lane', tell: 'They never leave their lane.' },
  { key: 'swing', label: 'Swing across', tell: 'They show you one side, then swing to the other.' },
  { key: 'split', label: 'Split up', tell: 'They split three and two, and the bigger group swaps sides every round.' },
  { key: 'bait', label: 'Send bait', tell: 'Two of them are bait. The captain leads the others to the opposite side.' },
]

export const PACES: Choice<PaceKey>[] = [
  { key: 'steady', label: 'Keep going', tell: '' },
  { key: 'sprint', label: 'Sprint', tell: 'They sprint the moment it goes dark.' },
  { key: 'freeze', label: 'Freeze', tell: 'They stop dead in the dark, then carry on.' },
  { key: 'back', label: 'Turn back', tell: 'They turn round in the dark and drift back.' },
]

export const SHAPES: Shape[] = ['triangle', 'bar', 'hook', 'diamond', 'hex', 'round', 'plus', 'arch', 'star', 'block']
export const COLORS = ['#ff4b3e', '#ff9f1c', '#e0218a', '#8a4fff', '#1769ff', '#0f9d74', '#8a5a3b', '#33276b']

/** Staying in lane at a steady speed is exactly what the glimpse shows, so there is nothing to learn. */
export const isHabit = (route: RouteKey, pace: PaceKey) => route !== 'stay' || pace !== 'steady'

/** Names come from lists, so nothing rude can reach a public screen. */
const FIRST = ['Velvet', 'Static', 'Paper', 'Copper', 'Quiet', 'Lucky', 'Salty', 'Hollow', 'Turbo', 'Cosmic', 'Sneaky', 'Polite']
const SECOND = ['Moths', 'Geese', 'Otters', 'Comets', 'Kettles', 'Magnets', 'Pretzels', 'Lanterns', 'Badgers', 'Noodles', 'Pigeons', 'Teapots']

export function randomName(taken: string[], rng: () => number = Math.random): string {
  let name = ''
  for (let i = 0; i < 50; i++) {
    name = `${pick(rng, FIRST)} ${pick(rng, SECOND)}`
    if (!taken.includes(name)) break
  }
  return name
}

/** Routes that change lane need longer before the trick, or the two would hide each other. */
function paceOf(pace: PaceKey, moves: boolean): Intent['pace'] {
  if (pace === 'sprint') return [{ from: 0, to: 99, mult: 1.36 }]
  if (pace === 'freeze') return moves ? [{ from: 1.2, to: 2.4, mult: 0 }] : [{ from: 0.8, to: 3.2, mult: 0 }]
  if (pace === 'back') return [{ from: moves ? 3.4 : 1.7, to: 99, mult: -0.7 }]
  return []
}

export function describe(route: RouteKey, pace: PaceKey): string {
  const r = ROUTES.find((x) => x.key === route)!.tell
  return `${r} ${PACES.find((x) => x.key === pace)!.tell}`.trim()
}

export function squadFrom(recipe: Recipe): Squad {
  const { id, name, by, shape, color, route, pace } = recipe
  const h = mix(...[...id].map((ch) => ch.charCodeAt(0)))
  return {
    id,
    name,
    threat: 2,
    color,
    shape,
    made: recipe,
    taunt: [`${by} taught us everything.`, `${by} says you will never get it.`, `${by} sends their regards.`][h % 3],
    watch: 'A player made this squad, so expect anything.',
    motif: [0, [3, 4, 5, 7][(h >>> 4) % 4], [-5, 2, 9, 12][(h >>> 8) % 4]],
    tell: describe(route, pace),
    twistTell: 'In the last round they dropped the act and ran straight on.',
    plan: ({ rng, round, twist, matchSide }) => {
      const lane: Lane = route === 'split' ? 1 : pick(rng, route === 'stay' ? LANES : EDGE_LANES)
      const big: Lane = (round + matchSide) % 2 === 0 ? 0 : 2
      const goal = (i: number): Lane => {
        if (twist || route === 'stay') return lane
        if (route === 'split') return i < 3 ? big : opposite(big)
        return route === 'swing' || i < 3 ? opposite(lane) : lane
      }
      return five((i) => ({
        lane,
        waypoints: goal(i) === lane ? straight(lane) : swing(lane, goal(i)),
        pace: twist ? [] : paceOf(pace, route !== 'stay'),
      }))
    },
  }
}

/** A squad fools a player who wins fewer than half of the rounds. */
export const wasFooled = (log: RoundLog[]) => log.filter((r) => r.won).length < log.length / 2
