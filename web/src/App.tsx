import { useCallback, useEffect, useState } from 'react'
import { autoplay } from './game/autoplay.ts'
import { wasFooled } from './game/custom.ts'
import { LESSONS, planLesson } from './game/lesson.ts'
import type { Ghost } from './game/match.ts'
import { Match, winnerOf } from './game/match.ts'
import { setMuted, sound, wakeSound } from './game/sound.ts'
import type { Squad } from './game/squads.ts'
import { ROOKIES, SQUADS } from './game/squads.ts'
import { Backdrop } from './ui/Backdrop.tsx'
import { DuelResults } from './ui/DuelResults.tsx'
import { Maker } from './ui/Maker.tsx'
import { Play } from './ui/Play.tsx'
import { Results } from './ui/Results.tsx'
import { Select } from './ui/Select.tsx'
import { Versus } from './ui/Versus.tsx'
import { Host } from './net/host.ts'
import type { Relay } from './net/link.ts'
import { findRelay, phonesCanReach } from './net/link.ts'
import type { Made } from './ui/made.ts'
import { addMade, countMeeting, readMade } from './ui/made.ts'

type Screen =
  | { at: 'select' }
  | { at: 'lesson'; id: number; then: Extract<Screen, { at: 'play' }> | null }
  | { at: 'play'; id: number; squad: Squad; seed: number; ghost?: Ghost }
  | { at: 'results'; match: Match }
  | { at: 'make' }
  | { at: 'versus'; id: number; squads: [Squad, Squad]; seed: number; host?: Host; flipped?: boolean }
  | { at: 'versusEnd'; match: Match; host?: Host; flipped?: boolean }
  | { at: 'demo'; id: number; squad: Squad; seed: number }

/** An abandoned booth returns to the start for the next person. */
const IDLE_MS = 45_000
/** The menu gives way sooner, to a match that plays itself. */
const DEMO_MS = 30_000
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

function nextDemo(): Screen {
  const id = ++ids
  return { at: 'demo', id, squad: SQUADS[id % SQUADS.length], seed: Math.floor(Math.random() * 2 ** 31) }
}

