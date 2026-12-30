import { useEffect, useRef } from 'react'
import { DARK, LIT, drawFar, drawParty, drawSky } from '../game/sky.ts'
import type { Squad } from '../game/squads.ts'

type Props = {
  /** Who runs over the bridges in the distance. */
  squad?: Squad
  dark?: boolean
  /** Throw paper for a match that went well. */
  party?: boolean
}

/** It drifts slowly, so half the usual frames look the same and leave the computer free. */
const FRAME_MS = 1000 / 30

/** The sky behind the menus. The match draws its own. */
export function Backdrop({ squad, dark = false, party = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const who = useRef(squad)
  useEffect(() => {
    who.current = squad
  }, [squad])

  useEffect(() => {
    const el = ref.current!
    const ctx = el.getContext('2d')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const theme = dark ? DARK : LIT
    const lean = { x: 0, y: 0 }
    const goal = { x: 0, y: 0 }
    const t0 = performance.now()
    let frame = 0
    let last = 0
    const draw = (age: number) => {
      const w = el.clientWidth
      const h = el.clientHeight
      // Setting the size clears a canvas, so only do it when the window changed.
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
      }
      drawSky(ctx, w, h, theme, age, lean)
      // The bridges use the empty strips above and below the page. The scoreboard has none, nor has a page that scrolls.
      const scrolls = document.documentElement.scrollHeight > innerHeight + 1
      if (!dark && !scrolls) drawFar(ctx, w, h, theme, age, who.current ?? null, lean)
      if (party && !calm) drawParty(ctx, w, h, age, 90, who.current?.color ?? '#00aeef', 0.5)
    }
    const point = (e: PointerEvent) => {
      goal.x = (e.clientX / innerWidth) * 2 - 1
      goal.y = (e.clientY / innerHeight) * 2 - 1
    }
    const still = () => draw(6)
    if (calm) {
      still()
      addEventListener('resize', still)
      return () => removeEventListener('resize', still)
    }
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      if (now - last < FRAME_MS - 2) return
      last = now
      lean.x += (goal.x - lean.x) * 0.08
      lean.y += (goal.y - lean.y) * 0.08
      draw(Math.max(0, now - t0) / 1000)
    }
    draw(0)
    frame = requestAnimationFrame(loop)
    addEventListener('pointermove', point)
    return () => {
      cancelAnimationFrame(frame)
      removeEventListener('pointermove', point)
    }
  }, [dark, party])

  return <canvas ref={ref} className="backdrop" aria-hidden="true" />
}
