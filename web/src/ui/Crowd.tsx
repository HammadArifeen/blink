import { useEffect, useRef, useState } from 'react'
import type { Live } from '../game/live.ts'
import { Mirror, received } from '../game/live.ts'
import { Renderer } from '../game/render.ts'
import { ROUNDS, RUNNERS } from '../game/sim.ts'
import type { Squad } from '../game/squads.ts'
import { Buddy } from './Buddy.tsx'
import { Tally } from './Tally.tsx'
import { DuelPips, Side } from './Versus.tsx'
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

const DOING = { jog: 'jogging', sprint: 'sprinting', freeze: 'standing still', back: 'turning back' }

function duelHeadline(live: Live, runner: string, hunter: string, caught: number): [string, string] {
  const move = live.duel!.orders.findLast((o) => o.move)?.move ?? 'jog'
  switch (live.phase) {
    case 'card':
      return [`Round ${live.round + 1}`, `${hunter} hunts ${runner}`]
    case 'dark':
      return live.duel!.committed
        ? ['Keys locked', `Will ${hunter} find them?`]
        : ['Don’t give it away', `${runner} is ${DOING[move]}. Only you can see it.`]
    case 'snap':
      return [caught >= 3 ? `${hunter} read them` : `${runner} got away`, `${caught} of ${RUNNERS} caught`]
    default:
      return headline(live, caught)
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
  const duel = live.duel && { ...live.duel, squads: [received(live.duel.squads[0]), received(live.duel.squads[1])] as [Squad, Squad] }
  const foe = duel && duel.squads[duel.hunter]
  const [big, small] = foe ? duelHeadline(live, squad.name, foe.name, caught) : headline(live, caught)
  return (
    <main ref={root} className={`play crowd${live.phase === 'intro' || live.phase === 'ready' ? ' intro' : ''}`}>
      <canvas ref={canvas} className="field" aria-label="The match being played now" />
      {duel ? (
        <header className="bar versus-bar">
          <Side duel={duel} who={0} />
          <DuelPips wins={live.wins} round={live.round} squads={duel.squads} />
          <Side duel={duel} who={1} />
        </header>
      ) : (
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
      )}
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
        {live.phase === 'ready' && foe && (
          <div className="meet">
            <div className="pair">
              <Buddy squad={squad} size={190} captain />
              <Buddy squad={foe} size={190} captain />
            </div>
            <h2>{live.round ? 'Swapping seats' : 'Duel in the dark'}</h2>
            <p>{`${squad.name} steers. ${foe.name} hunts.`}</p>
          </div>
        )}
      </div>
    </main>
  )
}
