/** Déplacement d'un élément ou de la sélection (SPECS §4). Aucun accès au DOM. */

import type { Collection, Selection } from './model'
import { boundsOf, settle, type Placed, type World } from './place'

/** Glisser un élément sélectionné déplace toute la sélection ; sinon, il se déplace seul. */
export function dragTargets(c: Collection, selection: Selection, grabbed: number): number[] {
  if (!selection.has(grabbed)) return [grabbed]
  return c.items.filter((it) => selection.has(it.id)).map((it) => it.id)
}

/** Ramène le décalage pour que les éléments déplacés ne sortent pas du monde. */
export function clampDelta(c: Collection, ids: readonly number[], world: World, dx: number, dy: number) {
  const set = new Set(ids)
  const b = boundsOf(c.items.filter((it) => set.has(it.id)), c.base)
  return {
    dx: Math.min(world.x1 - b.x1, Math.max(world.x0 - b.x0, dx)),
    dy: Math.min(world.y1 - b.y1, Math.max(world.y0 - b.y0, dy)),
  }
}

/** Pose les éléments déplacés : ils restent où on les lâche, et ceux qui gênent sont poussés à côté. */
export function drop(c: Collection, ids: readonly number[], world: World, dx: number, dy: number): Placed {
  const d = clampDelta(c, ids, world, dx, dy)
  const set = new Set(ids)
  const items = c.items.map((it) => (set.has(it.id) ? { ...it, x: it.x + d.dx, y: it.y + d.dy } : it))
  return settle({ ...c, items }, set, world)
}
