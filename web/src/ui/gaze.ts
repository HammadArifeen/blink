import { useEffect, useRef } from 'react'

/** Points an element's eyes at the pointer by setting two CSS variables. */
export function useGaze<T extends Element>(on: boolean) {
  const ref = useRef<T>(null)
  useEffect(() => {
    if (!on) return
    const look = (e: PointerEvent) => {
      const el = ref.current as (T & ElementCSSInlineStyle) | null
      if (!el) return
      const b = el.getBoundingClientRect()
      const x = e.clientX - (b.left + b.width / 2)
      const y = e.clientY - (b.top + b.height / 2)
      const far = Math.max(60, Math.hypot(x, y))
      el.style.setProperty('--gx', (x / far).toFixed(3))
      el.style.setProperty('--gy', (y / far).toFixed(3))
    }
    addEventListener('pointermove', look)
    return () => removeEventListener('pointermove', look)
  }, [on])
  return ref
}
