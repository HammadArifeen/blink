import { drawBuddy } from './buddy.ts'
import type { Squad } from './squads.ts'

/** Two worlds share one map: the lit one and the dark one. The eyelid cuts between them. */
export type Theme = {
  sky: string
  /** The sky near the bottom of the screen. */
  low: string
  cloud: string
  /** Clouds halfway to the back, and right at the back. */
  mid: string
  wisp: string
  far: string
  side: string
  edge: string
  floor: string
  mark: string
  /** A chevron while the flow passes through it. */
  glow: string
  shade: string
  dust: string
  text: string
}
export const LIT: Theme = {
  sky: '#d3eefb',
  low: '#e6f6fd',
  cloud: '#f0faff',
  mid: '#eaf7fe',
  wisp: '#ccebf8',
  far: '#c5e6f6',
  side: '#8cc9e6',
  edge: '#a9d9ef',
  floor: '#ffffff',
  mark: '#d3ebf6',
  glow: '#8ed0ee',
  shade: 'rgb(0 106 148 / 0.09)',
  dust: '#bcdff0',
  text: '#006a94',
}
export const DARK: Theme = {
  sky: '#06141f',
  low: '#0a2030',
  cloud: '#0c2232',
  mid: '#0b2030',
  wisp: '#091c2a',
  far: '#0a1d2b',
  side: '#0b2433',
  edge: '#24485e',
  floor: '#122c3d',
  mark: '#1b3c50',
  glow: '#1b3c50',
  shade: 'rgb(0 0 0 / 0.22)',
  dust: '#24485e',
  text: '#8fdcff',
}

/** The same input always gives the same number from 0 to 1, so the sky never flickers. */
const pick = (n: number) => {
  const x = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return x - Math.floor(x)
}
const wrap = (n: number, size: number) => ((n % size) + size) % size

type Cloud = { x: number; y: number; size: number; speed: number; depth: number }

/** Far clouds are small and slow, near ones large and quick. That difference is what reads as depth. */
const CLOUDS: Cloud[] = Array.from({ length: 13 }, (_, i) => {
  const depth = i < 6 ? 0 : i < 10 ? 0.5 : 1
  return {
    x: (i * 0.381) % 1,
    y: 0.04 + ((i * 0.618) % 1) * 0.94,
    size: 0.32 + depth * 0.85 + pick(i) * 0.25,
    speed: 0.0035 + depth * 0.008 + pick(i + 40) * 0.002,
    depth,
  }
})

/**
 * Pictures drawn once and then reused. Clouds never change shape, and
 * redrawing their curves every frame cost more than the rest of the match.
 */
const pictures = new Map<string, HTMLCanvasElement>()

export function picture(key: string, w: number, h: number, paint: (c: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  let el = pictures.get(key)
  if (el) return el
  // Every window size needs its own set. Old ones go before they pile up.
  if (pictures.size > 80) pictures.clear()
  el = document.createElement('canvas')
  el.width = Math.max(1, Math.ceil(w))
  el.height = Math.max(1, Math.ceil(h))
  paint(el.getContext('2d')!)
  pictures.set(key, el)
  return el
}

function drawCloud(c: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
  // Sharp on dense screens, where one unit is more than one pixel.
  const k = c.getTransform().a
  const el = picture(`${color} ${r.toFixed(1)} ${k.toFixed(2)}`, r * 3.7 * k, r * 2.1 * k, (p) => {
    p.scale(k, k)
    p.translate(r * 1.73, r * 1.24)
    p.fillStyle = color
    p.beginPath()
    p.arc(-r * 1.05, r * 0.18, r * 0.62, 0, Math.PI * 2)
    p.arc(0, -r * 0.2, r, 0, Math.PI * 2)
    p.arc(r * 1.15, r * 0.1, r * 0.72, 0, Math.PI * 2)
    p.fill()
  })
  c.drawImage(el, x - r * 1.73, y - r * 1.24, el.width / k, el.height / k)
}

const STARS = Array.from({ length: 90 }, (_, i) => ({ x: pick(i), y: pick(i + 200), size: 0.5 + pick(i + 400) * 0.8, beat: pick(i + 600) }))

function stars(c: CanvasRenderingContext2D, w: number, h: number, age: number) {
  c.fillStyle = '#9fd4ee'
  for (const s of STARS) {
    c.globalAlpha = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(age * (0.5 + s.beat * 1.3) + s.beat * 40))
    // At this size a square and a circle look the same.
    c.fillRect(s.x * w - s.size, s.y * h - s.size, s.size * 2, s.size * 2)
  }
  // A shooting star now and then, always near the top.
  const every = 8
  const nth = Math.floor(age / every)
  const f = (age - nth * every) / 0.9
  if (age > 0 && f < 1) {
    const x = (0.1 + pick(nth) * 0.6) * w + f * w * 0.16
    const y = (0.03 + pick(nth + 9) * 0.14) * h + f * h * 0.09
    const tail = c.createLinearGradient(x, y, x - w * 0.07, y - h * 0.04)
    tail.addColorStop(0, '#bfe6f8')
    tail.addColorStop(1, 'rgb(191 230 248 / 0)')
    c.globalAlpha = Math.sin(f * Math.PI) * 0.6
    c.strokeStyle = tail
    c.lineWidth = 1.8
    c.lineCap = 'round'
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x - w * 0.07, y - h * 0.04)
    c.stroke()
  }
  c.globalAlpha = 1
}

