export type Pt = { x: number; y: number }
export type Lane = 0 | 1 | 2
/** Stages run left to right: spawn, entry, middle, late, gate. */
export type Stage = 's' | 'e' | 'm' | 'l' | 'g'
export type NodeId = `${Stage}${Lane}`

export const WORLD = { w: 1000, h: 600 }

export type GameMap = {
  id: string
  name: string
  nodes: Record<NodeId, Pt>
  edges: [NodeId, NodeId][]
  /** Turned to run up the screen. */
  upright?: boolean
}

export const sizeOf = (map: GameMap) => (map.upright ? { w: WORLD.h, h: WORLD.w } : WORLD)

const LANE_EDGES: [NodeId, NodeId][] = ([0, 1, 2] as Lane[]).flatMap((i) => [
  [`s${i}`, `e${i}`] as [NodeId, NodeId],
  [`e${i}`, `m${i}`] as [NodeId, NodeId],
  [`m${i}`, `l${i}`] as [NodeId, NodeId],
  [`l${i}`, `g${i}`] as [NodeId, NodeId],
])

function nodes(cols: Record<Stage, [number, number][]>): Record<NodeId, Pt> {
  const out = {} as Record<NodeId, Pt>
  for (const stage of Object.keys(cols) as Stage[]) {
    cols[stage].forEach(([x, y], i) => {
      out[`${stage}${i as Lane}`] = { x, y }
    })
  }
  return out
}

export const MAPS: GameMap[] = [
  {
    id: 'skybridge',
    name: 'Skybridge',
    nodes: nodes({
      s: [[40, 110], [40, 300], [40, 490]],
      e: [[300, 110], [300, 300], [300, 490]],
      m: [[480, 110], [480, 300], [480, 490]],
      l: [[730, 110], [730, 300], [730, 490]],
      g: [[960, 110], [960, 300], [960, 490]],
    }),
    edges: [...LANE_EDGES, ['e0', 'e1'], ['e1', 'e2'], ['l0', 'l1'], ['l1', 'l2']],
  },
  {
    id: 'switchyard',
    name: 'Switchyard',
    nodes: nodes({
      s: [[40, 140], [40, 300], [40, 460]],
      e: [[300, 140], [300, 300], [300, 460]],
      m: [[500, 80], [500, 300], [500, 520]],
      l: [[760, 140], [760, 300], [760, 460]],
      g: [[960, 140], [960, 300], [960, 460]],
    }),
    edges: [...LANE_EDGES, ['e0', 'm1'], ['e2', 'm1'], ['m1', 'l0'], ['m1', 'l2']],
  },
  {
    id: 'halo',
    name: 'Halo',
    nodes: nodes({
      s: [[40, 200], [40, 300], [40, 400]],
      e: [[295, 125], [300, 300], [295, 475]],
      m: [[500, 60], [500, 300], [500, 540]],
      l: [[770, 130], [770, 300], [770, 470]],
      g: [[960, 200], [960, 300], [960, 400]],
    }),
    edges: [...LANE_EDGES, ['e0', 'e1'], ['e1', 'e2'], ['m0', 'm1'], ['m1', 'm2']],
  },
  {
    id: 'cascade',
    name: 'Cascade',
    nodes: nodes({
      s: [[40, 90], [40, 230], [40, 370]],
      e: [[300, 90], [300, 230], [300, 370]],
      m: [[520, 160], [520, 300], [520, 440]],
      l: [[740, 230], [740, 370], [740, 510]],
      g: [[960, 230], [960, 370], [960, 510]],
    }),
    edges: [...LANE_EDGES, ['e0', 'e1'], ['e1', 'e2'], ['l0', 'l1'], ['l1', 'l2']],
  },
  {
    id: 'hourglass',
    name: 'Hourglass',
    nodes: nodes({
      s: [[40, 90], [40, 300], [40, 510]],
      e: [[300, 90], [300, 300], [300, 510]],
      m: [[510, 210], [510, 300], [510, 390]],
      l: [[720, 90], [720, 300], [720, 510]],
      g: [[960, 90], [960, 300], [960, 510]],
    }),
    edges: [...LANE_EDGES, ['m0', 'm1'], ['m1', 'm2']],
  },
]

