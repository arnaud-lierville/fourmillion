/** Tracé du lasso et appartenance. Aucun accès au DOM. */

import type { Point } from './model'

/** Le lasso se ferme tout seul : le dernier point rejoint le premier (règle pair-impair). */
export function inPolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

/** Ajoute un point au tracé s'il est assez loin du précédent : le tracé reste léger. */
export function extend(path: Point[], p: Point, minStep: number): boolean {
  const last = path[path.length - 1]
  if (last && Math.hypot(p.x - last.x, p.y - last.y) < minStep) return false
  path.push(p)
  return true
}
