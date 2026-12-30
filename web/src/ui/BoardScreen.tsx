import { useEffect, useState } from 'react'
import type { Live } from '../game/live.ts'
import { squadFrom } from '../game/custom.ts'
import { receive } from '../game/live.ts'
import { SQUADS } from '../game/squads.ts'
import { Backdrop } from './Backdrop.tsx'
import { Buddy } from './Buddy.tsx'
import { Crowd } from './Crowd.tsx'
import type { Made } from './made.ts'
import { MADE_KEY, readMade, recordLine } from './made.ts'
import type { Entry } from './scores.ts'
import { KEY, readAll } from './scores.ts'

/** If the game window closes mid-match, go back to the scores. */
const SILENCE_MS = 4000

type All = Record<string, Entry[]>

const PLACES = ['first', 'second', 'third', 'fourth', 'fifth']

/** How many player squads fit along the bottom. */
const STRIP = 4

/** What to say about the newest score or squad, or null when there is none yet. */
function news(all: All, made: Made[]): { text: string; at: number } | null {
  let found: { text: string; at: number } | null = null
  for (const m of made) if (!found || m.at > found.at) found = { at: m.at, text: `${m.by} made ${m.name}. Can you read them?` }
  for (const s of [...SQUADS, ...made]) {
    ;(all[s.id] ?? []).forEach((e, i) => {
      if (found && e.at <= found.at) return
      const place = PLACES[i] ? `is ${PLACES[i]}` : 'made the board'
      found = { at: e.at, text: `${e.name} ${place} against ${s.name}` }
    })
  }
  return found
}

/** For a second monitor. It updates by itself from the same browser, with no network. */
export function BoardScreen() {
  const [all, setAll] = useState<All>(readAll)
  const [made, setMade] = useState<Made[]>(readMade)
  const [live, setLive] = useState<Live | null>(null)

  useEffect(() => {
    const changed = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) setAll(readAll())
      if (e.key === MADE_KEY || e.key === null) setMade(readMade())
    }
    addEventListener('storage', changed)
    return () => removeEventListener('storage', changed)
  }, [])

  useEffect(() => {
    let timer = 0
    const stop = receive((next) => {
      clearTimeout(timer)
      if (next) timer = window.setTimeout(() => setLive(null), SILENCE_MS)
      setLive(next)
    })
    return () => {
      clearTimeout(timer)
      stop()
    }
  }, [])

  if (live) return <Crowd key={live.id} live={live} best={all[live.squad]?.[0]} />

  const latest = news(all, made)
  const sly = [...made].sort((a, b) => b.fooled - a.fooled || b.at - a.at).slice(0, STRIP)
  return (
    <main className="wall">
      <Backdrop dark />
      <header>
        <h1>Blink</h1>
        <p key={latest?.at}>{latest?.text ?? 'Who reads them best?'}</p>
      </header>
      <ol className="wall-grid">
        {SQUADS.map((s, i) => {
          const top = (all[s.id] ?? []).slice(0, 3)
          return (
            <li key={s.id}>
              <div className="wall-squad">
                <Buddy squad={s} size={58} beat={i} />
                <h2>{s.name}</h2>
              </div>
              {top.length === 0 ? (
                <p>Nobody yet</p>
              ) : (
                <ol>
                  {top.map((e) => (
                    <li key={e.at} className={e.at === latest?.at ? 'new' : undefined}>
                      <span>{e.name}</span>
                      <span>{e.score.toLocaleString('en-US')}</span>
                    </li>
                  ))}
                </ol>
              )}
            </li>
          )
        })}
      </ol>
      {sly.length > 0 && (
        <ol className="wall-made" aria-label="Squads made by players">
          {sly.map((m, i) => (
            <li key={m.id}>
              <Buddy squad={squadFrom(m)} size={50} beat={i} />
              <div>
                <strong>{m.name}</strong>
                <span>{`Made by ${m.by}. ${recordLine(m)}`}</span>
              </div>
            </li>
          ))}
        </ol>
      )}
    </main>
  )
}
