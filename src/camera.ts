/**
 * Vue d'un cadre : échelle commune à tous les cadres (un objet a partout la même taille à l'écran),
 * zoom commun, déplacement propre à chaque cadre (SPECS §6). Aucun accès au DOM.
 */

import type { Point } from './model'
import type { World } from './place'

/** Du monde à l'écran : x écran = ox + x × scale. */
export interface View {
  readonly scale: number
  readonly ox: number
  readonly oy: number
}

/** Décalage en pixels du centre du monde par rapport au centre du cadre. */
export interface Pan {
  readonly x: number
  readonly y: number
}

export const NO_PAN: Pan = { x: 0, y: 0 }
/** Marge autour du monde en vue d'ensemble, en px. */
const PAD = 12
/** Zoom maximal : un objet mesure alors 90 px. */
export const MAX_OBJECT_PX = 90

export const toScreen = (v: View, p: Point): Point => ({ x: v.ox + p.x * v.scale, y: v.oy + p.y * v.scale })
export const toWorldPoint = (v: View, p: Point): Point => ({ x: (p.x - v.ox) / v.scale, y: (p.y - v.oy) / v.scale })

/** Échelle de la vue d'ensemble d'un cadre : son monde entier y tient. */
export function fitScale(world: World, w: number, h: number): number {
  return Math.max(1e-6, Math.min((w - 2 * PAD) / (world.x1 - world.x0), (h - 2 * PAD) / (world.y1 - world.y0)))
}

/** Zoom borné : de la vue d'ensemble (1) à un objet de MAX_OBJECT_PX. */
export function clampZoom(zoom: number, overview: number): number {
  return Math.min(Math.max(1, MAX_OBJECT_PX / overview), Math.max(1, zoom))
}

/** Le monde ne sort pas du cadre plus que nécessaire. */
export function clampPan(pan: Pan, world: World, w: number, h: number, scale: number): Pan {
  const mx = Math.max(0, ((world.x1 - world.x0) * scale - (w - 2 * PAD)) / 2)
  const my = Math.max(0, ((world.y1 - world.y0) * scale - (h - 2 * PAD)) / 2)
  return { x: Math.max(-mx, Math.min(mx, pan.x)), y: Math.max(-my, Math.min(my, pan.y)) }
}

export function viewOf(world: World, w: number, h: number, scale: number, pan: Pan): View {
  const p = clampPan(pan, world, w, h, scale)
  const cx = (world.x0 + world.x1) / 2, cy = (world.y0 + world.y1) / 2
  return { scale, ox: w / 2 + p.x - cx * scale, oy: h / 2 + p.y - cy * scale }
}

/** Déplacement après un zoom de rapport `ratio` autour du point (x, y) du cadre, qui reste en place. */
export function zoomPan(pan: Pan, w: number, h: number, ratio: number, x = w / 2, y = h / 2): Pan {
  return { x: x - w / 2 - ratio * (x - w / 2 - pan.x), y: y - h / 2 - ratio * (y - h / 2 - pan.y) }
}
