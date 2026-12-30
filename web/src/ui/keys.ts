import type { Match } from '../game/match.ts'
import { sound } from '../game/sound.ts'
import type { Move } from '../game/steer.ts'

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

/** Play with arrow keys or WASD, using Space or Enter like a mouse button. G shuts the bridge under the cursor. */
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
    } else if (e.code === 'KeyG' && !e.repeat) match.shutHere()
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

export type Rider = {
  lane: (way: -1 | 1) => void
  move: (move: Move) => void
  /** Whether the key meant something. If not, the browser may use it. */
  enter: () => boolean
  /** The way the squad is heading on screen. */
  way: () => -1 | 1
  /** Whether the runner's keys are in use right now. */
  live: () => boolean
}

/** Steers a squad. Every letter makes the same sound, so a key that does nothing is a bluff. */
export function runnerKeys(rider: Rider) {
  let held: string[] = []
  const press = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code === 'Enter') {
      if (!e.repeat && rider.enter()) e.preventDefault()
      return
    }
    const moves = e.code in MOVES || e.code === 'Space'
    if (!rider.live() || !(moves || e.code.startsWith('Key'))) return
    e.preventDefault()
    if (e.repeat) return
    sound.tap()
    const [x, y] = MOVES[e.code] ?? [0, 0]
    if (y) rider.lane(y as -1 | 1)
    if (x || e.code === 'Space') held.push(e.code)
  }
  const release = (e: KeyboardEvent) => {
    // Space would otherwise click whichever button was used last.
    if (e.code === 'Space' && rider.live()) e.preventDefault()
    held = held.filter((code) => code !== e.code)
  }
  const lost = () => {
    held = []
  }
  addEventListener('keydown', press)
  addEventListener('keyup', release)
  addEventListener('blur', lost)
  return {
    step() {
      // The key pressed last wins.
      const code = held.at(-1)
      if (!code) rider.move('jog')
      else if (code === 'Space') rider.move('freeze')
      else rider.move(MOVES[code][0] === rider.way() ? 'sprint' : 'back')
    },
    stop() {
      removeEventListener('keydown', press)
      removeEventListener('keyup', release)
      removeEventListener('blur', lost)
    },
  }
}
