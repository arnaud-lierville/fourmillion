/** Souris, doigt, clavier (SPECS §4) : clic, lasso, déplacement, Entrée, Échap. */

import { boxLayout } from './box'
import { clampDelta, dragTargets } from './drag'
import { ItemIndex } from './grid'
import { extend } from './lasso'
import type { Point } from './model'
import type { Panel } from './panel'
import { toWorldPoint, type View } from './renderer'

/** En dessous (px), un glissement compte comme un clic. */
const CLICK_SLOP = 6
/** Tolérance du clic, en px : à la souris, au doigt. */
const CLICK_TOL = { mouse: 12, touch: 22 }
/** Taille à l'écran (px) en dessous de laquelle un élément ne se déplace pas : le geste trace un lasso. */
const MIN_DRAG = { mouse: 12, touch: 24 }
/** Pas du tracé du lasso, en px. */
const LASSO_STEP = 3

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
  /** Raccourcis de rangement rapide (a, z, e, r, t…), voir QUICK_KEYS. */
  quickKeys: boolean
}

/** Rangement rapide : a range jusqu'au rang 1, z jusqu'au rang 2, e jusqu'au rang 3… (lettre tapée, pas position). */
const QUICK_KEYS = 'azertyuiop'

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

  let down: { id: number; start: Point; world: Point; grab: number | null; touch: boolean; forceLasso: boolean; moved: boolean } | null = null

  const local = (e: PointerEvent): Point => {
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

  canvas.addEventListener('pointerdown', (e) => {
    if (down || (e.pointerType === 'mouse' && e.button !== 0)) return
    const start = local(e)
    const world = toWorldPoint(host.view(), start)
    const touch = e.pointerType !== 'mouse'
    const forceLasso = e.shiftKey
    down = { id: e.pointerId, start, world, grab: forceLasso ? null : grabbable(world, touch), touch, forceLasso, moved: false }
    canvas.setPointerCapture(e.pointerId)
  })

  canvas.addEventListener('pointermove', (e) => {
    const p = local(e)
    if (!down) {
      // Survol : une main sur ce qui se déplace, une croix ailleurs.
      if (e.pointerType === 'mouse') canvas.style.cursor = !e.shiftKey && grabbable(toWorldPoint(host.view(), p), false) !== null ? 'grab' : 'crosshair'
      return
    }
    if (e.pointerId !== down.id) return
    const view = host.view()
    const world = toWorldPoint(view, p)
    if (!down.moved) {
      if (Math.hypot(p.x - down.start.x, p.y - down.start.y) < CLICK_SLOP) return
      down.moved = true
      const panel = host.panel()
      if (down.grab !== null) {
        gesture.drag = { ids: dragTargets(panel.collection, panel.selection, down.grab), dx: 0, dy: 0 }
        canvas.style.cursor = 'grabbing'
        host.changed(true)
      } else {
        gesture.lasso = [down.world]
      }
    }
    if (gesture.drag) {
      const panel = host.panel()
      const d = clampDelta(panel.collection, gesture.drag.ids, panel.world, world.x - down.world.x, world.y - down.world.y)
      gesture.drag.dx = d.dx
      gesture.drag.dy = d.dy
      host.changed(false)
    } else if (gesture.lasso && extend(gesture.lasso, world, LASSO_STEP / view.scale)) {
      host.changed(false)
    }
  })

  const finish = (e: PointerEvent, cancelled: boolean) => {
    if (!down || e.pointerId !== down.id) return
    const panel = host.panel()
    const d = down
    down = null
    canvas.style.cursor = 'crosshair'
    if (cancelled) {
      const hadDrag = gesture.drag !== null
      gesture.lasso = null
      gesture.drag = null
      host.changed(hadDrag)
      return
    }
    if (!d.moved) {
      // Clic : l'élément le plus proche, dans la tolérance ; sinon, le vide vide la sélection.
      const tol = (d.touch ? CLICK_TOL.touch : CLICK_TOL.mouse) / host.view().scale
      const id = getIndex().nearest(d.world, tol)
      if (id === null) panel.clearSelection()
      else panel.toggle(id)
    } else if (gesture.drag) {
      const { ids, dx, dy } = gesture.drag
      gesture.drag = null
      panel.move(ids, dx, dy)
    } else if (gesture.lasso) {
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

  window.addEventListener('keydown', (e) => {
    const panel = host.panel()
    const quick = QUICK_KEYS.indexOf(e.key.toLowerCase())
    if (host.quickKeys && quick >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey && !gesture.lasso && !gesture.drag) {
      if (panel.groupAll(quick + 1)) host.changed(true)
    } else if (e.key === 'Enter') {
      if (panel.group() !== null) host.changed(true)
    } else if (e.key === 'Escape') {
      if (gesture.lasso) {
        gesture.lasso = null
        down = null
        host.changed(false)
      } else {
        panel.clearSelection()
        host.changed(true)
      }
    }
  })

  canvas.style.cursor = 'crosshair'
  return gesture
}
