import { memo } from 'react'
import { WORLD } from '../game/maps.ts'
import type { RoundPlan, Trap } from '../game/sim.ts'
import { ROUNDS, runnerAt } from '../game/sim.ts'
import { along } from '../game/tools.ts'
import { useUpright } from './upright.ts'

type NoteProps = { plan: RoundPlan; traps: Trap[]; color: string; upright: boolean }

/** One past round: where they started, where they went in the dark, and your traps. */
const Note = memo(function Note({ plan, traps, color, upright }: NoteProps) {
  const { map, gate } = plan
  const u = gate && along(map, gate)
  const lanes = map.edges.map(([a, b]) => `M${map.nodes[a].x} ${map.nodes[a].y}L${map.nodes[b].x} ${map.nodes[b].y}`).join('')
  const trail = (from: number, to: number) =>
    plan.runners
      .map((r) => {
        let d = ''
        for (let i = 0; i <= 24; i++) {
          const p = runnerAt(r, from + ((to - from) * i) / 24)
          d += `${i ? 'L' : 'M'}${p.x.toFixed(0)} ${p.y.toFixed(0)}`
        }
        return d
      })
      .join('')
  return (
    <svg
      viewBox={upright ? `-10 -40 ${WORLD.h + 20} ${WORLD.w + 230}` : `-90 -10 ${WORLD.w + 130} ${WORLD.h + 20}`}
      role="img"
      aria-label={`Round ${plan.index + 1}`}
    >
      {/* The same quarter turn as the map. */}
      <g transform={upright ? `matrix(0 -1 1 0 0 ${WORLD.w})` : undefined}>
      <path d={lanes} className="note-lanes" />
      <path d={trail(0, plan.glimpse)} className="note-seen" stroke={color} />
      <path d={trail(plan.glimpse, plan.lock)} className="note-dark" stroke={color} />
      {gate && u && (
        <path d={`M${gate.x - u.y * 62} ${gate.y + u.x * 62}L${gate.x + u.y * 62} ${gate.y - u.x * 62}`} className="note-gate" />
      )}
      {traps.map((t, i) => (
        <circle key={i} cx={t.x} cy={t.y} r={t.r} className="note-trap" />
      ))}
      {plan.runners.map((r, i) => {
        const p = runnerAt(r, plan.lock)
        return <circle key={i} cx={p.x} cy={p.y} r={r.captain ? 38 : 30} fill={color} className="note-end" />
      })}
      </g>
    </svg>
  )
})

type Props = { plans: RoundPlan[]; traps: Trap[][]; color: string; places?: number }

/** `places` is how many rounds there can be to look back on. */
export function Notes({ plans, traps, color, places = ROUNDS - 1 }: Props) {
  const upright = useUpright()
  return (
    <aside className="notes" aria-label="What they did in earlier rounds">
      <h3 className={plans.length ? undefined : 'blank'}>What they did</h3>
      <ol>
        {plans.map((plan, i) => (
          <li key={i}>
            <span>{i + 1}</span>
            <Note plan={plan} traps={traps[i] ?? []} color={color} upright={upright} />
          </li>
        ))}
        {/* Empty places hold the space, so the map never shifts when a note arrives. */}
        {Array.from({ length: places - plans.length }, (_, i) => (
          <li key={`blank${i}`} className="blank" aria-hidden="true" />
        ))}
      </ol>
    </aside>
  )
}
