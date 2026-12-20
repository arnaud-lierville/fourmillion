/** Règle de rangement, regroupement des voisins, ouverture (SPECS §3). Aucun accès au DOM. */

import { boxLayout, toLocal, toWorld } from './box'
import { countByOrder, type Collection, type Item, type Point, type Rng, type Selection } from './model'

/** Inclinaison maximale d'une nouvelle boîte : ± 12°. */
export const MAX_TILT = (12 * Math.PI) / 180

/** Plus petit ordre non fini de la sélection (au moins b éléments sélectionnés), ou null. */
export function orderToProcess(c: Collection, selection: Selection): number | null {
  const counts = countByOrder(c.items.filter((it) => selection.has(it.id)))
  const k = counts.findIndex((n) => n >= c.base)
  return k < 0 ? null : k
}

export interface GroupResult {
  readonly collection: Collection
  readonly selection: Selection
  /** Ordre traité, ou null si rien n'a été rangé. */
  readonly order: number | null
  /** Les boîtes formées. */
  readonly boxes: readonly Item[]
}

/**
 * Range la sélection : avec les éléments du plus petit ordre non fini, forme autant de boîtes
 * complètes que possible, puis vide la sélection. Si tous les ordres sont finis, rien ne change
 * et la sélection est conservée. Les nouvelles boîtes sont posées au centre de leur contenu ;
 * écarter ce qui gêne revient à `place`.
 */
export function group(c: Collection, selection: Selection, rng: Rng): GroupResult {
  const order = orderToProcess(c, selection)
  if (order === null) return { collection: c, selection, order: null, boxes: [] }

  const chosen = c.items.filter((it) => selection.has(it.id) && it.order === order)
  const { groups } = clusters(chosen, c.base)
  let nextId = c.nextId
  const boxes = groups.map((members) => makeBox(nextId++, order + 1, members, c.base, rng))
  const boxed = new Set(groups.flat().map((it) => it.id))
  const items = [...c.items.filter((it) => !boxed.has(it.id)), ...boxes]
  return { collection: { ...c, items, nextId }, selection: new Set(), order, boxes }
}

/**
 * Partage des points en groupes de b voisins.
 * Les restes (moins de b) sont les plus éloignés du centre : souvent pris par mégarde au bord du lasso.
 * Puis, tant qu'il en reste, le point le plus excentré prend ses b − 1 plus proches voisins.
 */
export function clusters<T extends Point>(points: readonly T[], b: number): { groups: T[][]; rest: T[] } {
  const m = points.length
  const k = Math.floor(m / b)
  if (k === 0) return { groups: [], rest: [...points] }
  let cx = 0, cy = 0
  for (const p of points) { cx += p.x; cy += p.y }
  cx /= m; cy /= m
  const dist = points.map((p) => Math.hypot(p.x - cx, p.y - cy))
  // Du plus éloigné au plus proche ; à égalité, l'ordre d'origine.
  const byDist = points.map((_, i) => i).sort((i, j) => dist[j] - dist[i] || i - j)
  const restCount = m - k * b
  const rest = byDist.slice(0, restCount).map((i) => points[i])
  const pool = byDist.slice(restCount)
  const used = new Uint8Array(m)
  for (const i of byDist.slice(0, restCount)) used[i] = 1
  const near = nearestFinder(points, pool, used, b)

  const groups: T[][] = []
  let cursor = 0
  for (let g = 0; g < k; g++) {
    while (used[pool[cursor]]) cursor++
    const seed = pool[cursor]
    used[seed] = 1
    const members = [seed, ...near(seed, b - 1)]
    for (const i of members) used[i] = 1
    groups.push(members.map((i) => points[i]))
  }
  return { groups, rest }
}

/**
 * Recherche des plus proches voisins non utilisés, par une grille dont chaque case contient
 * environ b points : quelques cases suffisent en général, même pour 10 000 points.
 */
