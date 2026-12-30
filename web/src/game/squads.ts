import type { Recipe } from './custom.ts'
import type { Lane, NodeId } from './maps.ts'
import type { Rng } from './rng.ts'
import { pick } from './rng.ts'
import type { Shape } from './shapes.ts'

/** What one runner intends to do. The simulation turns it into movement. */
export type Intent = {
  waypoints: NodeId[]
  lane: Lane
  /** Speed multiplier per time window (seconds after the lights go out). */
  pace?: { from: number; to: number; mult: number }[]
}

export type HabitContext = {
  rng: Rng
  round: number
  /** The squad breaks its own habit this round. */
  twist: boolean
  /** Stable coin flip for the whole match. */
  matchSide: 0 | 1
  /** How many traps the player put in each lane last round. */
  lastTraps: [number, number, number]
  /** The lane this squad starts from in any given round. */
  startLane: (round: number) => Lane
}

export type Squad = {
  id: string
  name: string
  threat: 1 | 2 | 3 | 4
  color: string
  shape: Shape
  taunt: string
  /** Their route depends on your traps, so a rival's old traps say nothing about this run. */
  reacts?: true
  /** Set when a player made this squad. */
  made?: Recipe
  /** A nudge for first meetings. It says where to look, not what they do. */
  watch: string
  /** Their signature, in semitones above A3. */
  motif: number[]
  /** Shown only after the match. */
  tell: string
  twistTell: string
  /** Index 0 is the captain. */
  plan: (ctx: HabitContext) => Intent[]
}

export const LANES: readonly Lane[] = [0, 1, 2]
export const EDGE_LANES: readonly Lane[] = [0, 2]
export const opposite = (l: Lane): Lane => (2 - l) as Lane
export const straight = (l: Lane): NodeId[] => [`s${l}`, `e${l}`, `m${l}`, `g${l}`]
export const swing = (from: Lane, to: Lane): NodeId[] =>
  from === to ? straight(from) : [`s${from}`, `e${from}`, `l${to}`, `g${to}`]
export const five = (make: (i: number) => Intent): Intent[] => [0, 1, 2, 3, 4].map(make)

