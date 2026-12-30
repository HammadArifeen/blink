import { useCallback, useEffect, useRef, useState } from 'react'
import { received } from '../game/live.ts'
import { wayOf } from '../game/maps.ts'
import { winnerOf } from '../game/match.ts'
import { HALF } from '../game/sim.ts'
import { Tryout, planDuel } from '../game/steer.ts'
import { Link, findRelay, newKey } from '../net/link.ts'
import type { No } from '../net/room.ts'
import { isCode } from '../net/room.ts'
import type { Act, View } from '../net/wire.ts'
import { Buddy } from './Buddy.tsx'
import { Pad } from './Pad.tsx'
import { PhoneStage } from './PhoneStage.tsx'
import { TryoutMap } from './TryoutMap.tsx'
import { useUpright } from './upright.ts'

const KEY = 'blink.phone'
const HERE_MS = 2000

/** Reloading the page must not cost a player their seat. */
function phoneKey(): string {
  try {
    const known = sessionStorage.getItem(KEY)
    if (known) return known
    const key = newKey()
    sessionStorage.setItem(KEY, key)
    return key
  } catch {
    return newKey()
  }
}

const SORRY: Record<No | 'offline', [string, string]> = {
  none: ['No game there', 'Check the four letters on the big screen.'],
  full: ['Two are already playing', 'Wait for them to finish, then scan again.'],
  taken: ['No game there', 'Check the four letters on the big screen.'],
  moved: ['Open somewhere else', 'This game is now open in another tab.'],
  over: ['That’s it', 'Scan the big screen to play again.'],
  offline: ['Can’t join from here', 'Open the address shown on the big screen.'],
}

type Tries = { sorry: No | 'offline' | null; onCode: (code: string) => void }

function CodeForm({ sorry, onCode }: Tries) {
  const [code, setCode] = useState('')
  const [big, small] = sorry ? SORRY[sorry] : ['Join a duel', 'Type the four letters on the big screen.']
  return (
    <main className="phone-page">
      <h1>{big}</h1>
      <p>{small}</p>
      {sorry !== 'offline' && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (isCode(code)) onCode(code)
          }}
        >
          <input
            aria-label="Four letters"
            value={code}
            maxLength={4}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
          />
          <button className="go" disabled={!isCode(code)}>
            Join
          </button>
        </form>
      )}
    </main>
  )
}

/** Before each half: what to do, and somewhere to try it. */
function Brief({ view, send }: { view: View; send: (act: Act) => void }) {
  const { live, who } = view
  const duel = live.duel!
  const hunting = duel.hunter === who
  const me = received(duel.squads[who])
  const them = received(duel.squads[who === 0 ? 1 : 0])
  const second = live.round >= HALF
  const ready = hunting ? view.ready.hunter : view.ready.runner
  const { map } = planDuel(live.seed, live.round)
  const [tryout] = useState(() => new Tryout(map))
  const turned = useUpright()
  return (
    <main className="phone-page brief">
      <header>
        <Buddy squad={me} size={56} captain gaze />
        <div>
          <h1>{hunting ? 'You hunt' : 'You steer'}</h1>
          <p>{second ? 'Swapped! Three more rounds.' : `You are ${me.name}.`}</p>
        </div>
        {!second && !ready && (
          <button className="quiet" onClick={() => send({ k: 'squad' })}>
            Change
          </button>
        )}
      </header>
      {hunting ? (
        <>
          <p>{`${them.name} will run in the dark. Catch them when the lights come back.`}</p>
          <ul className="moves">
            <li>
              <svg viewBox="0 0 60 44" aria-hidden="true">
                <circle cx="30" cy="22" r="18" />
                <circle cx="30" cy="22" r="8" className="small" />
              </svg>
              <span>
                <b>Hold</b> to set a trap. Smaller pays more.
              </span>
            </li>
            <li>
              <svg viewBox="0 0 60 44" aria-hidden="true">
                <path d="M6 22h48" className="rail" />
                <path d="M30 6v32" />
              </svg>
              <span>
                <b>Swipe</b> across a bridge to shut it.
              </span>
            </li>
            <li>
              <svg viewBox="0 0 60 44" aria-hidden="true">
                <circle cx="30" cy="22" r="7" className="late" />
                <path d="M30 4v5M30 35v5M12 22h5M43 22h5M17 9l4 4M39 31l4 4M17 35l4-4M39 13l4-4" className="late" />
              </svg>
              <span>
                <b>Tap</b> to light up a spot.
              </span>
            </li>
          </ul>
          <p>One of their footsteps may be a fake.</p>
        </>
      ) : (
        <>
          <p>{`Only your phone shows your squad in the dark. Keep them away from ${them.name}’s traps. Try it now.`}</p>
          <TryoutMap tryout={tryout} squad={me} turned={turned} />
          <Pad turned={turned} way={wayOf(map)} onLane={(way) => tryout.lane(way)} onMove={(move) => tryout.move(move)} />
        </>
      )}
      <button className="go" aria-pressed={ready} onClick={() => send({ k: 'ready' })}>
        {ready ? `Waiting for ${them.name}` : 'I’m ready'}
      </button>
    </main>
  )
}

