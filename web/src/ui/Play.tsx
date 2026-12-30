import { useEffect, useRef, useState } from 'react'
import type { Hud } from '../game/match.ts'
import type { Match } from '../game/match.ts'
import type { Box } from '../game/render.ts'
import { Renderer, fit, toWorld } from '../game/render.ts'
import { RUNNERS } from '../game/sim.ts'
import { sound } from '../game/sound.ts'
import { Buddy } from './Buddy.tsx'
import { Tally } from './Tally.tsx'

type Props = {
  /** Called once per mount. Give each match its own key. */
  make: () => Match
  /** Show the hint for a squad this player has not met. */
  hint: boolean
  leave: string
  onDone: (match: Match) => void
  onLeave: () => void
}

function headline(hud: Hud): [string, string] {
  const coach = hud.coach
  switch (hud.phase) {
    case 'card':
      if (coach) return ['', '']
      if (hud.round === hud.rounds - 1) return ['Last round', 'They know you’re reading them. Will they change?']
      if (hud.round === hud.rounds / 2) return ['Switch sides', 'Same squad, other direction.']
      return [`Round ${hud.round + 1}`, hud.round === 0 ? 'Eyes on the map.' : 'What do they always do?']
    case 'glimpse':
      return coach?.look ?? ['Look', '']
    case 'dark':
      if (hud.nudge && hud.trapsLeft > 0) return ['Hold longer', 'Keep pressing until your trap fits the ring.']
      if (hud.trapsLeft === 0) return ['Set', 'Now wait for the lights.']
      return coach?.dark ?? ['Where will they be?', '']
    case 'replay':
      return ['Lights on', 'Watch what they did in the dark.']
    default: {
      const r = hud.last
      if (!r) return ['', '']
      if (coach) return r.won ? coach.won : coach.lost
      if (r.sweep) return ['Clean sweep', `All ${RUNNERS} caught. +500`]
      if (r.won) return ['You read them', `${r.caught} of ${RUNNERS} caught`]
      return ['They got through', `${r.caught} of ${RUNNERS} caught. You need 3.`]
    }
  }
}

export function Play({ make, hint, leave, onDone, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const [match] = useState(make)
  const [hud, setHud] = useState<Hud>(match.hud)
  const done = useRef(onDone)
  useEffect(() => {
    done.current = onDone
  }, [onDone])

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = new Renderer()
    let frame = 0
    let last = performance.now()
    match.listen((h) => {
      setHud(h)
      if (h.phase === 'done') done.current(match)
    })

    const draw = (dt: number) => {
      // The last step of a match can unmount this screen mid-frame.
      if (!slot.current || !root.current) return
      const { clientWidth: w, clientHeight: h } = el
      const dpr = Math.min(2, devicePixelRatio || 1)
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr)
        el.height = Math.round(h * dpr)
      }
      renderer.draw(ctx, match, w, h, area(slot.current), dpr, dt, calm)
      // Text changes colour with the eyelid, so it always contrasts with what is behind it.
      root.current.dataset.lit = String(renderer.open > 0.55)
    }
    const loop = (now: number) => {
      // A long pause (tab hidden, laptop asleep) must not skip the round.
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      match.step(dt)
      draw(dt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    if (import.meta.env.DEV) Object.assign(window, { __blink: { match, draw } })
    const tune = match.phase === 'intro' ? setTimeout(() => sound.motif(match.squad.motif), 200) : 0
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(tune)
      match.dispose()
    }
  }, [match])

  const at = (e: React.PointerEvent) => toWorld(fit(area(slot.current!)), e.clientX, e.clientY)
  const [big, small] = headline(hud)
  const { squad } = match
  const lesson = hud.coach !== null
  const mood = hud.phase === 'snap' && hud.last ? (hud.last.won ? 'won' : 'lost') : ''

  return (
    <main ref={root} className="play">
      <canvas
        ref={canvas}
        className="field"
        aria-label="Map"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          match.press(at(e))
        }}
        onPointerMove={(e) => match.drag(at(e))}
        onPointerUp={() => match.release()}
        onPointerCancel={() => match.cancel()}
        onContextMenu={(e) => e.preventDefault()}
      />
      <header className="bar">
        <div className="who">
          <Buddy squad={squad} size={38} />
          <span>{lesson ? 'Practice' : squad.name}</span>
        </div>
        <ol className="pips" aria-label="Rounds">
          {Array.from({ length: hud.rounds }, (_, i) => {
            const r = hud.log[i]
            const state = r ? (r.won ? 'won' : 'lost') : i === hud.round ? 'now' : 'next'
            return <li key={i} className={state} aria-label={`Round ${i + 1}: ${state}`} />
          })}
        </ol>
        {!lesson && (
          <div className="score">
            <strong>
              <Tally value={hud.score} />
            </strong>
            <span>
              {hud.ghostName ? `${hud.ghostName}’s run` : 'Sample ghost'} {hud.ghostScore.toLocaleString('en-US')}
            </span>
          </div>
        )}
      </header>
      <div className={`call ${mood}`} aria-live="polite">
        <h2 key={`${hud.round}${hud.phase}${big}`}>{big}</h2>
        <p>{small}</p>
      </div>
      <div ref={slot} className="slot">
        {hud.phase === 'intro' && (
          <div className="meet">
            <Buddy squad={squad} size={190} captain gaze />
            <h2>{squad.name}</h2>
            <p>“{squad.taunt}”</p>
            {hint && <p className="hint">First time? {squad.watch}</p>}
          </div>
        )}
      </div>
      <footer className="tray">
        <div className="ammo" aria-label={`${hud.trapsLeft} traps left`}>
          {Array.from({ length: hud.trapsMax }, (_, i) => (
            <i key={i} className={i < hud.trapsLeft ? 'full' : undefined} />
          ))}
          <span>
            {hud.ghostRings
              ? `Dashed rings: ${hud.ghostName ? `${hud.ghostName}’s` : 'the ghost’s'} traps`
              : hud.trapsMax === 1
                ? 'Trap'
                : 'Traps'}
          </span>
        </div>
        <button className="quiet" onClick={onLeave}>
          {leave}
        </button>
      </footer>
    </main>
  )
}

/** The part of the canvas the map may use, below the headline. */
function area(el: HTMLElement): Box {
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight }
}
