import { useEffect, useState } from 'react'
import { wayOf } from '../game/maps.ts'
import type { DuelHud, Hud, Player } from '../game/match.ts'
import { Match, hunterIn } from '../game/match.ts'
import { HALF, RUNNERS } from '../game/sim.ts'
import type { Squad } from '../game/squads.ts'
import { SQUADS } from '../game/squads.ts'
import { Tryout } from '../game/steer.ts'
import { Buddy } from './Buddy.tsx'
import { Notes } from './Notes.tsx'
import { Ready } from './Ready.tsx'
import { Tally } from './Tally.tsx'
import { runnerKeys } from './keys.ts'
import { useStage } from './stage.ts'

type Props = {
  squads: [Squad, Squad]
  seed: number
  onDone: (match: Match) => void
  onLeave: () => void
}

/** If the players walk away between halves, the next person should find the menu. */
const IDLE_MS = 45_000

function headline(hud: Hud, duel: DuelHud): [string, string] {
  const runner = duel.squads[duel.runner].name
  const hunter = duel.squads[duel.hunter].name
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

export function Versus({ squads, seed, onDone, onLeave }: Props) {
  const [tryout] = useState(() => new Tryout(new Match(squads[0], seed, { rival: squads[1] }).plan.map))
  const { match, hud, canvas, slot, root, pointer } = useStage(() => new Match(squads[0], seed, { rival: squads[1] }), {
    onDone,
    keys: (m) =>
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

  useEffect(() => {
    if (!waiting) return
    let timer = 0
    const wake = () => {
      clearTimeout(timer)
      timer = window.setTimeout(onLeave, IDLE_MS)
    }
    wake()
    const events = ['pointerdown', 'pointermove', 'keydown'] as const
    events.forEach((e) => addEventListener(e, wake))
    return () => {
      clearTimeout(timer)
      events.forEach((e) => removeEventListener(e, wake))
    }
  }, [waiting, onLeave])

  /** The next squad along that the other player is not using. */
  const change = (who: Player) => {
    // Straight from the match, so a double click cannot land both on one squad.
    const { squads } = match.hud.duel!
    const other = squads[who === 0 ? 1 : 0]
    const free = SQUADS.filter((s) => s.id !== other.id)
    const at = free.findIndex((s) => s.id === squads[who].id)
    match.choose(who, free[(at + 1) % free.length])
  }

  const first = duel.hunter === 1 ? 0 : HALF
  const [big, small] = headline(hud, duel)
  return (
    <main ref={root} className={`play versus${waiting ? ' waiting' : ''}`}>
      <canvas ref={canvas} className="field" aria-label="Map" {...pointer} />
      <header className="bar">
        <Side duel={duel} who={0} />
        <DuelPips wins={hud.log.map((r) => r.won)} round={hud.round} squads={duel.squads} />
        <Side duel={duel} who={1} />
      </header>
      {waiting ? (
        <Ready match={match} duel={duel} round={hud.round} tryout={tryout} onSwitch={change} />
      ) : (
        <div className="call" aria-live="polite">
          <h2 key={`${hud.round}${hud.phase}${big}`}>{big}</h2>
          <p>{small}</p>
        </div>
      )}
      <div ref={slot} className="slot" />
      {!waiting && (
        <Notes
          plans={match.plans.slice(first, hud.round)}
          traps={match.recording.traps.slice(first)}
          color={match.squad.color}
          places={HALF - 1}
        />
      )}
      <footer className="tray">
        <div className={`ammo${waiting ? ' blank' : ''}`} aria-label={`${hud.trapsLeft} traps left`}>
          {Array.from({ length: hud.trapsMax }, (_, i) => (
            <i key={i} className={i < hud.trapsLeft ? 'full' : undefined} />
          ))}
          <span>Traps</span>
        </div>
        {!waiting && <span className="keys">Arrow keys or WASD to steer, Space to stop</span>}
        <button className="quiet" onClick={onLeave}>
          Quit duel
        </button>
      </footer>
    </main>
  )
}
