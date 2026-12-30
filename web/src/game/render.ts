import { drawBuddy, drawEyes, lids } from './buddy.ts'
import type { GameMap, Pt } from './maps.ts'
import { WORLD } from './maps.ts'
import type { Scene } from './scene.ts'
import type { RoundPlan, Runner, Trap } from './sim.ts'
import { TRAP, runnerAt, trapAfterHold } from './sim.ts'
import type { Squad } from './squads.ts'

/** Two worlds share one map: the lit one and the dark one. The eyelid cuts between them. */
type Theme = { sky: string; cloud: string; side: string; edge: string; floor: string; mark: string; text: string }
const LIT: Theme = {
  sky: '#d9f1fc',
  cloud: '#e9f8ff',
  side: '#8cc9e6',
  edge: '#a9d9ef',
  floor: '#ffffff',
  mark: '#d3ebf6',
  text: '#006a94',
}
const DARK: Theme = {
  sky: '#071722',
  cloud: '#0a1d2a',
  side: '#0b2433',
  edge: '#24485e',
  floor: '#122c3d',
  mark: '#1b3c50',
  text: '#8fdcff',
}
const INK = '#06202f'
const BLUE = '#00aeef'
const FONT = '"Archivo Variable", system-ui, sans-serif'

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))
const easeOut = (n: number) => 1 - (1 - clamp01(n)) ** 3
const easeInOut = (n: number) => (n < 0.5 ? 4 * n ** 3 : 1 - (-2 * n + 2) ** 3 / 2)
/** Overshoots, then settles. */
const spring = (n: number) => (n >= 1 ? 1 : 1 + 2.7 * (n - 1) ** 3 + 1.7 * (n - 1) ** 2)

export type Box = { x: number; y: number; w: number; h: number }
export type View = { scale: number; dx: number; dy: number }

/** Room around the map, so traps near the edge are never cut off. */
const PAD = 44

export function fit(slot: Box): View {
  const scale = Math.max(0.01, Math.min(slot.w / (WORLD.w + PAD * 2), slot.h / (WORLD.h + PAD * 2)))
  return {
    scale,
    dx: slot.x + (slot.w - WORLD.w * scale) / 2,
    dy: slot.y + (slot.h - WORLD.h * scale) / 2,
  }
}

export const toWorld = (v: View, x: number, y: number): Pt => ({ x: (x - v.dx) / v.scale, y: (y - v.dy) / v.scale })

function circle(c: CanvasRenderingContext2D, p: Pt, r: number) {
  c.beginPath()
  c.arc(p.x, p.y, Math.max(0, r), 0, Math.PI * 2)
}

// Clouds keep to the edges of the screen, away from the lanes.
const CLOUDS = [
  [0.05, 0.3, 1.1],
  [0.93, 0.24, 1.3],
  [0.02, 0.8, 1.5],
  [0.97, 0.76, 1.1],
  [0.3, 0.97, 1.2],
  [0.72, 1.0, 1.5],
]

function drawSky(c: CanvasRenderingContext2D, w: number, h: number, theme: Theme, age: number) {
  c.fillStyle = theme.sky
  c.fillRect(0, 0, w, h)
  c.fillStyle = theme.cloud
  const unit = Math.min(w, h) * 0.085
  CLOUDS.forEach(([fx, fy, s], i) => {
    const x = fx * w + Math.sin(age * 0.09 + i * 1.7) * unit * 0.6
    const y = fy * h
    const r = unit * s
    c.beginPath()
    c.arc(x - r * 1.05, y + r * 0.18, r * 0.62, 0, Math.PI * 2)
    c.arc(x, y - r * 0.2, r, 0, Math.PI * 2)
    c.arc(x + r * 1.15, y + r * 0.1, r * 0.72, 0, Math.PI * 2)
    c.fill()
  })
}