function nearestFinder(points: readonly Point[], pool: readonly number[], used: Uint8Array, b: number) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const i of pool) {
    const p = points[i]
    x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y)
  }
  const w = x1 - x0, h = y1 - y0, m = pool.length
  const cell = Math.max(Math.sqrt((w * h * b) / m), ((w + h) * b) / (2 * m), 1e-9)
  const cols = Math.floor(w / cell) + 1
  const rows = Math.floor(h / cell) + 1
  const buckets: number[][] = Array.from({ length: cols * rows }, () => [])
  const cellOf = (p: Point) => [Math.floor((p.x - x0) / cell), Math.floor((p.y - y0) / cell)]
  for (const i of pool) {
    const [c, r] = cellOf(points[i])
    buckets[r * cols + c].push(i)
  }

  return (seed: number, count: number): number[] => {
    const p = points[seed]
    const [sc, sr] = cellOf(p)
    const found: { i: number; d: number }[] = []
    const maxRing = Math.max(cols, rows)
    for (let ring = 0; ring <= maxRing; ring++) {
      for (let r = sr - ring; r <= sr + ring; r++) {
        if (r < 0 || r >= rows) continue
        const onEdge = r === sr - ring || r === sr + ring
        for (let c = sc - ring; c <= sc + ring; c += onEdge ? 1 : 2 * ring) {
          if (c >= 0 && c < cols) {
            for (const i of buckets[r * cols + c]) {
              if (!used[i]) found.push({ i, d: Math.hypot(points[i].x - p.x, points[i].y - p.y) })
            }
          }
          if (ring === 0) break
        }
      }
      // Tout point non encore examiné est à plus de ring × cell du germe.
      if (found.filter((f) => f.d <= ring * cell).length >= count) break
    }
    found.sort((a, b2) => a.d - b2.d || a.i - b2.i)
    return found.slice(0, count).map((f) => f.i)
  }
}

/**
 * Boîte posée au centre de ses éléments, inclinée au hasard. Chaque élément prend la place
 * de la grille qui correspond à sa position : lignes d'abord, puis le long de chaque ligne.
 */
function makeBox(id: number, order: number, members: readonly Item[], base: number, rng: Rng): Item {
  let x = 0, y = 0
  for (const it of members) { x += it.x; y += it.y }
  x /= members.length; y /= members.length
  const angle = (rng() * 2 - 1) * MAX_TILT
  const { horizontal, lines } = boxLayout(base, order)
  const local = members.map((it) => ({ it, p: toLocal({ x, y, angle }, it) }))
  const across = (q: Point) => (horizontal ? q.y : q.x)
  const along = (q: Point) => (horizontal ? q.x : q.y)
  local.sort((a, b) => across(a.p) - across(b.p))
  const children: Item[] = []
  let start = 0
  for (const len of lines) {
    const line = local.slice(start, start + len).sort((a, b) => along(a.p) - along(b.p))
    children.push(...line.map((l) => l.it))
    start += len
  }
  return { id, order, x, y, angle, children }
}

/** Disposition des éléments à l'ouverture : en désordre (par défaut) ou en grille. */
export type OpenLayout = 'scatter' | 'grid'

/** Part de la surface du nuage couverte par les éléments sortis en désordre. */
const SCATTER_DENSITY = 0.3

/**
 * Ouvre une boîte libre : ses b éléments sortent autour de son centre, en grille (avec l'inclinaison
 * de la boîte) ou en désordre (si `rng` est donné : au hasard dans un disque, sans se chevaucher,
 * chacun incliné au hasard). Renvoie la collection inchangée si l'élément n'est pas une boîte libre.
 */
export function openBox(c: Collection, id: number, rng?: Rng): Collection {
  const index = c.items.findIndex((it) => it.id === id)
  const box = c.items[index]
  if (!box || box.order === 0) return c
  let released: Item[]
  if (rng) {
    const points = scatterAround(box, c.base, rng)
    released = box.children.map((ch, i) => ({ ...ch, ...points[i], angle: ch.order === 0 ? 0 : (rng() * 2 - 1) * MAX_TILT }))
  } else {
    const { slots } = boxLayout(c.base, box.order)
    released = box.children.map((ch, i) => ({ ...ch, ...toWorld(box, slots[i]), angle: box.angle }))
  }
  const items = [...c.items.slice(0, index), ...released, ...c.items.slice(index + 1)]
  return { ...c, items }
}

/**
 * b points au hasard dans un disque centré sur la boîte, assez espacés pour que les éléments
 * (vus comme des disques de la taille de leur diagonale) ne se chevauchent pas.
 */
function scatterAround(box: Item, base: number, rng: Rng): Point[] {
  const child = boxLayout(base, box.order - 1)
  const d = Math.hypot(child.w, child.h) + 0.3
  // b disques de diamètre d couvrent SCATTER_DENSITY du disque de rayon `radius`.
  let radius = (d / 2) * Math.sqrt(base / SCATTER_DENSITY)
  for (;;) {
    const points: Point[] = []
    for (let attempt = 0; attempt < 400 && points.length < base; attempt++) {
      const a = rng() * 2 * Math.PI
      const r = Math.sqrt(rng()) * radius
      const p = { x: box.x + r * Math.cos(a), y: box.y + r * Math.sin(a) }
      if (points.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= d)) points.push(p)
    }
    if (points.length === base) return points
    radius *= 1.15
  }
}
