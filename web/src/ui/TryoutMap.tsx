import { useEffect, useRef } from 'react'
import { drawTryout } from '../game/render.ts'
import type { Squad } from '../game/squads.ts'
import type { Tryout } from '../game/steer.ts'
import { fitCanvas } from './canvas.ts'

/** The runner's controls do something here at once, with the lights on. */
export function TryoutMap({ tryout, squad, turned = false }: { tryout: Tryout; squad: Squad; turned?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    const ctx = el.getContext('2d')!
    let frame = 0
    let last = performance.now()
    let age = 0
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      age += dt
      tryout.step(dt)
      const { w, h, dpr } = fitCanvas(el)
      drawTryout(ctx, squad, tryout.herd, w, h, dpr, age, turned)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [tryout, squad, turned])
  return <canvas ref={ref} className="tryout" role="img" aria-label="Try steering here" />
}
