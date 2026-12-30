import { useEffect, useRef, useState } from 'react'
import type { Kit as Left, Wish } from '../game/hand.ts'
import { Hand } from '../game/hand.ts'
import { Mirror, received } from '../game/live.ts'
import { sizeOf, wayOf } from '../game/maps.ts'
import { TOO_LATE } from '../game/match.ts'
import { Renderer, fit, toWorld } from '../game/render.ts'
import type { Scene } from '../game/scene.ts'
import type { Trap } from '../game/sim.ts'
import { RUNNERS, TRAPS, trapAfterHold } from '../game/sim.ts'
import { unturn } from '../game/upright.ts'
import type { Act, View } from '../net/wire.ts'
import { Kit } from './Kit.tsx'
import { Pad } from './Pad.tsx'
import { area, fitCanvas } from './canvas.ts'
import { upright, useUpright } from './upright.ts'

/** How often the big screen hears about a trap that is still being held. */
const TELL = 0.1
/** A trap just set shows at once, and stays this long while waiting for the big screen to agree. */
const TRUST = 1.5

const buzz = (ms: number | number[]) => navigator.vibrate?.(ms)

function headline(view: View, hunting: boolean): [string, string] {
  const { live, last } = view
  const { duel } = live
  const other = received(duel!.squads[view.who === 0 ? 1 : 0]).name
  if (view.paused === 'soon') return ['Here we go', 'Everybody’s back.']
  if (view.paused) return ['Hold on', `Waiting for ${other}’s phone.`]
  switch (live.phase) {
    case 'card':
      return [`Round ${(live.round % 3) + 1}`, hunting ? `Hunt ${other}` : `Get past ${other}`]
    case 'glimpse':
      return ['Look', hunting ? 'This is your only look.' : 'Your turn starts in the dark.']
    case 'dark':
      if (hunting) {
        if (duel!.committed) return ['They’re locked in', view.traps ? 'Trap them now.' : 'Wait for the lights.']
        return ['Where will they be?', 'Hold to trap, swipe to shut, tap to light.']
      }
      if (duel!.committed) return ['Locked in', 'Now hope they guess wrong.']
      return ['Only you see them', view.fake ? 'Tap the map to fake a footstep.' : 'Keep them guessing.']
    case 'replay':
      return ['Lights on', '']
    case 'snap': {
      if (!last) return ['', '']
      const many = `${last.caught} of ${RUNNERS} caught`
      if (hunting) return [last.won ? 'You read them' : 'They got away', last.score ? `${many}. +${last.score.toLocaleString('en-US')}` : many]
      return [last.won ? 'They read you' : 'You got away', many]
    }
    default:
      return ['', '']
  }
}

type Props = { view: View; send: (act: Act) => void }