export default function App() {
  const [screen, setScreen] = useState<Screen>({ at: 'select' })
  const [squad, setSquad] = useState<Squad>(SQUADS[0])
  const [known, setKnown] = useState<ReadonlySet<string>>(new Set())
  const [taught, setTaught] = useState(wasTaught)
  const [quiet, setQuiet] = useState(false)
  const [made, setMade] = useState<Made[]>(readMade)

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

  // Phones can only join when there is somewhere for them to connect.
  const [relay, setRelay] = useState<Relay | null>(null)
  useEffect(() => void findRelay().then((r) => setRelay(r && phonesCanReach(r) ? r : null)), [])
  const host = 'host' in screen ? screen.host : undefined
  useEffect(() => () => host?.close(), [host])

  const versus = (squads: [Squad, Squad], host?: Host, flipped = false) =>
    setScreen({ at: 'versus', id: ++ids, squads, seed: Math.floor(Math.random() * 2 ** 31), host, flipped })
  const withPhones = (squads: [Squad, Squad]) => versus(squads, relay ? new Host(relay) : undefined)

  const home = useCallback(() => setScreen({ at: 'select' }), [])

  /** The next person starts with nothing given away. */
  const fresh = (next: Squad) => {
    setSquad(next)
    setKnown(new Set())
    setTaught(false)
    rememberTaught(false)
    setScreen({ at: 'select' })
  }

  const finish = (match: Match) => {
    const { squad: met, hud } = match
    // Only a first meeting counts. After that the player knows the habit.
    if (met.made && !known.has(met.id)) setMade(countMeeting(met.id, wasFooled(hud.log)))
    setKnown((k) => new Set(k).add(met.id))
    setScreen({ at: 'results', match })
  }

  const endLesson = (then: Screen | null) => {
    setTaught(true)
    rememberTaught(true)
    setScreen(then ?? { at: 'select' })
  }

  // A match always ends by itself, and a duel keeps its own watch. Everything else waits for a person.
  const waits = screen.at !== 'play' && screen.at !== 'demo' && screen.at !== 'versus'
  const onMenu = screen.at === 'select'
  useEffect(() => {
    if (!waits) return
    let timer = 0
    const reset = () => {
      setSquad(SQUADS[0])
      setKnown(new Set())
      setTaught(false)
      rememberTaught(false)
      setScreen(onMenu ? nextDemo() : { at: 'select' })
    }
    const wake = () => {
      clearTimeout(timer)
      timer = window.setTimeout(reset, onMenu ? DEMO_MS : IDLE_MS)
    }
    wake()
    const events = ['pointerdown', 'pointermove', 'keydown'] as const
    events.forEach((e) => addEventListener(e, wake))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => removeEventListener(e, wake))
    }
  }, [waits, onMenu])

  // The demo is silent, whatever the sound setting.
  const demo = screen.at === 'demo'
  useEffect(() => {
    setMuted(quiet || demo)
  }, [quiet, demo])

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
  const inMatch = screen.at === 'play' || screen.at === 'lesson' || screen.at === 'versus'
  /** Who runs over the bridges behind the page. */
  const behind = () => {
    if (screen.at === 'make') return undefined
    if (screen.at !== 'versusEnd') return squad
    const { squads, scores } = screen.match.hud.duel!
    return squads[winnerOf(scores)]
  }
  // The end of a duel is always worth confetti.
  const proud =
    screen.at === 'versusEnd' || (screen.at === 'results' && screen.match.hud.log.filter((r) => r.won).length >= 4)
  return (
    <>
      {!inMatch && !demo && <Backdrop squad={behind()} party={proud} />}
      {screen.at === 'select' && (
        <Select
          squad={squad}
          known={known}
          made={made}
          onPick={(s) => {
            setSquad(s)
            sound.motif(s.motif)
          }}
          onPlay={() => play(squad)}
          onDuel={(e) => play(squad, { name: e.name, run: e.run! })}
          onLesson={() => setScreen({ at: 'lesson', id: ++ids, then: null })}
          phones={!!relay}
          onVersus={() => withPhones([squad, SQUADS[(SQUADS.indexOf(squad) + 1) % SQUADS.length]])}
          onMake={() => setScreen({ at: 'make' })}
          onFresh={() => fresh(SQUADS[0])}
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
          onDone={finish}
          onLeave={() => setScreen({ at: 'select' })}
        />
      )}
      {screen.at === 'demo' && (
        <Play
          key={screen.id}
          make={() => new Match(screen.squad, screen.seed)}
          hint={false}
          leave=""
          drive={autoplay()}
          onDone={() => setScreen(nextDemo())}
          onLeave={() => setScreen({ at: 'select' })}
        />
      )}
      {screen.at === 'results' && (
        <Results
          match={screen.match}
          next={next}
          record={made.find((m) => m.id === screen.match.squad.id)}
          onRematch={() => play(squad)}
          onNext={() => play(next)}
          onMake={() => setScreen({ at: 'make' })}
          onHome={() => setScreen({ at: 'select' })}
        />
      )}
      {screen.at === 'versus' && (
        <Versus
          key={screen.id}
          squads={screen.squads}
          seed={screen.seed}
          host={screen.host}
          flipped={screen.flipped}
          onKeyboard={() => versus(screen.squads)}
          onPhones={relay ? () => withPhones(screen.squads) : undefined}
          onDone={(match) => setScreen({ at: 'versusEnd', match, host: screen.host, flipped: screen.flipped })}
          onLeave={home}
        />
      )}
      {screen.at === 'versusEnd' && (
        <DuelResults
          match={screen.match}
          host={screen.host}
          onRematch={() => {
            // Whoever hunted first now steers first.
            const [a, b] = screen.match.hud.duel!.squads
            versus([b, a], screen.host, !screen.flipped)
          }}
          onHome={home}
        />
      )}
      {screen.at === 'make' && (
        <Maker
          made={made}
          onSave={(recipe) => setMade(addMade(recipe))}
          onHandOver={fresh}
          onLeave={() => setScreen({ at: 'select' })}
        />
      )}
      {!demo && <button
        className={`mute ${inMatch ? 'in-play' : ''} ${screen.at === 'versus' ? 'in-duel' : ''}`}
        aria-pressed={quiet}
        aria-label="Mute sound"
        onClick={() => {
          setQuiet(!quiet)
        }}
      >
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5Z" fill="currentColor" />
          {quiet ? <path d="m16 9.5 5 5m0-5-5 5" /> : <path d="M15.5 9a4.2 4.2 0 0 1 0 6M18.3 6.3a8 8 0 0 1 0 11.4" />}
        </svg>
      </button>}
    </>
  )
}
