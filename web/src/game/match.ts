import { botTraps } from './bots.ts'
import type { Pt } from './maps.ts'
import { WORLD } from './maps.ts'
import type { Phase, Scene } from './scene.ts'
import { REPLAY, clockAt, isLit } from './scene.ts'
import type { Coach, LaneCount, RoundPlan, RoundResult, Trap } from './sim.ts'
import { FLARE, HALF, ROUNDS, SWIPE, TAP, TRAP, TRAPS, countLanes, planRound, scoreRound, trapAfterHold } from './sim.ts'
import { sound } from './sound.ts'
import type { Squad } from './squads.ts'
import type { Herd, Move } from './steer.ts'
import { hearSteps, planDuel } from './steer.ts'
import { bridgeAt, onBridge, swiped, withFlare, withGate } from './tools.ts'

export type RoundLog = { won: boolean; caught: number; score: number; sweep: boolean; ghost: number }

/** A finished run, saved so somebody else can play against it. */
/** `moved` marks rounds where a gate or a flare changed where the squad went. Runs saved before those existed lack it. */
export type Recording = { seed: number; traps: Trap[][]; scores: number[]; moved?: boolean[] }
export type Ghost = { name: string; run: Recording }

export type MatchOptions = {
  ghost?: Ghost
  /** Play these rounds instead of a seeded match. */
  lesson?: { rounds: number; plan: (index: number) => RoundPlan }
  /** Two players. The match's own squad runs first, and this one runs after the swap. */
  rival?: Squad
}

/** Player 0 brought the match's own squad, and player 1 brought the rival. */
export type Player = 0 | 1
export type DuelHud = {
  squads: [Squad, Squad]
  hunter: Player
  runner: Player
  scores: [number, number]
  ready: { runner: boolean; hunter: boolean }
  /** The squad has stopped taking orders. */
  committed: boolean
}

/** Player 0 on a tie, so there is always somebody to show. */
export const winnerOf = (scores: [number, number]): Player => (scores[1] > scores[0] ? 1 : 0)

/** Whoever hunts in this round. The other one steers. */
export const hunterIn = (round: number): Player => (round < HALF ? 1 : 0)

/** The part of a match the interface needs. A new object is made on every change. */
export type Hud = {
  phase: Phase
  round: number
  rounds: number
  trapsLeft: number
  trapsMax: number
  /** Whether each tool is still there to use. Null in rounds without it. */
  gate: boolean | null
  flare: boolean | null
  score: number
  ghostScore: number
  log: RoundLog[]
  last: RoundResult | null
  twist: boolean
  ghostName: string | null
  /** The rival's traps are on show. */
  ghostRings: boolean
  coach: Coach | null
  /** The last move was not the one being taught. */
  nudge: boolean
  /** The player has done what the practice was waiting for. */
  followed: boolean
  duel: DuelHud | null
}

const INTRO = 3.2
const CARD = 1.25
const FINAL_CARD = 2
const SNAP = 2.4
const LESSON_SNAP = 3.1
/** Long enough for steered runners to stroll off after they get away. */
const AFTER = 2

/** With this little time left a tap can only mean a trap. */
export const TOO_LATE = 0.7

/** Runs one match. It knows nothing about the screen; the renderer reads it. */
export class Match implements Scene {
  /** The screen shows the map turned, so the squad runs up it. */
  upright = false
  readonly seed: number
  plan: RoundPlan
  phase: Phase
  /** Seconds spent in the current phase. */
  t = 0
  /** Seconds since the match began. Used for idle motion only. */
  age = 0
  traps: Trap[] = []
  /** When each trap landed, on the `age` clock. */
  landed: number[] = []
  /** Every round so far, for the replay on the results screen. */
  readonly plans: RoundPlan[] = []
  readonly recording: Recording
  ghostTraps: Trap[] = []
  result: RoundResult | null = null
  aim: Scene['aim'] = null
  slash: Scene['slash'] = null
  cursor: Pt | null = null
  hud: Hud

