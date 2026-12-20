/** Dispersion initiale, pose sans chevauchement, éléments poussés, agrandissement du monde (SPECS §6). Aucun accès au DOM. */

import { ItemIndex } from './grid'
import type { Collection, Item, Point, Rng } from './model'
import { bounds, insideRect, moveShape, overlaps, shapeOf, type Rect, type Shape } from './shape'

/** Le monde d'un cadre : rectangle en unités d'objet. */
export type World = Rect

/** Demi-écart minimal entre deux éléments. */
export const MARGIN = 0.08
/** Surface du monde par objet au départ : les objets couvrent environ 15 % du cadre. */
export const AREA_PER_OBJECT = Math.PI / 4 / 0.15
/** Plus petit côté du monde, pour que peu d'objets ne soient pas immenses. */
const MIN_SIDE = 24
/** Distance minimale entre deux objets au départ, de centre à centre. */
const SCATTER_DIST = 1.3
/** Agrandissement du monde quand il n'y a vraiment plus de place. */
const GROWTH = 1.15

/** Monde de N objets, aux proportions du cadre (largeur / hauteur). */
export function createWorld(n: number, aspect: number): World {
  let w = Math.sqrt(n * AREA_PER_OBJECT * aspect)
  let h = w / aspect
  const k = Math.max(1, MIN_SIDE / Math.min(w, h))
  w *= k; h *= k
  return { x0: 0, y0: 0, x1: w, y1: h }
}

export const worldWidth = (w: World) => w.x1 - w.x0
export const worldHeight = (w: World) => w.y1 - w.y0

/**
 * Agrandit le monde autour de son centre, et écarte les éléments du centre dans la même proportion :
 * à l'écran, rien ne bouge, tout rétrécit un peu (léger dézoom). Écarter ainsi ne crée aucun
 * chevauchement, et libère de la place partout à la fois.
 */
export function grow(c: Collection, w: World, k = GROWTH): Placed {
  const cx = (w.x0 + w.x1) / 2, cy = (w.y0 + w.y1) / 2
  const hw = (worldWidth(w) * k) / 2, hh = (worldHeight(w) * k) / 2
  const items = c.items.map((it) => ({ ...it, x: cx + (it.x - cx) * k, y: cy + (it.y - cy) * k }))
  return { collection: { ...c, items }, world: { x0: cx - hw, y0: cy - hh, x1: cx + hw, y1: cy + hh } }
}

/** N points au hasard, assez espacés : ni chevauchement ni alignement visible. */
export function scatter(n: number, world: World, rng: Rng): Point[] {
  const d = SCATTER_DIST
  const inset = 0.5 + MARGIN
  // Case de côté d / √2 : au plus un point par case, et un voisin trop proche est à moins de deux cases.
  const cell = d / Math.SQRT2
  const cols = Math.ceil(worldWidth(world) / cell) + 1
  const cells = new Map<number, Point>()
  const cellOf = (p: Point) => [Math.floor((p.x - world.x0) / cell), Math.floor((p.y - world.y0) / cell)]
  const points: Point[] = []
  const free = (p: Point) => {
    const [cx, cy] = cellOf(p)
    for (let i = cx - 2; i <= cx + 2; i++) for (let j = cy - 2; j <= cy + 2; j++) {
      const q = cells.get(j * cols + i)
      if (q && Math.hypot(q.x - p.x, q.y - p.y) < d) return false
    }
    return true
  }
  for (let k = 0; k < n; k++) {
    let placed = false
    for (let attempt = 0; attempt < 1000 && !placed; attempt++) {
      const p = {
        x: world.x0 + inset + rng() * (worldWidth(world) - 2 * inset),
        y: world.y0 + inset + rng() * (worldHeight(world) - 2 * inset),
      }
      if (free(p)) {
        const [cx, cy] = cellOf(p)
        cells.set(cy * cols + cx, p)
        points.push(p)
        placed = true
      }
    }
    if (!placed) throw new Error(`monde trop petit pour ${n} objets`)
  }
  return points
}

export interface Placed {
  readonly collection: Collection
  readonly world: World
}

/** Au-delà de cette part du monde couverte, on agrandit avant de chercher : la place manquerait. */
const MAX_DENSITY = 0.5
/** On ne cherche une place libre qu'à proximité : au-delà, le monde s'agrandit plutôt. */
const SEARCH_SIZES = 4
const SEARCH_MIN = 6

/**
 * Place libre la plus proche de `s`, à proximité seulement : des cercles de plus en plus grands
 * autour de sa position, en commençant du côté `away`. Null s'il n'y en a pas.
 */