export function drawMap(c: CanvasRenderingContext2D, map: GameMap, theme: Theme) {
  c.lineCap = 'round'
  c.lineJoin = 'round'
  const lay = (width: number, color: string, drop = 0) => {
    c.strokeStyle = color
    c.lineWidth = width
    c.beginPath()
    for (const [a, b] of map.edges) {
      c.moveTo(map.nodes[a].x, map.nodes[a].y + drop)
      c.lineTo(map.nodes[b].x, map.nodes[b].y + drop)
    }
    c.stroke()
  }
  // The side wall makes the lanes read as bridges.
  lay(66, theme.side, 13)
  lay(66, theme.edge)
  lay(60, theme.floor)
  // Chevrons point the way the squad is heading.
  c.strokeStyle = theme.mark
  c.lineWidth = 6
  const way = map.nodes.g0.x > map.nodes.s0.x ? 1 : -1
  for (const lane of [0, 1, 2] as const) {
    const a = map.nodes[`l${lane}`]
    const b = map.nodes[`g${lane}`]
    for (const f of [0.62, 0.78, 0.94]) {
      const x = a.x + (b.x - a.x) * f
      const y = a.y + (b.y - a.y) * f
      c.beginPath()
      c.moveTo(x - 7 * way, y - 13)
      c.lineTo(x + 6 * way, y)
      c.lineTo(x - 7 * way, y + 13)
      c.stroke()
    }
  }
}

/** Solid while you could see them, bolder where you could not. */
function drawTrails(c: CanvasRenderingContext2D, plan: RoundPlan, color: string, clock: number) {
  c.lineCap = 'round'
  c.lineJoin = 'round'
  for (const r of plan.runners) {
    for (const seen of [true, false]) {
      const from = seen ? 0 : plan.glimpse
      const to = seen ? Math.min(clock, plan.glimpse) : clock
      if (to <= from) continue
      c.beginPath()
      for (let t = from; t < to; t += 0.06) {
        const p = runnerAt(r, t)
        c.lineTo(p.x, p.y)
      }
      const end = runnerAt(r, to)
      c.lineTo(end.x, end.y)
      c.globalAlpha = seen ? 0.16 : 0.42
      c.lineWidth = seen ? 3 : 4
      c.strokeStyle = color
      c.stroke()
    }
  }
  c.globalAlpha = 1
}

function heading(r: Runner, t: number): Pt {
  const a = runnerAt(r, t - 0.05)
  const b = runnerAt(r, t + 0.05)
  const d = Math.hypot(b.x - a.x, b.y - a.y)
  return d < 0.05 ? { x: 0, y: 0 } : { x: (b.x - a.x) / d, y: (b.y - a.y) / d }
}

const SIZE = { runner: 37, captain: 44 }

function drawRunner(c: CanvasRenderingContext2D, squad: Squad, r: Runner, i: number, clock: number, age: number, grow = 1) {
  const p = runnerAt(r, clock)
  const look = heading(r, clock)
  const moving = look.x !== 0 || look.y !== 0
  const stride = Math.sin(clock * 17 + i * 1.9)
  const hop = moving ? Math.abs(stride) * 4 : 0
  c.fillStyle = 'rgb(6 32 47 / 0.13)'
  c.beginPath()
  c.ellipse(p.x, p.y + 15, 14 - hop * 0.8, 4.5, 0, 0, Math.PI * 2)
  c.fill()
  drawBuddy(c, squad.shape, squad.color, { x: p.x, y: p.y - hop }, (r.captain ? SIZE.captain : SIZE.runner) * grow, {
    look,
    open: lids(age, i),
    captain: r.captain,
    squash: moving ? 0.5 - Math.abs(stride) : 0,
    lean: look.x,
  })
}

/** Where caught runners land: nudged apart, so you can count them. */
function landings(at: Pt[]): Pt[] {
  const out = at.map((p) => ({ ...p }))
  const gap = 32
  for (let pass = 0; pass < 12; pass++) {
    for (let i = 0; i < out.length; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i]
        const b = out[j]
        const d = Math.hypot(b.x - a.x, b.y - a.y)
        if (d >= gap) continue
        const ux = d < 0.5 ? 1 : (b.x - a.x) / d
        const uy = d < 0.5 ? 0 : (b.y - a.y) / d
        const push = (gap - d) / 2
        a.x -= ux * push
        a.y -= uy * push
        b.x += ux * push
        b.y += uy * push
      }
    }
  }
  return out
}

