import { botTraps } from './bots.ts'
import type { Pt } from './maps.ts'
import { WORLD } from './maps.ts'
import type { Phase, Scene } from './scene.ts'
import { REPLAY, clockAt, isLit } from './scene.ts'
import type { Coach, LaneCount, RoundPlan, RoundResult, Trap } from './sim.ts'
import { ROUNDS, TRAP, TRAPS, countLanes, planRound, scoreRound, trapAfterHold } from './sim.ts'
import { sound } from './sound.ts'
import type { Squad } from './squads.ts'

export type RoundLog = { won: boolean; caught: number; score: number; sweep: boolean; ghost: number }

/** A finished run, saved so somebody else can play against it. */
export type Recording = { seed: number; traps: Trap[][]; scores: number[] }
export type Ghost = { name: string; run: Recording }

export type MatchOptions = {
  ghost?: Ghost
  /** Play these rounds instead of a seeded match. */
  lesson?: { rounds: number; plan: (index: number) => RoundPlan }
}

/** The part of a match the interface needs. A new object is made on every change. */
export type Hud = {
  phase: Phase
  round: number
  rounds: number
  trapsLeft: number
  trapsMax: number
  score: number
  ghostScore: number
  log: RoundLog[]
  last: RoundResult | null
  twist: boolean
  ghostName: string | null
  /** The rival's traps are on show. */
  ghostRings: boolean
  coach: Coach | null
  /** The last trap was refused because it was too big. */
  nudge: boolean
}

const INTRO = 3.2
const CARD = 1.25
const FINAL_CARD = 2
const SNAP = 2.4
const LESSON_SNAP = 3.1

const panOf = (p: Pt) => (p.x / WORLD.w) * 1.6 - 0.8

/** Runs one match. It knows nothing about the screen; the renderer reads it. */
export class Match implements Scene {
  readonly squad: Squad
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
  aim: { at: Pt; held: number } | null = null
  cursor: Pt | null = null
  hud: Hud

  private lastTraps: LaneCount = [0, 0, 0]
  private score = 0
  private ghostScore = 0
  private log: RoundLog[] = []
  private popped = 0
  private nextPing = 0
  private nextBeat = 0
  private lastCalls = 0
  private nudge = false
  private options: MatchOptions
  private onChange: ((hud: Hud) => void) | null = null

  constructor(squad: Squad, seed: number, options: MatchOptions = {}) {
    this.squad = squad
    this.seed = seed
    this.options = options
    this.recording = { seed, traps: [], scores: [] }
    this.phase = options.lesson ? 'card' : 'intro'
    this.plan = this.nextPlan(0)
    this.hud = this.snapshot()
  }

  get rounds(): number {
    return this.options.lesson?.rounds ?? ROUNDS
  }

  private get trapsMax(): number {
    return this.plan.coach?.traps ?? TRAPS
  }

  private nextPlan(index: number): RoundPlan {
    const plan = this.options.lesson?.plan(index) ?? planRound(this.squad, this.seed, index, this.lastTraps)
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
    if (this.phase !== 'dark' || this.aim) return
    if (this.traps.length >= this.trapsMax) {
      sound.denied()
      return
    }
    this.aim = { at: this.clamp(p), held: 0 }
    sound.chargeStart(panOf(this.aim.at))
  }

  drag(p: Pt) {
    if (this.aim) this.aim.at = this.clamp(p)
  }

  /** Pointer play: the keyboard cursor gives way. */
  point(p: Pt) {
    this.cursor = null
    this.drag(p)
  }

  /** Keyboard play: move the cursor, and the trap being held with it. */
  steer(dx: number, dy: number) {
    const from = this.cursor ?? this.aim?.at ?? { x: WORLD.w / 2, y: WORLD.h / 2 }
    this.cursor = this.clamp({ x: from.x + dx, y: from.y + dy })
    if (this.aim) this.aim.at = this.cursor
  }

  release() {
    if (!this.aim) return
    const trap = trapAfterHold(this.aim.at, this.aim.held)
    this.aim = null
    sound.chargeStop()
    this.nudge = trap.mult < (this.plan.coach?.needMult ?? 0)
    if (this.nudge) {
      sound.denied()
      this.emit()
      return
    }
    this.traps.push(trap)
    this.landed.push(this.age)
    sound.set(trap.mult, panOf(trap))
    this.emit()
  }

  /** The system took the pointer away, so no trap was meant. */
  cancel() {
    sound.chargeStop()
    this.aim = null
  }

  step(dt: number) {
    if (this.phase === 'done') return
    this.t += dt
    this.age += dt
    const p = this.plan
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
      if (after > before) sound.tighten(after)
    }
    if (p.coach?.wait && this.traps.length === 0) {
      this.t -= dt
      return
    }
    sound.darkLevel(this.t / p.dark)
    const ping = p.pings[this.nextPing]
    if (ping && this.clock >= ping.t) {
      this.nextPing++
      sound.step(panOf(ping))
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

  private lockIn() {
    this.release()
    sound.darkStop()
    const { ghost, lesson } = this.options
    if (ghost) this.ghostTraps = this.squad.reacts ? [] : (ghost.run.traps[this.plan.index] ?? [])
    else if (!lesson) this.ghostTraps = botTraps('reader', this.squad, this.seed, this.plan, this.lastTraps, 0.45, 80)
    this.result = scoreRound(this.plan, this.traps)
    this.enter('replay')
    sound.lightsOn()
  }

  private stepSnap() {
    const r = this.result!
    while (this.popped < r.catches.length && this.t >= 0.12 + this.popped * 0.13) {
      const k = r.catches[this.popped]
      sound.caught(this.popped, this.plan.runners[k.runner].captain, panOf(k))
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
    this.nextBeat = 0
    this.lastCalls = 0
    this.enter('card')
  }

  private enter(phase: Phase) {
    this.phase = phase
    this.t = 0
    if (phase === 'snap') {
      const r = this.result!
      // A recorded ghost keeps the score it earned, even if the squad reacts to you.
      const ghost = this.options.ghost
        ? (this.options.ghost.run.scores[this.plan.index] ?? 0)
        : scoreRound(this.plan, this.ghostTraps).score
      this.score += r.score
      this.ghostScore += ghost
      this.log = [...this.log, { won: r.won, caught: r.caught, score: r.score, sweep: r.sweep, ghost }]
      this.recording.traps.push(this.traps)
      this.recording.scores.push(r.score)
      if (r.sweep) sound.sweep()
      else if (r.won) sound.roundWon()
      else {
        sound.escaped()
        sound.motif(this.squad.motif, 'gloat')
      }
      if (r.near.length) sound.near(panOf(this.traps[0]))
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
      score: this.score,
      ghostScore: this.ghostScore,
      log: this.log,
      last: this.phase === 'snap' ? this.result : null,
      twist: this.plan.twist,
      ghostName: this.options.ghost?.name ?? null,
      ghostRings: this.phase === 'snap' && this.ghostTraps.length > 0,
      coach: this.plan.coach ?? null,
      nudge: this.nudge,
    }
  }

  private emit() {
    this.hud = this.snapshot()
    this.onChange?.(this.hud)
  }
}
