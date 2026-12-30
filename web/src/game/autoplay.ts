import { botTraps } from './bots.ts'
import type { Match } from './match.ts'
import type { LaneCount, Trap } from './sim.ts'
import { countLanes } from './sim.ts'

/** Plays a match by itself while nobody is at the booth. Call it before every step. */
export function autoplay(): (m: Match) => void {
  const hold = 0.5
  let round = -1
  let queue: Trap[] = []
  let next = 0
  return (m) => {
    if (m.phase !== 'dark') return
    if (round !== m.plan.index) {
      round = m.plan.index
      const last = m.recording.traps[round - 1]
      const lanes: LaneCount = last ? countLanes(m.plans[round - 1].map, last) : [0, 0, 0]
      queue = botTraps('reader', m.squad, m.seed, m.plan, lanes, hold, 40)
      next = 0.8
    }
    if (m.aim) {
      if (m.aim.held < hold) return
      m.release()
      queue.shift()
      next = m.t + 0.45
    } else if (queue.length && m.t >= next) m.press(queue[0])
  }
}
