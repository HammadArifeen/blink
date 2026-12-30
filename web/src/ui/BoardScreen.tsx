import { useEffect, useState } from 'react'
import { SQUADS } from '../game/squads.ts'
import { Buddy } from './Buddy.tsx'
import { KEY, readAll } from './scores.ts'

/** For a second monitor. It updates by itself from the same browser, with no network. */
export function BoardScreen() {
  const [all, setAll] = useState(readAll)
  useEffect(() => {
    const read = () => setAll(readAll())
    const changed = (e: StorageEvent) => {
      if (e.key === KEY || e.key === null) read()
    }
    addEventListener('storage', changed)
    return () => removeEventListener('storage', changed)
  }, [])
  const latest = Math.max(0, ...Object.values(all).flatMap((list) => list.map((e) => e.at)))
  return (
    <main className="wall">
      <header>
        <h1>Blink</h1>
        <p>Who reads them best?</p>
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
                    <li key={e.at} className={e.at === latest ? 'new' : undefined}>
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
    </main>
  )
}
