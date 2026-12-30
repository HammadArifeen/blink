import { useMemo, useState } from 'react'
import type { PaceKey, Recipe, RouteKey } from '../game/custom.ts'
import { COLORS, PACES, ROUTES, SHAPES, isHabit, randomName, squadFrom } from '../game/custom.ts'
import { planRound } from '../game/sim.ts'
import { sound } from '../game/sound.ts'
import type { Squad } from '../game/squads.ts'
import { SQUADS } from '../game/squads.ts'
import { Buddy } from './Buddy.tsx'
import { Replay } from './Replay.tsx'
import type { Made } from './made.ts'
import { leaver } from './made.ts'

type Props = {
  made: Made[]
  onSave: (recipe: Recipe) => void
  /** Clears everything the maker knows and leaves the squad waiting for somebody new. */
  onHandOver: (squad: Squad) => void
  onLeave: () => void
}

/** A round that shows every habit clearly. */
const PREVIEW_SEED = 104729

const any = <T,>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)]

export function Maker({ made, onSave, onHandOver, onLeave }: Props) {
  const [route, setRoute] = useState<RouteKey>('swing')
  const [pace, setPace] = useState<PaceKey>('steady')
  const [shape, setShape] = useState(() => any(SHAPES))
  const [color, setColor] = useState(() => any(COLORS))
  const taken = made.map((m) => m.name)
  const [name, setName] = useState(() => randomName(taken))
  const [by, setBy] = useState('')
  const [ready, setReady] = useState<Squad | null>(null)

  const squad = useMemo(
    () => squadFrom({ id: 'preview', name, by: by || '?', shape, color, route, pace }),
    [name, by, shape, color, route, pace],
  )
  const plan = useMemo(() => planRound(squad, PREVIEW_SEED, 2, [0, 0, 0]), [squad])
  const out = leaver(made)

  if (ready)
    return (
      <main className="handover">
        <Buddy squad={ready} size={190} captain gaze />
        <h1>{ready.name}</h1>
        <p>Your squad is ready. Find somebody who hasn’t seen how they move, and keep a straight face.</p>
        <button className="go" autoFocus onClick={() => onHandOver(ready)}>
          Hand over to the next player
        </button>
      </main>
    )

  const save = (e: React.FormEvent) => {
    e.preventDefault()
    if (!by) return
    const recipe: Recipe = { id: `made-${Date.now()}`, name, by, shape, color, route, pace }
    onSave(recipe)
    const done = squadFrom(recipe)
    sound.motif(done.motif)
    setReady(done)
  }

  return (
    <main className="maker">
      <section>
        <h1>Make a squad</h1>
        <p className="lede">Give them a habit. The next player has to work it out.</p>
        <fieldset>
          <legend>Where do they go?</legend>
          <div className="options">
            {ROUTES.map((r) => (
              <button
                key={r.key}
                type="button"
                aria-pressed={r.key === route}
                onClick={() => {
                  setRoute(r.key)
                  if (!isHabit(r.key, pace)) setPace('sprint')
                }}
              >
                {r.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>What do they do in the dark?</legend>
          <div className="options">
            {PACES.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={p.key === pace}
                disabled={!isHabit(route, p.key)}
                onClick={() => setPace(p.key)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>What do they look like?</legend>
          <div className="looks">
            {SHAPES.map((s) => (
              <button key={s} type="button" aria-label={s} aria-pressed={s === shape} onClick={() => setShape(s)}>
                <Buddy squad={{ ...SQUADS[0], shape: s, color }} size={34} />
              </button>
            ))}
          </div>
          <div className="looks">
            {COLORS.map((c, i) => (
              <button key={c} type="button" aria-label={`Colour ${i + 1}`} aria-pressed={c === color} onClick={() => setColor(c)}>
                <i style={{ background: c }} />
              </button>
            ))}
          </div>
        </fieldset>
      </section>
      <section>
        <div className="habit">
          <Replay squad={squad} plan={plan} label={`Preview. ${squad.tell}`} />
          <div>
            <h2>Their habit</h2>
            <p>{squad.tell}</p>
          </div>
        </div>
        <div className="named">
          <Buddy squad={squad} size={76} captain gaze />
          <strong>{name}</strong>
          <button className="second" type="button" onClick={() => setName(randomName([...taken, name]))}>
            New name
          </button>
        </div>
        <form onSubmit={save}>
          <label htmlFor="maker">Your initials</label>
          <div>
            <input
              id="maker"
              value={by}
              maxLength={3}
              autoComplete="off"
              onChange={(e) => setBy(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
            />
            <button className="go" disabled={!by}>
              Save squad
            </button>
            <button className="quiet" type="button" onClick={onLeave}>
              Cancel
            </button>
          </div>
        </form>
        {out && <p className="fine">The menu is full, so {out.name} will make room.</p>}
      </section>
    </main>
  )
}
