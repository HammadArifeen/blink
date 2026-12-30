import type { Entry } from './scores.ts'

type Props = { title: string; entries: Entry[]; mark?: number; onDuel?: (e: Entry) => void }

export function Board({ title, entries, mark, onDuel }: Props) {
  return (
    <div className="board">
      <h2>{title}</h2>
      {entries.length === 0 ? (
        <p>No scores yet. The top spot is open.</p>
      ) : (
        <ol>
          {entries.map((e) => (
            <li key={`${e.at}${e.name}`} className={e.at === mark ? 'mine' : undefined}>
              <span>{e.name}</span>
              <span className="points">{e.score.toLocaleString('en-US')}</span>
              {onDuel && e.run && (
                <button className="duel" onClick={() => onDuel(e)} aria-label={`Duel ${e.name}’s run`}>
                  Duel
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
