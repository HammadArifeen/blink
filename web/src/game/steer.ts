import type { GameMap, Lane, NodeId, Pt, Stage } from './maps.ts'
import { MAPS, detour, flipMap } from './maps.ts'
import { makeRng, mix, pick, range } from './rng.ts'
import type { Ping, RoundPlan, Runner } from './sim.ts'
import { HALF, RUNNERS } from './sim.ts'
import type { Shut } from './tools.ts'

/**
 * A duel: one player steers the squad in the dark, the other hunts it.
 *
 * Everything still follows from the seed, plus the list of orders the runner
 * gave. So replays, notes and the crowd's screen all rebuild the same round.
 */

export type Move = 'jog' | 'sprint' | 'freeze' | 'back'
/** `t` is on the round's clock. An order changes the lane they want, how they move, or both. */
export type Order = { t: number; lane?: -1 | 1; move?: Move; /** The hunter's one gate travels with the orders. */ gate?: Shut }

const PACE: Record<Move, number> = { jog: 1, sprint: 1.5, freeze: 0, back: -0.9 }
const SPEED = 97
export const TICK = 1 / 60
const GAP = 27
/** The runner at the front starts here, so all five are on the map. */
const FRONT = 12 + GAP * (RUNNERS - 1)

const GLIMPSE = 1.1
const DARK = [5.4, 5.2, 5]
const CLUES = [0.26, 0.54]
/** After this much of the dark the squad stops taking orders, and the hunter can strike. */
export const COMMIT = 0.7

const STAGES: Stage[] = ['s', 'e', 'm', 'l', 'g']
const laneAt = (n: NodeId) => Number(n[1]) as Lane
const stageAt = (n: NodeId) => STAGES.indexOf(n[0] as Stage)

/** Where a squad goes from a junction. It takes any link that leads closer to the lane it wants. */
function onward(map: GameMap, from: NodeId, want: Lane): NodeId | null {
  const lane = laneAt(from)
  if (lane !== want) {
    for (const [a, b] of map.edges) {
      const to = a === from ? b : b === from ? a : null
      if (to && stageAt(to) >= stageAt(from) && Math.abs(laneAt(to) - want) < Math.abs(lane - want)) return to
    }
  }
  const next = STAGES[stageAt(from) + 1]
  return next ? `${next}${lane}` : null
}

/** Five runners in a line, following whoever is in front. */
export class Herd {
  readonly map: GameMap
  readonly runners: Runner[]
  readonly orders: Order[] = []
  readonly start: Lane
  want: Lane
  move: Move = 'jog'
  /** When the squad ran into a gate. */
  readonly knocks: number[] = []
  private shut: Shut | null = null
  /** Turned back by the gate, until there is another way to go. */
  private bounced = false
  private lean: 1 | -1
  private nodes: NodeId[]
  private far: number[]
  private front = FRONT
  private ticks = 0
  private taken = 0
  private speed: number

  constructor(map: GameMap, lane: Lane, seed: number) {
    this.map = map
    this.start = lane
    this.want = lane
    this.nodes = [`s${lane}`]
    this.far = [0]
    this.push(`e${lane}`)
    const body = makeRng(seed)
    this.speed = SPEED * range(body, 0.96, 1.04)
    this.lean = seed & 1 ? 1 : -1
    const slots = [2, 0, 1, 3, 4]
    const sway = [0, -11, 12, -12, 11]
    this.runners = slots.map((slot, i) => ({
      captain: i === 0,
      lane,
      path: [],
      cum: [],
      speed: 0,
      lead: slot * GAP + range(body, -4, 4),
      offset: { x: range(body, -4, 4), y: sway[i] + range(body, -3, 3) },
      pace: [],
      track: [],
    }))
    this.record()
  }

  get time(): number {
    return this.ticks * TICK
  }

  /** The front has run out of map. */
  get arrived(): boolean {
    const last = this.nodes.length - 1
    return stageAt(this.nodes[last]) === 4 && this.front >= this.far[last]
  }

  order(o: Order) {
    this.orders.push(o)
  }

  /** Moves the squad on to this moment. Always in whole ticks, so frame rate changes nothing. */
  until(t: number) {
    while (this.time + TICK <= t + 1e-9) this.tick()
  }

  private push(n: NodeId) {
    const a = this.map.nodes[this.nodes[this.nodes.length - 1]]
    const b = this.map.nodes[n]
    this.far.push(this.far[this.far.length - 1] + Math.hypot(b.x - a.x, b.y - a.y))
    this.nodes.push(n)
  }

  private tick() {
    while (this.taken < this.orders.length && this.orders[this.taken].t <= this.time + 1e-9) {
      const o = this.orders[this.taken++]
      if (o.lane) this.want = Math.min(2, Math.max(0, this.want + o.lane)) as Lane
      if (o.move) this.move = o.move
      if (o.gate) this.shut = o.gate
    }
    if (this.bounced) this.goRound()
    else this.advance(this.speed * PACE[this.move] * TICK)
    this.ticks++
    this.record()
  }

  /** The gate is this far along their way, if it is ahead of them on the bridge they are on. */
  private get wall(): number {
    const [a, b] = this.nodes.slice(-2)
    const { shut } = this
    if (!shut || !((a === shut.a && b === shut.b) || (a === shut.b && b === shut.a))) return Infinity
    const from = this.map.nodes[a]
    const d = this.far[this.far.length - 2] + Math.hypot(shut.x - from.x, shut.y - from.y)
    return d >= this.front ? d : Infinity
  }

