import { useEffect, useRef, useState } from 'react'
import type { Live } from '../game/live.ts'
import { Mirror } from '../game/live.ts'
import { Renderer } from '../game/render.ts'
import { ROUNDS, RUNNERS } from '../game/sim.ts'
import { Buddy } from './Buddy.tsx'
import { Tally } from './Tally.tsx'
import { area, fitCanvas } from './canvas.ts'
import type { Entry } from './scores.ts'

function headline(live: Live, caught: number): [string, string] {
  switch (live.phase) {
    case 'intro':
      return ['', '']
    case 'card':
      return [live.round === ROUNDS - 1 ? 'Last round' : `Round ${live.round + 1}`, '']
    case 'glimpse':
      return ['One look', 'This is all the player gets.']
    case 'dark':
      return ['Don’t give it away', 'You can see them. The player can’t.']
    case 'replay':
      return ['Lights on', '']
    default:
      return [caught === RUNNERS ? 'Clean sweep' : `${caught} of ${RUNNERS} caught`, '']
  }
}

/** The live match for people watching. They see the squad in the dark. */
export function Crowd({ live, best }: { live: Live; best: Entry | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const [mirror] = useState(() => new Mirror(live))

  useEffect(() => mirror.apply(live), [mirror, live])

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = new Renderer(true)
    let frame = 0
    let last = performance.now()
    const draw = (dt: number) => {
      if (!slot.current || !root.current) return
      const { w, h, dpr } = fitCanvas(el)
      renderer.draw(ctx, mirror, w, h, area(slot.current), dpr, dt, calm)
      root.current.dataset.lit = String(renderer.open > 0.55)
    }
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000)
      last = now
      mirror.step(dt)
      draw(dt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    if (import.meta.env.DEV) Object.assign(window, { __crowd: { mirror, draw } })
    return () => cancelAnimationFrame(frame)
  }, [mirror])

  const { squad } = mirror
  const caught = live.phase === 'snap' && mirror.result ? mirror.result.caught : 0
  const [big, small] = headline(live, caught)
  return (
    <main ref={root} className="play crowd">
      <canvas ref={canvas} className="field" aria-label="The match being played now" />
      <header className="bar">
        <div className="who">
          <Buddy squad={squad} size={48} />
          <span>
            {squad.name}
            {squad.made && <small>Made by {squad.made.by}</small>}
          </span>
        </div>
        <ol className="pips" aria-label="Rounds">
          {Array.from({ length: ROUNDS }, (_, i) => (
            <li key={i} className={i < live.wins.length ? (live.wins[i] ? 'won' : 'lost') : i === live.round ? 'now' : 'next'} />
          ))}
        </ol>
        <div className="score">
          <strong>
            <Tally value={live.score} />
          </strong>
          <span>
            {!best
              ? 'No score to beat yet'
              : live.score > best.score
                ? `Ahead of ${best.name}’s best`
                : `To beat: ${best.name} ${best.score.toLocaleString('en-US')}`}
          </span>
        </div>
      </header>
      <div className="call">
        <h2 key={`${live.round}${big}`}>{big}</h2>
        <p>{small}</p>
      </div>
      <div ref={slot} className="slot">
        {live.phase === 'intro' && (
          <div className="meet">
            <Buddy squad={squad} size={190} captain />
            <h2>{squad.name}</h2>
            <p>“{squad.taunt}”</p>
          </div>
        )}
      </div>
    </main>
  )
}
