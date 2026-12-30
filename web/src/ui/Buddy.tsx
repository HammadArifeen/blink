import { BODY, EYE, EYE_Y } from '../game/shapes.ts'
import type { Squad } from '../game/squads.ts'
import { useGaze } from './gaze.ts'

type Props = { squad: Squad; size: number; captain?: boolean; gaze?: boolean; beat?: number; caught?: boolean }

export function Buddy({ squad, size, captain = false, gaze = false, beat = 0, caught = false }: Props) {
  const ref = useGaze<SVGSVGElement>(gaze)
  const y = EYE_Y[squad.shape]
  const top = captain ? -11 : -2
  const tall = captain ? 37 : 28
  return (
    <svg ref={ref} className="buddy" width={(size * 28) / tall} height={size} viewBox={`-2 ${top} 28 ${tall}`} aria-hidden="true">
      <path d={BODY[squad.shape]} fill="#fff" stroke="#fff" strokeWidth="5" strokeLinejoin="round" />
      <path d={BODY[squad.shape]} fill={squad.color} stroke={squad.color} strokeWidth="1.6" strokeLinejoin="round" />
      {caught ? (
        <g stroke="#fff" strokeWidth="1.5" strokeLinecap="round">
          {[-1, 1].map((s) => (
            <path key={s} d={`M${12 + s * EYE.dx - 1.9} ${y - 1.9}l3.8 3.8m0-3.8l-3.8 3.8`} />
          ))}
        </g>
      ) : (
        <g className="lids" style={{ transformOrigin: `12px ${y}px`, animationDelay: `${-beat * 0.77}s` }}>
          {[-1, 1].map((s) => (
            <g key={s}>
              <circle cx={12 + s * EYE.dx} cy={y} r={EYE.r} fill="#fff" />
              <circle className="pupil" cx={12 + s * EYE.dx} cy={y} r={EYE.pupil} fill="#06202f" />
            </g>
          ))}
        </g>
      )}
      {captain && (
        <path d="M6 1 5-7l4 3.4L12-8.5l3 4.9L19-7l-1 8Z" fill="#ffc531" stroke="#06202f" strokeWidth="1.3" strokeLinejoin="round" />
      )}
    </svg>
  )
}