/** A ring of five segments. Each lit one is another step of payout. */
function drawTrap(c: CanvasRenderingContext2D, t: Trap, theme: Theme, scale: number, label: boolean) {
  const r = t.r * scale
  circle(c, t, r)
  c.fillStyle = theme === LIT ? 'rgb(0 174 239 / 0.13)' : 'rgb(0 174 239 / 0.17)'
  c.fill()
  c.lineCap = 'butt'
  c.lineWidth = 5
  const step = (Math.PI * 2) / TRAP.maxMult
  const gapAngle = 4.5 / Math.max(20, r)
  for (let i = 0; i < TRAP.maxMult; i++) {
    c.beginPath()
    c.arc(t.x, t.y, r, -Math.PI / 2 + i * step + gapAngle, -Math.PI / 2 + (i + 1) * step - gapAngle)
    c.strokeStyle = i < t.mult ? BLUE : theme === LIT ? '#9fd8f0' : '#1d566f'
    c.stroke()
  }
  if (!label) return
  c.fillStyle = theme.text
  c.font = `850 22px ${FONT}`
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillText(`×${t.mult}`, t.x, t.y - r - 17 < -34 ? t.y + r + 18 : t.y - r - 17)
}

function pop(c: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color = INK) {
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.font = `900 ${size}px ${FONT}`
  c.lineWidth = size * 0.26
  c.lineJoin = 'round'
  c.strokeStyle = '#fff'
  c.strokeText(text, x, y)
  c.fillStyle = color
  c.fillText(text, x, y)
}

/** Eyelid state lives here, so match logic stays free of drawing. */
export class Renderer {
  /** 0 is shut (dark), 1 is wide open (light). */
  open = 0
  /** People watching can see the squad in the dark. The player cannot. */
  private crowd: boolean

  constructor(crowd = false) {
    this.crowd = crowd
  }

  draw(c: CanvasRenderingContext2D, m: Scene, w: number, h: number, slot: Box, dpr: number, dt: number, calm: boolean) {
    const speed = calm ? 2.5 : m.lit ? 3.6 : 5.5
    this.open = clamp01(this.open + (m.lit ? dt : -dt) * speed)
    const v = fit(slot)
    const world = () => c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.dx, dpr * v.dy)
    const screen = () => c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const age = calm ? 0 : m.age

