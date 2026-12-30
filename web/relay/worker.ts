import type { Peer } from '../src/net/room.ts'
import { Room, asked } from '../src/net/room.ts'

/** The online relay, on Cloudflare: one small object for each four-letter code. */

type Env = {
  ROOMS: { idFromName: (name: string) => unknown; get: (id: unknown) => { fetch: (r: Request) => Promise<Response> } }
  /** The websites that may use it, separated by spaces. */
  PAGES: string
}
type Socket = WebSocket & { accept: () => void }
declare const WebSocketPair: new () => { 0: Socket; 1: Socket }

const say = (status: number, text: string) => new Response(text, { status })

export class RoomObject {
  private room = new Room()

  async fetch(request: Request): Promise<Response> {
    const want = asked(new URL(request.url).searchParams)
    if (!want) return say(400, 'Bad address')
    const { 0: theirs, 1: ours } = new WebSocketPair()
    ours.accept()
    const peer: Peer = {
      send: (text) => {
        // The other side may be gone before its goodbye arrives.
        if (ours.readyState === 1) ours.send(text)
      },
      close: () => ours.close(1000),
    }
    const line = this.room.join(want.as, want.key, peer, want.wish)
    ours.addEventListener('message', (e) => line.hear(String(e.data)))
    ours.addEventListener('close', () => line.leave())
    ours.addEventListener('error', () => line.leave())
    return new Response(null, { status: 101, webSocket: theirs } as ResponseInit)
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.headers.get('upgrade') !== 'websocket') return say(426, 'Blink relay')
    if (!env.PAGES.split(' ').includes(request.headers.get('origin') ?? '')) return say(403, 'Not from here')
    const want = asked(new URL(request.url).searchParams)
    if (!want) return say(400, 'Bad address')
    return env.ROOMS.get(env.ROOMS.idFromName(want.code)).fetch(request)
  },
}