function findFree(index: ItemIndex, s: Shape, world: World, away: number): Point | null {
  const size = 2 * Math.min(s.hw, s.hh)
  const step = Math.max(0.3 * size, 0.25)
  const maxR = SEARCH_SIZES * 2 * Math.max(s.hw, s.hh) + SEARCH_MIN
  for (let r = 0; r <= maxR; r += step) {
    const n = r === 0 ? 1 : Math.max(8, Math.ceil((2 * Math.PI * r) / step))
    for (let i = 0; i < n; i++) {
      // Du côté `away` d'abord, puis de part et d'autre en alternance.
      const k = i % 2 ? (i + 1) / 2 : -i / 2
      const a = away + (2 * Math.PI * k) / n
      const c = moveShape(s, s.x + r * Math.cos(a), s.y + r * Math.sin(a))
      if (insideRect(c, world) && !index.collides(c)) return { x: c.x, y: c.y }
    }
  }
  return null
}

/** Part du monde couverte par les éléments. */
function density(c: Collection, world: World): number {
  let area = 0
  for (const it of c.items) {
    const s = shapeOf(it, c.base, MARGIN)
    area += 4 * s.hw * s.hh
  }
  return area / (worldWidth(world) * worldHeight(world))
}

/** Essaie `attempt` ; s'il n'y a vraiment plus de place, agrandit le monde et recommence. */
function withRoom(c: Collection, world: World, attempt: (c: Collection, world: World) => Placed | null): Placed {
  for (;;) {
    if (density(c, world) <= MAX_DENSITY) {
      const r = attempt(c, world)
      if (r) return r
    }
    ;({ collection: c, world } = grow(c, world))
  }
}

/**
 * Pose les nouvelles boîtes : chacune au plus près du centre de ce qu'elle range, sans chevaucher
 * les autres nouvelles. Puis les éléments qui gênent sont poussés vers la place libre la plus proche.
 */
export function placeBoxes(c: Collection, boxIds: readonly number[], world: World): Placed {
  const ids = new Set(boxIds)
  return withRoom(c, world, (c, world) => {
    const fresh = new ItemIndex(c.base, MARGIN)
    const moved = new Map<number, Item>()
    for (const it of c.items) {
      if (!ids.has(it.id)) continue
      const p = findFree(fresh, shapeOf(it, c.base, MARGIN), world, 0)
      if (!p) return null
      const placed = { ...it, x: p.x, y: p.y }
      moved.set(it.id, placed)
      fresh.add(placed)
    }
    return trySettle({ ...c, items: c.items.map((it) => moved.get(it.id) ?? it) }, ids, world)
  })
}

/**
 * Les éléments `fixed` restent où ils sont ; ceux qui les chevauchent sont poussés,
 * un par un, vers la place libre la plus proche. Aucun autre élément ne bouge,
 * sauf si le monde doit s'agrandir.
 */
export function settle(c: Collection, fixed: ReadonlySet<number>, world: World): Placed {
  return withRoom(c, world, (c, world) => trySettle(c, fixed, world))
}

function trySettle(c: Collection, fixed: ReadonlySet<number>, world: World): Placed | null {
  const index = ItemIndex.of(c, MARGIN)
  const pushed = new Map<number, number>() // élément poussé → élément fixe qui le pousse
  for (const id of fixed) {
    const s = index.shapes.get(id)
    if (!s) continue
    for (const other of index.overlapping(s, id)) if (!fixed.has(other) && !pushed.has(other)) pushed.set(other, id)
  }
  if (pushed.size === 0) return { collection: c, world }
  for (const id of pushed.keys()) index.remove(id)
  const byId = new Map(c.items.map((it) => [it.id, it]))
  const moved = new Map<number, Item>()
  for (const [id, by] of [...pushed].sort((a, b) => a[0] - b[0])) {
    const it = byId.get(id)!
    const from = byId.get(by)!
    const p = findFree(index, shapeOf(it, c.base, MARGIN), world, Math.atan2(it.y - from.y, it.x - from.x))
    if (!p) return null
    const placed = { ...it, x: p.x, y: p.y }
    moved.set(id, placed)
    index.add(placed)
  }
  return { collection: { ...c, items: c.items.map((it) => moved.get(it.id) ?? it) }, world }
}

/** Premier chevauchement ou débordement trouvé, ou null : pour les tests. */
export function findOverlap(c: Collection, world: World): string | null {
  const index = new ItemIndex(c.base, 0)
  for (const it of c.items) {
    const s = shapeOf(it, c.base)
    if (!insideRect(s, world)) return `élément ${it.id} hors du monde`
    for (const other of index.overlapping(s)) {
      if (overlaps(s, index.shapes.get(other)!)) return `éléments ${it.id} et ${other} se chevauchent`
    }
    index.add(it)
  }
  return null
}

/** Rectangle englobant de plusieurs éléments. */
export function boundsOf(items: readonly Item[], base: number): Rect {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const it of items) {
    const b = bounds(shapeOf(it, base))
    x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1)
  }
  return { x0, y0, x1, y1 }
}
