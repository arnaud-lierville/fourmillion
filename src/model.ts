/** Éléments, collection, tirage à graine, invariant. Aucun accès au DOM. */

export interface Point {
  readonly x: number
  readonly y: number
}

export interface Item extends Point {
  readonly id: number
  /** 0 pour un objet, k pour une boîte de b^k objets. */
  readonly order: number
  /** Inclinaison, en radians. Sans effet visible pour un objet. */
  readonly angle: number
  /** Les b éléments d'ordre juste en dessous, rangés dans l'ordre des places de la boîte ; vide pour un objet. */
  readonly children: readonly Item[]
}

/** Coordonnées du monde : un objet a un diamètre de 1. */
export interface Collection {
  readonly base: number
  readonly n: number
  /** Éléments libres. */
  readonly items: readonly Item[]
  /** Prochain identifiant disponible. */
  readonly nextId: number
}

/** Identifiants des éléments libres sélectionnés. */
export type Selection = ReadonlySet<number>

export const MIN_BASE = 2
export const MAX_BASE = 12
/** Nombre total d'objets, tous cadres confondus. */
export const MAX_TOTAL = 10000

/** Une collection de N objets libres, aux positions données. */
export function createCollection(base: number, points: readonly Point[]): Collection {
  if (!Number.isInteger(base) || base < MIN_BASE || base > MAX_BASE) throw new RangeError(`base invalide : ${base}`)
  const items = points.map((p, id) => createObject(id, p.x, p.y))
  return { base, n: items.length, items, nextId: items.length }
}

export function createObject(id: number, x: number, y: number): Item {
  return { id, order: 0, x, y, angle: 0, children: [] }
}

// --- Hasard ---

/** Nombre au hasard dans [0, 1[. */
export type Rng = () => number

/** Générateur à graine (mulberry32) : mêmes tirages pour la même graine. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Entier au hasard entre min et max inclus. */
export function randomInt(rng: Rng, min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1))
}

/** Plages de tirage : jusqu'à 100, 1 000 ou 10 000. */
export type DrawRange = 100 | 1000 | 3000 | 10000
export const DRAW_RANGES: readonly DrawRange[] = [100, 1000, 3000, 10000]
/** Bas de la tranche de chaque plage : 20 à 100, 101 à 1 000, 1 001 à 3 000, 3 001 à 10 000. */
const LOW: Record<DrawRange, number> = { 100: 20, 1000: 101, 3000: 1001, 10000: 3001 }

/**
 * Tire N dans la tranche de la plage, sans que le total des cadres dépasse MAX_TOTAL.
 * Si la limite tombe sous la tranche (4 cadres jusqu'à 10 000), on reprend la tranche du dessous.
 */
export function drawN(rng: Rng, range: DrawRange, panels = 1): number {
  const high = Math.min(range, Math.floor(MAX_TOTAL / panels))
  let low = LOW[range]
  for (const r of [...DRAW_RANGES].reverse()) if (low > high && LOW[r] <= high) low = LOW[r]
  return randomInt(rng, Math.min(low, high), high)
}

// --- Comptes et invariant ---

export function value(item: Item, base: number): number {
  return base ** item.order
}

/** Somme des b^ordre des éléments libres. */
export function total(c: Collection): number {
  return c.items.reduce((s, it) => s + value(it, c.base), 0)
}

/** Nombre d'éléments par ordre : counts[k] = nombre d'éléments d'ordre k. */
export function countByOrder(items: readonly Item[]): number[] {
  const counts: number[] = []
  for (const it of items) {
    while (counts.length <= it.order) counts.push(0)
    counts[it.order]++
  }
  return counts
}

/** Collection finie : moins de b éléments libres de chaque ordre. */
export function isFinished(c: Collection): boolean {
  return countByOrder(c.items).every((k) => k < c.base)
}

/**
 * Vérifie l'invariant (la somme des libres vaut N) et la structure :
 * chaque boîte contient b éléments de l'ordre juste en dessous, et chaque identifiant est unique.
 * Renvoie la première anomalie trouvée, ou null.
 */
export function checkCollection(c: Collection): string | null {
  if (total(c) !== c.n) return `somme ${total(c)} au lieu de ${c.n}`
  const seen = new Set<number>()
  const visit = (it: Item): string | null => {
    if (seen.has(it.id)) return `identifiant ${it.id} en double`
    if (it.id >= c.nextId) return `identifiant ${it.id} ≥ nextId`
    seen.add(it.id)
    if (it.order === 0) return it.children.length === 0 ? null : `objet ${it.id} avec contenu`
    if (it.children.length !== c.base) return `boîte ${it.id} avec ${it.children.length} éléments`
    for (const ch of it.children) {
      if (ch.order !== it.order - 1) return `boîte ${it.id} : élément d'ordre ${ch.order}`
      const err = visit(ch)
      if (err) return err
    }
    return null
  }
  for (const it of c.items) {
    const err = visit(it)
    if (err) return err
  }
  return null
}
