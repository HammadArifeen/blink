import { drawBuddy, drawEyes, lids } from './buddy.ts'
import type { GameMap, Pt } from './maps.ts'
import { WORLD, sizeOf } from './maps.ts'
import type { Scene } from './scene.ts'
import type { RoundPlan, Runner, Trap } from './sim.ts'
import { FLARE, TAP, TRAP, runnerAt, trapAfterHold } from './sim.ts'
import type { Lean, Theme } from './sky.ts'
import { DARK, LIT, drawParty, drawSky, picture } from './sky.ts'
import type { Squad } from './squads.ts'
import type { Herd } from './steer.ts'
import type { Shut } from './tools.ts'
import { along, swiped } from './tools.ts'
import { turnMap, turnPlan, turnRunner, turnScene } from './upright.ts'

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

export function fit(slot: Box, size = WORLD): View {
  const scale = Math.max(0.01, Math.min(slot.w / (size.w + PAD * 2), slot.h / (size.h + PAD * 2)))
  return {
    scale,
    dx: slot.x + (slot.w - size.w * scale) / 2,
    dy: slot.y + (slot.h - size.h * scale) / 2,
  }
}

export const toWorld = (v: View, x: number, y: number): Pt => ({ x: (x - v.dx) / v.scale, y: (y - v.dy) / v.scale })

function circle(c: CanvasRenderingContext2D, p: Pt, r: number) {
  c.beginPath()
  c.arc(p.x, p.y, Math.max(0, r), 0, Math.PI * 2)
}

/** Room for a lane's full width and its side wall. */
const EDGE = 52

/** `age` keeps the map alive. `built` from 0 to 1 rolls the lanes out from where the squad starts. */
export function drawMap(c: CanvasRenderingContext2D, map: GameMap, theme: Theme, age = 0, built = 1) {
  const size = sizeOf(map)
  const { s0, g0 } = map.nodes
  // One step the way the squad runs.
  const ux = map.upright ? 0 : Math.sign(g0.x - s0.x)
  const uy = map.upright ? Math.sign(g0.y - s0.y) : 0
  c.save()
  if (built < 1) {
    // The window slides in from behind the squad.
    const hide = 1 - built
    c.beginPath()
    c.rect(-100 - ux * hide * (size.w + 200), -100 - uy * hide * (size.h + 200), size.w + 200, size.h + 200)
    c.clip()
  }
  // Lanes keep their shape all round, so each layer is drawn once, in whole screen pixels to stay sharp.
  const at = c.getTransform()
  const k = at.a
  const put = (name: string, drop: number, paint: (p: CanvasRenderingContext2D) => void) => {
    const x = at.e - EDGE * k
    const y = at.f + (drop - EDGE) * k
    const sub = name === 'shade' ? 0 : y - Math.floor(y)
    const key = `${name} ${map.id} ${ux} ${uy} ${theme.floor} ${k.toFixed(4)} ${(x - Math.floor(x)).toFixed(2)} ${sub.toFixed(2)}`
    const el = picture(key, (size.w + EDGE * 2) * k + 2, (size.h + EDGE * 2) * k + 2, (p) => {
      p.setTransform(k, 0, 0, k, x - Math.floor(x) + EDGE * k, sub + EDGE * k)
      p.lineCap = 'round'
      p.lineJoin = 'round'
      paint(p)
    })
    c.save()
    c.resetTransform()
    c.drawImage(el, Math.floor(x), name === 'shade' ? y : Math.floor(y))
    c.restore()
  }
  const lay = (p: CanvasRenderingContext2D, width: number, color: string, drop = 0) => {
    p.strokeStyle = color
    p.lineWidth = width
    p.beginPath()
    for (const [a, b] of map.edges) {
      p.moveTo(map.nodes[a].x, map.nodes[a].y + drop)
      p.lineTo(map.nodes[b].x, map.nodes[b].y + drop)
    }
    p.stroke()
  }
  // The shadow far below breathes, so the bridges seem to float. The lanes never move: they are aimed at.
  put('shade', 40 + Math.sin(age * 0.8) * 5, (p) => lay(p, 58, theme.shade))
  // The side wall makes the lanes read as bridges.
  put('lanes', 0, (p) => {
    lay(p, 66, theme.side, 13)
    lay(p, 66, theme.edge)
    lay(p, 60, theme.floor)
  })
  c.lineCap = 'round'
  c.lineJoin = 'round'
  // Chevrons point the way the squad is heading, and a glow runs through them.
  c.lineWidth = 6
  for (const lane of [0, 1, 2] as const) {
    const a = map.nodes[`l${lane}`]
    const b = map.nodes[`g${lane}`]
    ;[0.62, 0.78, 0.94].forEach((f, i) => {
      const flow = Math.max(0, Math.sin(age * 3.2 - i * 0.9)) ** 2
      const x = a.x + (b.x - a.x) * f
      const y = a.y + (b.y - a.y) * f
      c.beginPath()
      c.moveTo(x - 7 * ux + 13 * uy, y - 7 * uy - 13 * ux)
      c.lineTo(x + 6 * ux, y + 6 * uy)
      c.lineTo(x - 7 * ux - 13 * uy, y - 7 * uy + 13 * ux)
      c.strokeStyle = theme.mark
      c.stroke()
      if (theme.glow === theme.mark) return
      c.globalAlpha = flow
      c.strokeStyle = theme.glow
      c.stroke()
      c.globalAlpha = 1
    })
  }
  c.restore()
}

