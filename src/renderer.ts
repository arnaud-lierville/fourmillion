/** Dessin : canevas fixe (éléments, sélection) et canevas superposé (lasso, éléments déplacés). */

import { boxLayout, toWorld } from './box'
import type { Collection, Item, Point, Selection } from './model'
import type { World } from './place'

export type RGB = [number, number, number]

/** OKLCH → sRGB linéaire, sans écrêtage (repris du dépôt de référence). */
function linear(L: number, C: number, hue: number): RGB {
  const h = (hue * Math.PI) / 180
  const a = C * Math.cos(h), b = C * Math.sin(h)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

/** OKLCH → sRGB : une couleur trop vive perd de la chroma plutôt que de changer de teinte. */
function oklch(L: number, C: number, hue: number): RGB {
  const inGamut = (c: RGB) => c.every((x) => x >= 0 && x <= 1)
  let c = linear(L, C, hue)
  if (!inGamut(c)) {
    let lo = 0, hi = C
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2
      if (inGamut(linear(L, mid, hue))) lo = mid
      else hi = mid
    }
    c = linear(L, lo, hue)
  }
  const gamma = (x: number) => {
    const v = x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
    return Math.round(255 * Math.min(1, Math.max(0, v)))
  }
  return c.map(gamma) as RGB
}

/** Objets : sable clair. Boîtes : une teinte par ordre, en cycle ; le bleu reste à la sélection. */
const OBJECT_COLOR = oklch(0.9, 0.07, 85)
const BOX_COLORS: RGB[] = [
  oklch(0.8, 0.14, 155), // vert
  oklch(0.74, 0.15, 310), // violet
  oklch(0.78, 0.14, 55), // orange
  oklch(0.72, 0.16, 15), // rouge rosé
  oklch(0.82, 0.11, 200), // cyan
  oklch(0.85, 0.15, 115), // anis
]
const ACCENT: RGB = [138, 180, 255]

