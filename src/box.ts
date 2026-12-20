/** Grille interne et dimensions d'une boîte (SPECS §6). Aucun accès au DOM. */

import type { Point } from './model'

/** Diamètre d'un objet, unité du monde. */
export const OBJECT_SIZE = 1
/**
 * Écart entre deux éléments d'une boîte et marge intérieure : une part fixe (en diamètres d'objet)
 * plus une petite part du plus petit côté de l'élément. Une part proportionnelle trop grande
 * ferait exploser la taille des boîtes dans les petites bases (14 ordres en base 2).
 */
const GAP = [0.15, 0.03]
const PAD = [0.25, 0.04]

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

export interface BoxLayout {
  /** Largeur et hauteur, avant inclinaison. */
  readonly w: number
  readonly h: number
  /** Vrai si les lignes de la grille sont horizontales (ordres impairs), faux si verticales. */
  readonly horizontal: boolean
  readonly lines: readonly number[]
  /** Centre de chaque place, relatif au centre de la boîte, ligne après ligne. */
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

function compute(base: number, order: number): BoxLayout {
  const child = boxLayout(base, order - 1)
  // Le sens de la grille alterne d'un ordre à l'autre : les boîtes restent compactes.
  const horizontal = order % 2 === 1
  const lines = gridLines(base)
  // « Primaire » : le long d'une ligne ; « secondaire » : d'une ligne à la suivante.
  const cp = horizontal ? child.w : child.h
  const cs = horizontal ? child.h : child.w
  const unit = Math.min(child.w, child.h)
  const gap = GAP[0] + GAP[1] * unit
  const pad = PAD[0] + PAD[1] * unit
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
  const w = (horizontal ? primary : secondary) + 2 * pad
  const h = (horizontal ? secondary : primary) + 2 * pad
  return { w, h, horizontal, lines, slots }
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