/** Small clouds kicked up behind a running squad. */
function drawDust(c: CanvasRenderingContext2D, plan: { runners: Runner[] }, clock: number, theme: Theme) {
  const every = 0.13
  const life = 0.5
  c.fillStyle = theme.dust
  for (const r of plan.runners) {
    for (let t = Math.floor(clock / every) * every; t > 0 && clock - t < life; t -= every) {
      const look = heading(r, t)
      if (!look.x && !look.y) continue
      const f = (clock - t) / life
      const p = runnerAt(r, t)
      c.globalAlpha = (1 - f) * 0.75
      circle(c, { x: p.x - look.x * 12, y: p.y + 14 - f * 7 }, 3 + f * 5.5)
      c.fill()
    }
  }
  c.globalAlpha = 1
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

/** Where each trap's multiplier goes: above it, or the next free place when another number is there. */
function labelSpots(traps: Trap[], height: number): Pt[] {
  const taken: Pt[] = []
  for (const t of traps) {
    const above = t.y - t.r - 17
    const below = t.y + t.r + 18
    const places = [above, below, above - 26, below + 26].filter((y) => y >= -34 && y <= height + 34)
    const free = places.find((y) => taken.every((p) => Math.abs(p.x - t.x) > 46 || Math.abs(p.y - y) > 24))
    taken.push({ x: t.x, y: free ?? places[0] })
  }
  return taken
}

/** A ring of five segments. Each lit one is another step of payout. */
function drawTrap(c: CanvasRenderingContext2D, t: Trap, theme: Theme, scale: number, label: Pt | null) {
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
  c.fillText(`×${t.mult}`, label.x, label.y)
}

/** A striped barrier across a bridge. `grow` runs it out from the middle, and `push` is a knock from one side. */
function drawGate(c: CanvasRenderingContext2D, map: GameMap, shut: Shut, theme: Theme, grow = 1, push = 0, bad = false) {
  const u = along(map, shut)
  const reach = 40 * grow
  c.save()
  c.translate(shut.x + u.x * push, shut.y + u.y * push)
  c.rotate(Math.atan2(u.x, -u.y))
  c.lineCap = 'round'
  const line = (width: number, color: string) => {
    c.lineWidth = width
    c.strokeStyle = color
    c.beginPath()
    c.moveTo(-reach, 0)
    c.lineTo(reach, 0)
    c.stroke()
  }
  line(23, theme === LIT ? '#fff' : INK)
  line(15, bad ? '#ff8078' : BLUE)
  c.lineCap = 'butt'
  c.setLineDash([9, 11])
  c.lineDashOffset = -5.5
  line(15, '#e4f5fc')
  c.setLineDash([])
  for (const side of [-reach, reach]) {
    circle(c, { x: side, y: 0 }, 11)
    c.fillStyle = theme === LIT ? INK : '#e4f5fc'
    c.fill()
  }
  c.restore()
}

/** The gate as it stands at this moment of the round: dropping in, then shaken by every knock. */
function drawShut(c: CanvasRenderingContext2D, plan: RoundPlan, clock: number, theme: Theme) {
  const { gate } = plan
  if (!gate || clock < gate.t) return
  const since = Math.min(...gate.knocks.map((k) => clock - k).filter((s) => s >= 0), 9)
  const push = since < 0.4 ? Math.sin(since * 38) * 7 * (1 - since / 0.4) : 0
  drawGate(c, plan.map, gate, theme, spring(clamp01((clock - gate.t) / 0.26)), push)
  for (const [from, color] of [[gate.t, '0 174 239'], ...gate.knocks.map((k) => [k, '255 214 102'])] as [number, string][]) {
    const f = (clock - from) / 0.55
    if (f <= 0 || f >= 1) continue
    circle(c, gate, 30 + easeOut(f) * 48)
    c.lineWidth = 5 * (1 - f)
    c.strokeStyle = `rgb(${color} / ${(1 - f) * 0.85})`
    c.stroke()
  }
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

  /** Where the sky leans, easing toward the pointer. */
  private lean: Lean = { x: 0, y: 0 }
  goal: Lean = { x: 0, y: 0 }

  /** Touch players cannot see what is under their finger. */
  finger = false

  draw(c: CanvasRenderingContext2D, scene: Scene, w: number, h: number, slot: Box, dpr: number, dt: number, calm: boolean, upright = false) {
    const m = upright ? turnScene(scene) : scene
    const speed = calm ? 2.5 : m.lit ? 3.6 : 5.5
    this.open = clamp01(this.open + (m.lit ? dt : -dt) * speed)
    const v = fit(slot, sizeOf(m.plan.map))
    const world = () => c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.dx, dpr * v.dy)
    const screen = () => c.setTransform(dpr, 0, 0, dpr, 0, 0)
    const age = calm ? 0 : m.age
    if (!calm) {
      const ease = 1 - Math.exp(-dt * 4)
      this.lean.x += (this.goal.x - this.lean.x) * ease
      this.lean.y += (this.goal.y - this.lean.y) * ease
    }

    if (this.open < 1) {
      screen()
      drawSky(c, w, h, DARK, age, this.lean)
      world()
      if (m.phase !== 'intro') this.dark(c, m, calm)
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
      drawSky(c, w, h, LIT, age, this.lean)
      // Behind the lanes, so it never covers who was caught.
      if (!calm && m.phase === 'snap' && m.result!.won) drawParty(c, w, h, m.t - 0.2, m.result!.sweep ? 110 : 45, m.squad.color)
      world()
      this.light(c, m, calm)
      c.restore()
      if (!calm && this.open < 1) this.lid(c, w, h, slot)
    }
    world()
    if (m.phase === 'snap') this.payouts(c, m)
    if (this.finger && m.aim && !m.aim.empty && !this.unsure(m)) {
      const { at, held } = m.aim
      screen()
      this.loupe(c, { x: v.dx + at.x * v.scale, y: v.dy + at.y * v.scale }, trapAfterHold(at, held).mult, w)
    }
  }

  /** Too early to say whether this is a tap, a swipe or a trap. */
  private unsure(m: Scene): boolean {
    const { tools, gate, flare } = m.plan
    return m.aim!.held < TAP && ((tools.flare && !flare) || (tools.gate && !gate))
  }

  /** Shows the spot under the finger, enlarged, just above it. */
  private loupe(c: CanvasRenderingContext2D, at: Pt, mult: number, w: number) {
    const r = 56
    const zoom = 1.25
    const x = Math.min(w - r - 8, Math.max(r + 8, at.x))
    const y = Math.max(r + 8, at.y - 112)
    const k = c.canvas.width / w
    const half = r / zoom
    c.save()
    circle(c, { x, y }, r)
    c.fillStyle = DARK.edge
    c.fill()
    c.clip()
    c.drawImage(c.canvas, (at.x - half) * k, (at.y - half) * k, half * 2 * k, half * 2 * k, x - r, y - r, r * 2, r * 2)
    c.restore()
    circle(c, { x, y }, r)
    c.lineWidth = 3
    c.strokeStyle = '#e4f5fc'
    c.stroke()
    // The trap's own number is too small to read here.
    const tag = { x: x + r * 0.74 * (x > w - r - 24 ? -1 : 1), y: y - r * 0.74 }
    circle(c, tag, 17)
    c.fillStyle = '#ffd666'
    c.fill()
    c.fillStyle = INK
    c.font = `850 16px ${FONT}`
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(`×${mult}`, tag.x, tag.y + 1)
  }

  /** The edge of the eyelid, thick while it moves. */
  private lid(c: CanvasRenderingContext2D, w: number, h: number, slot: Box) {
    c.save()
    c.resetTransform()
    const k = c.canvas.width / w
    c.scale(k, k)
    const f = easeInOut(this.open)
    c.beginPath()
    c.ellipse(w / 2, slot.y + slot.h / 2, w * (0.75 + f * 0.5), h * 1.25 * f, 0, 0, Math.PI * 2)
    c.lineWidth = 3 + 15 * Math.sin(this.open * Math.PI)
    c.strokeStyle = BLUE
    c.stroke()
    c.restore()
  }

  private dark(c: CanvasRenderingContext2D, m: Scene, calm: boolean) {
    drawMap(c, m.plan.map, DARK, 0, m.phase === 'card' && !calm ? easeInOut(clamp01(m.t / 0.6)) : 1)
    if (m.phase !== 'dark') return
    this.flare(c, m)
    const { coach } = m.plan
    const todo = coach?.wait && !(coach.wait === 'trap' ? m.traps.length : m.plan[coach.wait]) ? coach.wait : null
    if (coach) this.guide(c, m, todo)
    if (this.crowd) {
      drawTrails(c, m.plan, m.squad.color, m.clock)
      this.runners(c, m)
      this.fakes(c, m, m.clock)
    } else this.clues(c, m)
    drawShut(c, m.plan, m.clock, DARK)
    this.traps(c, m, DARK)
    if (m.slash) this.slash(c, m.plan.map, m.slash)
    if (m.aim && !m.aim.empty) {
      const t = trapAfterHold(m.aim.at, m.aim.held)
      circle(c, t, TRAP.max)
      c.lineWidth = 1.5
      c.strokeStyle = 'rgb(143 220 255 / 0.28)'
      c.stroke()
      // The magnifier says it instead.
      const label = this.finger ? null : labelSpots([...m.traps, t], sizeOf(m.plan.map).h)[m.traps.length]
      if (!this.unsure(m)) drawTrap(c, t, DARK, 1, label)
    }
    this.cursor(c, m, '#8fdcff')
    if (!todo) this.timer(c, m)
  }

  /** A round window into the light, for a moment. */
  private flare(c: CanvasRenderingContext2D, m: Scene) {
    const { flare, map } = m.plan
    const age = flare ? m.clock - flare.t : -1
    if (!flare || age < 0 || age > FLARE.seconds) return
    const r = FLARE.r * easeOut(age / 0.14)
    c.save()
    c.globalAlpha = clamp01((FLARE.seconds - age) / 0.3)
    circle(c, flare, r)
    c.fillStyle = '#d6f1fc'
    c.fill()
    c.save()
    c.clip()
    drawMap(c, map, LIT, m.age)
    if (!this.crowd) this.runners(c, m)
    c.restore()
    circle(c, flare, r)
    c.lineWidth = 5
    c.strokeStyle = '#ffd666'
    c.stroke()
    c.restore()
  }

  /** What the practice wants next: a swipe, a tap or a trap. */
  private guide(c: CanvasRenderingContext2D, m: Scene, todo: string | null) {
    const { gate, light, target } = m.plan.coach!
    const beat = (Math.sin(m.age * 5) + 1) / 2
    const gold = `rgb(255 214 102 / ${0.65 + beat * 0.35})`
    const ring = (at: Pt, r: number) => {
      circle(c, at, r)
      c.setLineDash([12, 9])
      c.lineDashOffset = -m.age * 26
      c.lineWidth = 4
      c.strokeStyle = gold
      c.stroke()
      c.setLineDash([])
    }
    if (todo === 'gate' && gate) {
      const u = along(m.plan.map, gate)
      const at = (d: number): Pt => ({ x: gate.x - u.y * d, y: gate.y + u.x * d })
      c.lineCap = 'round'
      c.lineWidth = 5
      c.strokeStyle = gold
      c.setLineDash([2, 13])
      c.beginPath()
      c.moveTo(at(-78).x, at(-78).y)
      c.lineTo(at(78).x, at(78).y)
      c.stroke()
      c.setLineDash([])
      // A dot shows the swipe, over and over.
      const f = clamp01(((m.age * 0.8) % 1) / 0.6)
      circle(c, at(-78 + easeInOut(f) * 156), 13)
      c.fillStyle = '#ffd666'
      c.globalAlpha = f < 1 ? 1 : 0
      c.fill()
      c.globalAlpha = 1
    } else if (todo === 'flare' && light) {
      ring(light, 62)
      circle(c, light, 9 + beat * 6)
      c.fillStyle = gold
      c.fill()
    } else if (target && !m.traps.length && (todo === 'trap' || !todo)) ring(target, target.r)
  }

  /** The swipe so far, and the bridge it would shut. */
  private slash(c: CanvasRenderingContext2D, map: GameMap, { from, to }: { from: Pt; to: Pt }) {
    const hit = swiped(map, from, to)
    c.lineCap = 'round'
    c.lineWidth = 7
    c.strokeStyle = 'rgb(228 245 252 / 0.55)'
    c.beginPath()
    c.moveTo(from.x, from.y)
    c.lineTo(to.x, to.y)
    c.stroke()
    if (!hit) return
    c.globalAlpha = 0.75
    drawGate(c, map, hit.shut, DARK, 1, 0, !hit.ok)
    c.globalAlpha = 1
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

  private light(c: CanvasRenderingContext2D, m: Scene, calm: boolean) {
    drawMap(c, m.plan.map, LIT, calm ? 0 : m.age)
    const shown = m.phase === 'replay' || m.phase === 'snap'
    if (shown) {
      drawTrails(c, m.plan, m.squad.color, m.clock)
      drawShut(c, m.plan, m.clock, LIT)
      const { flare } = m.plan
      if (flare && m.phase === 'replay' && m.clock >= flare.t && m.clock < flare.t + 1.2) {
        circle(c, flare, FLARE.r)
        c.lineWidth = 5
        c.strokeStyle = '#ffd666'
        c.stroke()
      }
    }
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
    if (!calm && m.phase !== 'snap') drawDust(c, m.plan, m.clock, LIT)
    this.runners(c, m)
    if (shown) this.fakes(c, m, m.phase === 'snap' ? -1 : m.clock)
  }

  /** Footsteps the runner made up, for whoever may know. */
  private fakes(c: CanvasRenderingContext2D, m: Scene, now: number) {
    for (const p of m.plan.pings) {
      if (!p.fake || now < p.t || now > p.t + 1.5) continue
      drawEyes(c, m.squad.shape, p, 64, { x: 0, y: 0 }, 1)
      pop(c, 'Fake', p.x, p.y - 34, 24, '#8a4a00')
    }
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
    const spots = labelSpots(m.traps, sizeOf(m.plan.map).h)
    m.traps.forEach((t, i) => {
      const born = clamp01((m.age - m.landed[i]) / 0.24)
      let scale = 0.8 + 0.2 * spring(born)
      const paid = m.phase === 'snap' && m.result!.catches.some((k) => k.trap === i)
      if (paid) scale -= Math.sin(clamp01(m.t / 0.3) * Math.PI) * 0.09
      // Once anybody is caught, the points say it all. A lone multiplier would sit among them.
      drawTrap(c, t, theme, scale, m.phase === 'snap' && m.result!.caught > 0 ? null : spots[i])
      // A ring runs outward when a trap lands, and again when it catches somebody.
      const wave = (paid ? m.t - 0.12 : m.phase === 'dark' ? m.age - m.landed[i] : 1) / 0.45
      if (wave > 0 && wave < 1) {
        circle(c, t, t.r + easeOut(wave) * 34)
        c.lineWidth = 5 * (1 - wave)
        c.strokeStyle = `rgb(0 174 239 / ${(1 - wave) * 0.7})`
        c.stroke()
      }
    })
  }

  private clues(c: CanvasRenderingContext2D, m: Scene) {
    for (const ping of m.plan.pings) {
      const age = m.clock - ping.t
      if (age < 0 || age > 1.5) continue
      // In the light of a flare you see them, not their eyes.
      const { flare } = m.plan
      if (flare && m.clock - flare.t < FLARE.seconds && Math.hypot(ping.x - flare.x, ping.y - flare.y) < FLARE.r) continue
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
    const { h } = sizeOf(m.plan.map)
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
      const below = trap.y + trap.r + 30 <= h + 22
      let y = below ? trap.y + trap.r + 30 : trap.y - trap.r - 34
      // Overlapping traps stack their numbers instead of printing over each other.
      while (taken.some((p) => Math.abs(p.x - trap.x) < 130 && Math.abs(p.y - y) < 40)) y += below ? 42 : -42
      taken.push({ x: trap.x, y })
      pop(c, `+${total.toLocaleString('en-US')}`, trap.x, y, 36 + (1 - easeOut(since / 0.25)) * 15)
    })
  }

  private timer(c: CanvasRenderingContext2D, m: Scene) {
    const left = clamp01(1 - m.t / m.plan.dark)
    const { w, h } = sizeOf(m.plan.map)
    const x = w / 2
    const y = h + 34
    c.lineCap = 'round'
    c.lineWidth = 9
    const bar = (half: number, color: string) => {
      c.strokeStyle = color
      c.beginPath()
      c.moveTo(x - half, y)
      c.lineTo(x + half, y)
      c.stroke()
    }
    const { commit, glimpse, dark } = m.plan
    // In a duel the marks show when the runner's keys lock.
    const late = commit === undefined ? 0.28 : 1 - (commit - glimpse) / dark
    bar(210, DARK.edge)
    bar(210 * left, left < late ? '#ffd666' : BLUE)
    if (commit === undefined) return
    c.lineWidth = 4
    c.strokeStyle = '#ffd666'
    c.beginPath()
    for (const at of [x - 210 * late, x + 210 * late]) {
      c.moveTo(at, y - 10)
      c.lineTo(at, y + 10)
    }
    c.stroke()
  }
}

