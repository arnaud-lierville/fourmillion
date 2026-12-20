/** Dimensions d'une boîte fermée et grille de son contenu (SPECS §6). Aucun accès au DOM. */

import type { Point } from './model'

/** Diamètre d'un objet, unité du monde. */
export const OBJECT_SIZE = 1
/** Surface d'une boîte d'ordre k : BOX_AREA × r^k, avec r = √b, mais au moins MIN_GROWTH. */
const BOX_AREA = 2.5
const MIN_GROWTH = 1.6
/** Écart entre deux éléments sortis d'une boîte : une part fixe plus une petite part de leur taille. */
const GAP = [0.3, 0.05]

/**
 * Longueur de chaque ligne de la grille, la plus longue d'abord.
 * Grille exacte la plus proche du carré (5 × 2 pour 10, 4 × 3 pour 12, 3 × 3 pour 9),
 * ou deux lignes inégales pour 5, 7 et 11 (3 + 2, 4 + 3, 6 + 5).
 */
export function gridLines(base: number): number[] {
  let rows = Math.floor(Math.sqrt(base))
  while (base % rows !== 0) rows--
  if (rows === 1 && base > 3) return [Math.ceil(base / 2), Math.floor(base / 2)]
  return Array(rows).fill(base / rows)
}

/** Facteur de surface d'un ordre au suivant. */
export const growth = (base: number) => Math.max(Math.sqrt(base), MIN_GROWTH)

export interface BoxLayout {
  /** Largeur et hauteur de la boîte fermée, avant inclinaison. */
  readonly w: number
  readonly h: number
  /** Vrai si les lignes de la grille sont horizontales (ordres impairs), faux si verticales. */
  readonly horizontal: boolean
  readonly lines: readonly number[]
  /**
   * Grille du contenu, qui ne se voit pas : là où les éléments sortent à l'ouverture
   * (et d'où partira l'animation). Centre de chaque place, relatif au centre de la boîte, ligne après ligne.
   */
  readonly slots: readonly Point[]
}

const cache = new Map<string, BoxLayout>()

/** Disposition d'un élément d'ordre donné ; l'ordre 0 est un objet. */
export function boxLayout(base: number, order: number): BoxLayout {
  const key = `${base}:${order}`
  let layout = cache.get(key)
  if (!layout) {
    layout = order === 0 ? { w: OBJECT_SIZE, h: OBJECT_SIZE, horizontal: true, lines: [], slots: [] } : compute(base, order)
    cache.set(key, layout)
  }
  return layout
}

/**
 * Boîte fermée : sa silhouette suit la grille de son contenu (proportions), mais sa surface
 * ne vient pas du contenu : elle est multipliée par √b à chaque ordre.
 */
function compute(base: number, order: number): BoxLayout {
  const child = boxLayout(base, order - 1)
  // Le sens de la grille alterne d'un ordre à l'autre : les boîtes restent compactes.
  const horizontal = order % 2 === 1
  const lines = gridLines(base)
  // « Primaire » : le long d'une ligne ; « secondaire » : d'une ligne à la suivante.
  const cp = horizontal ? child.w : child.h
  const cs = horizontal ? child.h : child.w
  const gap = GAP[0] + GAP[1] * Math.min(child.w, child.h)
  const along = (n: number) => n * cp + (n - 1) * gap
  const primary = along(lines[0])
  const secondary = lines.length * cs + (lines.length - 1) * gap

  const slots: Point[] = []
  lines.forEach((len, i) => {
    const s = -secondary / 2 + i * (cs + gap) + cs / 2
    const start = -along(len) / 2 + cp / 2
    for (let j = 0; j < len; j++) {
      const p = start + j * (cp + gap)
      slots.push(horizontal ? { x: p, y: s } : { x: s, y: p })
    }
  })
  const aspect = horizontal ? primary / secondary : secondary / primary
  const area = BOX_AREA * growth(base) ** order
  const w = Math.sqrt(area * aspect)
  return { w, h: area / w, horizontal, lines, slots }
}

/** Passe d'un point relatif à la boîte (non inclinée) au monde. */
export function toWorld(box: Point & { angle: number }, local: Point): Point {
  const c = Math.cos(box.angle), s = Math.sin(box.angle)
  return { x: box.x + c * local.x - s * local.y, y: box.y + s * local.x + c * local.y }
}

/** Passe d'un point du monde au repère de la boîte (non inclinée). */
export function toLocal(box: Point & { angle: number }, p: Point): Point {
  const c = Math.cos(box.angle), s = Math.sin(box.angle)
  const dx = p.x - box.x, dy = p.y - box.y
  return { x: c * dx + s * dy, y: -s * dx + c * dy }
}
