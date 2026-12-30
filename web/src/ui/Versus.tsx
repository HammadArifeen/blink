import { useEffect, useState, useSyncExternalStore } from 'react'
import { wayOf } from '../game/maps.ts'
import type { DuelHud, Hud, Player } from '../game/match.ts'
import { Match, hunterIn } from '../game/match.ts'
import { HALF, RUNNERS } from '../game/sim.ts'
import type { Squad } from '../game/squads.ts'
import { Tryout } from '../game/steer.ts'
import type { Host, Phones } from '../net/host.ts'
import { changeSquad } from '../net/wire.ts'
import { Buddy } from './Buddy.tsx'
import { Kit } from './Kit.tsx'
import { Lobby } from './Lobby.tsx'
import { Qr } from './Qr.tsx'
import { Notes } from './Notes.tsx'
import { Ready } from './Ready.tsx'
import { Tally } from './Tally.tsx'
import { runnerKeys } from './keys.ts'
import { useStage } from './stage.ts'

type Props = {
  squads: [Squad, Squad]
  seed: number
  /** Runs the duel from two phones instead of this keyboard and mouse. */
  host?: Host
  /** Players traded places after the last match, but phones keep their seats. */
  flipped?: boolean
  onKeyboard: () => void
  /** Missing when phones cannot join. */
  onPhones?: () => void
  onDone: (match: Match) => void
  onLeave: () => void
}

/** If the players walk away between halves, the next person should find the menu. */
const IDLE_MS = 45_000
/** Finding a phone and scanning takes longer. */
const PHONES_IDLE_MS = 120_000
/** How long a match waits for a phone that dropped out. */
const WAIT_S = 25

const NO_PHONES: Phones = { code: '', url: '', here: [true, true], lost: false, soon: false }
const noWatch = () => () => {}

function headline(hud: Hud, duel: DuelHud, phones: Phones): [string, string] {
  const runner = duel.squads[duel.runner].name
  const hunter = duel.squads[duel.hunter].name
  if (phones.lost) return ['Hold on', 'Reconnecting to the phones.']
  const gone = phones.here.indexOf(false)
  if (gone >= 0) return ['Hold on', `Waiting for ${duel.squads[gone].name}’s phone. Scan to get back in.`]
  if (phones.soon) return ['Here we go', 'Everybody’s back.']
  switch (hud.phase) {
    case 'card':
      return [hud.round % HALF === HALF - 1 ? 'Last one' : `Round ${(hud.round % HALF) + 1}`, `${hunter} hunts ${runner}`]
    case 'glimpse':
      return ['Look', '']
    case 'dark':
      if (duel.committed) return ['Keys locked', hud.trapsLeft > 0 ? `${hunter}, trap them now.` : 'Now wait for the lights.']
      if (hud.trapsLeft === 0) return ['No traps left', `${runner}, get them out of there.`]
      return ['Where are they going?', `${runner}, steer. ${hunter}, wait for your moment.`]
    case 'replay':
      return ['Lights on', 'So that’s what they did.']
    case 'snap': {
      const r = hud.last
      if (!r) return ['', '']
      if (r.sweep) return ['Clean sweep', `${hunter} caught all ${RUNNERS}. +500`]
      if (r.won) return [`${hunter} read them`, `${r.caught} of ${RUNNERS} caught`]
      return [`${runner} got away`, r.caught ? `Only ${r.caught} of ${RUNNERS} caught` : 'Nobody was caught']
    }
    default:
      return ['', '']
  }
}

export function Side({ duel, who }: { duel: Pick<DuelHud, 'squads' | 'hunter' | 'scores'>; who: Player }) {
  const squad = duel.squads[who]
  return (
    <div className={`side ${who ? 'right' : ''}`}>
      <Buddy squad={squad} size={38} />
      <div>
        <b>{squad.name}</b>
        <span>{duel.hunter === who ? 'Hunting' : 'Steering'}</span>
      </div>
      <strong>
        <Tally value={duel.scores[who]} />
      </strong>
    </div>
  )
}

/** The six rounds, each in the colour of whoever came out on top. */
export function DuelPips({ wins, round, squads }: { wins: boolean[]; round: number; squads: [Squad, Squad] }) {
  return (
    <ol className="pips duel-pips" aria-label="Rounds">
      {Array.from({ length: HALF * 2 }, (_, i) => {
        if (i >= wins.length) return <li key={i} className={i === round ? 'now' : 'next'} />
        const top = squads[wins[i] ? hunterIn(i) : hunterIn(i) === 0 ? 1 : 0]
        return <li key={i} className="taken" style={{ background: top.color }} aria-label={`Round ${i + 1}: ${top.name}`} />
      })}
    </ol>
  )
}

