import type { Pt } from './maps.ts'
import type { RoundPlan, RoundResult, Trap } from './sim.ts'
import type { Squad } from './squads.ts'

/** `ready` is only in duels: it waits until both players say so. */
export type Phase = 'ready' | 'intro' | 'card' | 'glimpse' | 'dark' | 'replay' | 'snap' | 'done'

export const REPLAY = 1.8

/** Everything needed to draw one moment of a match. */
export type Scene = {
  readonly squad: Squad
  readonly plan: RoundPlan
  readonly phase: Phase
  /** Seconds spent in the current phase. */
  readonly t: number
  /** Seconds since the start. Used for idle motion only. */
  readonly age: number
  readonly clock: number
  readonly lit: boolean
  readonly traps: Trap[]
  /** When each trap landed, on the `age` clock. */
  readonly landed: number[]
  readonly ghostTraps: Trap[]
  readonly result: RoundResult | null
  /** `empty` when every trap is used, so only a tap or a swipe can come of it. */
  readonly aim: { at: Pt; held: number; empty?: boolean } | null
  /** A swipe that is still going. */
  readonly slash?: { from: Pt; to: Pt } | null
  /** Where the next trap would go, for people playing with the keyboard. */
  readonly cursor?: Pt | null
}

/** Simulation time: what moment of the round the runners are at. */
export function clockAt(phase: Phase, t: number, plan: RoundPlan): number {
  switch (phase) {
    case 'ready':
    case 'intro':
    case 'card':
      return 0
    case 'glimpse':
      return t
    case 'dark':
      return plan.glimpse + t
    case 'replay':
      return plan.lock * Math.min(1, t / (REPLAY - 0.15))
    default:
      return plan.lock
  }
}

export const isLit = (phase: Phase) => phase === 'glimpse' || phase === 'replay' || phase === 'snap'
