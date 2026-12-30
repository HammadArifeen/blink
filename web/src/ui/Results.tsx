import { useEffect, useRef, useState } from 'react'
import type { Match } from '../game/match.ts'
import type { Read } from '../game/read.ts'
import { readOf } from '../game/read.ts'
import { ROUNDS } from '../game/sim.ts'
import { sound } from '../game/sound.ts'
import type { Squad } from '../game/squads.ts'
import { Board } from './Board.tsx'
import { Buddy } from './Buddy.tsx'
import { Tally } from './Tally.tsx'
import { Replay } from './Replay.tsx'
import type { Made } from './made.ts'
import { recordLine } from './made.ts'
import type { Entry } from './scores.ts'
import { makesBoard, saveScore, topScores } from './scores.ts'

type Props = {
  match: Match
  next: Squad
  /** How this squad has done, when a player made it. */
  record: Made | undefined
  onRematch: () => void
  onNext: () => void
  onMake: () => void
  onHome: () => void
}

function verdict(wins: number): string {
  if (wins === ROUNDS) return 'You read their minds'
  if (wins >= 4) return 'You read them'
  if (wins === 3) return 'Dead even'
  return 'They read you'
}

function readLine({ cracked, sawTwist }: Read): string {
  const start =
    cracked === null
      ? 'They kept you guessing.'
      : cracked === 0
        ? 'You had their habit from the first round.'
        : `You had their habit by round ${cracked + 1}.`
  if (sawTwist === null) return start
  if (sawTwist) return `${start} You even caught them breaking it.`
  return cracked === null ? start : `${start} Then they broke it.`
}

export function Results({ match, next, record, onRematch, onNext, onMake, onHome }: Props) {
  const { squad, hud } = match
  const wins = hud.log.filter((r) => r.won).length
  const [entries, setEntries] = useState<Entry[]>(() => topScores(squad.id))
  const [name, setName] = useState('')
  const [saved, setSaved] = useState<number | null>(null)
  const [read] = useState(() => readOf(squad, match.seed, match.plans, hud.log))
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
        <div className="read">
          <p>{readLine(read)}</p>
          <dl>
            <div>
              <dt>You caught</dt>
              <dd>{read.caught}</dd>
            </div>
            <div>
              <dt>Trusting the glimpse would catch</dt>
              <dd>{read.glimpse}</dd>
            </div>
          </dl>
        </div>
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
          <button className="quiet" onClick={onMake}>
            Make your own squad
          </button>
          <button className="quiet" onClick={onHome}>
            All squads
          </button>
        </div>
      </section>
      <section className="file">
        <div className="habit">
          {/* Round three: late enough to be typical, and never the twist. */}
          <Replay squad={squad} plan={match.plans[2].free ?? match.plans[2]} label={`Replay of round 3. ${squad.tell}`} />
          <div>
            <h2>The habit</h2>
            <p>{squad.tell}</p>
            {hud.twist && <p>{squad.twistTell}</p>}
            {record && <p className="record">{`Made by ${record.by}. ${recordLine(record)}.`}</p>}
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
