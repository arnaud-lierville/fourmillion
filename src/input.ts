/**
 * Souris, doigt, clavier (SPECS §4) : clic, lasso, déplacement, ouverture, zoom et déplacement de la vue,
 * annuler, rétablir.
 */

import type { Pose } from './anim'
import { boxLayout } from './box'
import { toWorldPoint, type View } from './camera'
import { clampDelta, dragTargets } from './drag'
import { ItemIndex } from './grid'
import { extend } from './lasso'
import type { Point } from './model'
import type { Panel } from './panel'

/** En dessous (px), un glissement compte comme un clic. */
const CLICK_SLOP = 6
/** Tolérance du clic, en px : à la souris, au doigt. */
const CLICK_TOL = { mouse: 12, touch: 22 }
/** Taille à l'écran (px) en dessous de laquelle un élément ne se déplace pas : le geste trace un lasso. */
const MIN_DRAG = { mouse: 12, touch: 24 }
/** Pas du tracé du lasso, en px. */
const LASSO_STEP = 3
/** Délai maximal entre les deux clics d'un double-clic, en ms. */
const DOUBLE_MS = 400
/** Rangement rapide : a range jusqu'au rang 1, z jusqu'au rang 2, e jusqu'au rang 3… (lettre tapée, pas position). */
const QUICK_KEYS = 'azertyuiop'

export interface Gesture {
  /** Lasso en cours, en coordonnées du monde. */
  lasso: Point[] | null
  /** Déplacement en cours. */
  drag: { ids: number[]; dx: number; dy: number } | null
}

export interface InputHost {
  panel: () => Panel
  view: () => View
  /** Quelque chose a changé : `scene` si le canevas fixe doit être refait. */
  changed: (scene: boolean) => void
  /** Zoome de k autour du point (x, y) du cadre ; déplace la vue ; revient à la vue d'ensemble. */
  zoomAt: (k: number, x: number, y: number) => void
  panBy: (dx: number, dy: number) => void
  overview: () => void
  /** Juste avant de poser des éléments déplacés : là où on les voit, pour que l'animation parte de là. */
  dropping: (shown: Map<number, Pose>) => void
  /** Raccourcis de rangement rapide (a, z, e, r, t…) actifs en ce moment ? */
  quickKeys: () => boolean
}

type Mode = 'pending' | 'lasso' | 'drag' | 'pan'

/** Molette de souris à crans plutôt que pavé tactile : détection approchée (voir SPECS §4). */
function isMouseWheel(e: WheelEvent): boolean {
  if (e.deltaMode !== 0) return true
  if (e.deltaX !== 0) return false
  const legacy = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY
  // Un cran de molette vaut 120 ; un pavé tactile donne en général 3 fois le déplacement en pixels.
  if (typeof legacy === 'number' && legacy !== 0) return legacy % 120 === 0 && Math.abs(legacy) !== Math.abs(Math.round(3 * e.deltaY))
  return Number.isInteger(e.deltaY) && Math.abs(e.deltaY) >= 50
}