  /** Back to the last junction with another way on, then along it. */
  private goRound() {
    this.front = Math.max(FRONT, this.front - this.speed * Math.abs(PACE[this.move]) * TICK)
    while (this.nodes.length > 2 && this.front <= this.far[this.far.length - 2]) {
      this.nodes.pop()
      this.far.pop()
      const here = this.nodes[this.nodes.length - 1]
      const { a, b } = this.shut!
      const next = detour(this.map, here, `g${this.want}`, [a, b], this.lean)?.[1]
      if (!next || next === this.nodes[this.nodes.length - 2]) continue
      this.front = this.far[this.far.length - 1]
      this.want = laneAt(next)
      this.bounced = false
      this.push(next)
      return
    }
  }

  private advance(by: number) {
    const { wall } = this
    this.front = Math.max(FRONT, this.front + by)
    if (this.front >= wall) {
      this.front = wall
      this.bounced = true
      this.knocks.push(this.time)
      return
    }
    // Backing past a junction forgets the turn taken there, so it can be taken again.
    while (this.nodes.length > 2 && this.front < this.far[this.far.length - 2]) {
      this.nodes.pop()
      this.far.pop()
    }
    while (this.front >= this.far[this.far.length - 1]) {
      const next = onward(this.map, this.nodes[this.nodes.length - 1], this.want)
      if (!next) {
        this.front = this.far[this.far.length - 1]
        break
      }
      this.push(next)
    }
  }

  private record() {
    for (const r of this.runners) {
      // Nobody passes the front, because where it turns next is not decided yet.
      const p = this.along(Math.min(this.front, this.front - (FRONT - 12 - r.lead)))
      r.track!.push({ x: p.x + r.offset.x, y: p.y + r.offset.y })
    }
  }

  private along(d: number): Pt {
    let i = 1
    while (i < this.far.length - 1 && this.far[i] < d) i++
    const a = this.map.nodes[this.nodes[i - 1]]
    const b = this.map.nodes[this.nodes[i]]
    const f = Math.min(1, Math.max(0, (d - this.far[i - 1]) / (this.far[i] - this.far[i - 1])))
    return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
  }
}

/**
 * Both players run the same three maps from the same lanes, mirrored for the
 * second player. Neither gets an easier half.
 */
export function planDuel(seed: number, index: number, orders: Order[] = []): RoundPlan {
  const pair = index % HALF
  const base = MAPS[(mix(seed, 77) + pair) % MAPS.length]
  const map = index >= HALF ? flipMap(base) : base
  const herd = new Herd(map, pick(makeRng(mix(seed, pair, 57)), [0, 1, 2] as const), mix(seed, pair, 29))
  for (const o of orders) herd.order(o)
  const dark = DARK[pair]
  const shut = orders.find((o) => o.gate)
  // The runner's keys do nothing while the lights are on, so this much is already certain.
  herd.until(GLIMPSE)
  return {
    index,
    map,
    twist: false,
    glimpse: GLIMPSE,
    dark,
    lock: GLIMPSE + dark,
    runners: herd.runners,
    pings: [],
    tools: { gate: true, flare: true },
    gate: shut && { ...shut.gate!, t: shut.t, knocks: herd.knocks },
    lean: 1,
    herd,
    commit: GLIMPSE + dark * COMMIT,
  }
}

/** Footsteps depend on where the squad really is, so they are only known as they happen. */
export function hearSteps(plan: RoundPlan, herd: Herd, seed: number): Ping | null {
  const n = plan.pings.filter((p) => !p.fake).length
  const t = plan.glimpse + plan.dark * CLUES[n]
  if (n >= CLUES.length || herd.time < t) return null
  const rng = makeRng(mix(seed, plan.index, n, 43))
  const track = plan.runners[Math.floor(rng() * RUNNERS)].track!
  const p = track[Math.min(track.length - 1, Math.round(t / TICK))]
  return { t, x: p.x + range(rng, -16, 16), y: p.y + range(rng, -16, 16) }
}

/** What somebody does every time they run. People have habits too. */
export function tellOf(herds: Herd[]): string {
  const all = (test: (h: Herd) => boolean) => herds.length > 1 && herds.every(test)
  const used = (move: Move) => (h: Herd) => h.orders.some((o) => o.move === move)
  const net = (h: Herd) => h.want - h.start
  const found: string[] = []
  if (all((h) => net(h) === 0)) found.push('finished in the lane they started from')
  else if (all((h) => net(h) !== 0)) found.push('changed lane')
  if (all(used('sprint'))) found.push('sprinted')
  if (all(used('freeze'))) found.push('stopped for a moment')
  if (all(used('back'))) found.push('turned back')
  if (!found.length) return 'No habit to find. They were hard to read.'
  const list = found.length === 1 ? found[0] : `${found.slice(0, -1).join(', ')} and ${found[found.length - 1]}`
  return `They ${list} every time.`
}

/** A lit map to try the keys on. The squad sets off again when it runs out of road. */
export class Tryout {
  herd: Herd
  private clock = 0
  private rest = 0

  constructor(map: GameMap) {
    this.herd = new Herd(map, 1, 7)
  }

  /** Starts again, on this map. */
  on(map: GameMap) {
    this.herd = new Herd(map, 1, 7)
    this.clock = 0
    this.rest = 0
  }

  lane(way: -1 | 1) {
    this.herd.order({ t: this.clock, lane: way })
  }

  move(move: Move) {
    if (move !== this.herd.move) this.herd.order({ t: this.clock, move })
  }

  step(dt: number) {
    this.clock += dt
    this.rest = this.herd.arrived ? this.rest + dt : 0
    // The time limit stops a held key from growing the track for ever.
    if (this.rest > 0.7 || this.clock > 40) this.on(this.herd.map)
    this.herd.until(this.clock)
  }
}
