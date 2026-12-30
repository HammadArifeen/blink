import { useEffect, useRef, useState } from 'react'
import { sound } from '../game/sound.ts'

/** A number that counts up to its value, with optional ticks. */
export function Tally({ value, seconds = 0.5, ticks = false }: { value: number; seconds?: number; ticks?: boolean }) {
  const [shown, setShown] = useState(ticks ? 0 : value)
  const from = useRef(shown)
  useEffect(() => {
    const start = from.current
    if (start === value) return
    const t0 = performance.now()
    let ticked = 0
    const timer = setInterval(() => {
      const f = Math.min(1, (performance.now() - t0) / 1000 / seconds)
      const n = Math.round(start + (value - start) * (1 - (1 - f) ** 3))
      from.current = n
      setShown(n)
      if (ticks && f - ticked > 0.06 && f < 1) {
        ticked = f
        sound.tally(f)
      }
      if (f === 1) clearInterval(timer)
    }, 24)
    return () => clearInterval(timer)
  }, [value, seconds, ticks])
  return <>{shown.toLocaleString('en-US')}</>
}
