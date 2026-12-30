import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Kit } from '../src/game/hand.ts'
import { Hand } from '../src/game/hand.ts'
import { Mirror } from '../src/game/live.ts'
import { MAPS } from '../src/game/maps.ts'
import { Match, TOO_LATE } from '../src/game/match.ts'
import { FLARE, HALF, ROUNDS, runnerAt } from '../src/game/sim.ts'
import { SQUADS } from '../src/game/squads.ts'
import { canShut } from '../src/game/tools.ts'
import { Host } from '../src/net/host.ts'
import type { Heard, LinkOptions } from '../src/net/link.ts'
import type { Peer, Seat } from '../src/net/room.ts'
import { Room, asked } from '../src/net/room.ts'
import type { Act, View } from '../src/net/wire.ts'
import { actOf } from '../src/net/wire.ts'

const DT = 1 / 60

/** A big screen and its phones, joined by a real room with no network in between. */
function booth(seed = 5) {
  // The relay limits messages by the clock, and these matches run far faster than real time.
  let clock = 0
  const room = new Room(() => clock)
  const plug = (options: LinkOptions, as: 'host' | 'phone', wish?: Seat) => {
    let open = true
    const peer: Peer = {
      send: (text) => {
        if (!open) return
        const m = JSON.parse(text) as Heard
        if (m.open || (as === 'phone' && m.seat !== undefined)) options.state(true)
        options.hear(m)
      },
      close: () => {
        open = false
      },
    }
    const line = room.join(as, options.key, peer, wish)
    return { send: (m: object) => open && line.hear(JSON.stringify(m)), close: () => line.leave() }
  }
  const later: (() => void)[] = []
  const host = new Host({ url: 'ws://x', page: 'http://x/' }, (_url, options) => {
    // A real connection never answers before the constructor is done.
    let line: ReturnType<typeof plug> | null = null
    later.push(() => (line = plug(options, 'host')))
    return { send: (m) => line?.send(m), close: () => line?.close() }
  })
  later.forEach((f) => f())
  const phone = (key: string, wish?: Seat) => {
    const got = { view: null as View | null, no: null as string | null, seat: null as Seat | null, views: 0 }
    const line = plug(
      {
        as: 'phone',
        code: 'ABCD',
        key,
        state: () => {},
        hear: (m) => {
          if (m.no) got.no = m.no
          if (m.seat !== undefined) got.seat = m.seat
          if (m.m) {
            got.view = m.m as View
            got.views++
          }
        },
      },
      'phone',
      wish,
    )
    return { got, act: (act: Act) => line.send({ m: act }), raw: (m: unknown) => line.send({ m }), leave: () => line.close() }
  }
  const match = new Match(SQUADS[0], seed, { rival: SQUADS[2] })
  host.play(match, false)
  const step = () => {
    clock += DT * 1000
    host.step(DT)
    if (match.phase === 'ready' || host.running) match.step(DT)
  }
  return { room, host, match, phone, step }
}

test('a whole duel is played from two phones, and each knows only what it may', async () => {
  const { host, match, phone, step } = booth()
  const a = phone('aaaaaaaa')
  const b = phone('bbbbbbbb')
  assert.deepEqual([a.got.view!.who, b.got.view!.who], [0, 1])
  assert.ok(host.complete)
  let hidden = 0
  let faked = 0
  for (let i = 0; i < 60 * 140 && match.phase !== 'done'; i++) {
    const [run, hunt] = match.hud.duel!.hunter === 1 ? [a, b] : [b, a]
    if (match.phase === 'ready' && i % 60 === 0) for (const p of [a, b]) p.act({ k: 'ready' })
    if (match.phase === 'dark') {
      if (i % 50 === 0) run.act({ k: 'lane', way: i % 100 ? 1 : -1 })
      if (i % 40 === 0) run.act({ k: 'move', move: (['sprint', 'back', 'freeze'] as const)[(i / 40) % 3] })
      if (match.t > 1 && match.canFake) run.act({ k: 'fake', at: { x: 500, y: 300 } })
      if (match.t > 2 && match.t < 2.2) hunt.act({ k: 'aim', at: { x: 300, y: 300 }, held: 0.4 })
      if (match.t > 2.2 && !match.traps.length) hunt.act({ k: 'trap', at: { x: 300, y: 300 }, held: 0.45 })
      if (match.t > 3 && match.has('flare')) hunt.act({ k: 'flare', at: { x: 500, y: 300 } })
      const { live } = hunt.got.view!
      if (live.phase === 'dark' && live.round === match.plan.index) {
        const lit = live.flare && live.t + match.plan.glimpse - live.flare.t < FLARE.seconds
        if (!lit) {
          assert.ok(live.duel!.orders.every((o) => o.gate), 'the hunter was told where they went')
          hidden++
        }
        assert.ok(live.duel!.heard.every((p) => !p.fake), 'the hunter was told which step is fake')
        if (match.plan.pings.some((p) => p.fake)) faked++
      }
      if (i % 6 === 0 && run.got.view!.live.phase === 'dark') {
        const mirror = new Mirror(run.got.view!.live)
        const p = runnerAt(mirror.plan.runners[0], mirror.clock)
        const q = runnerAt(match.plan.runners[0], match.clock)
        assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 45, 'the runner sees their squad where it is')
      }
    }
    step()
  }
  host.show()
  host.close()
  assert.equal(match.phase, 'done')
  assert.equal(match.hud.log.length, ROUNDS)
  assert.ok(hidden > 200 && faked > 100)
  assert.ok(match.recording.traps.every((t) => t.length === 1 && t[0].mult === 3))
  assert.ok(a.got.view!.over && b.got.view!.over)
})