/** A steered squad with the lights on, for trying the keys. */
export function drawTryout(c: CanvasRenderingContext2D, squad: Squad, herd: Herd, w: number, h: number, dpr: number, age: number, upright = false) {
  const map = upright ? turnMap(herd.map) : herd.map
  const runners = upright ? herd.runners.map(turnRunner) : herd.runners
  const v = fit({ x: 0, y: 0, w, h }, sizeOf(map))
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.dx, dpr * v.dy)
  drawMap(c, map, LIT, age)
  drawDust(c, { runners }, herd.time, LIT)
  runners.forEach((r, i) => drawRunner(c, squad, r, i, herd.time, age, 1.35))
}

/** One finished round on a loop, for the results screen. */
export function drawReplay(c: CanvasRenderingContext2D, squad: Squad, round: RoundPlan, w: number, h: number, dpr: number, time: number, upright = false) {
  const plan = upright ? turnPlan(round) : round
  const v = fit({ x: 0, y: 0, w, h }, sizeOf(plan.map))
  c.setTransform(dpr, 0, 0, dpr, 0, 0)
  c.clearRect(0, 0, w, h)
  c.setTransform(dpr * v.scale, 0, 0, dpr * v.scale, dpr * v.dx, dpr * v.dy)
  drawMap(c, plan.map, LIT, time)
  const clock = Math.min(plan.lock, (time * 1.7) % (plan.lock + 2.2))
  drawTrails(c, plan, squad.color, clock)
  drawDust(c, plan, clock, LIT)
  plan.runners.forEach((r, i) => drawRunner(c, squad, r, i, clock, time, 1.3))
}
