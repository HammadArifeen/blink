import type { Hud, Match } from '../game/match.ts'
import { RUNNERS } from '../game/sim.ts'
import { Buddy } from './Buddy.tsx'
import { Notes } from './Notes.tsx'
import { Tally } from './Tally.tsx'
import { keyboard } from './keys.ts'
import { useStage } from './stage.ts'

type Props = {
  /** Called once per mount. Give each match its own key. */
  make: () => Match
  /** Show the hint for a squad this player has not met. */
  hint: boolean
  leave: string
  /** Plays by itself, for an empty booth. */
  drive?: (match: Match) => void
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
      return [`Round ${hud.round + 1}`, hud.round === 0 ? 'Eyes on the map.' : 'Check your notes. What do they always do?']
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

export function Play({ make, hint, leave, drive, onDone, onLeave }: Props) {
  const { match, hud, canvas, slot, root, pointer } = useStage(make, { keys: drive ? null : keyboard, drive, onDone })
  const [big, small] = headline(hud)
  const { squad } = match
  const lesson = hud.coach !== null
  const mood = hud.phase === 'snap' && hud.last ? (hud.last.won ? 'won' : 'lost') : ''

  return (
    <main ref={root} className={`play${drive ? ' demo' : ''}${hud.phase === 'intro' ? ' intro' : ''}`}>
      <canvas
        ref={canvas}
        className="field"
        aria-label="Map"
        {...pointer}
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
      {!lesson && (
        <Notes plans={match.plans.slice(0, hud.round)} traps={match.recording.traps} color={squad.color} />
      )}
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
        {lesson && <span className="keys">Keyboard: arrow keys to aim, Space to trap</span>}
        {!drive && (
          <button className="quiet" onClick={onLeave}>
            {leave}
          </button>
        )}
      </footer>
      {drive && (
        <button className="invite" onClick={onLeave} autoFocus>
          <span>Press anywhere to play</span>
        </button>
      )}
    </main>
  )
}