export const SQUADS: Squad[] = [
  {
    id: 'redline',
    name: 'Redline',
    threat: 1,
    color: '#ff4b3e',
    shape: 'triangle',
    taunt: 'Blink and we are already gone.',
    watch: 'Watch how far they get.',
    motif: [0, 7, 12],
    tell: 'They jog while you watch, then sprint the moment it goes dark.',
    twistTell: 'In the last round they never sprinted.',
    plan: ({ rng, twist }) => {
      const lane = pick(rng, LANES)
      return five(() => ({
        lane,
        waypoints: straight(lane),
        pace: twist ? [] : [{ from: 0, to: 99, mult: 1.36 }],
      }))
    },
  },
  {
    id: 'stutterstep',
    name: 'Stutterstep',
    threat: 1,
    color: '#ff9f1c',
    shape: 'bar',
    taunt: 'What is the rush?',
    watch: 'Watch how far they get.',
    motif: [5, 5, 0],
    tell: 'They stop dead in the dark, wait, then carry on. They never get as far as you expect.',
    twistTell: 'In the last round they never stopped.',
    plan: ({ rng, twist }) => {
      const lane = pick(rng, LANES)
      return five(() => ({
        lane,
        waypoints: straight(lane),
        pace: twist ? [] : [{ from: 0.8, to: 3.2, mult: 0 }],
      }))
    },
  },
  {
    id: 'hookshot',
    name: 'Hookshot',
    threat: 2,
    color: '#8a4fff',
    shape: 'hook',
    taunt: 'Sure. We are definitely going that way.',
    watch: 'Watch which side they finish on.',
    motif: [0, 6, 3],
    tell: 'They show you one side, then swing to the opposite one.',
    twistTell: 'In the last round the side they showed you was the truth.',
    plan: ({ rng, twist }) => {
      const lane = pick(rng, EDGE_LANES)
      const to = twist ? lane : opposite(lane)
      return five(() => ({ lane, waypoints: swing(lane, to) }))
    },
  },
  {
    id: 'longshadow',
    name: 'Longshadow',
    threat: 2,
    color: '#0f9d74',
    shape: 'diamond',
    taunt: 'Count us again.',
    watch: 'Watch the captain.',
    motif: [7, 3, -5],
    tell: 'Two of them are bait. The captain leads the other two to the opposite side.',
    twistTell: 'In the last round nobody slipped away.',
    plan: ({ rng, twist }) => {
      const lane = pick(rng, EDGE_LANES)
      return five((i) => ({
        lane,
        waypoints: i < 3 && !twist ? swing(lane, opposite(lane)) : straight(lane),
      }))
    },
  },
  {
    id: 'splitwire',
    name: 'Splitwire',
    threat: 2,
    color: '#e0218a',
    shape: 'hex',
    taunt: 'Pick a side. Any side.',
    watch: 'Watch which group is bigger.',
    motif: [0, 4, 8],
    tell: 'They split three and two, and the bigger group swaps sides every round.',
    twistTell: 'In the last round they never split at all.',
    plan: ({ round, twist, matchSide }) => {
      const big: Lane = (round + matchSide) % 2 === 0 ? 0 : 2
      return five((i) => ({
        lane: 1,
        waypoints: twist ? straight(1) : swing(1, i < 3 ? big : opposite(big)),
      }))
    },
  },
  {
    id: 'undertow',
    name: 'Undertow',
    threat: 1,
    color: '#8a5a3b',
    shape: 'plus',
    taunt: 'Forward is such a strong word.',
    watch: 'Watch which way they are facing.',
    motif: [7, 5, 0],
    tell: 'They charge out, then turn round and drift back the way they came.',
    twistTell: 'In the last round they never turned back.',
    plan: ({ rng, twist }) => {
      const lane = pick(rng, LANES)
      return five(() => ({
        lane,
        waypoints: straight(lane),
        pace: twist ? [] : [{ from: 1.7, to: 99, mult: -0.7 }],
      }))
    },
  },
  {
    id: 'encore',
    name: 'Encore',
    threat: 3,
    color: '#e0a800',
    shape: 'arch',
    taunt: 'You have seen this one before.',
    watch: 'Remember where they started.',
    motif: [0, 7, 0],
    tell: 'They finish in the lane where they started the round before.',
    twistTell: 'In the last round they simply stayed in their lane.',
    plan: ({ round, twist, startLane }) => {
      const lane = startLane(round)
      const to = twist || round === 0 ? lane : startLane(round - 1)
      return five(() => ({ lane, waypoints: swing(lane, to) }))
    },
  },
  {
    id: 'mirrormind',
    reacts: true,
    name: 'Mirrormind',
    threat: 3,
    color: '#1769ff',
    shape: 'round',
    taunt: 'We have been watching you too.',
    watch: 'Watch your own traps.',
    motif: [0, 1, 0],
    tell: 'They run to the lane you trapped least last round. You were steering them all along.',
    twistTell: 'In the last round they ran straight at the lane you trapped most.',
    plan: ({ rng, twist, lastTraps, round }) => {
      const tieBreak = pick(rng, LANES)
      let to: Lane = tieBreak
      if (round > 0) {
        const order = [0, 1, 2].map((k) => ((tieBreak + k) % 3) as Lane)
        const goal = twist ? Math.max(...lastTraps) : Math.min(...lastTraps)
        to = order.find((l) => lastTraps[l] === goal)!
      }
      return five(() => ({ lane: 1, waypoints: swing(1, to) }))
    },
  },
  {
    id: 'blackout',
    name: 'Blackout',
    threat: 4,
    color: '#33276b',
    shape: 'star',
    taunt: 'You learned one trick each. We learned two.',
    watch: 'One habit will not be enough.',
    motif: [0, -1, -6],
    tell: 'Two habits, taking turns. One round they swing to the other side, the next they freeze in the dark.',
    twistTell: 'In the last round they did neither.',
    plan: ({ rng, round, twist, matchSide }) => {
      const lane = pick(rng, EDGE_LANES)
      const swings = (round + matchSide) % 2 === 0
      return five(() => ({
        lane,
        waypoints: swings && !twist ? swing(lane, opposite(lane)) : straight(lane),
        pace: swings || twist ? [] : [{ from: 0.8, to: 3.2, mult: 0 }],
      }))
    },
  },
]

export const squadById = (id: string) => SQUADS.find((s) => s.id === id)

/** Not on the roster. They only appear in the lesson. */
export const ROOKIES: Squad = {
  id: 'rookies',
  name: 'Rookies',
  threat: 1,
  color: '#4d7285',
  shape: 'block',
  taunt: '',
  watch: '',
  motif: [0, 4, 7],
  tell: '',
  twistTell: '',
  plan: ({ round }) => {
    const lanes: [Lane, Lane][] = [[1, 1], [1, 1], [2, 0], [0, 2], [2, 0]]
    const [from, to] = lanes[round]
    return five(() => ({ lane: from, waypoints: swing(from, to) }))
  },
}