export const colorOf = (order: number): RGB => (order === 0 ? OBJECT_COLOR : BOX_COLORS[(order - 1) % BOX_COLORS.length])
const rgba = (c: RGB, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`

/** Arrondi des coins, en part du plus petit côté : barquette très arrondie, conteneur à coins droits. */
const CORNER = [0, 0.42, 0.2, 0.07, 0]
/** Taille à l'écran (px) en dessous de laquelle le contenu d'une boîte se simplifie. */
const MIN_CHILD_PX = 3
/** Rayon minimal d'un objet à l'écran (px) : en dessous, il disparaîtrait sur le fond sombre. */
const MIN_DOT_PX = 0.8

/** Du monde à l'écran : x écran = ox + x × scale. */
export interface View {
  readonly scale: number
  readonly ox: number
  readonly oy: number
}

/** Vue d'ensemble : le monde entier dans le cadre, centré. */
export function fitView(world: World, w: number, h: number, pad = 12): View {
  const ww = world.x1 - world.x0, wh = world.y1 - world.y0
  const scale = Math.max(1e-6, Math.min((w - 2 * pad) / ww, (h - 2 * pad) / wh))
  return { scale, ox: (w - ww * scale) / 2 - world.x0 * scale, oy: (h - wh * scale) / 2 - world.y0 * scale }
}

export const toScreen = (v: View, p: Point): Point => ({ x: v.ox + p.x * v.scale, y: v.oy + p.y * v.scale })
export const toWorldPoint = (v: View, p: Point): Point => ({ x: (p.x - v.ox) / v.scale, y: (p.y - v.oy) / v.scale })

/** Ce qu'il faut dessiner, à plat : boîtes (parents avant contenu), puis objets en un seul tracé. */
interface Batch {
  boxes: { it: Item; x: number; y: number; angle: number; full: boolean; selected: boolean }[]
  objects: number[]
  selectedObjects: number[]
}

export class Renderer {
  private w = 0
  private h = 0
  private dpr = 1
  private scene: CanvasRenderingContext2D
  private overlay: CanvasRenderingContext2D

  constructor(private sceneCanvas: HTMLCanvasElement, private overlayCanvas: HTMLCanvasElement) {
    this.scene = sceneCanvas.getContext('2d')!
    this.overlay = overlayCanvas.getContext('2d')!
  }

  get width() { return this.w }
  get height() { return this.h }

  resize() {
    this.dpr = window.devicePixelRatio || 1
    this.w = this.sceneCanvas.clientWidth
    this.h = this.sceneCanvas.clientHeight
    for (const c of [this.sceneCanvas, this.overlayCanvas]) {
      c.width = Math.round(this.w * this.dpr)
      c.height = Math.round(this.h * this.dpr)
    }
  }

  /** Canevas fixe : bord du monde, éléments libres, sélection. Les éléments `hidden` sont en cours de déplacement. */
  drawScene(c: Collection, selection: Selection, world: World, view: View, hidden: ReadonlySet<number>) {
    const ctx = this.scene
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)
    this.useView(ctx, view)
    // Bord du cadre : discret, il dit seulement jusqu'où l'on peut poser.
    ctx.strokeStyle = 'rgba(56,65,84,0.9)'
    ctx.lineWidth = 1 / view.scale
    ctx.strokeRect(world.x0, world.y0, world.x1 - world.x0, world.y1 - world.y0)
    this.drawItems(ctx, c.items.filter((it) => !hidden.has(it.id)), c.base, view.scale, selection)
  }

  /** Canevas superposé : éléments déplacés (décalés de dx, dy), puis le lasso. */
  drawOverlay(view: View, lasso: readonly Point[] | null, dragged: { items: Item[]; base: number; dx: number; dy: number; selection: Selection } | null) {
    const ctx = this.overlay
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)
    if (dragged) {
      this.useView(ctx, view)
      ctx.translate(dragged.dx, dragged.dy)
      ctx.globalAlpha = 0.9
      this.drawItems(ctx, dragged.items, dragged.base, view.scale, dragged.selection)
      ctx.globalAlpha = 1
    }
    if (lasso && lasso.length > 1) {
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
      const pts = lasso.map((p) => toScreen(view, p))
      ctx.beginPath()
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)))
      ctx.fillStyle = rgba(ACCENT, 0.08)
      ctx.fill()
      ctx.strokeStyle = rgba(ACCENT, 0.95)
      ctx.lineWidth = 2
      ctx.lineJoin = 'round'
      ctx.lineCap = 'round'
      ctx.stroke()
      // Le lasso se ferme tout seul : la fermeture est en pointillés.
      ctx.setLineDash([4, 5])
      ctx.beginPath()
      ctx.moveTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
      ctx.lineTo(pts[0].x, pts[0].y)
      ctx.strokeStyle = rgba(ACCENT, 0.6)
      ctx.stroke()
      ctx.setLineDash([])
    }
  }

  private useView(ctx: CanvasRenderingContext2D, v: View) {
    ctx.setTransform(this.dpr * v.scale, 0, 0, this.dpr * v.scale, this.dpr * v.ox, this.dpr * v.oy)
  }

  private drawItems(ctx: CanvasRenderingContext2D, items: readonly Item[], base: number, scale: number, selection: Selection) {
    const batch: Batch = { boxes: [], objects: [], selectedObjects: [] }
    for (const it of items) collect(batch, it, it.x, it.y, it.angle, base, scale, selection.has(it.id))
    for (const b of batch.boxes) drawBox(ctx, b, base, scale)
    const r = Math.max(0.5, MIN_DOT_PX / scale)
    drawDots(ctx, batch.objects, r, rgba(OBJECT_COLOR))
    if (batch.selectedObjects.length) {
      drawDots(ctx, batch.selectedObjects, r + 2.5 / scale, rgba(ACCENT, 0.35))
      drawDots(ctx, batch.selectedObjects, r, rgba(ACCENT))
    }
  }
}

/** Parcourt un élément et son contenu visible ; positions calculées sans transformation du canevas. */
function collect(batch: Batch, it: Item, x: number, y: number, angle: number, base: number, scale: number, selected: boolean) {
  if (it.order === 0) {
    ;(selected ? batch.selectedObjects : batch.objects).push(x, y)
    return
  }
  const child = boxLayout(base, it.order - 1)
  const full = Math.min(child.w, child.h) * scale < MIN_CHILD_PX
  batch.boxes.push({ it, x, y, angle, full, selected })
  if (full) return
  const { slots } = boxLayout(base, it.order)
  it.children.forEach((ch, i) => {
    const p = toWorld({ x, y, angle }, slots[i])
    collect(batch, ch, p.x, p.y, angle, base, scale, false)
  })
}

function drawDots(ctx: CanvasRenderingContext2D, xy: number[], r: number, color: string) {
  if (!xy.length) return
  ctx.fillStyle = color
  ctx.beginPath()
  for (let i = 0; i < xy.length; i += 2) {
    ctx.moveTo(xy[i] + r, xy[i + 1])
    ctx.arc(xy[i], xy[i + 1], r, 0, 2 * Math.PI)
  }
  ctx.fill()
}

/**
 * Une boîte : silhouette propre à l'ordre (proportions et coins), fond teinté, et autant de traits
 * de contour que l'ordre (4 au plus). Si son contenu est trop petit à l'écran, l'intérieur est plein.
 */
function drawBox(ctx: CanvasRenderingContext2D, b: Batch['boxes'][number], base: number, scale: number) {
  const { order } = b.it
  const { w, h } = boxLayout(base, order)
  const color = colorOf(order)
  const corner = (k: number, ww: number, hh: number) => Math.max(0, CORNER[Math.min(k, 4)] * Math.min(ww, hh))
  ctx.save()
  ctx.translate(b.x, b.y)
  ctx.rotate(b.angle)

  ctx.beginPath()
  ctx.roundRect(-w / 2, -h / 2, w, h, corner(order, w, h))
  ctx.fillStyle = rgba(color, 0.14)
  ctx.fill()

  // Contenu simplifié : l'intérieur, teinté de la couleur du contenu.
  if (b.full) {
    const child = boxLayout(base, order - 1)
    const inset = Math.min(w, h) * 0.08
    const iw = w - 2 * inset, ih = h - 2 * inset
    ctx.beginPath()
    ctx.roundRect(-iw / 2, -ih / 2, iw, ih, corner(order - 1, child.w, child.h) * 0.5)
    ctx.fillStyle = rgba(colorOf(order - 1), 0.45)
    ctx.fill()
  }

  // Traits de contour, de l'extérieur vers l'intérieur : 1 trait pour b, 2 pour b², … 4 au plus.
  const strokes = Math.min(order, 4)
  const lw = 1.4 / scale
  const room = (Math.min(w, h) * 0.18) / strokes
  const step = Math.min(3.2 / scale, room)
  ctx.lineWidth = Math.min(lw, step * 0.6)
  ctx.strokeStyle = rgba(color, 0.95)
  for (let k = 0; k < strokes; k++) {
    const inset = ctx.lineWidth / 2 + k * step
    const sw = w - 2 * inset, sh = h - 2 * inset
    if (sw <= 0 || sh <= 0) break
    ctx.beginPath()
    ctx.roundRect(-sw / 2, -sh / 2, sw, sh, Math.max(0, corner(order, w, h) - inset))
    ctx.stroke()
  }

  if (b.selected) {
    const out = 3 / scale
    ctx.beginPath()
    ctx.roundRect(-w / 2 - out, -h / 2 - out, w + 2 * out, h + 2 * out, corner(order, w, h) + out)
    ctx.lineWidth = 2.5 / scale
    ctx.strokeStyle = rgba(ACCENT)
    ctx.stroke()
    ctx.beginPath()
    ctx.roundRect(-w / 2, -h / 2, w, h, corner(order, w, h))
    ctx.fillStyle = rgba(ACCENT, 0.18)
    ctx.fill()
  }
  ctx.restore()
}
