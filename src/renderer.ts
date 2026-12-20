/** Dessin : canevas fixe (éléments, sélection) et canevas superposé (lasso, éléments déplacés). */

import { boxLayout } from './box'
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
/** Fond de la scène (--bg) : les aplats des boîtes en sont un mélange opaque. */
const BG: RGB = [18, 21, 28]
const mixRGB = (a: RGB, b: RGB, f: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * f)) as RGB
/** Emblème des boîtes fermées : icône Lucide « package » (ISC), recopiée de la source officielle, viewBox 24. */
const PACKAGE = [
  'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z',
  'M12 22V12',
  'M3.29 7 12 12 20.71 7', // <polyline points="3.29 7 12 12 20.71 7" />
  'M7.5 4.27l9 5.15', // « m7.5 4.27 9 5.15 » : un m initial est absolu, mais pas une fois les tracés mis bout à bout
].join(' ')
let packagePath: Path2D | null = null
/** Taille à l'écran (px) en dessous de laquelle l'emblème n'est plus dessiné. */
const MIN_EMBLEM_PX = 9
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

/** Ce qu'il faut dessiner : les boîtes, puis les objets en un seul tracé. */
interface Batch {
  boxes: { it: Item; selected: boolean }[]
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
    for (const it of items) {
      const selected = selection.has(it.id)
      if (it.order > 0) batch.boxes.push({ it, selected })
      else (selected ? batch.selectedObjects : batch.objects).push(it.x, it.y)
    }
    for (const b of batch.boxes) drawBox(ctx, b, base, scale)
    const r = Math.max(0.5, MIN_DOT_PX / scale)
    drawDots(ctx, batch.objects, r, rgba(OBJECT_COLOR))
    if (batch.selectedObjects.length) {
      drawDots(ctx, batch.selectedObjects, r + 2.5 / scale, rgba(ACCENT, 0.35))
      drawDots(ctx, batch.selectedObjects, r, rgba(ACCENT))
    }
  }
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
 * Une boîte fermée : silhouette propre à l'ordre (proportions et coins), aplat opaque de sa couleur,
 * autant de traits de contour que l'ordre (4 au plus), et l'emblème « package » au centre.
 * Rien de son contenu ne se voit.
 */
function drawBox(ctx: CanvasRenderingContext2D, b: Batch['boxes'][number], base: number, scale: number) {
  const { order } = b.it
  const { w, h } = boxLayout(base, order)
  const color = colorOf(order)
  const radius = (inset: number) => Math.max(0, CORNER[Math.min(order, 4)] * Math.min(w, h) - inset)
  ctx.save()
  ctx.translate(b.it.x, b.it.y)
  ctx.rotate(b.it.angle)

  ctx.beginPath()
  ctx.roundRect(-w / 2, -h / 2, w, h, radius(0))
  ctx.fillStyle = rgba(mixRGB(BG, color, b.selected ? 0.42 : 0.3))
  ctx.fill()

  // Traits de contour, de l'extérieur vers l'intérieur : 1 trait pour b, 2 pour b², … 4 au plus.
  const strokes = Math.min(order, 4)
  const room = (Math.min(w, h) * 0.2) / strokes
  const step = Math.min(3.4 / scale, room)
  ctx.lineWidth = Math.min(1.6 / scale, step * 0.6)
  ctx.strokeStyle = rgba(color)
  for (let k = 0; k < strokes; k++) {
    const inset = ctx.lineWidth / 2 + k * step
    const sw = w - 2 * inset, sh = h - 2 * inset
    if (sw <= 0 || sh <= 0) break
    ctx.beginPath()
    ctx.roundRect(-sw / 2, -sh / 2, sw, sh, radius(inset))
    ctx.stroke()
  }

  // Emblème : la même icône pour tous les ordres, elle dit seulement « boîte fermée ».
  const size = Math.min(w, h) * 0.5
  if (size * scale >= MIN_EMBLEM_PX) {
    packagePath ??= new Path2D(PACKAGE)
    const k = size / 24
    ctx.save()
    ctx.translate(-size / 2, -size / 2)
    ctx.scale(k, k)
    ctx.lineWidth = 2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = rgba(color, 0.85)
    ctx.stroke(packagePath)
    ctx.restore()
  }

  if (b.selected) {
    const out = 3 / scale
    ctx.beginPath()
    ctx.roundRect(-w / 2 - out, -h / 2 - out, w + 2 * out, h + 2 * out, radius(0) + out)
    ctx.lineWidth = 2.5 / scale
    ctx.strokeStyle = rgba(ACCENT)
    ctx.stroke()
  }
  ctx.restore()
}
