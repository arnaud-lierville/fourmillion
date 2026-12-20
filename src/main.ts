import './style.css'
import { bindInput } from './input'
import { createRng, drawN, MAX_BASE, MIN_BASE, MAX_TOTAL } from './model'
import { Panel } from './panel'
import { fitView, Renderer } from './renderer'

/**
 * Provisoire, en attendant les réglages (étape 4) : l'adresse peut fixer N, b et la graine,
 * par exemple ?n=347&b=10&seed=1. Sans rien, N est tiré jusqu'à 1 000, en base 10.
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
const view = () => fitView(panel.world, renderer.width, renderer.height)

let sceneDirty = true
let overlayDirty = true
let frame = 0
const schedule = () => {
  if (!frame) frame = requestAnimationFrame(draw)
}

const gesture = bindInput(overlayCanvas, {
  panel: () => panel,
  view,
  // Rangement rapide au clavier (a, z, e, r, t…) : en développement seulement pour l'instant.
  // Attention en production : il donne l'écriture de N d'un coup (SPECS §5).
  quickKeys: import.meta.env.DEV,
  changed: (scene) => {
    if (scene) sceneDirty = true
    overlayDirty = true
    schedule()
  },
})

function draw() {
  frame = 0
  const v = view()
  const drag = gesture.drag
  if (sceneDirty) {
    renderer.drawScene(panel.collection, panel.selection, panel.world, v, new Set(drag?.ids ?? []))
    sceneDirty = false
  }
  if (overlayDirty) {
    const ids = new Set(drag?.ids ?? [])
    const dragged = drag
      ? { items: panel.collection.items.filter((it) => ids.has(it.id)), base: panel.collection.base, dx: drag.dx, dy: drag.dy, selection: panel.selection }
      : null
    renderer.drawOverlay(v, gesture.lasso, dragged)
    overlayDirty = false
  }
}

new ResizeObserver(() => {
  renderer.resize()
  sceneDirty = overlayDirty = true
  schedule()
}).observe(document.querySelector('.stage')!)
schedule()
