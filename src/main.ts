import './style.css'
import { DURATION, poseAt, posesAt, transition, type Pose, type Transition } from './anim'
import { clampCamera, OVERVIEW, panBy, viewOf, zoomAt, type Camera } from './camera'
import { bindInput } from './input'
import { createRng, drawN, MAX_BASE, MIN_BASE, MAX_TOTAL } from './model'
import { Panel } from './panel'
import { drawnOf, Renderer, type Drawn } from './renderer'

/**
 * Provisoire, en attendant les réglages (étape 4) : l'adresse peut fixer N, b et la graine,
 * par exemple ?n=347&b=10&seed=1&ouverture=grille. Sans rien, N est tiré jusqu'à 1 000, en base 10.
 */
const params = new URLSearchParams(location.search)
const seed = Number(params.get('seed')) || crypto.getRandomValues(new Uint32Array(1))[0]
const base = Math.min(MAX_BASE, Math.max(MIN_BASE, Number(params.get('b')) || 10))
const n = Math.min(MAX_TOTAL, Math.max(1, Number(params.get('n')) || drawN(createRng(seed), 1000)))

const sceneCanvas = document.getElementById('scene') as HTMLCanvasElement
const overlayCanvas = document.getElementById('overlay') as HTMLCanvasElement
const renderer = new Renderer(sceneCanvas, overlayCanvas)
renderer.resize()

const panel = new Panel(n, base, renderer.width / Math.max(1, renderer.height), seed)
// Provisoire, jusqu'à la modale de réglages : ?ouverture=grille pour sortir le contenu en grille.
if (params.get('ouverture') === 'grille') panel.openLayout = 'grid'
let camera: Camera = OVERVIEW
const view = () => viewOf(panel.world, renderer.width, renderer.height, clampCamera(camera, panel.world, renderer.width, renderer.height))

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

let sceneDirty = true
let overlayDirty = true
let frame = 0
const schedule = () => {
  if (!frame) frame = requestAnimationFrame(draw)
}
const redraw = (scene: boolean) => {
  if (scene) sceneDirty = true
  overlayDirty = true
  schedule()
}

/** Animation en cours : le modèle a déjà changé, elle ne fait que le rejoindre. */
let anim: { tr: Transition; start: number } | null = null
/** Poses de départ fournies par le geste (éléments lâchés là où on les voit). */
let pendingShown: Map<number, Pose> | null = null
const progress = (now: number) => (anim ? (now - anim.start) / DURATION : 1)

panel.onChange = (before, after) => {
  const shown = anim ? posesAt(anim.tr, progress(performance.now())) : new Map<number, Pose>()
  if (pendingShown) for (const [id, p] of pendingShown) shown.set(id, p)
  pendingShown = null
  anim = reducedMotion.matches ? null : { tr: transition(before, after, shown), start: performance.now() }
  redraw(true)
}

const size = () => [panel.world, renderer.width, renderer.height] as const
const gesture = bindInput(overlayCanvas, {
  panel: () => panel,
  view,
  changed: redraw,
  zoomAt: (k, x, y) => { camera = zoomAt(clampCamera(camera, ...size()), ...size(), k, x, y); redraw(true) },
  panBy: (dx, dy) => { camera = panBy(clampCamera(camera, ...size()), ...size(), dx, dy); redraw(true) },
  overview: () => { camera = OVERVIEW; redraw(true) },
  dropping: (shown) => { pendingShown = shown },
  // Rangement rapide au clavier (a, z, e, r, t…) : en développement seulement pour l'instant.
  // Attention en production : il donne l'écriture de N d'un coup (SPECS §5).
  quickKeys: import.meta.env.DEV,
})

function draw(now: number) {
  frame = 0
  const v = view()
  const t = progress(now)
  if (anim && t >= 1) {
    anim = null
    sceneDirty = true
  }
  const drag = gesture.drag
  if (sceneDirty) {
    const hidden = new Set<number>(drag?.ids ?? [])
    if (anim) for (const id of anim.tr.animated) hidden.add(id)
    renderer.drawScene(panel.collection, panel.selection, panel.world, v, hidden)
    sceneDirty = false
  }
  if (overlayDirty || anim) {
    const drawn: Drawn[] = []
    if (anim) {
      for (const s of anim.tr.sprites) {
        const p = poseAt(s, t)
        if (p) drawn.push({ it: s.item, ...p, selected: panel.selection.has(s.item.id) })
      }
    }
    if (drag) {
      const ids = new Set(drag.ids)
      for (const it of panel.collection.items) if (ids.has(it.id)) drawn.push(drawnOf(it, panel.selection.has(it.id), drag.dx, drag.dy))
    }
    renderer.drawOverlay(v, panel.collection.base, { lasso: gesture.lasso, drawn })
    overlayDirty = false
  }
  if (anim) schedule()
}

new ResizeObserver(() => {
  renderer.resize()
  redraw(true)
}).observe(document.querySelector('.stage')!)
schedule()
