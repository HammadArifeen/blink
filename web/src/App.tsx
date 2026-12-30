import { useEffect, useState } from 'react'
import { LESSONS, planLesson } from './game/lesson.ts'
import type { Ghost } from './game/match.ts'
import { Match } from './game/match.ts'
import { setMuted, sound, wakeSound } from './game/sound.ts'
import type { Squad } from './game/squads.ts'
import { ROOKIES, SQUADS } from './game/squads.ts'
import { Play } from './ui/Play.tsx'
import { Results } from './ui/Results.tsx'
import { Select } from './ui/Select.tsx'

type Screen =
  | { at: 'select' }
  | { at: 'lesson'; id: number; then: Extract<Screen, { at: 'play' }> | null }
  | { at: 'play'; id: number; squad: Squad; seed: number; ghost?: Ghost }
  | { at: 'results'; match: Match }

/** An abandoned booth returns to the start for the next person. */
const IDLE_MS = 45_000
const TAUGHT = 'blink.taught'
let ids = 0

function wasTaught(): boolean {
  try {
    return sessionStorage.getItem(TAUGHT) === 'yes'
  } catch {
    return false
  }
}

function rememberTaught(yes: boolean) {
  try {
    if (yes) sessionStorage.setItem(TAUGHT, 'yes')
    else sessionStorage.removeItem(TAUGHT)
  } catch {
    // Without storage the lesson simply shows again. It can be skipped.
  }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>({ at: 'select' })
  const [squad, setSquad] = useState<Squad>(SQUADS[0])
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set())
  const [taught, setTaught] = useState(wasTaught)
  const [quiet, setQuiet] = useState(false)

  const play = (s: Squad, ghost?: Ghost) => {
    setSquad(s)
    const match = {
      at: 'play' as const,
      id: ++ids,
      squad: s,
      seed: ghost?.run.seed ?? Math.floor(Math.random() * 2 ** 31),
      ghost,
    }
    setScreen(taught ? match : { at: 'lesson', id: ++ids, then: match })
  }

  const endLesson = (then: Screen | null) => {
    setTaught(true)
    rememberTaught(true)
    setScreen(then ?? { at: 'select' })
  }

  // A match always ends by itself. Everything else waits for a person.
  const waits = screen.at !== 'play'
  useEffect(() => {
    if (!waits) return
    let timer = 0
    const reset = () => {
      setSquad(SQUADS[0])
      setKnown(new Set())
      setTaught(false)
      rememberTaught(false)
      setScreen({ at: 'select' })
    }
    const wake = () => {
      clearTimeout(timer)
      timer = window.setTimeout(reset, IDLE_MS)
    }
    wake()
    const events = ['pointerdown', 'pointermove', 'keydown'] as const
    events.forEach((e) => addEventListener(e, wake))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => removeEventListener(e, wake))
    }
  }, [waits])

  // Every button sounds the same, so the sounds are attached once.
  useEffect(() => {
    const button = (e: Event) => (e.target as Element).closest?.('button:not(:disabled)')
    let over: Element | null | undefined = null
    const hover = (e: PointerEvent) => {
      const b = button(e)
      if (b && b !== over && e.pointerType === 'mouse') sound.hover()
      over = b
    }
    const click = (e: Event) => {
      wakeSound()
      if (button(e)) sound.press()
    }
    addEventListener('pointerover', hover)
    addEventListener('click', click, true)
    return () => {
      removeEventListener('pointerover', hover)
      removeEventListener('click', click, true)
    }
  }, [])

  const next = SQUADS[(SQUADS.indexOf(squad) + 1) % SQUADS.length]
  const inMatch = screen.at === 'play' || screen.at === 'lesson'
  return (
    <>
      {screen.at === 'select' && (
        <Select
          squad={squad}
          known={known}
          onPick={(s) => {
            setSquad(s)
            sound.motif(s.motif)
          }}
          onPlay={() => play(squad)}
          onDuel={(e) => play(squad, { name: e.name, run: e.run! })}
          onLesson={() => setScreen({ at: 'lesson', id: ++ids, then: null })}
        />
      )}
      {screen.at === 'lesson' && (
        <Play
          key={screen.id}
          make={() => new Match(ROOKIES, 1, { lesson: { rounds: LESSONS, plan: planLesson } })}
          hint={false}
          leave="Skip practice"
          onDone={() => endLesson(screen.then)}
          onLeave={() => endLesson(screen.then)}
        />
      )}
      {screen.at === 'play' && (
        <Play
          key={screen.id}
          make={() => new Match(screen.squad, screen.seed, { ghost: screen.ghost })}
          hint={!known.has(screen.squad.id)}
          leave="Quit match"
          onDone={(match) => {
            setKnown((k) => new Set(k).add(match.squad.id))
            setScreen({ at: 'results', match })
          }}
          onLeave={() => setScreen({ at: 'select' })}
        />
      )}
      {screen.at === 'results' && (
        <Results
          match={screen.match}
          next={next}
          onRematch={() => play(squad)}
          onNext={() => play(next)}
          onHome={() => setScreen({ at: 'select' })}
        />
      )}
      <button
        className={`mute ${inMatch ? 'in-play' : ''}`}
        aria-pressed={quiet}
        aria-label="Mute sound"
        onClick={() => {
          setMuted(!quiet)
          setQuiet(!quiet)
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor" />
          {quiet ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4" />}
        </svg>
      </button>
    </>
  )
}