test('a phone that drops out pauses the match and gets its own seat back', () => {
  const { host, match, phone, step } = booth()
  const a = phone('aaaaaaaa')
  let b = phone('bbbbbbbb')
  a.act({ k: 'ready' })
  b.act({ k: 'ready' })
  while (match.phase !== 'dark') step()
  b.leave()
  const { t } = match
  for (let i = 0; i < 60; i++) step()
  assert.equal(match.t, t)
  assert.ok(a.got.view!.paused)
  const stranger = phone('cccccccc')
  assert.equal(stranger.got.no, 'full')
  b = phone('bbbbbbbb')
  assert.equal(b.got.view!.who, 1)
  // Everybody gets a moment to look up first.
  assert.equal(b.got.view!.paused, 'soon')
  for (let i = 0; i < 60; i++) step()
  assert.equal(match.t, t)
  for (let i = 0; i < 90; i++) step()
  assert.ok(match.t > t + 0.9)
  assert.equal(b.got.view!.paused, false)
  host.close()
  assert.equal(b.got.no, 'over')
})

test('before the first round, a phone that leaves makes room for another', () => {
  const { host, phone } = booth()
  phone('aaaaaaaa').leave()
  phone('bbbbbbbb')
  const c = phone('cccccccc')
  assert.equal(c.got.no, null)
  assert.ok(host.complete)
  host.close()
})

test('after a match the players swap who steers first, on the same phones', () => {
  const { host, phone } = booth()
  const a = phone('aaaaaaaa')
  const b = phone('bbbbbbbb')
  assert.equal(a.got.view!.live.duel!.hunter, 1)
  host.play(new Match(SQUADS[2], 9, { rival: SQUADS[0] }), true)
  assert.deepEqual([a.got.view!.who, b.got.view!.who], [1, 0])
  assert.equal(a.got.view!.live.duel!.squads[a.got.view!.who].id, SQUADS[0].id)
  host.close()
})

test('a phone can only do its own job, and nonsense does nothing', () => {
  const { host, match, phone, step } = booth()
  const run = phone('aaaaaaaa')
  const hunt = phone('bbbbbbbb')
  run.act({ k: 'ready' })
  hunt.act({ k: 'ready' })
  while (!(match.phase === 'dark' && match.t > 0.5)) step()
  run.act({ k: 'trap', at: { x: 300, y: 300 }, held: 0.4 })
  run.act({ k: 'flare', at: { x: 300, y: 300 } })
  hunt.act({ k: 'lane', way: 1 })
  hunt.act({ k: 'fake', at: { x: 300, y: 300 } })
  for (const raw of [null, 7, 'x', {}, { k: 'trap', at: { x: 'a', y: 1 }, held: 1 }, { k: 'trap', at: { x: 1, y: 1 }, held: -1 }, { k: 'gate' }, { k: 'move', move: 'fly' }, { k: 'lane', way: 9 }]) {
    assert.equal(actOf(raw), null)
    hunt.raw(raw)
  }
  assert.deepEqual([match.traps.length, !!match.plan.flare, match.plan.herd!.orders.length, match.plan.pings.length], [0, false, 0, 0])
  host.close()
})

