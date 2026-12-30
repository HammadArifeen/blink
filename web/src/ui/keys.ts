import type { Match } from '../game/match.ts'

const MOVES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
}
/** World units per second. It starts slow, so a tap is a small nudge. */
const SLOW = 220
const FAST = 900
const RAMP = 0.35
const NUDGE = 6

/** Play with arrow keys or WASD, holding Space or Enter like a mouse button. */
export function keyboard(match: Match) {
  const down = new Set<string>()
  let going = 0
  const onButton = (e: KeyboardEvent) => (e.target as Element).closest?.('button, a, input') != null

  const press = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code in MOVES) {
      e.preventDefault()
      // Even the quickest tap moves a little.
      if (!down.has(e.code)) match.steer(MOVES[e.code][0] * NUDGE, MOVES[e.code][1] * NUDGE)
      down.add(e.code)
    } else if ((e.code === 'Space' || e.code === 'Enter') && !onButton(e)) {
      e.preventDefault()
      if (e.repeat) return
      match.steer(0, 0)
      match.press(match.cursor!)
    }
  }
  const release = (e: KeyboardEvent) => {
    down.delete(e.code)
    if ((e.code === 'Space' || e.code === 'Enter') && !onButton(e)) match.release()
  }
  const lost = () => {
    down.clear()
    match.cancel()
  }
  addEventListener('keydown', press)
  addEventListener('keyup', release)
  addEventListener('blur', lost)
  return {
    step(dt: number) {
      let x = 0
      let y = 0
      for (const code of down) {
        x += MOVES[code][0]
        y += MOVES[code][1]
      }
      if (!x && !y) {
        going = 0
        return
      }
      going += dt
      const reach = ((SLOW + (FAST - SLOW) * Math.min(1, going / RAMP)) * dt) / Math.hypot(x, y)
      match.steer(x * reach, y * reach)
    },
    stop() {
      removeEventListener('keydown', press)
      removeEventListener('keyup', release)
      removeEventListener('blur', lost)
    },
  }
}
