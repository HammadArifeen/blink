/**
 * All sound is synthesised, so there are no files to load or license.
 * Each moment has its own family: low and soft in the dark, bright in the light.
 */
let ctx: AudioContext | null = null
let master: GainNode | null = null
let dry: GainNode | null = null
let wet: GainNode | null = null
let muted = false
const LEVEL = 0.55

function room(c: AudioContext): AudioBuffer {
  const len = Math.floor(c.sampleRate * 1.3)
  const buf = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3.2
  }
  return buf
}

export function wakeSound() {
  if (!ctx) {
    ctx = new AudioContext()
    master = ctx.createGain()
    master.gain.value = muted ? 0 : LEVEL
    const squash = ctx.createDynamicsCompressor()
    squash.threshold.value = -16
    dry = ctx.createGain()
    wet = ctx.createGain()
    const verb = ctx.createConvolver()
    verb.buffer = room(ctx)
    const back = ctx.createGain()
    back.gain.value = 0.3
    dry.connect(squash)
    wet.connect(verb).connect(back).connect(squash)
    squash.connect(master).connect(ctx.destination)
  }
  if (ctx.state === 'suspended') void ctx.resume()
}

export function setMuted(m: boolean) {
  muted = m
  if (ctx && master) master.gain.setTargetAtTime(m ? 0 : LEVEL, ctx.currentTime, 0.02)
}

type Tone = {
  f: number
  to?: number
  d: number
  type?: OscillatorType
  v?: number
  pan?: number
  at?: number
  echo?: number
}

function tone({ f, to, d, type = 'sine', v = 0.3, pan = 0, at = 0, echo = 0 }: Tone) {
  if (!ctx || !dry || !wet) return
  const t = ctx.currentTime + at
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  const side = ctx.createStereoPanner()
  osc.type = type
  osc.frequency.setValueAtTime(f, t)
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + d)
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(v, t + 0.008)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
  side.pan.value = pan
  osc.connect(gain).connect(side).connect(dry)
  if (echo) {
    const send = ctx.createGain()
    send.gain.value = echo
    side.connect(send).connect(wet)
  }
  osc.start(t)
  osc.stop(t + d + 0.02)
}

/** A breath of filtered noise: lids, whooshes, near misses. */
function air(from: number, to: number, d: number, v: number, pan = 0, at = 0) {
  if (!ctx || !dry) return
  const t = ctx.currentTime + at
  const len = Math.floor(ctx.sampleRate * d)
  const buf = ctx.createBuffer(1, len, ctx.sampleRate)
  const data = buf.getChannelData(0)
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
  const src = ctx.createBufferSource()
  src.buffer = buf
  const band = ctx.createBiquadFilter()
  band.type = 'bandpass'
  band.Q.value = 1.1
  band.frequency.setValueAtTime(from, t)
  band.frequency.exponentialRampToValueAtTime(to, t + d)
  const gain = ctx.createGain()
  gain.gain.setValueAtTime(0.0001, t)
  gain.gain.exponentialRampToValueAtTime(v, t + d * 0.25)
  gain.gain.exponentialRampToValueAtTime(0.0001, t + d)
  const side = ctx.createStereoPanner()
  side.pan.value = pan
  src.connect(band).connect(gain).connect(side).connect(dry)
  src.start(t)
}

type Held = { stop: () => void; set: (f: number) => void }

/** The low hum of the dark. It brightens as time runs out. */
function startHum(): Held | null {
  if (!ctx || !dry) return null
  const c = ctx
  const filter = c.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 130
  const gain = c.createGain()
  gain.gain.value = 0.0001
  gain.gain.setTargetAtTime(0.16, c.currentTime, 0.25)
  const voices = [55, 55.6, 82.4].map((f) => {
    const o = c.createOscillator()
    o.type = 'sawtooth'
    o.frequency.value = f
    o.connect(filter)
    o.start()
    return o
  })
  filter.connect(gain).connect(dry)
  return {
    set: (f) => filter.frequency.setTargetAtTime(130 + f * f * 620, c.currentTime, 0.1),
    stop: () => {
      gain.gain.cancelScheduledValues(c.currentTime)
      gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.05)
      voices.forEach((o) => o.stop(c.currentTime + 0.4))
    },
  }
}

