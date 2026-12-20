/**
 * Animation d'un état de collection au suivant (SPECS §7) : le modèle a déjà changé,
 * l'animation ne fait que le rejoindre. Le même calcul sert au rangement, à l'ouverture,
 * au déplacement, à annuler et à rétablir. Aucun accès au DOM.
 */

import { boxLayout, toWorld } from './box'
import type { Collection, Item, Point } from './model'

/** Durée d'une transition, en ms (moins de 600 ms). */
export const DURATION = 520

export interface Pose {
  readonly x: number
  readonly y: number
  readonly angle: number
  /** Agrandissement (1 = taille normale) et opacité. */
  readonly scale: number
  readonly alpha: number
}

/** Un élément animé : de `from` à `to`, entre les instants t0 et t1 (fractions de la durée). */
export interface Sprite {
  readonly item: Item
  readonly from: Pose
  readonly to: Pose
  readonly t0: number
  readonly t1: number
  /** Visible avant t0 (à sa pose de départ) et après t1 (à sa pose d'arrivée) ; oui par défaut. */
  readonly holdBefore?: boolean
  readonly holdAfter?: boolean
}

export interface Transition {
  readonly sprites: readonly Sprite[]
  /** Éléments libres du nouvel état dessinés par l'animation : le canevas fixe les omet. */
  readonly animated: ReadonlySet<number>
}

const pose = (it: Point & { angle: number }, scale = 1, alpha = 1): Pose => ({ x: it.x, y: it.y, angle: it.angle, scale, alpha })
const samePlace = (a: Pose, b: Pose) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9 && Math.abs(a.angle - b.angle) < 1e-9

/**
 * Pour chaque élément contenu (à toute profondeur) dans une boîte libre : la boîte libre qui le contient
 * et la place, dans cette boîte, de son ancêtre direct.
 */
function containers(c: Collection): Map<number, { box: Item; at: Point }> {
  const out = new Map<number, { box: Item; at: Point }>()
  const visit = (it: Item, box: Item, at: Point) => {
    out.set(it.id, { box, at })
    for (const ch of it.children) visit(ch, box, at)
  }
  for (const box of c.items) {
    if (box.order === 0) continue
    const { slots } = boxLayout(c.base, box.order)
    box.children.forEach((ch, i) => visit(ch, box, toWorld(box, slots[i])))
  }
  return out
}

/**
 * Transition de `a` à `b`. `shown` donne la pose affichée des éléments d'une animation en cours,
 * pour repartir de là où on les voit.
 */
export function transition(a: Collection, b: Collection, shown: ReadonlyMap<number, Pose> = new Map()): Transition {
  const inA = new Map(a.items.map((it) => [it.id, it]))
  const inB = new Map(b.items.map((it) => [it.id, it]))
  const ofA = containers(a)
  const ofB = containers(b)
  const sprites: Sprite[] = []
  const animated = new Set<number>()
  const start = (it: Item) => shown.get(it.id) ?? pose(it)

  for (const it of b.items) {
    const before = inA.get(it.id)
    if (before) {
      // Déplacé (poussé, posé, ou monde agrandi).
      const from = start(before)
      if (!samePlace(from, pose(it)) || from.alpha < 1 || from.scale !== 1) {
        sprites.push({ item: it, from, to: pose(it), t0: 0, t1: 1 })
        animated.add(it.id)
      }
      continue
    }
    const source = ofA.get(it.id)
    if (source && !inB.has(source.box.id)) {
      // Sorti d'une boîte qu'on ouvre : il part du centre de la boîte.
      sprites.push({ item: it, from: { ...pose(source.box), scale: 0.3, alpha: 0 }, to: pose(it), t0: 0.1, t1: 1 })
    } else {
      // Nouvelle boîte : elle se ferme une fois son contenu arrivé.
      sprites.push({ item: it, from: { ...pose(it), scale: 0.75, alpha: 0 }, to: pose(it), t0: 0.5, t1: 1 })
    }
    animated.add(it.id)
  }

  for (const it of a.items) {
    if (inB.has(it.id)) continue
    const target = ofB.get(it.id)
    if (target) {
      // Rangé : il glisse à sa place dans la boîte, puis disparaît quand elle se ferme.
      const inBox: Pose = { x: target.at.x, y: target.at.y, angle: target.box.angle, scale: 1, alpha: 1 }
      sprites.push({ item: it, from: start(it), to: inBox, t0: 0, t1: 0.55, holdAfter: false })
      sprites.push({ item: it, from: inBox, to: { ...inBox, scale: 0.6, alpha: 0 }, t0: 0.55, t1: 0.8, holdBefore: false })
    } else {
      // Boîte ouverte (ou élément disparu) : elle s'efface en s'ouvrant.
      sprites.push({ item: it, from: start(it), to: { ...pose(it), scale: 1.15, alpha: 0 }, t0: 0, t1: 0.35 })
    }
  }
  return { sprites, animated }
}

const smooth = (x: number) => x * x * (3 - 2 * x)
const mix = (a: number, b: number, f: number) => a + (b - a) * f

/** Pose d'un élément animé à l'instant t (fraction de la durée), ou null s'il n'est pas visible à cet instant. */
export function poseAt(s: Sprite, t: number): Pose | null {
  if (t < s.t0 && s.holdBefore === false) return null
  if (t >= s.t1 && s.holdAfter === false) return null
  const f = smooth(Math.min(1, Math.max(0, (t - s.t0) / (s.t1 - s.t0))))
  const alpha = mix(s.from.alpha, s.to.alpha, f)
  if (alpha <= 0.001) return null
  return {
    x: mix(s.from.x, s.to.x, f),
    y: mix(s.from.y, s.to.y, f),
    angle: mix(s.from.angle, s.to.angle, f),
    scale: mix(s.from.scale, s.to.scale, f),
    alpha,
  }
}

/** Poses affichées à l'instant t, par élément. */
export function posesAt(tr: Transition, t: number): Map<number, Pose> {
  const out = new Map<number, Pose>()
  for (const s of tr.sprites) {
    const p = poseAt(s, t)
    if (p) out.set(s.item.id, p)
  }
  return out
}