    if (this.open < 1) {
      screen()
      drawSky(c, w, h, DARK, age)
      world()
      if (m.phase !== 'intro') this.dark(c, m)
    }
    if (this.open > 0) {
      c.save()
      screen()
      if (calm) c.globalAlpha = this.open
      else if (this.open < 1) {
        // The lit world is seen through an opening eye.
        const f = easeInOut(this.open)
        c.beginPath()
        c.ellipse(w / 2, slot.y + slot.h / 2, w * (0.75 + f * 0.5), h * 1.25 * f, 0, 0, Math.PI * 2)
        c.clip()
      }
      drawSky(c, w, h, LIT, age)
      world()
      this.light(c, m)
      c.restore()
    }
    world()
    if (m.phase === 'snap') this.payouts(c, m)
  }

  private dark(c: CanvasRenderingContext2D, m: Scene) {
    drawMap(c, m.plan.map, DARK)
    if (m.phase !== 'dark') return
    const target = m.plan.coach?.target
    if (target && !m.traps.length) {
      const beat = (Math.sin(m.age * 5) + 1) / 2
      circle(c, target, target.r)
      c.setLineDash([12, 9])
      c.lineDashOffset = -m.age * 26
      c.lineWidth = 4
      c.strokeStyle = `rgb(255 214 102 / ${0.65 + beat * 0.35})`
      c.stroke()
      c.setLineDash([])
    }
    if (this.crowd) {
      drawTrails(c, m.plan, m.squad.color, m.clock)
      this.runners(c, m)
    } else this.clues(c, m)
    this.traps(c, m, DARK)
    if (m.aim) {
      const t = trapAfterHold(m.aim.at, m.aim.held)
      circle(c, t, TRAP.max)
      c.lineWidth = 1.5
      c.strokeStyle = 'rgb(143 220 255 / 0.28)'
      c.stroke()
      drawTrap(c, t, DARK, 1, true)
    }
    this.cursor(c, m, '#8fdcff')
    if (!(m.plan.coach?.wait && !m.traps.length)) this.timer(c, m)
  }

  /** Shown during the glimpse too, so keyboard players can get in place like everybody else. */
  private cursor(c: CanvasRenderingContext2D, m: Scene, color: string) {
    if (!m.cursor || m.aim) return
    const { x, y } = m.cursor
    c.lineWidth = 3
    c.strokeStyle = color
    c.beginPath()
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      c.moveTo(x + dx * 7, y + dy * 7)
      c.lineTo(x + dx * 24, y + dy * 24)
    }
    c.stroke()
    circle(c, m.cursor, TRAP.max)
    c.lineWidth = 1.5
    c.stroke()
  }

  private light(c: CanvasRenderingContext2D, m: Scene) {
    drawMap(c, m.plan.map, LIT)
    const shown = m.phase === 'replay' || m.phase === 'snap'
    if (shown) drawTrails(c, m.plan, m.squad.color, m.clock)
    if (m.phase === 'glimpse') this.cursor(c, m, '#006a94')
    if (m.phase === 'snap') {
      for (const g of m.ghostTraps) {
        circle(c, g, g.r)
        c.setLineDash([8, 7])
        c.lineWidth = 2.5
        c.strokeStyle = 'rgb(6 32 47 / 0.42)'
        c.stroke()
        c.setLineDash([])
      }
    }
    if (shown) this.traps(c, m, LIT)
    this.runners(c, m)
  }

  /** Nearest last, so they overlap the right way. */
  private runners(c: CanvasRenderingContext2D, m: Scene) {
    const order = m.plan.runners.map((r, i) => ({ r, i })).sort((a, b) => runnerAt(a.r, m.clock).y - runnerAt(b.r, m.clock).y)
    for (const { r, i } of order) this.runner(c, m, r, i)
  }

  private runner(c: CanvasRenderingContext2D, m: Scene, r: Runner, i: number) {
    if (m.phase !== 'snap') {
      drawRunner(c, m.squad, r, i, m.clock, m.age)
      return
    }
    const nth = m.result!.catches.findIndex((k) => k.runner === i)
    if (nth < 0) {
      // Whoever got away takes a moment to gloat, then runs on.
      const extra = Math.max(0, m.t - 1.1)
      if (extra > 0) {
        drawRunner(c, m.squad, r, i, m.plan.lock + extra * 1.3, m.age)
        return
      }
      const p = runnerAt(r, m.plan.lock)
      drawBuddy(c, m.squad.shape, m.squad.color, p, r.captain ? SIZE.captain : SIZE.runner, { mood: 'smug', captain: r.captain })
      if (m.result!.near.includes(i) && m.t > 0.2) pop(c, 'Close!', p.x, p.y - 42 - easeOut((m.t - 0.2) / 0.4) * 8, 20, '#b3261e')
      return
    }
    const f = m.t - 0.12 - nth * 0.13
    const p = runnerAt(r, m.plan.lock)
    if (f < 0) {
      drawRunner(c, m.squad, r, i, m.plan.lock, m.age)
      return
    }
    const leap = Math.sin(clamp01(f / 0.34) * Math.PI) * 24
    const caught = m.result!.catches.map((k) => runnerAt(m.plan.runners[k.runner], m.plan.lock))
    const land = landings(caught)[nth]
    const go = easeOut(f / 0.34)
    const x = p.x + (land.x - p.x) * go
    const y = p.y + (land.y - p.y) * go
    drawBuddy(c, m.squad.shape, m.squad.color, { x, y: y - leap }, r.captain ? SIZE.captain : SIZE.runner, {
      mood: 'caught',
      captain: r.captain,
      squash: f < 0.34 ? -0.7 : Math.sin(clamp01((f - 0.34) / 0.2) * Math.PI),
    })
    if (f > 0.6) return
    // Sparks fly outward along fixed angles, so replays look the same.
    const reach = easeOut(f / 0.6)
    c.fillStyle = m.squad.color
    c.globalAlpha = 1 - f / 0.6
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + i
      circle(c, { x: p.x + Math.cos(a) * (18 + reach * 38), y: p.y + Math.sin(a) * (18 + reach * 38) }, 4.5 * (1 - reach * 0.6))
      c.fill()
    }
    c.globalAlpha = 1
  }

  private traps(c: CanvasRenderingContext2D, m: Scene, theme: Theme) {
    m.traps.forEach((t, i) => {
      const born = clamp01((m.age - m.landed[i]) / 0.24)
      let scale = 0.8 + 0.2 * spring(born)
      const paid = m.phase === 'snap' && m.result!.catches.some((k) => k.trap === i)
      if (paid) scale -= Math.sin(clamp01(m.t / 0.3) * Math.PI) * 0.09
      drawTrap(c, t, theme, scale, !paid)
    })
  }

  private clues(c: CanvasRenderingContext2D, m: Scene) {
    for (const ping of m.plan.pings) {
      const age = m.clock - ping.t
      if (age < 0 || age > 1.5) continue
      const f = age / 1.1
      if (f < 1) {
        circle(c, ping, 16 + easeOut(f) * 40)
        c.lineWidth = 3.5 * (1 - f) + 0.5
        c.strokeStyle = `rgb(255 214 102 / ${(1 - f) * 0.8})`
        c.stroke()
      }
      // Open, a quick blink, then gone.
      const open = age < 0.12 ? age / 0.12 : age > 1.2 ? 1 - (age - 1.2) / 0.3 : Math.abs(age - 0.62) < 0.07 ? 0.05 : 1
      drawEyes(c, m.squad.shape, ping, 64, { x: 0, y: 0 }, open)
    }
  }

  private payouts(c: CanvasRenderingContext2D, m: Scene) {
    const taken: Pt[] = []
    m.traps.forEach((trap, i) => {
      let total = 0
      let since = 0
      m.result!.catches.forEach((k, order) => {
        const f = m.t - 0.12 - order * 0.13
        if (k.trap !== i || f < 0) return
        total += k.points
        since = f
      })
      if (!total) return
      const below = trap.y + trap.r + 30 <= WORLD.h + 22
      let y = below ? trap.y + trap.r + 30 : trap.y - trap.r - 34
      // Overlapping traps stack their numbers instead of printing over each other.
      while (taken.some((p) => Math.abs(p.x - trap.x) < 130 && Math.abs(p.y - y) < 40)) y += below ? 42 : -42
      taken.push({ x: trap.x, y })
      pop(c, `+${total.toLocaleString('en-US')}`, trap.x, y, 36 + (1 - easeOut(since / 0.25)) * 15)
    })
  }

  private timer(c: CanvasRenderingContext2D, m: Scene) {
    const left = clamp01(1 - m.t / m.plan.dark)
    c.lineCap = 'round'
    c.lineWidth = 9
    const bar = (half: number, color: string) => {
      c.strokeStyle = color
      c.beginPath()
      c.moveTo(500 - half, 634)
      c.lineTo(500 + half, 634)
      c.stroke()
    }
    bar(210, DARK.edge)
    bar(210 * left, left < 0.28 ? '#ffd666' : BLUE)
  }
}

/** One finished round on a loop, for the results screen. */
export function drawReplay(c: CanvasRenderingContext2D, squad: Squad, plan: RoundPlan, w: number, h: number, dpr: number, time: number) {
  const v = fit({ x: 0, y: 0, w, h })
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.dx, dpr * v.dy)
  drawMap(c, plan.map, LIT)
  const clock = Math.min(plan.lock, (time * 1.7) % (plan.lock + 2.2))
  drawTrails(c, plan, squad.color, clock)
  plan.runners.forEach((r, i) => drawRunner(c, squad, r, i, clock, time, 1.3))
}