  private lastTraps: LaneCount = [0, 0, 0]
  private score = 0
  private ghostScore = 0
  private log: RoundLog[] = []
  private popped = 0
  private nextPing = 0
  private nextKnock = 0
  /** Where the finger went down. */
  private from: Pt = { x: 0, y: 0 }
  private nextBeat = 0
  private lastCalls = 0
  private nudge = false
  private home: Squad
  private totals: [number, number] = [0, 0]
  private ready = { runner: false, hunter: false }
  private committed = false
  private options: MatchOptions
  private onChange: ((hud: Hud) => void) | null = null

  constructor(squad: Squad, seed: number, options: MatchOptions = {}) {
    this.home = squad
    this.seed = seed
    this.options = options
    this.recording = { seed, traps: [], scores: [], moved: [] }
    this.phase = options.rival ? 'ready' : options.lesson ? 'card' : 'intro'
    this.plan = this.nextPlan(0)
    this.hud = this.snapshot()
  }

  get rounds(): number {
    return this.options.lesson?.rounds ?? ROUNDS
  }

  private get trapsMax(): number {
    return this.plan.coach?.traps ?? TRAPS
  }

  /** The squad on the map. In a duel it changes at half time. */
  get squad(): Squad {
    const { rival } = this.options
    // The first plan is made before there is one to ask.
    return rival && this.plan && hunterIn(this.plan.index) === 0 ? rival : this.home
  }

  private nextPlan(index: number): RoundPlan {
    const plan =
      this.options.lesson?.plan(index) ??
      (this.options.rival ? planDuel(this.seed, index) : planRound(this.squad, this.seed, index, this.lastTraps))
    this.plans.push(plan)
    return plan
  }

  /** Silence anything still ringing when the player leaves. */
  dispose() {
    this.onChange = null
    sound.darkStop()
    sound.chargeStop()
  }

  /** Calls back with a new snapshot whenever the interface should change. */
  listen(fn: ((hud: Hud) => void) | null) {
    this.onChange = fn
  }

  /** Simulation time: what moment of the round the runners are at. */
  get clock(): number {
    return clockAt(this.phase, this.t, this.plan)
  }

  get lit(): boolean {
    return isLit(this.phase)
  }

  press(p: Pt) {
    if (this.phase === 'intro' && this.t > 0.35) {
      this.enter('card')
      return
    }
    if (this.phase !== 'dark' || this.aim || this.slash) return
    const empty = this.traps.length >= this.trapsMax
    if (empty && !this.has('gate') && !this.has('flare')) {
      sound.denied()
      return
    }
    this.from = this.clamp(p)
    this.aim = { at: this.from, held: 0, empty }
    if (!empty) sound.chargeStart(this.pan(this.from))
  }

  drag(p: Pt) {
    const to = this.clamp(p)
    if (this.slash) this.slash = { from: this.slash.from, to }
    if (!this.aim) return
    this.aim.at = to
    if (this.aim.held > SWIPE.soon || !this.has('gate')) return
    if (Math.hypot(to.x - this.from.x, to.y - this.from.y) < SWIPE.far) return
    this.aim = null
    this.slash = { from: this.from, to }
    sound.chargeStop()
    sound.swipe(this.pan(to))
  }

  /** Whether a tool is in this round and still unused. */
  has(tool: 'gate' | 'flare') {
    return this.plan.tools[tool] && !this.plan[tool]
  }

  /** What the practice is holding the clock for. */
  get waiting(): 'trap' | 'gate' | 'flare' | null {
    const wait = this.plan.coach?.wait
    if (!wait) return null
    return (wait === 'trap' ? this.traps.length > 0 : this.plan[wait]) ? null : wait
  }

  private refuse() {
    sound.denied()
    this.nudge = this.plan.coach !== null && this.plan.coach !== undefined
    this.emit()
  }

  private change(plan: RoundPlan) {
    this.plan = plan
    this.plans[this.plans.length - 1] = plan
    this.nudge = false
    this.emit()
  }

  /** Shuts a bridge, if there is one there and everybody still has a way on. */
  shut(found: ReturnType<typeof swiped>) {
    const only = this.plan.coach?.gate
    const { waiting } = this
    if (!this.has('gate') || this.phase !== 'dark') return
    const wrong = found && only && (found.shut.a !== only.a || found.shut.b !== only.b)
    if (!found?.ok || wrong || (waiting && waiting !== 'gate')) return this.refuse()
    const gate = only ?? found.shut
    // A steered squad learns of the gate from its orders, like everything else it does.
    if (this.plan.herd) {
      this.plan.herd.order({ t: this.clock, gate })
      this.change({ ...this.plan, gate: { ...gate, t: this.clock, knocks: this.plan.herd.knocks } })
    } else this.change(withGate(this.plan, gate, this.clock))
    sound.gate(this.pan(gate))
  }

