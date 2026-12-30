import type { Recipe } from '../src/game/custom.ts'
import { PACES, ROUTES, isHabit, squadFrom } from '../src/game/custom.ts'
import { SQUADS } from '../src/game/squads.ts'

/** Every habit a player can build. */
export const RECIPES: Recipe[] = ROUTES.flatMap((r) =>
  PACES.filter((p) => isHabit(r.key, p.key)).map((p) => ({
    id: `${r.key}-${p.key}`,
    name: 'Paper Moths',
    by: 'ZED',
    shape: 'hex' as const,
    color: '#8a4fff',
    route: r.key,
    pace: p.key,
  })),
)
export const MADE = RECIPES.map(squadFrom)
/** Players' squads follow every rule that ours do. */
export const ALL = [...SQUADS, ...MADE]

export const seeds = Array.from({ length: 60 }, (_, i) => (i + 1) * 104729)
