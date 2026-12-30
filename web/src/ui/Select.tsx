import type { Squad } from '../game/squads.ts'
import { SQUADS } from '../game/squads.ts'
import { Board } from './Board.tsx'
import { Buddy } from './Buddy.tsx'
import { useGaze } from './gaze.ts'
import type { Entry } from './scores.ts'
import { topScores } from './scores.ts'

type Props = {
  squad: Squad
  known: ReadonlySet<string>
  onPick: (s: Squad) => void
  onPlay: () => void
  onDuel: (e: Entry) => void
  onLesson: () => void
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

export function Select({ squad, known, onPick, onPlay, onDuel, onLesson }: Props) {
  return (
    <main className="select">
      <section className="pitch">
        <Title />
        <p className="lede">One look, then the lights go out. Trap them where they’ll be.</p>
        <div className="foe" key={squad.id}>
          <Buddy squad={squad} size={104} captain gaze />
          <p>{known.has(squad.id) ? squad.tell : `“${squad.taunt}”`}</p>
        </div>
        <div className="actions">
          <button className="go" onClick={onPlay} autoFocus>
            Play {squad.name}
          </button>
          <button className="quiet" onClick={onLesson}>
            How to play
          </button>
        </div>
        <Board title={`Best against ${squad.name}`} entries={topScores(squad.id).slice(0, 3)} onDuel={onDuel} />
      </section>
      <section className="roster" aria-label="Choose a squad">
        {SQUADS.map((s, i) => (
          <button key={s.id} className="squad" aria-pressed={s.id === squad.id} onClick={() => onPick(s)}>
            <Buddy squad={s} size={78} beat={i} gaze />
            <span className="squad-name">{s.name}</span>
            <span className="threat">{THREAT[s.threat]}</span>
          </button>
        ))}
      </section>
      <a className="quiet corner" href="?screen=board" target="_blank" rel="noreferrer">
        Open the scoreboard screen
      </a>
    </main>
  )
}