  /** Keyboard play: shuts the bridge under the cursor. */
  shutHere() {
    this.steer(0, 0)
    if (this.phase === 'dark' && !this.aim) this.shut(bridgeAt(this.plan.map, this.cursor!))
  }

  light(at: Pt) {
    if (!this.has('flare') || this.phase !== 'dark') return
    const only = this.plan.coach?.light
    const { waiting } = this
    if ((waiting && waiting !== 'flare') || (only && Math.hypot(at.x - only.x, at.y - only.y) > FLARE.r)) return this.refuse()
    const before = this.plan.runners
    this.change(withFlare(this.plan, only ?? at, this.clock))
    sound.flare(this.pan(at), !this.plan.herd && this.plan.runners.some((r, i) => r !== before[i]))
  }

  /** Pointer play: the keyboard cursor gives way. */
  point(p: Pt) {
    this.cursor = null
    this.drag(p)
  }

  /** Keyboard play: move the cursor, and the trap being held with it. */
  steer(right: number, down: number) {
    const [dx, dy] = this.upright ? [-down, right] : [right, down]
    const from = this.cursor ?? this.aim?.at ?? { x: WORLD.w / 2, y: WORLD.h / 2 }
    this.cursor = this.clamp({ x: from.x + dx, y: from.y + dy })
    if (this.aim) this.aim.at = this.cursor
  }

  /** Sounds come from where things are on the screen. */
  private pan(p: Pt) {
    return (this.upright ? p.y / WORLD.h : p.x / WORLD.w) * 1.6 - 0.8
  }

  release() {
    if (this.slash) {
      const { from, to } = this.slash
      this.slash = null
      this.shut(swiped(this.plan.map, from, to))
      return
    }
    if (!this.aim) return
    const { at, held, empty } = this.aim
    this.aim = null
    sound.chargeStop()
    if (held < TAP && this.has('flare') && this.plan.dark - this.t > TOO_LATE) return this.light(at)
    if (empty) return sound.denied()
    const trap = trapAfterHold(at, held)
    const { waiting } = this
    if (trap.mult < (this.plan.coach?.needMult ?? 0) || (waiting && waiting !== 'trap')) return this.refuse()
    this.land(trap)
  }

  /** A trap set on a phone, exactly as big as the player saw it. */
  setTrap(at: Pt, held: number) {
    this.cancel()
    if (this.phase === 'dark' && this.traps.length < this.trapsMax) this.land(trapAfterHold(this.clamp(at), held))
  }

  /** What a player on a phone is doing right now, so the big screen can show it. */
  watchHand(aim: Scene['aim'], slash: Scene['slash']) {
    if (this.phase !== 'dark') return
    this.aim = aim && this.traps.length < this.trapsMax ? { at: this.clamp(aim.at), held: Math.min(TRAP.holdSeconds, aim.held) } : null
    this.slash = slash && this.has('gate') ? slash : null
  }

  private land(trap: Trap) {
    this.nudge = false
    this.traps.push(trap)
    this.landed.push(this.age)
    sound.set(trap.mult, this.pan(trap))
    this.emit()
  }

  /** Before the first round, either player can bring a different squad. */
  choose(who: Player, squad: Squad) {
    if (this.phase !== 'ready' || this.plan.index > 0) return
    if (who === 0) this.home = squad
    else this.options = { ...this.options, rival: squad }
    this.emit()
  }

  /** One of the two players is ready. The match goes on once both are. */
  setReady(who: 'runner' | 'hunter') {
    if (this.phase !== 'ready' || this.ready[who]) return
    this.ready = { ...this.ready, [who]: true }
    sound.ready(who === 'runner' ? -0.4 : 0.4)
    if (this.ready.runner && this.ready.hunter) this.enter('card')
    else this.emit()
  }

