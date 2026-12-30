import type { Pt } from './maps.ts'
import { WORLD } from './maps.ts'
import type { Scene } from './scene.ts'
import { SWIPE, TAP, TRAP } from './sim.ts'

/** What a finished gesture asks for. */
export type Wish =
  | { k: 'trap'; at: Pt; held: number }
  | { k: 'flare'; at: Pt }
  | { k: 'gate'; from: Pt; to: Pt }

/** What the player still has, as last heard from the big screen. */
export type Kit = { traps: number; gate: boolean; flare: boolean; /** Too late in the round for a tap to mean a flare. */ late: boolean }

/**
 * Reads gestures on a phone, by the same rules as `Match`. The phone decides
 * what a touch was, so a slow connection never turns a tap into a trap.
 */
export class Hand {
  aim: Scene['aim'] = null
  slash: NonNullable<Scene['slash']> | null = null
  private from: Pt = { x: 0, y: 0 }

  press(p: Pt, kit: Kit) {
    if (this.aim || this.slash) return
    const empty = kit.traps <= 0
    if (empty && !kit.gate && !kit.flare) return
    this.from = clamp(p)
    this.aim = { at: this.from, held: 0, empty }
  }

  drag(p: Pt, kit: Kit) {
    const to = clamp(p)
    if (this.slash) this.slash = { from: this.slash.from, to }
    if (!this.aim) return
    this.aim = { ...this.aim, at: to }
    if (this.aim.held > SWIPE.soon || !kit.gate) return
    if (Math.hypot(to.x - this.from.x, to.y - this.from.y) < SWIPE.far) return
    this.aim = null
    this.slash = { from: this.from, to }
  }

  step(dt: number) {
    if (this.aim) this.aim = { ...this.aim, held: Math.min(TRAP.holdSeconds, this.aim.held + dt) }
  }

  release(kit: Kit): Wish | null {
    const { aim, slash } = this
    this.cancel()
    if (slash) return { k: 'gate', ...slash }
    if (!aim) return null
    if (aim.held < TAP && kit.flare && !kit.late) return { k: 'flare', at: aim.at }
    return aim.empty ? null : { k: 'trap', at: aim.at, held: aim.held }
  }

  cancel() {
    this.aim = null
    this.slash = null
  }

  /** Worth showing on the big screen: a trap being held, or a swipe. Not a touch that may be a tap. */
  get shown(): { aim: Scene['aim']; slash: Scene['slash'] } {
    return { aim: this.aim && !this.aim.empty && this.aim.held >= TAP ? this.aim : null, slash: this.slash }
  }
}

const clamp = (p: Pt): Pt => ({ x: Math.min(WORLD.w, Math.max(0, p.x)), y: Math.min(WORLD.h, Math.max(0, p.y)) })