test('a phone reads every gesture the way the big screen would', () => {
  const [a, b] = MAPS[0].edges.find(([p, q]) => canShut(MAPS[0], p, q))!
  const mid = { x: (MAPS[0].nodes[a].x + MAPS[0].nodes[b].x) / 2, y: (MAPS[0].nodes[a].y + MAPS[0].nodes[b].y) / 2 }
  for (const frames of [1, 4, 8, 9, 10, 11, 16, 18, 20, 40, 70])
    for (const [when, far] of [[0, 0], [2, 40], [2, 90], [15, 90], [19, 90]] as const) {
      const m = new Match(SQUADS[0], 8, { rival: SQUADS[2] })
      m.setReady('runner')
      m.setReady('hunter')
      while (!(m.phase === 'dark' && m.t > 0.3)) m.step(DT)
      const kit = (): Kit => ({ traps: m.hud.trapsLeft, gate: m.has('gate'), flare: m.has('flare'), late: m.plan.dark - m.t <= TOO_LATE })
      const hand = new Hand()
      const at = { x: mid.x, y: mid.y - far / 2 }
      const to = { x: mid.x, y: mid.y + far / 2 }
      m.press(at)
      hand.press(at, kit())
      for (let i = 0; i < frames; i++) {
        if (far && i === when) {
          m.point(to)
          hand.drag(to, kit())
        }
        hand.step(DT)
        m.step(DT)
      }
      const swiping = !!m.slash
      const held = m.aim?.held
      const wish = hand.release(kit())
      m.release()
      const real = swiping ? 'gate' : m.plan.flare ? 'flare' : 'trap'
      assert.equal(wish?.k, real, `${frames} frames, ${far} far at ${when}`)
      if (wish?.k === 'trap') assert.ok(Math.abs(wish.held - held!) < 1e-9)
    }
})

test('the relay turns away strangers, bad addresses and floods', () => {
  const ask = (q: string) => asked(new URLSearchParams(q))
  assert.ok(ask('room=ABCD&as=phone&key=abcdefgh12'))
  for (const q of ['room=ABC&as=phone&key=abcdefgh', 'room=ABIO&as=phone&key=abcdefgh', 'room=ABCD&as=boss&key=abcdefgh', 'room=ABCD&as=phone&key=x'])
    assert.equal(ask(q), null, q)
  let clock = 0
  const room = new Room(() => clock)
  const heard: string[] = []
  const peer = (to: string[] = []): Peer => ({ send: (t) => to.push(t), close: () => {} })
  const early: string[] = []
  room.join('phone', 'aaaaaaaa', peer(early))
  assert.match(early[0], /none/)
  room.join('host', 'hhhhhhhh', peer(heard))
  const thief: string[] = []
  room.join('host', 'tttttttt', peer(thief))
  assert.match(thief[0], /taken/)
  const line = room.join('phone', 'aaaaaaaa', peer())
  const before = heard.length
  for (let i = 0; i < 1000; i++) line.hear('{"m":{"k":"here"}}')
  assert.ok(heard.length - before <= 80)
  clock += 1000
  line.hear('{"m":{"k":"here"}}')
  line.hear(`{"m":"${'x'.repeat(2000)}"}`)
  line.hear('not json')
  assert.ok(heard.length - before <= 81)
})

test('phones keep each half fair: one fake footstep a round, only until the keys lock', () => {
  const m = new Match(SQUADS[0], 5, { rival: SQUADS[2] })
  m.setReady('runner')
  m.setReady('hunter')
  while (m.phase !== 'dark') m.step(DT)
  m.fake({ x: 10, y: 10 })
  m.fake({ x: 500, y: 300 })
  assert.equal(m.plan.pings.filter((p) => p.fake).length, 1)
  while (m.phase === 'dark') m.step(DT)
  // The two real footsteps still come.
  assert.equal(m.plan.pings.length, 3)
  while (m.plan.index < 1 || m.phase !== 'dark') m.step(DT)
  while (!m.hud.duel!.committed) m.step(DT)
  m.fake({ x: 500, y: 300 })
  assert.ok(m.plan.pings.every((p) => !p.fake))
  assert.ok(HALF === 3)
})
