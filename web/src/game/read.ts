import { botTraps } from './bots.ts'
import type { RoundLog } from './match.ts'
import type { RoundPlan } from './sim.ts'
import { ROUNDS, scoreRound } from './sim.ts'
import type { Squad } from './squads.ts'

/** How well a player read one squad over a match. */
export type Read = {
  /** First round of the unbroken run of wins that lasted to the end, or null. */
  cracked: number | null
  /** Runners caught in the whole match. */
  caught: number
  /** What the same match pays somebody who simply trusts the glimpse. */
  glimpse: number
  /** Only set when the squad broke its habit. */
  sawTwist: boolean | null
}

export function readOf(squad: Squad, seed: number, plans: RoundPlan[], log: RoundLog[]): Read {
  // A broken habit says nothing about whether you had learned it.
  const typical = log.filter((_, i) => !plans[i].twist)
  let from = typical.length
  while (from > 0 && typical[from - 1].won) from--
  const twisted = plans[ROUNDS - 1]?.twist
  return {
    // One win at the end could be luck. Two in a row is a read.
    cracked: typical.length - from >= 2 ? from : null,
    caught: log.reduce((n, r) => n + r.caught, 0),
    glimpse: plans.reduce(
      (n, plan) => n + scoreRound(plan.free ?? plan, botTraps('literal', squad, seed, plan.free ?? plan, [0, 0, 0], 0.45, 0)).caught,
      0,
    ),
    sawTwist: twisted ? log[ROUNDS - 1].won : null,
  }
}
