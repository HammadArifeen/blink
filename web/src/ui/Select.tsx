import { useState } from 'react'
import { squadFrom } from '../game/custom.ts'
import type { Squad } from '../game/squads.ts'
import { SQUADS } from '../game/squads.ts'
import { Board } from './Board.tsx'
import { Buddy } from './Buddy.tsx'
import { useGaze } from './gaze.ts'
import type { Made } from './made.ts'
import { SHELF, recordLine } from './made.ts'
import type { Entry } from './scores.ts'
import { topScores } from './scores.ts'

type Props = {
  squad: Squad
  known: ReadonlySet<string>
  made: Made[]
  /** Phones can join a duel, so it needs no keyboard. */
  phones: boolean
  onPick: (s: Squad) => void
  onPlay: () => void
  onDuel: (e: Entry) => void
  onLesson: () => void
  onVersus: () => void
  onMake: () => void
  /** Forgets the last player, so habits are secret and the practice returns. */
  onFresh: () => void
}

const THREAT = ['', 'Warm-up', 'Tricky', 'Ruthless', 'Boss']

function Title() {
  const eye = useGaze<HTMLSpanElement>(true)
  return (
    <h1 aria-label="Blink">
      <span aria-hidden="true">
        Bl
        <span className="i">
          ı<span ref={eye} className="dot" />
        </span>
        nk
      </span>
    </h1>
  )
}

type TileProps = { squad: Squad; note: string; beat: number; on: boolean; onPick: (s: Squad) => void }

function Tile({ squad, note, beat, on, onPick }: TileProps) {
  return (
    <button className="squad" aria-pressed={on} onClick={() => onPick(squad)}>
      <Buddy squad={squad} size={78} beat={beat} gaze />
      <span className="squad-name">{squad.name}</span>
      <span className="threat">{note}</span>
    </button>
  )
}

export function Select({ squad, known, made, phones, onPick, onPlay, onDuel, onLesson, onVersus, onMake, onFresh }: Props) {
  const [shelf, setShelf] = useState<'ours' | 'made'>(squad.made ? 'made' : 'ours')
  const record = made.find((m) => m.id === squad.id)
  return (
    <main className="select">
      <section className="pitch">
        <Title />
        <p className="lede">One look, then the lights go out. Trap them where they’ll be.</p>
        <div className="foe" key={squad.id}>
          <Buddy squad={squad} size={104} captain gaze />
          <p>
            {/* A player's squad keeps its secret here, for whoever is next. */}
            {known.has(squad.id) && !squad.made ? squad.tell : `“${squad.taunt}”`}
            {record && <span>{`Made by ${record.by}. ${recordLine(record)}.`}</span>}
          </p>
        </div>
        <div className="actions">
          <button className="go" onClick={onPlay} autoFocus>
            Play {squad.name}
          </button>
          <button className={`second versus-link${phones ? ' by-phone' : ''}`} onClick={onVersus}>
            Two players
          </button>
          <button className="quiet" onClick={onLesson}>
            How to play
          </button>
          {known.size > 0 && (
            <button className="quiet" onClick={onFresh}>
              New player
            </button>
          )}
        </div>
        {phones ? (
          <p className="needs-keys by-phone">
            Playing against a friend? Press <b>Two players</b> on a bigger screen, then <a href="?join">join it from here</a>.
          </p>
        ) : (
          <p className="needs-keys">Playing against a friend? <b>Two players</b> needs a computer with a keyboard and mouse.</p>
        )}
        <Board title={`Best against ${squad.name}`} entries={topScores(squad.id).slice(0, 3)} onDuel={onDuel} />
      </section>
      <section aria-label="Choose a squad">
        {made.length > 0 && (
          <div className="shelves">
            <button
              aria-pressed={shelf === 'ours'}
              onClick={() => {
                setShelf('ours')
                onPick(SQUADS[0])
              }}
            >
              The nine
            </button>
            <button
              aria-pressed={shelf === 'made'}
              onClick={() => {
                setShelf('made')
                onPick(squadFrom(made[0]))
              }}
            >
              Made by players
            </button>
          </div>
        )}
        <div className="roster-box"><div className="roster">
          {shelf === 'ours'
            ? SQUADS.map((s, i) => (
                <Tile key={s.id} squad={s} note={THREAT[s.threat]} beat={i} on={s.id === squad.id} onPick={onPick} />
              ))
            : made.map((m, i) => (
                <Tile key={m.id} squad={squadFrom(m)} note={recordLine(m)} beat={i} on={m.id === squad.id} onPick={onPick} />
              ))}
          {shelf === 'made' && made.length < SHELF && (
            <button className="squad add" onClick={onMake}>
              <span className="squad-name">Make a squad</span>
            </button>
          )}
        </div></div>
      </section>
      <a className="quiet corner" href="?screen=board" target="_blank" rel="noreferrer">
        Open the scoreboard screen
      </a>
    </main>
  )
}
