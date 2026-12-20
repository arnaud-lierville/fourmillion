/** Emprise d'un élément dans le monde : cercle pour un objet, rectangle incliné pour une boîte. Aucun accès au DOM. */

import { boxLayout } from './box'
import type { Item, Point } from './model'

export interface Shape {
  readonly x: number
  readonly y: number
  readonly angle: number
  /** Demi-largeur et demi-hauteur ; pour un cercle, hw = hh = rayon. */
  readonly hw: number
  readonly hh: number
  readonly round: boolean
}

export interface Rect {
  readonly x0: number
  readonly y0: number
  readonly x1: number
  readonly y1: number
}

/** Emprise d'un élément, agrandie de `margin` tout autour. */
export function shapeOf(item: Item, base: number, margin = 0): Shape {
  const { w, h } = boxLayout(base, item.order)
  return { x: item.x, y: item.y, angle: item.angle, hw: w / 2 + margin, hh: h / 2 + margin, round: item.order === 0 }
}

export function moveShape(s: Shape, x: number, y: number): Shape {
  return { ...s, x, y }
}

export function bounds(s: Shape): Rect {
  if (s.round) return { x0: s.x - s.hw, y0: s.y - s.hw, x1: s.x + s.hw, y1: s.y + s.hw }
  const c = Math.abs(Math.cos(s.angle)), n = Math.abs(Math.sin(s.angle))
  const ex = c * s.hw + n * s.hh, ey = n * s.hw + c * s.hh
  return { x0: s.x - ex, y0: s.y - ey, x1: s.x + ex, y1: s.y + ey }
}

export function insideRect(s: Shape, r: Rect): boolean {
  const b = bounds(s)
  return b.x0 >= r.x0 && b.y0 >= r.y0 && b.x1 <= r.x1 && b.y1 <= r.y1
}

/** Point dans le repère de l'emprise. */
function local(s: Shape, p: Point): Point {
  const c = Math.cos(s.angle), n = Math.sin(s.angle)
  const dx = p.x - s.x, dy = p.y - s.y
  return { x: c * dx + n * dy, y: -n * dx + c * dy }
}

/** Distance d'un point à l'emprise : 0 à l'intérieur. */
export function distanceTo(s: Shape, p: Point): number {
  if (s.round) return Math.max(0, Math.hypot(p.x - s.x, p.y - s.y) - s.hw)
  const q = local(s, p)
  return Math.hypot(Math.max(0, Math.abs(q.x) - s.hw), Math.max(0, Math.abs(q.y) - s.hh))
}

export function contains(s: Shape, p: Point): boolean {
  return distanceTo(s, p) === 0
}

/** Les deux emprises se recouvrent-elles (contact exclu) ? */
export function overlaps(a: Shape, b: Shape): boolean {
  if (a.round && b.round) return Math.hypot(a.x - b.x, a.y - b.y) < a.hw + b.hw
  if (a.round) return distanceTo(b, a) < a.hw
  if (b.round) return distanceTo(a, b) < b.hw
  return !separated(a, b) && !separated(b, a)
}

/** Axes séparateurs : ceux des côtés de `a`. */
function separated(a: Shape, b: Shape): boolean {
  const c = Math.cos(a.angle), n = Math.sin(a.angle)
  const axes: [number, number, number][] = [[c, n, a.hw], [-n, c, a.hh]]
  const bc = Math.cos(b.angle), bn = Math.sin(b.angle)
  const dx = b.x - a.x, dy = b.y - a.y
  for (const [ax, ay, half] of axes) {
    const reach = b.hw * Math.abs(ax * bc + ay * bn) + b.hh * Math.abs(-ax * bn + ay * bc)
    if (Math.abs(ax * dx + ay * dy) >= half + reach) return true
  }
  return false
}
