/** Dessin : canevas fixe (éléments, sélection) et canevas superposé (lasso, éléments déplacés). */

import { boxLayout } from './box'
import type { Collection, Item, Point, Selection } from './model'
import type { World } from './place'
import { toScreen, type View } from './camera'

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
export const CORNER = [0, 0.42, 0.2, 0.07, 0]
/** Fond de la scène (--bg) : les aplats des boîtes en sont un mélange opaque. */
const BG: RGB = [18, 21, 28]
const mixRGB = (a: RGB, b: RGB, f: number): RGB => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * f)) as RGB
/** Couleurs d'un ordre, pour l'interface : aplat opaque et trait. */
export function orderColors(order: number): { fill: string; stroke: string } {
  const c = colorOf(order)
  return { fill: rgba(order === 0 ? c : mixRGB(BG, c, 0.3)), stroke: rgba(c) }
}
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

/** Un élément à dessiner, à une pose donnée (position, inclinaison, agrandissement, opacité). */
export interface Drawn {
  readonly it: Item
  readonly x: number
  readonly y: number
  readonly angle: number
  readonly scale: number
  readonly alpha: number
  readonly selected: boolean
}

export const drawnOf = (it: Item, selected: boolean, dx = 0, dy = 0): Drawn =>
  ({ it, x: it.x + dx, y: it.y + dy, angle: it.angle, scale: 1, alpha: 1, selected })

export interface OverlayContent {
  /** Lasso en cours, en coordonnées du monde. */
  readonly lasso: readonly Point[] | null
  /** Éléments déplacés à la main, puis éléments animés. */
  readonly drawn: readonly Drawn[]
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

  /** Canevas fixe : bord du monde, éléments libres, sélection. Les éléments `hidden` sont déplacés ou animés. */
  drawScene(c: Collection, selection: Selection, world: World, view: View, hidden: ReadonlySet<number>) {
    const ctx = this.scene
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)
    this.useView(ctx, view)
    // Bord du cadre : discret, il dit seulement jusqu'où l'on peut poser.
    ctx.strokeStyle = 'rgba(56,65,84,0.9)'
    ctx.lineWidth = 1 / view.scale
    ctx.strokeRect(world.x0, world.y0, world.x1 - world.x0, world.y1 - world.y0)
    const list: Drawn[] = []
    for (const it of c.items) if (!hidden.has(it.id)) list.push(drawnOf(it, selection.has(it.id)))
    this.drawAll(ctx, list, c.base, view)
  }

  /** Canevas superposé : éléments déplacés ou animés, puis le lasso. */
  drawOverlay(view: View, base: number, content: OverlayContent) {
    const ctx = this.overlay
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    ctx.clearRect(0, 0, this.w, this.h)
    if (content.drawn.length) {
      this.useView(ctx, view)
      this.drawAll(ctx, content.drawn, base, view)
    }
    const lasso = content.lasso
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

  /** Boîtes d'abord, puis objets regroupés en quelques tracés ; ce qui est hors du cadre est sauté. */
  private drawAll(ctx: CanvasRenderingContext2D, list: readonly Drawn[], base: number, view: View) {
    const { scale } = view
    const x0 = -view.ox / scale, y0 = -view.oy / scale
    const x1 = (this.w - view.ox) / scale, y1 = (this.h - view.oy) / scale
    const dots = new Map<string, { xy: number[]; r: number; alpha: number; selected: boolean }>()
    const r0 = Math.max(0.5, MIN_DOT_PX / scale)
    for (const d of list) {
      const { w, h } = boxLayout(base, d.it.order)
      const reach = (Math.max(w, h) * d.scale) / 2 + 4 / scale
      if (d.x + reach < x0 || d.x - reach > x1 || d.y + reach < y0 || d.y - reach > y1) continue
      if (d.it.order > 0) {
        drawBox(ctx, d, base, scale)
        continue
      }
      const alpha = Math.round(d.alpha * 10) / 10
      const r = Math.max(r0 * d.scale, 0.3 / scale)
      const key = `${d.selected}|${alpha}|${Math.round(r * scale * 4)}`
      let batch = dots.get(key)
      if (!batch) dots.set(key, (batch = { xy: [], r, alpha, selected: d.selected }))
      batch.xy.push(d.x, d.y)
    }
    for (const b of dots.values()) {
      ctx.globalAlpha = b.alpha
      if (b.selected) {
        drawDots(ctx, b.xy, b.r + 2.5 / scale, rgba(ACCENT, 0.35))
        drawDots(ctx, b.xy, b.r, rgba(ACCENT))
      } else {
        drawDots(ctx, b.xy, b.r, rgba(OBJECT_COLOR))
      }
    }
    ctx.globalAlpha = 1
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
function drawBox(ctx: CanvasRenderingContext2D, b: Drawn, base: number, scale: number) {
  const { order } = b.it
  const { w, h } = boxLayout(base, order)
  const color = colorOf(order)
  const radius = (inset: number) => Math.max(0, CORNER[Math.min(order, 4)] * Math.min(w, h) - inset)
  ctx.save()
  ctx.translate(b.x, b.y)
  ctx.rotate(b.angle)
  if (b.scale !== 1) ctx.scale(b.scale, b.scale)
  ctx.globalAlpha = b.alpha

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
