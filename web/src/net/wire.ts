import type { Live } from '../game/live.ts'
import { liveOf, veil } from '../game/live.ts'
import type { Pt } from '../game/maps.ts'
import type { Match, Player } from '../game/match.ts'
import { swiped } from '../game/tools.ts'
import { SQUADS } from '../game/squads.ts'
import type { Move } from '../game/steer.ts'

/** A round waits while a phone is away, and a moment longer once it is back. */
export type Paused = false | 'away' | 'soon'

/** Everything one phone shows. The big screen sends a whole one each time, so a lost message never matters. */
export type View = {
  who: Player
  live: Live
  ready: { runner: boolean; hunter: boolean }
  /** The match is waiting for a phone to come back. */
  paused: Paused
  /** The match is over. */
  over: boolean
  traps: number
  gate: boolean
  flare: boolean
  fake: boolean
  last: { caught: number; score: number; won: boolean } | null
}

export function viewOf(m: Match, who: Player, id: string, paused: Paused): View {
  const { hud } = m
  const live = liveOf(m, id)
  const { last } = hud
  return {
    who,
    live: hud.duel!.hunter === who ? veil(live) : live,
    ready: hud.duel!.ready,
    paused,
    over: m.phase === 'done',
    traps: hud.trapsLeft,
    gate: hud.gate === true,
    flare: hud.flare === true,
    fake: m.canFake,
    last: last && { caught: last.caught, score: last.score, won: last.won },
  }
}

/** What a phone can ask for. */
export type Act =
  | { k: 'here' | 'ready' | 'squad' | 'again' | 'off' }
  | { k: 'lane'; way: -1 | 1 }
  | { k: 'move'; move: Move }
  | { k: 'fake' | 'flare'; at: Pt }
  | { k: 'aim' | 'trap'; at: Pt; held: number }
  | { k: 'slash' | 'gate'; from: Pt; to: Pt }

const MOVES: unknown[] = ['jog', 'sprint', 'freeze', 'back'] satisfies Move[]
const num = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 5000
const point = (p: unknown): Pt | null => {
  const { x, y } = (p ?? {}) as Partial<Pt>
  return num(x) && num(y) ? { x, y } : null
}

/** Phones are other people's computers, so nothing they send is trusted as it is. */
export function actOf(raw: unknown): Act | null {
  if (!raw || typeof raw !== 'object') return null
  const m = raw as Record<string, unknown>
  switch (m.k) {
    case 'here':
    case 'ready':
    case 'squad':
    case 'again':
    case 'off':
      return { k: m.k }
    case 'lane':
      return m.way === 1 || m.way === -1 ? { k: 'lane', way: m.way } : null
    case 'move':
      return MOVES.includes(m.move) ? { k: 'move', move: m.move as Move } : null
    case 'fake':
    case 'flare': {
      const at = point(m.at)
      return at && { k: m.k, at }
    }
    case 'aim':
    case 'trap': {
      const at = point(m.at)
      return at && num(m.held) && m.held >= 0 ? { k: m.k, at, held: m.held } : null
    }
    case 'slash':
    case 'gate': {
      const from = point(m.from)
      const to = point(m.to)
      return from && to && { k: m.k, from, to }
    }
    default:
      return null
  }
}

/** The next squad along that the other player is not using. */
export function changeSquad(match: Match, who: Player) {
  // Straight from the match, so a double click cannot land both on one squad.
  const { squads } = match.hud.duel!
  const other = squads[who === 0 ? 1 : 0]
  const free = SQUADS.filter((s) => s.id !== other.id)
  const at = free.findIndex((s) => s.id === squads[who].id)
  match.choose(who, free[(at + 1) % free.length])
}

/** Does what a phone asked, if it is that player's to do. A held move is returned, for the host to keep up. */
export function perform(m: Match, who: Player, act: Act) {
  const duel = m.hud.duel!
  if (act.k === 'ready') return m.setReady(duel.hunter === who ? 'hunter' : 'runner')
  if (act.k === 'squad') return changeSquad(m, who)
  if (duel.hunter !== who) {
    if (act.k === 'lane') m.steerLane(act.way)
    else if (act.k === 'fake') m.fake(act.at)
    return
  }
  if (act.k === 'aim') m.watchHand({ at: act.at, held: act.held }, null)
  else if (act.k === 'slash') m.watchHand(null, act)
  else if (act.k === 'off') m.cancel()
  else if (act.k === 'trap') m.setTrap(act.at, act.held)
  else if (act.k === 'flare') {
    m.cancel()
    m.light(act.at)
  } else if (act.k === 'gate') {
    m.cancel()
    m.shut(swiped(m.plan.map, act.from, act.to))
  }
}
