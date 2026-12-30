import { useEffect, useRef } from 'react'
import { drawReplay } from '../game/render.ts'
import type { RoundPlan } from '../game/sim.ts'
import type { Squad } from '../game/squads.ts'
import { fitCanvas } from './canvas.ts'
import { useUpright } from './upright.ts'

/** One round on a loop, with the lights on. */
export function Replay({ squad, plan, label }: { squad: Squad; plan: RoundPlan; label: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const upright = useUpright()
  useEffect(() => {
    const el = ref.current!
    const ctx = el.getContext('2d')!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const t0 = performance.now()
    let frame = 0
    const loop = (now: number) => {
      const { w, h, dpr } = fitCanvas(el)
      drawReplay(ctx, squad, plan, w, h, dpr, still ? plan.lock / 1.7 : Math.max(0, now - t0) / 1000, upright)
      if (!still) frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [squad, plan, upright])
  return <canvas ref={ref} className="habit-map" role="img" aria-label={label} />
}
