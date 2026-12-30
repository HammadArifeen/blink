import { useEffect, useRef } from 'react'
import { wayOf } from '../game/maps.ts'
import type { DuelHud, Match, Player } from '../game/match.ts'
import { drawTryout } from '../game/render.ts'
import { HALF } from '../game/sim.ts'
import type { Squad } from '../game/squads.ts'
import type { Tryout } from '../game/steer.ts'
import { Buddy } from './Buddy.tsx'
import { fitCanvas } from './canvas.ts'

/** The runner's keys do something here at once, with the lights on. */
function TryoutMap({ tryout, squad }: { tryout: Tryout; squad: Squad }) {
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
      drawTryout(ctx, squad, tryout.herd, w, h, dpr, age)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [tryout, squad])
  return <canvas ref={ref} className="tryout" role="img" aria-label="Try the keys here" />
}

type Props = {
  match: Match
  duel: DuelHud
  round: number
  tryout: Tryout
  onSwitch: (who: Player) => void
}

/** Who does what, and how. Shown before the first round and again when they swap. */
export function Ready({ match, duel, round, tryout, onSwitch }: Props) {
  const { map } = match.plan
  useEffect(() => tryout.on(map), [tryout, map])
  const swap = round >= HALF
  const runner = duel.squads[duel.runner]
  const hunter = duel.squads[duel.hunter]
  const target = duel.scores[duel.runner]
  const goal = target
    ? `${hunter.name} needs more than ${target.toLocaleString('en-US')} to win.`
    : `${hunter.name} only has to catch one to win.`
  const right = wayOf(map) > 0
  const on = right ? ['D', '→'] : ['A', '←']
  const back = right ? ['A', '←'] : ['D', '→']

  const change = (who: Player) =>
    !swap && (
      <button className="quiet" onClick={() => onSwitch(who)}>
        Change squad
      </button>
    )

  return (
    <div className="ready">
      <div className="ready-top">
        <h1>{swap ? 'Swap seats' : 'Duel in the dark'}</h1>
        <p>
          {swap
            ? goal
            : 'One of you steers a squad that neither of you can see. The other traps it. Three rounds each.'}
        </p>
      </div>
      <section className="role">
        <header>
          <Buddy squad={runner} size={64} captain gaze />
          <h2>
            {runner.name} <span>steers</span>
          </h2>
          {change(duel.runner)}
        </header>
        <div className="try">
        <TryoutMap tryout={tryout} squad={runner} />
        <dl>
          <div>
            <dt>
              <kbd>W</kbd>
              <kbd>S</kbd>
              <kbd>↑</kbd>
              <kbd>↓</kbd>
            </dt>
            <dd>Change lane</dd>
          </div>
          <div>
            <dt>
              {on.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </dt>
            <dd>Hold to sprint</dd>
          </div>
          <div>
            <dt>
              {back.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </dt>
            <dd>Hold to turn back</dd>
          </div>
          <div>
            <dt>
              <kbd className="wide">Space</kbd>
            </dt>
            <dd>Hold to stop</dd>
          </div>
        </dl>
        </div>
        <p>Try them now. Other letters do nothing but sound the same, so bluff.</p>
        <button className="go" aria-pressed={duel.ready.runner} onClick={() => match.setReady('runner')}>
          {duel.ready.runner ? 'Ready' : 'Press Enter when ready'}
        </button>
      </section>
      <section className="role">
        <header>
          <Buddy squad={hunter} size={64} captain gaze />
          <h2>
            {hunter.name} <span>hunts</span>
          </h2>
          {change(duel.hunter)}
        </header>
        <ol>
          <li>
            <svg viewBox="0 0 60 44" aria-hidden="true">
              <circle cx="30" cy="22" r="18" />
              <circle cx="30" cy="22" r="8" className="small" />
            </svg>
            <span>Hold the mouse to set a trap. It shrinks as you hold, and small traps pay up to five times more.</span>
          </li>
          <li>
            <svg viewBox="0 0 60 44" aria-hidden="true">
              <path d="M6 22h48" className="rail" />
              <path d="M30 6v32" />
            </svg>
            <span>Swipe across a bridge to shut it. Once a round.</span>
          </li>
          <li>
            <svg viewBox="0 0 60 44" aria-hidden="true">
              <circle cx="30" cy="22" r="7" className="late" />
              <path d="M30 4v5M30 35v5M12 22h5M43 22h5M17 9l4 4M39 31l4 4M17 35l4-4M39 13l4-4" className="late" />
            </svg>
            <span>Tap to light up a spot. Once a round.</span>
          </li>
          <li>
            <svg viewBox="0 0 60 44" aria-hidden="true">
              <path d="M6 22h48" className="rail" />
              <path d="M19 22h22" className="late" />
              <path d="M19 14v16M41 14v16" className="late" />
            </svg>
            <span>At the yellow marks their keys lock. Strike then, and they can’t dodge.</span>
          </li>
          <li>
            <svg viewBox="0 0 60 44" aria-hidden="true">
              <circle cx="21" cy="22" r="7" className="eye" />
              <circle cx="39" cy="22" r="7" className="eye" />
            </svg>
            <span>Eyes and footsteps give them away.</span>
          </li>
        </ol>
        <p>Watch the map, not their hands.</p>
        <button className="go" aria-pressed={duel.ready.hunter} onClick={() => match.setReady('hunter')}>
          {duel.ready.hunter ? 'Ready' : 'Click when ready'}
        </button>
      </section>
    </div>
  )
}