/** `lean` moves the layers apart as the pointer moves, from -1 to 1 on each axis. */
export type Lean = { x: number; y: number }
const STILL: Lean = { x: 0, y: 0 }

export function drawSky(c: CanvasRenderingContext2D, w: number, h: number, theme: Theme, age: number, lean = STILL) {
  const fade = picture(`${theme.sky} fade`, 1, 256, (p) => {
    const g = p.createLinearGradient(0, 0, 0, 256)
    g.addColorStop(0, theme.sky)
    g.addColorStop(1, theme.low)
    p.fillStyle = g
    p.fillRect(0, 0, 1, 256)
  })
  c.drawImage(fade, 0, 0, w, h)
  if (theme === DARK) stars(c, w, h, age)
  const unit = Math.min(w, h) * 0.085
  // The list runs from back to front.
  CLOUDS.forEach((k, i) => {
    const r = unit * k.size
    const room = r * 4
    const x = wrap(k.x * w + age * k.speed * w, w + room) - room / 2
    const y = k.y * h + Math.sin(age * 0.35 + i * 1.7) * r * 0.1
    const color = k.depth === 1 ? theme.cloud : k.depth ? theme.mid : theme.wisp
    drawCloud(c, x - lean.x * (4 + k.depth * 14), y - lean.y * (2 + k.depth * 8), r, color)
  })
}

/**
 * Bridges far away, with small groups running over them. Pale enough to sit behind text.
 * They keep to the empty strips above and below the page.
 * Menus only: in a match, anything that runs has to be the squad.
 */
const BRIDGES = [
  { top: true, tilt: 3, speed: 0.045, offset: 0.1 },
  { top: false, tilt: -3, speed: 0.06, offset: 0.55 },
]

export function drawFar(c: CanvasRenderingContext2D, w: number, h: number, theme: Theme, age: number, squad: Squad | null, lean = STILL) {
  // The pages leave this much free at the top, and 72 at the bottom, where the link and sound button sit lowest.
  const margin = Math.min(56, Math.max(20, w * 0.03))
  c.lineCap = 'butt'
  for (const b of BRIDGES) {
    const size = b.top ? margin * 0.48 : 19
    const base = b.top ? margin * 0.8 : h - 53
    const line = (x: number) => base + b.tilt * (x / w - 0.5) * 2 - lean.y * 2
    c.strokeStyle = theme.far
    c.lineWidth = size * 0.36
    c.beginPath()
    c.moveTo(-20, line(-20))
    c.lineTo(w + 20, line(w + 20))
    c.stroke()
    if (!squad) continue
    for (let i = 0; i < 5; i++) {
      const lead = wrap(b.offset + age * b.speed, 1.5) * w - w * 0.2
      const x = lead - i * size * 1.3 - lean.x * 6
      if (x < -size || x > w + size) continue
      const step = Math.sin(age * 11 + i * 1.9)
      c.globalAlpha = 0.4
      drawBuddy(c, squad.shape, squad.color, { x, y: line(x) - size * 0.62 - Math.abs(step) * size * 0.12 }, size, {
        look: { x: 1, y: 0 },
        lean: 1,
        squash: 0.5 - Math.abs(step),
      })
      c.globalAlpha = 1
    }
  }
}

const PARTY = ['#00aeef', '#ffd666', '#ff6a5c', '#29b57a', '#8b5cf6']

/** Paper falling through the sky. `since` is the seconds since it was thrown. */
export function drawParty(c: CanvasRenderingContext2D, w: number, h: number, since: number, count: number, color: string, strength = 1) {
  if (since <= 0 || since > 4.5) return
  for (let i = 0; i < count; i++) {
    const wait = pick(i + 50) * 0.5
    const t = since - wait
    if (t < 0) continue
    const y = -20 + t * h * (0.26 + pick(i + 90) * 0.24) + t * t * h * 0.03
    if (y > h + 20) continue
    const x = pick(i) * w + Math.sin(t * 2.4 + i) * 22
    // Leave the top row and the headline clear.
    if (y < h * 0.12 || (y < h * 0.23 && Math.abs(x - w / 2) < w * 0.22)) continue
    const turn = Math.cos(t * (4 + pick(i + 130) * 5) + i)
    c.save()
    c.translate(x, y)
    c.rotate(i + t * 1.6)
    c.scale(1, turn)
    c.fillStyle = i % 3 === 0 ? color : PARTY[i % PARTY.length]
    c.globalAlpha = strength * Math.min(1, (4.5 - since) / 0.8)
    c.fillRect(-5, -3.5, 10, 7)
    c.restore()
  }
}
