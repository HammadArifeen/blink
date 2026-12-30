import type { Recipe } from '../game/custom.ts'
import { dropScores } from './scores.ts'

/** A player's squad and how it has done. Kept on this machine, like the scores. */
export type Made = Recipe & { at: number; faced: number; fooled: number }

export const MADE_KEY = 'blink.squads.v1'
/** As many as fit on the menu. */
export const SHELF = 9

export function readMade(): Made[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(MADE_KEY) ?? '[]')
    return Array.isArray(list) ? (list as Made[]) : []
  } catch {
    return []
  }
}

function write(list: Made[]) {
  try {
    localStorage.setItem(MADE_KEY, JSON.stringify(list))
  } catch {
    // Storage can be blocked. The squad still plays for this visit.
  }
}

/**
 * The squad that makes room when the shelf is full: the one that fooled fewest, once it has had a chance.
 * On a tie, the one more players saw through goes, then the oldest.
 */
export function leaver(list: Made[]): Made | null {
  if (list.length < SHELF) return null
  const tried = list.filter((m) => m.faced > 0)
  const from = tried.length ? tried : list
  return [...from].sort((a, b) => a.fooled - b.fooled || b.faced - a.faced || a.at - b.at)[0]
}

export function addMade(recipe: Recipe): Made[] {
  const now = readMade()
  const out = leaver(now)
  if (out) dropScores(out.id)
  const list = [{ ...recipe, at: Date.now(), faced: 0, fooled: 0 }, ...now.filter((m) => m !== out)]
  write(list)
  return list
}

export function countMeeting(id: string, fooled: boolean): Made[] {
  const list = readMade().map((m) => (m.id === id ? { ...m, faced: m.faced + 1, fooled: m.fooled + (fooled ? 1 : 0) } : m))
  write(list)
  return list
}

export const recordLine = (m: Made) => (m.faced ? `Fooled ${m.fooled} of ${m.faced}` : 'Nobody has tried yet')