export function Versus({ squads, seed, host, flipped = false, onKeyboard, onPhones, onDone, onLeave }: Props) {
  const [tryout] = useState(() => new Tryout(new Match(squads[0], seed, { rival: squads[1] }).plan.map))
  const { match, hud, canvas, slot, root, pointer } = useStage(() => new Match(squads[0], seed, { rival: squads[1] }), {
    onDone,
    pace: host && ((m, dt) => {
      host.step(dt)
      return m.phase === 'ready' || host.running ? dt : 0
    }),
    keys: host ? null : (m) =>
      runnerKeys({
        lane: (way) => {
          if (m.phase === 'ready') tryout.lane(way)
          else m.steerLane(way)
        },
        move: (move) => {
          if (m.phase === 'ready') tryout.move(move)
          else m.steerMove(move)
        },
        enter: () => {
          if (m.phase !== 'ready') return false
          m.setReady('runner')
          return true
        },
        way: () => wayOf(m.plan.map),
        live: () => m.phase !== 'done',
      }),
  })
  const duel = hud.duel!
  const waiting = hud.phase === 'ready'
  const phones = useSyncExternalStore(host?.watch ?? noWatch, () => host?.phones ?? NO_PHONES)

  useEffect(() => host?.play(match, flipped), [host, match, flipped])

  // A match cannot wait for ever for a phone that went home.
  const stuck = !!host && !waiting && (phones.lost || !phones.here[0] || !phones.here[1])
  useEffect(() => {
    if (!stuck) return
    const timer = setTimeout(onLeave, WAIT_S * 1000)
    return () => clearTimeout(timer)
  }, [stuck, onLeave])

  useEffect(() => {
    if (!waiting) return
    let timer = 0
    const idle = () => {
      // Players on phones do not touch this screen.
      const left = host ? PHONES_IDLE_MS - (performance.now() - host.active) : 0
      if (left > 0) timer = window.setTimeout(idle, left)
      else onLeave()
    }
    const wake = () => {
      clearTimeout(timer)
      timer = window.setTimeout(idle, IDLE_MS)
    }
    wake()
    const events = ['pointerdown', 'pointermove', 'keydown'] as const
    events.forEach((e) => addEventListener(e, wake))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => removeEventListener(e, wake))
    }
  }, [waiting, onLeave, host])

  const first = duel.hunter === 1 ? 0 : HALF
  const [big, small] = headline(hud, duel, phones)
  return (
    <main ref={root} className={`play versus${waiting ? ' waiting' : ''}`}>
      <canvas ref={canvas} className="field" aria-label="Map" {...(host ? {} : pointer)} />
      <header className="bar">
        <Side duel={duel} who={0} />
        <DuelPips wins={hud.log.map((r) => r.won)} round={hud.round} squads={duel.squads} />
        <Side duel={duel} who={1} />
      </header>
      {waiting ? (
        host ? (
          <Lobby duel={duel} round={hud.round} phones={phones} onKeyboard={onKeyboard} />
        ) : (
          <Ready match={match} duel={duel} round={hud.round} tryout={tryout} onSwitch={(who) => changeSquad(match, who)} onPhones={onPhones} />
        )
      ) : (
        <div className="call" aria-live="polite">
          <h2 key={`${hud.round}${hud.phase}${big}`}>{big}</h2>
          <p>{small}</p>
        </div>
      )}
      <div ref={slot} className="slot">
        {host && !waiting && !phones.lost && !(phones.here[0] && phones.here[1]) && (
          <div className="rejoin">
            <Qr text={phones.url} />
            <strong className="code">{phones.code}</strong>
          </div>
        )}
      </div>
      {!waiting && (
        <Notes
          plans={match.plans.slice(first, hud.round)}
          traps={match.recording.traps.slice(first)}
          color={match.squad.color}
          places={HALF - 1}
        />
      )}
      <footer className="tray">
        <Kit hud={hud} blank={waiting} />
        {!waiting && !host && <span className="keys">Arrow keys or WASD to steer, Space to stop</span>}
        <button className="quiet" onClick={onLeave}>
          Quit duel
        </button>
      </footer>
    </main>
  )
}