  /** The runner wants the next lane up or down. A press just before the lights go out still counts. */
  steerLane(way: -1 | 1) {
    const { herd } = this.plan
    if (!herd || this.committed || (this.phase !== 'dark' && this.phase !== 'glimpse')) return
    herd.order({ t: Math.max(this.clock, this.plan.glimpse), lane: way })
  }

  /** How the squad moves, for as long as the runner keeps it so. */
  steerMove(move: Move) {
    const { herd } = this.plan
    if (!herd || this.committed || this.phase !== 'dark') return
    const last = herd.orders.findLast((o) => o.move)?.move ?? 'jog'
    if (move !== last) herd.order({ t: this.clock, move })
  }

  /** Whether the runner can still plant a footstep this round. */
  get canFake(): boolean {
    return !!this.plan.herd && !this.committed && !this.plan.pings.some((p) => p.fake)
  }

  /** The runner plants one footstep a round. It sounds and looks like any other. */
  fake(at: Pt) {
    if (this.phase !== 'dark' || !this.canFake) return
    this.plan.pings.push({ ...onBridge(this.plan.map, this.clamp(at)), t: this.clock, fake: true })
    this.emit()
  }

  /** The system took the pointer away, so no trap was meant. */
  cancel() {
    sound.chargeStop()
    this.aim = null
    this.slash = null
  }

  step(dt: number) {
    if (this.phase === 'done') return
    this.t += dt
    this.age += dt
    const p = this.plan
    if (this.phase === 'ready') return
    if (this.phase === 'intro') {
      if (this.t >= INTRO) this.enter('card')
    } else if (this.phase === 'card') {
      const wait = p.coach ? 0.7 : p.index === ROUNDS - 1 ? FINAL_CARD : CARD
      if (this.t >= wait) {
        this.enter('glimpse')
        sound.lightsOn()
      }
    } else if (this.phase === 'glimpse') {
      if (this.t >= p.glimpse) {
        this.enter('dark')
        sound.lightsOff()
        sound.darkStart()
      }
    } else if (this.phase === 'dark') {
      this.stepDark(dt)
    } else if (this.phase === 'replay') {
      if (this.t >= REPLAY) this.enter('snap')
    } else {
      this.stepSnap()
    }
  }

  private stepDark(dt: number) {
    const p = this.plan
    if (this.aim) {
      const before = trapAfterHold(this.aim.at, this.aim.held).mult
      this.aim.held = Math.min(TRAP.holdSeconds, this.aim.held + dt)
      const after = trapAfterHold(this.aim.at, this.aim.held).mult
      sound.charge(this.aim.held / TRAP.holdSeconds)
      if (after > before && !this.aim.empty) sound.tighten(after)
    }
    if (this.waiting && this.t >= (p.coach!.waitAt ?? 0)) {
      this.t = p.coach!.waitAt ?? 0
      return
    }
    sound.darkLevel(this.t / p.dark)
    if (p.herd) this.stepHerd(p.herd)
    const ping = p.pings[this.nextPing]
    if (ping && this.clock >= ping.t) {
      this.nextPing++
      sound.step(this.pan(ping))
    }
    const knock = p.gate?.knocks[this.nextKnock]
    if (knock !== undefined && this.clock >= knock) {
      this.nextKnock++
      sound.knock(this.pan(p.gate!))
    }
    if (this.t >= this.nextBeat) {
      const urgency = this.t / p.dark
      this.nextBeat = this.t + 0.72 - urgency * 0.42
      sound.beat(urgency)
    }
    // Three ticks count down the last second and a bit.
    if (this.lastCalls < 3 && p.dark - this.t < 1.2 - this.lastCalls * 0.4) sound.lastCall(this.lastCalls++)
    if (this.t >= p.dark) this.lockIn()
  }

  private stepHerd(herd: Herd) {
    const p = this.plan
    herd.until(Math.min(this.clock, p.lock))
    const heard = hearSteps(p, herd, this.seed)
    if (heard) p.pings.push(heard)
    if (!this.committed && this.clock >= p.commit!) {
      this.committed = true
      sound.commit()
      this.emit()
    }
  }

