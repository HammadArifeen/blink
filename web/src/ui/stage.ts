import { useEffect, useRef, useState } from 'react'
import { sender } from '../game/live.ts'
import type { Hud, Match } from '../game/match.ts'
import { Renderer, fit, toWorld } from '../game/render.ts'
import { sound } from '../game/sound.ts'
import { sizeOf } from '../game/maps.ts'
import { unturn } from '../game/upright.ts'
import { area, fitCanvas } from './canvas.ts'
import { upright } from './upright.ts'

export type Keys = { step: (dt: number) => void; stop: () => void }

type Options = {
  /** Listens to the keyboard for as long as the match is on screen. */
  keys: ((match: Match) => Keys) | null
  /** Plays by itself, for an empty booth. */
  drive?: (match: Match) => void
  /** Called every frame. The match moves on by as much as this returns. */
  pace?: (match: Match, dt: number) => number
  onDone: (match: Match) => void
}

/** Runs a match on a canvas, and gives the screen around it what it needs. */
export function useStage(make: () => Match, options: Options) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const finger = useRef(false)
  const [match] = useState(make)
  const [{ keys: listenTo, drive, pace }] = useState(options)
  const [hud, setHud] = useState<Hud>(match.hud)
  const done = useRef(options.onDone)
  useEffect(() => {
    done.current = options.onDone
  }, [options.onDone])

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = new Renderer()
    // Practice and the demo are not worth a crowd.
    const live = drive || match.hud.coach ? null : sender(String(performance.timeOrigin + performance.now()))
    const keys = listenTo?.(match)
    const lean = (e: PointerEvent) => {
      renderer.goal = { x: (e.clientX / innerWidth) * 2 - 1, y: (e.clientY / innerHeight) * 2 - 1 }
    }
    addEventListener('pointermove', lean)
    let frame = 0
    let last = performance.now()
    match.listen((h) => {
      setHud(h)
      if (h.phase === 'done') done.current(match)
    })

    const draw = (dt: number) => {
      // The last step of a match can unmount this screen mid-frame.
      if (!slot.current || !root.current) return
      const { w, h, dpr } = fitCanvas(el)
      // A steered squad moves by keys that mean left and right, so duels stay level.
      match.upright = upright.matches && !match.hud.duel
      renderer.finger = finger.current
      renderer.draw(ctx, match, w, h, area(slot.current), dpr, dt, calm, match.upright)
      // Text changes colour with the eyelid, so it always contrasts with what is behind it.
      root.current.dataset.lit = String(renderer.open > 0.55)
    }
    const loop = (now: number) => {
      // A long pause (tab hidden, laptop asleep) must not skip the round.
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      drive?.(match)
      keys?.step(dt)
      match.step(pace ? pace(match, dt) : dt)
      live?.step(match, dt)
      draw(dt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    if (import.meta.env.DEV) Object.assign(window, { __blink: { match, draw } })
    const tune = match.phase === 'intro' ? setTimeout(() => sound.motif(match.squad.motif), 200) : 0
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(tune)
      removeEventListener('pointermove', lean)
      keys?.stop()
      live?.stop()
      match.dispose()
    }
  }, [match, drive, listenTo, pace])

  const at = (e: React.PointerEvent) => {
    const size = sizeOf({ ...match.plan.map, upright: match.upright })
    const p = toWorld(fit(area(slot.current!), size), e.clientX, e.clientY)
    return match.upright ? unturn(p) : p
  }
  const pointer = {
    onPointerDown: (e: React.PointerEvent) => {
      // A second finger must not drag the first one's trap away.
      if (!e.isPrimary) return
      finger.current = e.pointerType === 'touch'
      match.point(at(e))
      e.currentTarget.setPointerCapture(e.pointerId)
      match.press(at(e))
    },
    onPointerMove: (e: React.PointerEvent) => e.isPrimary && match.point(at(e)),
    onPointerUp: (e: React.PointerEvent) => e.isPrimary && match.release(),
    onPointerCancel: (e: React.PointerEvent) => e.isPrimary && match.cancel(),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  }
  return { match, hud, canvas, slot, root, pointer }
}
