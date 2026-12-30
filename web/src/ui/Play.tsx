import type { Hud, Match } from '../game/match.ts'
import { RUNNERS } from '../game/sim.ts'
import { Buddy } from './Buddy.tsx'
import { Kit } from './Kit.tsx'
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

/** For keyboard players, one practice round at a time. */
const KEYS = [
  'Arrow keys to aim, hold Space to trap',
  'Arrow keys to aim, G to shut a gate',
  'Arrow keys to aim, tap Space to light',
  'Space: hold to trap, tap to light. G: gate',
]

function headline(hud: Hud): [string, string] {
  const coach = hud.coach
  switch (hud.phase) {
    case 'card':
      if (coach) return ['', '']
      if (hud.round === hud.rounds - 1) return ['Last round', 'They know you’re reading them. Will they change?']
      if (hud.round === hud.rounds / 2) return ['Switch sides', 'Same squad, other direction.']
      if (hud.round === 0) return ['Round 1', 'Eyes on the map.']
      if (hud.round === 1) return ['You get a gate', 'Swipe across a bridge to shut it.']
      if (hud.round === 2) return ['You get a flare', 'Tap to light up a spot.']
      return [`Round ${hud.round + 1}`, 'Check your notes. What do they always do?']
    case 'glimpse':
      return coach?.look ?? ['Look', '']
    case 'dark':
      if (hud.nudge && !hud.followed) {
        if (coach?.wait === 'gate') return ['Swipe right across it', 'Quickly, along the dotted line.']
        if (coach?.wait === 'flare') return ['Just a tap', 'Touch the ring and let go at once.']
        return ['Hold longer', 'Keep pressing until your trap fits the ring.']
      }
      if (hud.trapsLeft === 0) return ['Set', 'Now wait for the lights.']
      if (hud.followed && coach?.then) return coach.then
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
        <Kit
          hud={hud}
          note={hud.ghostRings ? `Dashed rings: ${hud.ghostName ? `${hud.ghostName}’s` : 'the ghost’s'} traps` : undefined}
        />
        {lesson && <span className="keys">{KEYS[Math.min(hud.round, KEYS.length - 1)]}</span>}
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