/** Rises while a trap is held, so you can hear how tight it is. */
function startCharge(pan: number): Held | null {
  if (!ctx || !dry) return null
  const c = ctx
  const o = c.createOscillator()
  o.type = 'triangle'
  o.frequency.value = 220
  const gain = c.createGain()
  gain.gain.value = 0.0001
  gain.gain.setTargetAtTime(0.13, c.currentTime, 0.03)
  const side = c.createStereoPanner()
  side.pan.value = pan
  o.connect(gain).connect(side).connect(dry)
  o.start()
  return {
    set: (f) => o.frequency.setTargetAtTime(220 * 2 ** (f * 1.5), c.currentTime, 0.02),
    stop: () => {
      gain.gain.cancelScheduledValues(c.currentTime)
      gain.gain.setTargetAtTime(0.0001, c.currentTime, 0.015)
      o.stop(c.currentTime + 0.12)
    },
  }
}

let hum: Held | null = null
let charge: Held | null = null

const note = (semitones: number, base = 220) => base * 2 ** (semitones / 12)
const MAJOR = [0, 4, 7, 12, 16, 19]

export const sound = {
  hover: () => tone({ f: 740, d: 0.035, v: 0.09 }),
  press: () => {
    tone({ f: 420, to: 620, d: 0.07, type: 'triangle', v: 0.26 })
    tone({ f: 1240, d: 0.09, v: 0.08, at: 0.03, echo: 0.4 })
  },
  /** Every squad has a tune. You hear it when you meet them and when they beat you. */
  motif: (notes: number[], mood: 'meet' | 'gloat' = 'meet') =>
    notes.forEach((n, i) =>
      tone({
        f: note(n, mood === 'meet' ? 440 : 220),
        d: 0.26,
        type: mood === 'meet' ? 'triangle' : 'sawtooth',
        v: mood === 'meet' ? 0.34 : 0.13,
        at: 0.1 * i + (mood === 'gloat' ? 0.25 : 0),
        echo: 0.7,
      }),
    ),
  lightsOn: () => {
    air(500, 3400, 0.24, 0.45)
    tone({ f: 440, d: 0.7, type: 'triangle', v: 0.26, echo: 1 })
    tone({ f: 660, d: 0.7, v: 0.18, at: 0.03, echo: 1 })
  },
  lightsOff: () => {
    air(1800, 160, 0.3, 0.35)
    tone({ f: 150, to: 42, d: 0.55, v: 0.6 })
  },
  darkStart: () => {
    hum?.stop()
    hum = startHum()
  },
  darkLevel: (f: number) => hum?.set(f),
  darkStop: () => {
    hum?.stop()
    hum = null
  },
  beat: (urgency: number) => tone({ f: 64 + urgency * 18, to: 40, d: 0.15, v: 0.34 + urgency * 0.25 }),
  lastCall: (n: number) => tone({ f: 880 + n * 110, d: 0.06, type: 'square', v: 0.11, echo: 0.3 }),
  /** Any key the runner presses. Orders and bluffs must sound the same, or the hunter could tell. */
  tap: () => tone({ f: 300, to: 240, d: 0.045, type: 'triangle', v: 0.2 }),
  /** The squad has stopped listening: a bolt slides home. */
  commit: () => {
    air(700, 2600, 0.12, 0.3)
    tone({ f: 330, d: 0.12, type: 'square', v: 0.1, echo: 0.5 })
    tone({ f: 494, d: 0.24, type: 'square', v: 0.1, at: 0.11, echo: 0.8 })
  },
  ready: (pan: number) => [0, 7].forEach((n, i) => tone({ f: note(n, 440), d: 0.2, type: 'triangle', v: 0.3, pan, at: i * 0.08, echo: 0.6 })),
  /** Two quick feet, placed left or right to match the map. */
  step: (pan: number) => {
    for (const at of [0, 0.13]) {
      tone({ f: 210 - at * 200, to: 85, d: 0.09, type: 'triangle', v: 0.55, pan, at, echo: 0.6 })
      air(900, 500, 0.05, 0.16, pan, at)
    }
  },
  swipe: (pan: number) => air(600, 2600, 0.13, 0.35, pan),
  /** A heavy door drops and bolts. */
  gate: (pan: number) => {
    tone({ f: 110, to: 48, d: 0.24, v: 0.7, pan })
    tone({ f: 392, to: 370, d: 0.3, type: 'square', v: 0.09, pan, at: 0.03, echo: 0.8 })
    air(2400, 700, 0.12, 0.35, pan)
  },
  /** Somebody ran into it. Hollow, so it is never taken for a footstep. */
  knock: (pan: number) => {
    tone({ f: 330, to: 250, d: 0.09, type: 'square', v: 0.16, pan, echo: 0.7 })
    tone({ f: 165, to: 120, d: 0.13, v: 0.55, pan, echo: 0.5 })
  },
  /** A match strikes. If it finds anybody, they squeak. */
  flare: (pan: number, found: boolean) => {
    air(900, 5200, 0.3, 0.4, pan)
    tone({ f: 880, to: 1320, d: 0.35, type: 'triangle', v: 0.2, pan, echo: 1 })
    if (found) [0.12, 0.2, 0.27].forEach((at, i) => tone({ f: 980 + i * 140, to: 1500 + i * 140, d: 0.07, type: 'triangle', v: 0.17, pan, at }))
  },
  chargeStart: (pan: number) => {
    charge?.stop()
    charge = startCharge(pan)
  },
  charge: (f: number) => charge?.set(f),
  chargeStop: () => {
    charge?.stop()
    charge = null
  },
  tighten: (mult: number) => tone({ f: note(MAJOR[mult - 1], 660), d: 0.07, v: 0.22 }),
  set: (mult: number, pan: number) => {
    tone({ f: 130 + mult * 14, to: 62, d: 0.16, v: 0.5, pan })
    tone({ f: note(MAJOR[mult - 1], 440), d: 0.16, type: 'triangle', v: 0.14, pan, echo: 0.5 })
  },
  denied: () => [0, 0.09].forEach((at) => tone({ f: 200, to: 170, d: 0.08, type: 'triangle', v: 0.3, at })),
  caught: (n: number, captain: boolean, pan: number) => {
    const f = note(MAJOR[Math.min(n, 5)], 440)
    tone({ f: 150, to: 60, d: 0.09, v: 0.4, pan })
    tone({ f, d: 0.34, type: 'triangle', v: 0.3, pan, echo: 0.7 })
    if (captain) [1.5, 2].forEach((k, i) => tone({ f: f * k, d: 0.5, v: 0.16, pan, at: 0.05 * (i + 1), echo: 1 }))
  },
  near: (pan: number) => air(1400, 380, 0.28, 0.5, pan, 0.1),
  roundWon: () => [12, 16, 19].forEach((n) => tone({ f: note(n), d: 0.7, type: 'triangle', v: 0.24, at: 0.72, echo: 1 })),
  sweep: () =>
    [12, 16, 19, 24, 28].forEach((n, i) =>
      tone({ f: note(n), d: 0.55, type: 'triangle', v: 0.32, at: 0.74 + i * 0.07, echo: 1 }),
    ),
  escaped: () => tone({ f: 196, to: 92, d: 0.5, type: 'triangle', v: 0.24 }),
  tally: (f: number) => tone({ f: 520 + f * 520, d: 0.03, type: 'triangle', v: 0.17 }),
  victory: () =>
    [0, 7, 12, 16, 19, 24].forEach((n, i) =>
      tone({ f: note(n), d: i > 3 ? 1.1 : 0.3, type: 'triangle', v: 0.38, at: i * 0.1, echo: 1 }),
    ),
  defeat: () => [7, 3, 0, -5].forEach((n, i) => tone({ f: note(n), d: 0.5, type: 'triangle', v: 0.34, at: i * 0.17, echo: 1 })),
  saved: () => [12, 19, 24].forEach((n, i) => tone({ f: note(n), d: 0.3, v: 0.32, at: i * 0.07, echo: 0.8 })),
}