/** One player's secret view of the round, and their controls. */
export function PhoneStage({ view, send }: Props) {
  const hunting = view.live.duel!.hunter === view.who
  const canvas = useRef<HTMLCanvasElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const root = useRef<HTMLElement>(null)
  const latest = useRef(view)
  const [mirror] = useState(() => new Mirror(view.live))
  const [hand] = useState(() => new Hand())
  const [mine] = useState<{ trap: Trap; age: number; after: number }[]>(() => [])
  const turned = useUpright()

  useEffect(() => {
    const before = latest.current
    latest.current = view
    mirror.apply(view.live)
    const { phase } = view.live
    if (phase !== 'dark' || view.paused) hand.cancel()
    if (phase !== before.live.phase) {
      if (phase === 'dark') buzz(25)
      if (phase === 'snap') buzz(view.last?.won === hunting ? [40, 60, 90] : 40)
    }
    if (!hunting && view.live.duel!.knocks.length > before.live.duel!.knocks.length) buzz([60, 40, 60])
  }, [mirror, hand, view, hunting])

  useEffect(() => {
    const el = canvas.current!
    const ctx = el.getContext('2d')!
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    const renderer = new Renderer(!hunting)
    renderer.finger = hunting
    let frame = 0
    let last = performance.now()
    let wait = 0
    let telling = false
    const scene = (): Scene => {
      if (!hunting) return mirror
      const { traps } = mirror
      for (let i = mine.length - 1; i >= 0; i--)
        if (traps.length > mine[i].after || mirror.age - mine[i].age > TRUST || mirror.phase !== 'dark') mine.splice(i, 1)
      const { squad, plan, phase, t, age, clock, lit, ghostTraps, result } = mirror
      return {
        squad, plan, phase, t, age, clock, lit, ghostTraps, result,
        traps: [...traps, ...mine.map((x) => x.trap)],
        landed: [...mirror.landed, ...mine.map((x) => x.age)],
        aim: hand.aim,
        slash: hand.slash,
      }
    }
    const tell = (dt: number) => {
      wait -= dt
      if (wait > 0) return
      const { aim, slash } = hand.shown
      if (aim) send({ k: 'aim', at: aim.at, held: aim.held })
      else if (slash) send({ k: 'slash', ...slash })
      else if (telling && !hand.aim) send({ k: 'off' })
      else return
      telling = !!(aim || slash)
      wait = TELL
    }
    const draw = (dt: number) => {
      if (!slot.current || !root.current) return
      const { w, h, dpr } = fitCanvas(el)
      renderer.draw(ctx, scene(), w, h, area(slot.current), dpr, dt, calm, upright.matches)
      root.current.dataset.lit = String(renderer.open > 0.55)
    }
    const loop = (now: number) => {
      const dt = Math.min(0.05, Math.max(0, now - last) / 1000)
      last = now
      if (!latest.current.paused) {
        mirror.step(dt)
        hand.step(dt)
        if (hunting) tell(dt)
      }
      draw(dt)
      frame = requestAnimationFrame(loop)
    }
    frame = requestAnimationFrame(loop)
    if (import.meta.env.DEV) Object.assign(window, { __phone: { mirror, hand, draw } })
    return () => cancelAnimationFrame(frame)
  }, [mirror, hand, mine, hunting, send])

  const left = (): Left => {
    const { traps, gate, flare } = latest.current
    return { traps: traps - mine.length, gate, flare, late: mirror.plan.dark - mirror.t <= TOO_LATE }
  }
  const at = (e: React.PointerEvent) => {
    const map = { ...mirror.plan.map, upright: upright.matches }
    const p = toWorld(fit(area(slot.current!), sizeOf(map)), e.clientX, e.clientY)
    return upright.matches ? unturn(p) : p
  }
  const act = (wish: Wish | null) => {
    if (!wish) return
    if (wish.k === 'trap') {
      mine.push({ trap: trapAfterHold(wish.at, wish.held), age: mirror.age, after: mirror.traps.length + mine.length })
      buzz(15)
    } else buzz(wish.k === 'gate' ? 30 : 10)
    send(wish)
  }
  const playing = () => mirror.phase === 'dark' && !latest.current.paused
  const pointer = hunting
    ? {
        onPointerDown: (e: React.PointerEvent) => {
          if (!e.isPrimary || !playing()) return
          e.currentTarget.setPointerCapture(e.pointerId)
          hand.press(at(e), left())
        },
        onPointerMove: (e: React.PointerEvent) => e.isPrimary && hand.drag(at(e), left()),
        onPointerUp: (e: React.PointerEvent) => e.isPrimary && playing() && act(hand.release(left())),
        onPointerCancel: (e: React.PointerEvent) => e.isPrimary && hand.cancel(),
      }
    : {
        onPointerDown: (e: React.PointerEvent) => {
          if (!playing() || !latest.current.fake) return
          buzz(15)
          send({ k: 'fake', at: at(e) })
        },
      }

  const { live } = view
  const [big, small] = headline(view, hunting)
  const off = !!view.paused || live.phase !== 'dark' || live.duel!.committed
  return (
    <main ref={root} className={`play phone${hunting ? '' : ' steering'}`}>
      <canvas ref={canvas} className="field" aria-label="Map" {...pointer} onContextMenu={(e) => e.preventDefault()} />
      <header className="bar">
        <span className="job">{hunting ? 'You hunt' : 'You steer'}</span>
        <span className="tally">
          {live.duel!.scores[view.who].toLocaleString('en-US')}
          <small>{`Them ${live.duel!.scores[view.who === 0 ? 1 : 0].toLocaleString('en-US')}`}</small>
        </span>
      </header>
      <div className="call" aria-live="polite">
        <h2 key={`${live.round}${live.phase}${big}`}>{big}</h2>
        <p>{small}</p>
      </div>
      <div ref={slot} className="slot" />
      <footer className="tray">
        {hunting ? (
          <Kit hud={{ trapsLeft: view.traps, trapsMax: TRAPS, gate: view.gate, flare: view.flare }} />
        ) : (
          <Pad turned={turned} way={wayOf(mirror.plan.map)} off={off} onLane={(way) => send({ k: 'lane', way })} onMove={(move) => send({ k: 'move', move })} />
        )}
      </footer>
    </main>
  )
}
