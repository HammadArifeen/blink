import { useEffect, useRef, useState } from 'react'
import type { Match } from '../game/match.ts'
import { drawReplay } from '../game/render.ts'
import { ROUNDS } from '../game/sim.ts'
import { sound } from '../game/sound.ts'
import type { Squad } from '../game/squads.ts'
import { Board } from './Board.tsx'
import { Buddy } from './Buddy.tsx'
import { Tally } from './Tally.tsx'
import type { Entry } from './scores.ts'
import { makesBoard, saveScore, topScores } from './scores.ts'

type Props = {
  match: Match
  next: Squad
  onRematch: () => void
  onNext: () => void
  onHome: () => void
}

function verdict(wins: number): string {
  if (wins === ROUNDS) return 'You read their minds'
  if (wins >= 4) return 'You read them'
  if (wins === 3) return 'Dead even'
  return 'They read you'
}

/** Round three on a loop: late enough to be typical, and never the twist. */
function HabitReplay({ match }: { match: Match }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const el = ref.current!
    const ctx = el.getContext('2d')!
    const plan = match.plans[2]
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const t0 = performance.now()
    let frame = 0
    const loop = (now: number) => {
      const { clientWidth: w, clientHeight: h } = el
      const dpr = Math.min(2, devicePixelRatio || 1)
      if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
        el.width = Math.round(w * dpr)
        el.height = Math.round(h * dpr)
      }
      drawReplay(ctx, match.squad, plan, w, h, dpr, still ? plan.lock / 1.7 : Math.max(0, now - t0) / 1000)
      if (!still) frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [match])
  return <canvas ref={ref} className="habit-map" role="img" aria-label={`Replay of round 3. ${match.squad.tell}`} />
}

export function Results({ match, next, onRematch, onNext, onHome }: Props) {
  const { squad, hud } = match
  const wins = hud.log.filter((r) => r.won).length
  const [entries, setEntries] = useState<Entry[]>(() => topScores(squad.id))
  const [name, setName] = useState('')
  const [saved, setSaved] = useState<number | null>(null)
  const canSave = saved === null && makesBoard(squad.id, hud.score)
  const gap = hud.score - hud.ghostScore
  const rival = hud.ghostName ? `${hud.ghostName}’s run` : 'the sample ghost'

  useEffect(() => {
    const t = setTimeout(() => (wins >= 3 ? sound.victory() : sound.defeat()), 150)
    return () => clearTimeout(t)
  }, [wins])

  // Ready to type, without scrolling a small screen past the score.
  const tag = useRef<HTMLInputElement>(null)
  useEffect(() => tag.current?.focus({ preventScroll: true }), [])

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name) return
    const list = saveScore(squad.id, name, hud.score, match.recording)
    setEntries(list)
    setSaved(Math.max(...list.map((x) => x.at)))
    sound.saved()
  }

  return (
    <main className="results">
      <section className="outcome">
        <div className="verdict">
          <Buddy squad={squad} size={110} captain caught={wins >= 4} gaze />
          <h1>{verdict(wins)}</h1>
        </div>
        <p className="total">
          <Tally value={hud.score} seconds={1.3} ticks />
        </p>
        <p className="versus">
          {gap === 0
            ? `Level with ${rival}`
            : `${Math.abs(gap).toLocaleString('en-US')} ${gap > 0 ? 'ahead of' : 'behind'} ${rival}`}
        </p>
        <ol className="rounds">
          {hud.log.map((r, i) => (
            <li key={i} className={r.won ? 'won' : 'lost'} style={{ animationDelay: `${0.15 + i * 0.09}s` }}>
              <span>Round {i + 1}</span>
              <strong>{r.caught} of 5</strong>
              <span>{r.score.toLocaleString('en-US')}</span>
            </li>
          ))}
        </ol>
        <div className="actions">
          <button className="go" onClick={onRematch} autoFocus={!canSave}>
            Rematch
          </button>
          <button className="second" onClick={onNext}>
            Face {next.name}
          </button>
          <button className="quiet" onClick={onHome}>
            All squads
          </button>
        </div>
      </section>
      <section className="file">
        <div className="habit">
          <HabitReplay match={match} />
          <div>
            <h2>The habit</h2>
            <p>{squad.tell}</p>
            {hud.twist && <p>{squad.twistTell}</p>}
          </div>
        </div>
        {canSave && (
          <form onSubmit={save}>
            <label htmlFor="tag">You made the board. Add your initials.</label>
            <div>
              <input
                id="tag"
                value={name}
                maxLength={3}
                ref={tag}
                autoComplete="off"
                onChange={(e) => setName(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              />
              <button className="second" disabled={!name}>
                Save score
              </button>
            </div>
          </form>
        )}
        <Board title={`Best against ${squad.name}`} entries={entries} mark={saved ?? undefined} />
      </section>
    </main>
  )
}