/** Which way a squad runs on screen: 1 is to the right. */
export const wayOf = (map: GameMap): 1 | -1 => (map.nodes.g0.x > map.nodes.s0.x ? 1 : -1)

/** Teams swap sides at half time, so the same map reads differently. */
export function flipMap(map: GameMap): GameMap {
  const flipped = {} as Record<NodeId, Pt>
  for (const id of Object.keys(map.nodes) as NodeId[]) {
    flipped[id] = { x: WORLD.w - map.nodes[id].x, y: map.nodes[id].y }
  }
  return { ...map, nodes: flipped }
}

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/** `shut` is a bridge nobody can cross. `lean` settles ties: 1 toward the first lane, -1 toward the last. */
function search(map: GameMap, from: NodeId, to: NodeId, shut?: [NodeId, NodeId], lean = 0): NodeId[] | null {
  const cost = new Map<NodeId, number>([[from, 0]])
  const prev = new Map<NodeId, NodeId>()
  const open = new Set<NodeId>([from])
  while (open.size) {
    let cur: NodeId | null = null
    for (const n of open) if (cur === null || cost.get(n)! < cost.get(cur)!) cur = n
    if (cur === null || cur === to) break
    open.delete(cur)
    for (const [a, b] of map.edges) {
      const next = a === cur ? b : b === cur ? a : null
      if (!next || (shut && shut.includes(a) && shut.includes(b))) continue
      const c = cost.get(cur)! + dist(map.nodes[cur], map.nodes[next]) + Number(next[1]) * lean * 0.01
      if (c < (cost.get(next) ?? Infinity) - 1e-6) {
        cost.set(next, c)
        prev.set(next, cur)
        open.add(next)
      }
    }
  }
  const path = [to]
  while (path[0] !== from) {
    const p = prev.get(path[0])
    if (!p) return null
    path.unshift(p)
  }
  return path
}

function shortest(map: GameMap, from: NodeId, to: NodeId): NodeId[] {
  const path = search(map, from, to)
  if (!path) throw new Error(`${map.id}: no route ${from} to ${to}`)
  return path
}

/** The shortest way on when a bridge is shut: to their own exit if they can still reach it, otherwise to any. */
export function detour(map: GameMap, from: NodeId, to: NodeId, shut: [NodeId, NodeId], lean: number): NodeId[] | null {
  const own = search(map, from, to, shut, lean)
  if (own) return own
  const others = (['g0', 'g1', 'g2'] as const).map((g) => search(map, from, g, shut, lean)).filter((p) => p !== null)
  return others.sort((a, b) => a.length - b.length)[0] ?? null
}

/** Flipping a map keeps its distances, so routes are shared by map id. */
const known = new Map<string, NodeId[]>()

/** Shortest walkable route through every waypoint, as points. */
export function route(map: GameMap, waypoints: NodeId[]): Pt[] {
  const key = `${map.id}:${waypoints.join()}`
  let ids = known.get(key)
  if (!ids) {
    ids = [waypoints[0]]
    for (let i = 1; i < waypoints.length; i++) ids.push(...shortest(map, waypoints[i - 1], waypoints[i]).slice(1))
    known.set(key, ids)
  }
  return ids.map((id) => map.nodes[id])
}

function gap(p: Pt, a: Pt, b: Pt): number {
  const len = (b.x - a.x) ** 2 + (b.y - a.y) ** 2
  const f = Math.min(1, Math.max(0, ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / len))
  return Math.hypot(p.x - a.x - (b.x - a.x) * f, p.y - a.y - (b.y - a.y) * f)
}

/** The lane a point is closest to on this map. */
export function laneOf(map: GameMap, p: Pt): Lane {
  const away = ([0, 1, 2] as Lane[]).map((l) => {
    const line = (['s', 'e', 'm', 'l', 'g'] as Stage[]).map((s) => map.nodes[`${s}${l}`])
    return Math.min(...line.slice(1).map((b, i) => gap(p, line[i], b)))
  })
  return away.indexOf(Math.min(...away)) as Lane
}
