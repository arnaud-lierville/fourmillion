/** Vue d'un cadre : vue d'ensemble, zoom, déplacement. Aucun accès au DOM. */

import type { Point } from './model'
import type { World } from './place'

/** Du monde à l'écran : x écran = ox + x × scale. */
export interface View {
  readonly scale: number
  readonly ox: number
  readonly oy: number
}

/** Zoom (1 = vue d'ensemble) et décalage en pixels du centre du monde par rapport au centre du cadre. */
export interface Camera {
  readonly zoom: number
  readonly panX: number
  readonly panY: number
}

export const OVERVIEW: Camera = { zoom: 1, panX: 0, panY: 0 }
/** Marge autour du monde en vue d'ensemble, en px. */
const PAD = 12
/** Zoom maximal : un objet mesure alors 90 px. */
const MAX_OBJECT_PX = 90

export const toScreen = (v: View, p: Point): Point => ({ x: v.ox + p.x * v.scale, y: v.oy + p.y * v.scale })
export const toWorldPoint = (v: View, p: Point): Point => ({ x: (p.x - v.ox) / v.scale, y: (p.y - v.oy) / v.scale })

/** Échelle de la vue d'ensemble : le monde entier dans le cadre. */
function fitScale(world: World, w: number, h: number) {
  return Math.max(1e-6, Math.min((w - 2 * PAD) / (world.x1 - world.x0), (h - 2 * PAD) / (world.y1 - world.y0)))
}

export function viewOf(world: World, w: number, h: number, cam: Camera): View {
  const scale = fitScale(world, w, h) * cam.zoom
  const cx = (world.x0 + world.x1) / 2, cy = (world.y0 + world.y1) / 2
  return { scale, ox: w / 2 + cam.panX - cx * scale, oy: h / 2 + cam.panY - cy * scale }
}

/** Le monde ne sort pas du cadre plus que nécessaire : décalage borné, zoom entre 1 et le maximum. */
export function clampCamera(cam: Camera, world: World, w: number, h: number): Camera {
  const fit = fitScale(world, w, h)
  const zoom = Math.min(Math.max(1, MAX_OBJECT_PX / fit), Math.max(1, cam.zoom))
  const scale = fit * zoom
  const mx = Math.max(0, ((world.x1 - world.x0) * scale - (w - 2 * PAD)) / 2)
  const my = Math.max(0, ((world.y1 - world.y0) * scale - (h - 2 * PAD)) / 2)
  return { zoom, panX: Math.max(-mx, Math.min(mx, cam.panX)), panY: Math.max(-my, Math.min(my, cam.panY)) }
}

/** Zoome de k autour du point (x, y) du cadre, qui reste sous le pointeur. */
export function zoomAt(cam: Camera, world: World, w: number, h: number, k: number, x: number, y: number): Camera {
  const next = clampCamera({ ...cam, zoom: cam.zoom * k }, world, w, h)
  const ratio = next.zoom / cam.zoom
  const panX = x - w / 2 - ratio * (x - w / 2 - cam.panX)
  const panY = y - h / 2 - ratio * (y - h / 2 - cam.panY)
  return clampCamera({ zoom: next.zoom, panX, panY }, world, w, h)
}

export function panBy(cam: Camera, world: World, w: number, h: number, dx: number, dy: number): Camera {
  return clampCamera({ ...cam, panX: cam.panX + dx, panY: cam.panY + dy }, world, w, h)
}
