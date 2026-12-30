import { botGate, botView, trapsFor } from './bots.ts'
import type { Match } from './match.ts'
import type { LaneCount, RoundPlan, Trap } from './sim.ts'
import { FLARE, countLanes, runnerAt } from './sim.ts'
import { withFlare, withGate } from './tools.ts'

/** Plays a match by itself while nobody is at the booth, and shows off every tool. Call it before every step. */
export function autoplay(): (m: Match) => void {
  const hold = 0.5
  let round = -1
  let view: RoundPlan
  let queue: Trap[] | null = null
  let next = 0
  return (m) => {
    if (m.phase !== 'dark') return
    if (round !== m.plan.index) {
      round = m.plan.index
      const last = m.recording.traps[round - 1]
      const lanes: LaneCount = last ? countLanes(m.plans[round - 1].map, last) : [0, 0, 0]
      view = botView('reader', m.squad, m.seed, m.plan, lanes)
      queue = null
      next = 0.8
    }
    if (m.has('gate') && m.t >= 0.4 && m.t < 0.8) {
      const shut = botGate(view, m.clock)
      if (shut) {
        m.shut({ shut, ok: true })
        view = withGate(view, shut, m.clock)
      }
    }
    if (m.has('flare') && m.t >= 1.5) {
      const at = runnerAt(view.runners[0], m.clock)
      m.light(at)
      view = withFlare(view, at, m.clock)
      next = m.t + FLARE.seconds * 0.6
    }
    if (m.aim) {
      if (m.aim.held < hold) return
      m.release()
      queue!.shift()
      next = m.t + 0.25
      return
    }
    // Aim only once the round has settled: tools change where everybody ends up.
    if (m.t < next || m.has('flare')) return
    queue ??= trapsFor(view, m.seed, hold, 40)
    if (queue.length) m.press(queue[0])
  }
}