function End({ view, send }: { view: View; send: (act: Act) => void }) {
  const { squads, scores } = view.live.duel!
  const tie = scores[0] === scores[1]
  const won = winnerOf(scores) === view.who
  const me = received(squads[view.who])
  return (
    <main className="phone-page">
      <Buddy squad={me} size={110} captain={won || tie} caught={!won && !tie} gaze />
      <h1>{tie ? 'Dead even' : won ? 'You win' : 'You lose'}</h1>
      <p className="end-score">
        {scores[view.who].toLocaleString('en-US')} <small>{`to ${scores[view.who === 0 ? 1 : 0].toLocaleString('en-US')}`}</small>
      </p>
      <button className="go" onClick={() => send({ k: 'again' })}>
        Play again
      </button>
      <p>You’ll swap who steers first.</p>
    </main>
  )
}

function Joined({ code, onLost }: { code: string; onLost: (why: No | 'offline') => void }) {
  const [view, setView] = useState<View | null>(null)
  const [up, setUp] = useState(false)
  const [host, setHost] = useState(true)
  const link = useRef<Link | null>(null)

  useEffect(() => {
    let gone = false
    let beat = 0
    let lock: { release: () => Promise<void> } | null = null
    void findRelay().then((relay) => {
      if (gone) return
      if (!relay) return onLost('offline')
      link.current = new Link(relay.url, {
        as: 'phone',
        code,
        key: phoneKey(),
        state: setUp,
        hear: (m) => {
          if (m.no) return onLost(m.no)
          if (m.host !== undefined) setHost(m.host)
          if (m.m) setView(m.m as View)
        },
      })
      beat = window.setInterval(() => link.current?.send({ m: { k: 'here' } }), HERE_MS)
    })
    // A steering player may not touch the screen for a while. Only secure pages may keep it on.
    const awake = () => {
      if (document.visibilityState !== 'visible') return
      void navigator.wakeLock?.request('screen').then(
        (l) => {
          if (gone) void l.release()
          else lock = l
        },
        () => {},
      )
    }
    awake()
    document.addEventListener('visibilitychange', awake)
    return () => {
      gone = true
      clearInterval(beat)
      document.removeEventListener('visibilitychange', awake)
      void lock?.release()
      link.current?.close()
    }
  }, [code, onLost])

  const send = useCallback((act: Act) => link.current?.send({ m: act }), [])

  if (!view || !up || !host)
    return (
      <main className="phone-page">
        <h1>{view ? 'Reconnecting' : 'Joining'}</h1>
        <p>{up && !host ? 'Waiting for the big screen.' : 'One moment.'}</p>
      </main>
    )
  const { live } = view
  const role = `${live.round >= HALF}${live.duel!.hunter}${live.seed}`
  if (view.over) return <End view={view} send={send} />
  if (live.phase === 'ready') return <Brief key={role} view={view} send={send} />
  return <PhoneStage key={role} view={view} send={send} />
}

/** What a phone shows after scanning the big screen. */
export function Phone({ code: given }: { code: string }) {
  const [code, setCode] = useState(isCode(given) ? given : '')
  const [sorry, setSorry] = useState<No | 'offline' | null>(null)
  const lost = useCallback((why: No | 'offline') => {
    setSorry(why)
    setCode('')
  }, [])
  if (!code) return <CodeForm sorry={sorry} onCode={setCode} />
  return <Joined key={code} code={code} onLost={lost} />
}
