import type { Hud } from '../game/match.ts'

/** What the player has left this round. A used tool fades, and one that has not arrived yet is not shown. */
export function Kit({ hud, blank = false, note }: { hud: Pick<Hud, 'trapsLeft' | 'trapsMax' | 'gate' | 'flare'>; blank?: boolean; note?: string }) {
  const { trapsLeft, trapsMax, gate, flare } = hud
  return (
    <div className={`ammo${blank ? ' blank' : ''}`}>
      <div role="img" aria-label={`${trapsLeft} traps left`}>
        {Array.from({ length: trapsMax }, (_, i) => (
          <i key={i} className={i < trapsLeft ? 'full' : undefined} />
        ))}
        <span>{note ?? (trapsMax === 1 ? 'Trap' : 'Traps')}</span>
      </div>
      {gate !== null && !note && (
        <div role="img" aria-label={gate ? 'Gate ready' : 'Gate used'} className={gate ? 'tool' : 'tool used'}>
          <svg viewBox="0 0 30 26">
            <path d="M5 13h20" />
            <path d="M5 4v18M25 4v18" className="post" />
          </svg>
          <span>Gate</span>
        </div>
      )}
      {flare !== null && !note && (
        <div role="img" aria-label={flare ? 'Flare ready' : 'Flare used'} className={flare ? 'tool' : 'tool used'}>
          <svg viewBox="0 0 30 26">
            <circle cx="15" cy="13" r="4.5" className="spark" />
            <path d="M15 1.5v3M15 21.5v3M3.5 13h3M23.5 13h3M7 5l2 2M21 19l2 2M7 21l2-2M21 7l2-2" className="rays" />
          </svg>
          <span>Flare</span>
        </div>
      )}
    </div>
  )
}
