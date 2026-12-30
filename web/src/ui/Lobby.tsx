import type { DuelHud, Player } from '../game/match.ts'
import { HALF } from '../game/sim.ts'
import type { Phones } from '../net/host.ts'
import { Buddy } from './Buddy.tsx'
import { Qr } from './Qr.tsx'

type Props = { duel: DuelHud; round: number; phones: Phones; onKeyboard: () => void }

/** Where players join with their phones, and where they wait at half time. */
export function Lobby({ duel, round, phones, onKeyboard }: Props) {
  const swap = round >= HALF
  const all = phones.here[0] && phones.here[1]
  const target = duel.scores[duel.runner]
  const hunter = duel.squads[duel.hunter].name
  const say = () => {
    if (phones.lost) return 'Connecting…'
    if (!all) return swap ? 'A phone dropped out. Scan to get back in.' : 'Two players, two phones. One steers a squad in the dark, and the other hunts it.'
    if (!swap) return 'Your phones show what to do. Don’t look at each other’s.'
    return target ? `${hunter} needs more than ${target.toLocaleString('en-US')} to win.` : `${hunter} only has to catch one to win.`
  }
  return (
    <div className={`ready lobby${swap && all ? ' set' : ''}`}>
      <div className="ready-top">
        <h1>{swap ? 'Swap roles' : 'Duel in the dark'}</h1>
        <p>{say()}</p>
      </div>
      {!(swap && all) && (
        <section className="role join">
          <Qr text={phones.url} />
          <div>
            <h2>Scan to join</h2>
            <p>
              Or open <b>{phones.url.replace(/^https?:\/\//, '').replace(/=.*/, '')}</b> and type
            </p>
            <strong className="code">{phones.code}</strong>
          </div>
        </section>
      )}
      <section className="role seats">
        {([0, 1] as Player[]).map((who) => {
          const hunts = duel.hunter === who
          const ready = hunts ? duel.ready.hunter : duel.ready.runner
          const here = phones.here[who]
          return (
            <div key={who} className={here ? 'here' : undefined}>
              <Buddy squad={duel.squads[who]} size={72} captain={ready} gaze />
              <h2>
                {duel.squads[who].name} <span>{hunts ? 'hunts' : 'steers'}</span>
              </h2>
              <p>{!here ? 'Waiting for a phone' : ready ? 'Ready' : 'Getting ready'}</p>
            </div>
          )
        })}
        {!swap && (
          <button className="quiet" onClick={onKeyboard}>
            Use a keyboard and mouse instead
          </button>
        )}
      </section>
    </div>
  )
}
