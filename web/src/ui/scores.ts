import type { Recording } from '../game/match.ts'

/** Scores live on this machine only, so the booth never needs a connection. */
export type Entry = { name: string; score: number; at: number; run?: Recording }

export const KEY = 'blink.scores.v1'
const KEEP = 5

export function readAll(): Record<string, Entry[]> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, Entry[]>
  } catch {
    return {}
  }
}

export const topScores = (squad: string): Entry[] => readAll()[squad] ?? []

export const makesBoard = (squad: string, score: number) => {
  const top = topScores(squad)
  return score > 0 && (top.length < KEEP || score > top[top.length - 1].score)
}

export function dropScores(squad: string) {
  const all = readAll()
  delete all[squad]
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Nothing was stored, so there is nothing to drop.
  }
}

export function saveScore(squad: string, name: string, score: number, run: Recording): Entry[] {
  const all = readAll()
  all[squad] = [...(all[squad] ?? []), { name, score, at: Date.now(), run }].sort((a, b) => b.score - a.score).slice(0, KEEP)
  try {
    localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // Storage can be blocked. The board still shows for this visit.
  }
  return all[squad]
}