  private lockIn() {
    this.slash = null
    if (this.aim?.empty) this.cancel()
    this.release()
    sound.darkStop()
    this.plan.herd?.until(this.plan.lock + AFTER)
    const { ghost, lesson } = this.options
    if (ghost) this.ghostTraps = this.squad.reacts || ghost.run.moved?.[this.plan.index] ? [] : (ghost.run.traps[this.plan.index] ?? [])
    else if (!lesson && !this.options.rival) this.ghostTraps = botTraps('reader', this.squad, this.seed, this.plan.free ?? this.plan, this.lastTraps, 0.45, 80)
    this.result = scoreRound(this.plan, this.traps)
    this.enter('replay')
    sound.lightsOn()
  }

  private stepSnap() {
    const r = this.result!
    while (this.popped < r.catches.length && this.t >= 0.12 + this.popped * 0.13) {
      const k = r.catches[this.popped]
      sound.caught(this.popped, this.plan.runners[k.runner].captain, this.pan(k))
      this.popped++
    }
    if (this.t < (this.plan.coach ? LESSON_SNAP : SNAP)) return
    this.lastTraps = countLanes(this.plan.map, this.traps)
    if (this.plan.index === this.rounds - 1) {
      this.enter('done')
      return
    }
    this.plan = this.nextPlan(this.plan.index + 1)
    this.traps = []
    this.landed = []
    this.ghostTraps = []
    this.result = null
    this.popped = 0
    this.nextPing = 0
    this.nextKnock = 0
    this.nudge = false
    this.nextBeat = 0
    this.lastCalls = 0
    this.committed = false
    this.ready = { runner: false, hunter: false }
    this.enter(this.options.rival && this.plan.index === HALF ? 'ready' : 'card')
  }

  private enter(phase: Phase) {
    this.phase = phase
    this.t = 0
    if (phase === 'snap') {
      const r = this.result!
      // A recorded ghost keeps the score it earned, even if the squad reacts to you.
      const ghost = this.options.ghost
        ? (this.options.ghost.run.scores[this.plan.index] ?? 0)
        : scoreRound(this.plan.free ?? this.plan, this.ghostTraps).score
      this.score += r.score
      this.totals[hunterIn(this.plan.index)] += r.score
      this.ghostScore += ghost
      this.log = [...this.log, { won: r.won, caught: r.caught, score: r.score, sweep: r.sweep, ghost }]
      this.recording.traps.push(this.traps)
      this.recording.scores.push(r.score)
      this.recording.moved!.push(!!this.plan.free)
      // Their traps mean nothing where the squad was sent another way.
      if (this.plan.free) this.ghostTraps = []
      if (r.sweep) sound.sweep()
      else if (r.won) sound.roundWon()
      else {
        sound.escaped()
        sound.motif(this.squad.motif, 'gloat')
      }
      if (r.near.length) sound.near(this.pan(this.traps[0]))
    }
    this.emit()
  }

  private clamp(p: Pt): Pt {
    return { x: Math.min(WORLD.w, Math.max(0, p.x)), y: Math.min(WORLD.h, Math.max(0, p.y)) }
  }

  private snapshot(): Hud {
    return {
      phase: this.phase,
      round: this.plan.index,
      rounds: this.rounds,
      trapsLeft: this.trapsMax - this.traps.length,
      trapsMax: this.trapsMax,
      gate: this.plan.tools.gate ? this.has('gate') : null,
      flare: this.plan.tools.flare ? this.has('flare') : null,
      score: this.score,
      ghostScore: this.ghostScore,
      log: this.log,
      last: this.phase === 'snap' ? this.result : null,
      twist: this.plan.twist,
      ghostName: this.options.ghost?.name ?? null,
      ghostRings: this.phase === 'snap' && this.ghostTraps.length > 0,
      coach: this.plan.coach ?? null,
      nudge: this.nudge,
      followed: !!this.plan.coach?.wait && !this.waiting,
      duel: this.duelHud(),
    }
  }

  private duelHud(): DuelHud | null {
    const { rival } = this.options
    if (!rival) return null
    const hunter = hunterIn(this.plan.index)
    return {
      squads: [this.home, rival],
      hunter,
      runner: hunter === 0 ? 1 : 0,
      scores: [...this.totals],
      ready: this.ready,
      committed: this.committed,
    }
  }

  private emit() {
    this.hud = this.snapshot()
    this.onChange?.(this.hud)
  }
}
