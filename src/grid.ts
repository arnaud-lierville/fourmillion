/** Recherche rapide des éléments : clic, lasso, collisions. Aucun accès au DOM. */

import type { Collection, Item, Point } from './model'
import { bounds, contains, distanceTo, overlaps, shapeOf, type Rect, type Shape } from './shape'
import { inPolygon } from './lasso'

/** Côté d'une case, en unités du monde (un objet mesure 1). */
const CELL = 2
const OFFSET = 100000
const key = (ix: number, iy: number) => (ix + OFFSET) * 2 * OFFSET + (iy + OFFSET)

/** Grille de cases : chaque élément est inscrit dans toutes les cases que touche son rectangle englobant. */
export class SpatialGrid {
  private cells = new Map<number, number[]>()
  private rects = new Map<number, Rect>()

  insert(id: number, r: Rect) {
    this.rects.set(id, r)
    this.forCells(r, (k) => {
      const list = this.cells.get(k)
      if (list) list.push(id)
      else this.cells.set(k, [id])
    })
  }

  remove(id: number) {
    const r = this.rects.get(id)
    if (!r) return
    this.rects.delete(id)
    this.forCells(r, (k) => {
      const list = this.cells.get(k)!
      const i = list.indexOf(id)
      if (i >= 0) list.splice(i, 1)
    })
  }

  /** Identifiants dont le rectangle englobant touche r, chacun une fois. */
  query(r: Rect): number[] {
    const out = new Set<number>()
    this.forCells(r, (k) => {
      const list = this.cells.get(k)
      if (list) for (const id of list) out.add(id)
    })
    return [...out]
  }

  private forCells(r: Rect, f: (k: number) => void) {
    const x0 = Math.floor(r.x0 / CELL), x1 = Math.floor(r.x1 / CELL)
    const y0 = Math.floor(r.y0 / CELL), y1 = Math.floor(r.y1 / CELL)
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) f(key(ix, iy))
  }
}

/** Index des éléments libres d'une collection, avec leur emprise (agrandie de `margin`). */
export class ItemIndex {
  readonly shapes = new Map<number, Shape>()
  readonly items = new Map<number, Item>()
  private grid = new SpatialGrid()

  constructor(readonly base: number, readonly margin = 0, items: readonly Item[] = []) {
    for (const it of items) this.add(it)
  }

  static of(c: Collection, margin = 0) {
    return new ItemIndex(c.base, margin, c.items)
  }

  add(it: Item) {
    const s = shapeOf(it, this.base, this.margin)
    this.items.set(it.id, it)
    this.shapes.set(it.id, s)
    this.grid.insert(it.id, bounds(s))
  }

  remove(id: number) {
    this.items.delete(id)
    this.shapes.delete(id)
    this.grid.remove(id)
  }

  /** Éléments dont l'emprise recouvre s, sauf `except`. */
  overlapping(s: Shape, except?: number): number[] {
    return this.grid.query(bounds(s)).filter((id) => id !== except && overlaps(s, this.shapes.get(id)!))
  }

  collides(s: Shape, except?: number): boolean {
    for (const id of this.grid.query(bounds(s))) if (id !== except && overlaps(s, this.shapes.get(id)!)) return true
    return false
  }

  /** Élément sous le point exactement, ou null. */
  at(p: Point): number | null {
    for (const id of this.grid.query({ x0: p.x, y0: p.y, x1: p.x, y1: p.y })) if (contains(this.shapes.get(id)!, p)) return id
    return null
  }

  /** Élément le plus proche à moins de `tol`, ou null. */
  nearest(p: Point, tol: number): number | null {
    let best: number | null = null, bestD = tol
    for (const id of this.grid.query({ x0: p.x - tol, y0: p.y - tol, x1: p.x + tol, y1: p.y + tol })) {
      const d = distanceTo(this.shapes.get(id)!, p)
      if (d < bestD || (d === bestD && best === null)) { best = id; bestD = d }
    }
    return best
  }

  /** Éléments dont le centre est dans le polygone. */
  inPolygon(poly: readonly Point[]): number[] {
    if (poly.length < 3) return []
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
    for (const p of poly) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y) }
    // Le rectangle d'un élément contient son centre : s'il est dans le lasso, ce rectangle touche celui du lasso.
    return this.grid.query({ x0, y0, x1, y1 }).filter((id) => inPolygon(this.items.get(id)!, poly))
  }
}