export function bindInput(canvas: HTMLCanvasElement, host: InputHost): Gesture {
  const gesture: Gesture = { lasso: null, drag: null }
  let index: ItemIndex | null = null
  let indexVersion = -1
  const getIndex = () => {
    const panel = host.panel()
    if (!index || indexVersion !== panel.version) {
      index = ItemIndex.of(panel.collection)
      indexVersion = panel.version
    }
    return index
  }

  /** Doigts posés, pour le pincement. */
  const touches = new Map<number, Point>()
  let pinch: { a: number; b: number; dist: number; mid: Point } | null = null
  /** Après un pincement, les doigts restants ne font plus rien jusqu'à ce qu'on les lève. */
  let ignoreUntilUp = false
  let down: { id: number; start: Point; last: Point; world: Point; grab: number | null; touch: boolean; mode: Mode } | null = null
  let lastClick: { time: number; at: Point; id: number | null } | null = null
  let spaceHeld = false

  const local = (e: MouseEvent): Point => {
    const r = canvas.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top }
  }

  /** Élément sous le pointeur, exactement, s'il est assez grand à l'écran pour être déplacé. */
  const grabbable = (world: Point, touch: boolean): number | null => {
    const idx = getIndex()
    const id = idx.at(world)
    if (id === null) return null
    const it = idx.items.get(id)!
    const { w, h } = boxLayout(host.panel().collection.base, it.order)
    return Math.max(w, h) * host.view().scale >= (touch ? MIN_DRAG.touch : MIN_DRAG.mouse) ? id : null
  }

  /** Abandonne le geste en cours, sans rien changer. */
  const abort = () => {
    const hadDrag = gesture.drag !== null
    gesture.lasso = null
    gesture.drag = null
    down = null
    host.changed(hadDrag)
  }

  const cursor = () => {
    canvas.style.cursor = spaceHeld ? 'grab' : 'crosshair'
  }

  canvas.addEventListener('pointerdown', (e) => {
    const p = local(e)
    if (e.pointerType === 'touch') {
      touches.set(e.pointerId, p)
      if (touches.size === 2) {
        // Un second doigt : le lasso ou le déplacement est abandonné, on zoome.
        abort()
        const [a, b] = [...touches.keys()]
        const pa = touches.get(a)!, pb = touches.get(b)!
        pinch = { a, b, dist: Math.hypot(pa.x - pb.x, pa.y - pb.y), mid: { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 } }
        return
      }
      if (touches.size > 2 || ignoreUntilUp) return
    }
    if (down) return
    let mode: Mode = 'pending'
    if (e.pointerType === 'mouse') {
      if (e.button === 1 || (e.button === 0 && spaceHeld)) mode = 'pan'
      else if (e.button !== 0) return
    }
    const world = toWorldPoint(host.view(), p)
    const touch = e.pointerType !== 'mouse'
    const grab = mode === 'pan' || e.shiftKey ? null : grabbable(world, touch)
    down = { id: e.pointerId, start: p, last: p, world, grab, touch, mode }
    if (mode === 'pan') canvas.style.cursor = 'grabbing'
    canvas.setPointerCapture(e.pointerId)
  })

  canvas.addEventListener('pointermove', (e) => {
    const p = local(e)
    if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, p)
    if (pinch) {
      if (e.pointerId !== pinch.a && e.pointerId !== pinch.b) return
      const pa = touches.get(pinch.a)!, pb = touches.get(pinch.b)!
      const dist = Math.hypot(pa.x - pb.x, pa.y - pb.y)
      const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }
      host.panBy(mid.x - pinch.mid.x, mid.y - pinch.mid.y)
      if (pinch.dist > 0) host.zoomAt(dist / pinch.dist, mid.x, mid.y)
      pinch = { ...pinch, dist, mid }
      return
    }
    if (!down) {
      // Survol : une main sur ce qui se déplace, une croix ailleurs.
      if (e.pointerType === 'mouse' && !spaceHeld) {
        canvas.style.cursor = !e.shiftKey && grabbable(toWorldPoint(host.view(), p), false) !== null ? 'grab' : 'crosshair'
      }
      return
    }
    if (e.pointerId !== down.id) return
    if (down.mode === 'pan') {
      host.panBy(p.x - down.last.x, p.y - down.last.y)
      down.last = p
      return
    }
    down.last = p
    const view = host.view()
    const world = toWorldPoint(view, p)
    if (down.mode === 'pending') {
      if (Math.hypot(p.x - down.start.x, p.y - down.start.y) < CLICK_SLOP) return
      const panel = host.panel()
      if (down.grab !== null) {
        down.mode = 'drag'
        gesture.drag = { ids: dragTargets(panel.collection, panel.selection, down.grab), dx: 0, dy: 0 }
        canvas.style.cursor = 'grabbing'
        host.changed(true)
      } else {
        down.mode = 'lasso'
        gesture.lasso = [down.world]
      }
    }
    if (down.mode === 'drag' && gesture.drag) {
      const panel = host.panel()
      const d = clampDelta(panel.collection, gesture.drag.ids, panel.world, world.x - down.world.x, world.y - down.world.y)
      gesture.drag.dx = d.dx
      gesture.drag.dy = d.dy
      host.changed(false)
    } else if (down.mode === 'lasso' && gesture.lasso && extend(gesture.lasso, world, LASSO_STEP / view.scale)) {
      host.changed(false)
    }
  })

  /** Clic ou toucher : sélection ; le second clic d'un double-clic ouvre la boîte (les deux clics s'annulent). */
  const click = (at: Point, world: Point, touch: boolean) => {
    const panel = host.panel()
    const tol = touch ? CLICK_TOL.touch : CLICK_TOL.mouse
    const id = getIndex().nearest(world, tol / host.view().scale)
    if (id === null) panel.clearSelection()
    else panel.toggle(id)
    const now = performance.now()
    const second = lastClick && now - lastClick.time < DOUBLE_MS && lastClick.id === id && Math.hypot(at.x - lastClick.at.x, at.y - lastClick.at.y) < tol
    if (second && id !== null) panel.open(id)
    lastClick = second ? null : { time: now, at, id }
  }

  const finish = (e: PointerEvent, cancelled: boolean) => {
    if (e.pointerType === 'touch') {
      touches.delete(e.pointerId)
      if (pinch && (e.pointerId === pinch.a || e.pointerId === pinch.b)) {
        pinch = null
        ignoreUntilUp = touches.size > 0
        return
      }
      if (touches.size === 0) ignoreUntilUp = false
    }
    if (!down || e.pointerId !== down.id) return
    const d = down
    if (cancelled) {
      abort()
      cursor()
      return
    }
    down = null
    cursor()
    const panel = host.panel()
    if (d.mode === 'pan') return
    if (d.mode === 'pending') {
      click(d.start, d.world, d.touch)
    } else if (d.mode === 'drag' && gesture.drag) {
      const { ids, dx, dy } = gesture.drag
      gesture.drag = null
      const set = new Set(ids)
      const shown = new Map<number, Pose>()
      for (const it of panel.collection.items) if (set.has(it.id)) shown.set(it.id, { x: it.x + dx, y: it.y + dy, angle: it.angle, scale: 1, alpha: 1 })
      host.dropping(shown)
      panel.move(ids, dx, dy)
    } else if (d.mode === 'lasso' && gesture.lasso) {
      extend(gesture.lasso, toWorldPoint(host.view(), local(e)), 0)
      const ids = getIndex().inPolygon(gesture.lasso)
      gesture.lasso = null
      // Le lasso ajoute à la sélection, puis tente le rangement.
      panel.addToSelection(ids)
      panel.group()
    }
    host.changed(true)
  }
  canvas.addEventListener('pointerup', (e) => finish(e, false))
  canvas.addEventListener('pointercancel', (e) => finish(e, true))

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault()
    const p = local(e)
    // Pincement du pavé tactile (ctrlKey) ou molette à crans : zoom. Glisser à deux doigts : déplacement.
    if (e.ctrlKey) host.zoomAt(Math.exp(-e.deltaY * 0.01), p.x, p.y)
    else if (isMouseWheel(e)) host.zoomAt(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 0.05 : 0.0015)), p.x, p.y)
    else host.panBy(-e.deltaX, -e.deltaY)
  }, { passive: false })

  window.addEventListener('keydown', (e) => {
    // La modale a ses propres touches ; un bouton ou un champ qui a le focus garde Entrée et Espace.
    if (document.querySelector('dialog[open]')) return
    const target = e.target instanceof Element ? e.target : null
    if (target?.closest('input, select, textarea') || ((e.key === 'Enter' || e.key === ' ') && target?.closest('button'))) return
    const panel = host.panel()
    const mod = e.ctrlKey || e.metaKey
    if (e.key === ' ') {
      e.preventDefault()
      if (!spaceHeld) { spaceHeld = true; if (!down) cursor() }
      return
    }
    if (mod && (e.key === 'z' || e.key === 'Z')) {
      e.preventDefault()
      if (gesture.lasso || gesture.drag) abort()
      if (e.shiftKey ? panel.redo() : panel.undo()) host.changed(true)
      return
    }
    if (mod && (e.key === 'y' || e.key === 'Y')) {
      e.preventDefault()
      if (panel.redo()) host.changed(true)
      return
    }
    if (mod || e.altKey) return
    const quick = QUICK_KEYS.indexOf(e.key.toLowerCase())
    if (quick >= 0 && host.quickKeys() && !gesture.lasso && !gesture.drag) {
      if (panel.groupAll(quick + 1)) host.changed(true)
    } else if (e.key === 'Enter') {
      if (panel.group() !== null) host.changed(true)
    } else if (e.key === 'Escape') {
      if (gesture.lasso || gesture.drag) abort()
      else {
        panel.clearSelection()
        host.changed(true)
      }
    } else if (e.key === '0') {
      host.overview()
    } else if (e.key === '+' || e.key === '=') {
      host.zoomAt(1.25, canvas.clientWidth / 2, canvas.clientHeight / 2)
    } else if (e.key === '-') {
      host.zoomAt(1 / 1.25, canvas.clientWidth / 2, canvas.clientHeight / 2)
    }
  })
  window.addEventListener('keyup', (e) => {
    if (e.key === ' ') {
      spaceHeld = false
      if (!down) cursor()
    }
  })
  window.addEventListener('blur', () => { spaceHeld = false })

  cursor()
  return gesture
}
