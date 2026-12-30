import type { Pt } from './maps.ts'
import type { Shape } from './shapes.ts'
import { BODY, EYE, EYE_Y } from './shapes.ts'

export type Mood = 'run' | 'caught' | 'smug'

const INK = '#06202f'
const bodies = new Map<Shape, Path2D>()

function body(shape: Shape): Path2D {
  let p = bodies.get(shape)
  if (!p) bodies.set(shape, (p = new Path2D(BODY[shape])))
  return p
}

/** 1 is open, 0 is shut. Each character blinks on its own beat. */
export function lids(age: number, beat: number): number {
  const t = (age + beat * 1.37) % 3.1
  return t < 0.16 ? Math.abs(t / 0.08 - 1) : 1
}

function eyes(c: CanvasRenderingContext2D, shape: Shape, look: Pt, open: number, mood: Mood) {
  for (const side of [-1, 1]) {
    const x = 12 + side * EYE.dx
    const y = EYE_Y[shape]
    if (mood === 'caught') {
      c.beginPath()
      c.moveTo(x - 1.9, y - 1.9)
      c.lineTo(x + 1.9, y + 1.9)
      c.moveTo(x + 1.9, y - 1.9)
      c.lineTo(x - 1.9, y + 1.9)
      c.lineWidth = 1.5
      c.strokeStyle = '#fff'
      c.stroke()
      continue
    }
    const h = Math.max(0.35, open * (mood === 'smug' ? 0.6 : 1)) * EYE.r
    c.beginPath()
    c.ellipse(x, y, EYE.r, h, 0, 0, Math.PI * 2)
    c.fillStyle = '#fff'
    c.fill()
    if (open < 0.4) continue
    c.beginPath()
    c.arc(x + look.x * EYE.travel, y + look.y * EYE.travel, EYE.pupil, 0, Math.PI * 2)
    c.fillStyle = INK
    c.fill()
  }
}

type Options = { look?: Pt; open?: number; mood?: Mood; captain?: boolean; squash?: number; lean?: number }

/** Draws one squad member, centred, `size` units tall. */
export function drawBuddy(c: CanvasRenderingContext2D, shape: Shape, color: string, at: Pt, size: number, o: Options = {}) {
  const { look = { x: 0, y: 0 }, open = 1, mood = 'run', captain = false, squash = 0, lean = 0 } = o
  const k = size / 24
  c.save()
  c.translate(at.x, at.y)
  c.transform(1 + squash * 0.12, 0, -lean * 0.16, 1 - squash * 0.12, 0, squash * size * 0.06)
  c.scale(k, k)
  c.translate(-12, -12)
  c.lineJoin = 'round'
  c.strokeStyle = '#fff'
  c.lineWidth = 5
  c.stroke(body(shape))
  c.fillStyle = mood === 'caught' ? INK : color
  c.strokeStyle = c.fillStyle
  c.lineWidth = 1.6
  c.fill(body(shape))
  c.stroke(body(shape))
  eyes(c, shape, look, open, mood)
  if (captain) {
    c.beginPath()
    c.moveTo(6, 1)
    c.lineTo(5, -7)
    c.lineTo(9, -3.6)
    c.lineTo(12, -8.5)
    c.lineTo(15, -3.6)
    c.lineTo(19, -7)
    c.lineTo(18, 1)
    c.closePath()
    c.lineWidth = 4
    c.strokeStyle = '#fff'
    c.stroke()
    c.fillStyle = '#ffc531'
    c.fill()
    c.lineWidth = 1.3
    c.strokeStyle = INK
    c.stroke()
  }
  c.restore()
}

/** A pair of eyes and nothing else: what you catch in the dark. */
export function drawEyes(c: CanvasRenderingContext2D, shape: Shape, at: Pt, size: number, look: Pt, open: number) {
  if (open <= 0.02) return
  c.save()
  c.translate(at.x, at.y)
  c.scale(size / 24, size / 24)
  c.translate(-12, -EYE_Y[shape])
  eyes(c, shape, look, open, 'run')
  c.restore()
}
