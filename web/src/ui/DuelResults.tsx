import { useEffect } from 'react'
import type { Match, Player } from '../game/match.ts'
import { hunterIn, winnerOf } from '../game/match.ts'
import { HALF, RUNNERS } from '../game/sim.ts'
import { sound } from '../game/sound.ts'
import { tellOf } from '../game/steer.ts'
import type { Host } from '../net/host.ts'
import { Buddy } from './Buddy.tsx'
import { Replay } from './Replay.tsx'
import { Tally } from './Tally.tsx'

type Props = { match: Match; host?: Host; onRematch: () => void; onHome: () => void }

const PLAYERS: Player[] = [0, 1]

export function DuelResults({ match, host, onRematch, onHome }: Props) {
  const { log } = match.hud
  const { squads, scores } = match.hud.duel!
  const tie = scores[0] === scores[1]
  const winner = winnerOf(scores)
  // The round worth watching again: the biggest haul, or the last escape if nobody caught anyone.
  const top = Math.max(...log.map((r) => r.score))
  const best = top ? log.findIndex((r) => r.score === top) : log.length - 1
  const ran = squads[hunterIn(best) === 0 ? 1 : 0]
  const hunted = squads[hunterIn(best)]

  useEffect(() => {
    const t = setTimeout(() => sound.victory(), 150)
    return () => clearTimeout(t)
  }, [])

  // Either phone can start the next one.
  useEffect(() => {
    if (!host) return
    host.show()
    return host.again(onRematch)
  }, [host, onRematch])

  return (
    <main className="results duel-results">
      <section className="outcome">
        <div className="verdict">
          {tie ? (
            PLAYERS.map((who) => <Buddy key={who} squad={squads[who]} size={80} gaze />)
          ) : (
            <Buddy squad={squads[winner]} size={110} captain gaze />
          )}
          <h1>{tie ? 'Dead even' : `${squads[winner].name} wins`}</h1>
        </div>
        <ol className="totals">
          {PLAYERS.map((who) => (
            <li key={who} className={tie || who === winner ? 'top' : undefined}>
              <Buddy squad={squads[who]} size={44} />
              <span>{squads[who].name}</span>
              <strong>
                <Tally value={scores[who]} seconds={1.3} ticks={who === winner} />
              </strong>
              <ol aria-label={`${squads[who].name}, round by round`}>
                {log.map(
                  (r, i) =>
                    hunterIn(i) === who && (
                      <li key={i}>
                        <b>{r.caught} caught</b>
                        <span>{r.score.toLocaleString('en-US')}</span>
                      </li>
                    ),
                )}
              </ol>
            </li>
          ))}
        </ol>
        <div className="actions">
          <button className="go" onClick={onRematch} autoFocus>
            Rematch
          </button>
          <button className="second" onClick={onHome}>
            All squads
          </button>
        </div>
      </section>
      <section className="file">
        <div className="habit">
          <Replay squad={ran} plan={match.plans[best]} label={`Replay of round ${best + 1}`} />
          <div>
            <h2>{top ? 'The biggest catch' : 'The last escape'}</h2>
            <p>{top ? `${hunted.name} caught ${log[best].caught} of ${RUNNERS} for ${top.toLocaleString('en-US')}.` : `${ran.name} got everybody through.`}</p>
          </div>
        </div>
        <h2 className="tells">Did you have a habit?</h2>
        <dl className="tell-list">
          {PLAYERS.map((who) => {
            // Player 0 ran in the first half.
            const from = who === 0 ? 0 : HALF
            return (
              <div key={who}>
                <dt>
                  <Buddy squad={squads[who]} size={34} />
                  {squads[who].name}
                </dt>
                <dd>{tellOf(match.plans.slice(from, from + HALF).map((p) => p.herd!))}</dd>
              </div>
            )
          })}
        </dl>
      </section>
    </main>
  )
}
