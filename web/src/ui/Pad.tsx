import { useRef } from 'react'
import type { Move } from '../game/steer.ts'

type Props = {
  /** The map is shown turned, so lanes are side by side. */
  turned: boolean
  /** Which way the squad runs across the map. */
  way: -1 | 1
  /** The squad is not listening right now. */
  off?: boolean
  onLane: (way: -1 | 1) => void
  onMove: (move: Move) => void
}

/** Quarter turns clockwise from pointing right. */
const Arrow = ({ quarter, twice = false }: { quarter: number; twice?: boolean }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" style={{ rotate: `${quarter * 90}deg` }}>
    <path d={twice ? 'M5 5l7 7-7 7M12 5l7 7-7 7' : 'M8 4l8 8-8 8'} />
  </svg>
)

/** Steers a squad by touch: two taps for lanes, three buttons to hold. */
export function Pad({ turned, way, off = false, onLane, onMove }: Props) {
  // Two thumbs can overlap. The button pressed last wins, as with keys.
  const held = useRef<Move[]>([])
  const hold = (move: Move) => {
    const drop = () => {
      if (!held.current.includes(move)) return
      held.current = held.current.filter((m) => m !== move)
      onMove(held.current.at(-1) ?? 'jog')
    }
    return {
      onPointerDown: (e: React.PointerEvent) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        held.current = [...held.current.filter((m) => m !== move), move]
        onMove(move)
      },
      onPointerUp: drop,
      onPointerCancel: drop,
      onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    }
  }
  // Running right is a quarter turn back from running up.
  const on = (way > 0 ? 0 : 2) - (turned ? 1 : 0)
  return (
    <div className={`pad${off ? ' off' : ''}`}>
      <button onPointerDown={() => onLane(-1)}>
        <Arrow quarter={turned ? 2 : 3} />
        {turned ? 'Left' : 'Up'}
      </button>
      <button onPointerDown={() => onLane(1)}>
        <Arrow quarter={turned ? 0 : 1} />
        {turned ? 'Right' : 'Down'}
      </button>
      <button {...hold('back')}>
        <Arrow quarter={on + 2} />
        Back
      </button>
      <button {...hold('freeze')}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 5v14M16 5v14" />
        </svg>
        Stop
      </button>
      <button {...hold('sprint')}>
        <Arrow quarter={on} twice />
        Sprint
      </button>
    </div>
  )
}
