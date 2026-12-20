import './style.css'
import { DURATION, poseAt, posesAt, transition, type Pose, type Transition } from './anim'
import { clampCamera, OVERVIEW, panBy, viewOf, zoomAt, type Camera } from './camera'
import { orderToProcess } from './group'
import { bindInput } from './input'
import { createRng, isFinished, MAX_BASE, MIN_BASE, MAX_TOTAL } from './model'
import { Panel } from './panel'
import { drawnOf, Renderer, type Drawn } from './renderer'
import { bindSettingsDialog, drawFor, loadSettings, needsRestart, saveSettings, type Settings } from './settings'
import { renderSelection, renderTally } from './tally'
import { setupTooltips } from './tooltip'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const storage = (() => { try { return localStorage } catch { return null } })()
let settings = loadSettings(storage)

/**
 * Pour le développement et les essais : l'adresse peut imposer N, b et la graine du premier tirage,
 * par exemple ?n=347&b=10&seed=1. Ces valeurs ne sont pas conservées.
 */
const params = new URLSearchParams(location.search)
const forced = {
  n: Number(params.get('n')) || null,
  base: Number(params.get('b')) || null,
  seed: Number(params.get('seed')) || null,
}

const renderer = new Renderer($('scene'), $('overlay'))
renderer.resize()
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')

const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]

/** Nouveau tirage : un nouveau N (ou le N précis) dans la base réglée. */
function createPanel(first = false): Panel {
  const seed = (first && forced.seed) || randomSeed()
  const base = first && forced.base ? Math.min(MAX_BASE, Math.max(MIN_BASE, forced.base)) : settings.base
  const n = first && forced.n ? Math.min(MAX_TOTAL, Math.max(1, forced.n)) : drawFor(settings, createRng(seed))
  const p = new Panel(n, base, renderer.width / Math.max(1, renderer.height), seed)
  p.openLayout = settings.openLayout
  p.onChange = animate
  return p
}

let panel: Panel
let camera: Camera = OVERVIEW
const size = () => [panel.world, renderer.width, renderer.height] as const
const view = () => viewOf(panel.world, renderer.width, renderer.height, clampCamera(camera, ...size()))

// --- Dessin et animations ---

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
  updateInterface()
}

/** Animation en cours : le modèle a déjà changé, elle ne fait que le rejoindre. */
let anim: { tr: Transition; start: number } | null = null
/** Poses de départ fournies par le geste (éléments lâchés là où on les voit). */
let pendingShown: Map<number, Pose> | null = null
const progress = (now: number) => (anim ? (now - anim.start) / DURATION : 1)

function animate(before: Panel['collection'], after: Panel['collection']) {
  const shown = anim ? posesAt(anim.tr, progress(performance.now())) : new Map<number, Pose>()
  if (pendingShown) for (const [id, p] of pendingShown) shown.set(id, p)
  pendingShown = null
  anim = reducedMotion.matches ? null : { tr: transition(before, after, shown), start: performance.now() }
  redraw(true)
}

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

// --- Interface : barre, tableau, compteur ---

const buttons = {
  new: $<HTMLButtonElement>('new'),
  restart: $<HTMLButtonElement>('restart'),
  group: $<HTMLButtonElement>('group'),
  undo: $<HTMLButtonElement>('undo'),
  redo: $<HTMLButtonElement>('redo'),
  overview: $<HTMLButtonElement>('overview'),
  reveal: $<HTMLButtonElement>('reveal'),
  fullscreen: $<HTMLButtonElement>('fullscreen'),
  settings: $<HTMLButtonElement>('settings'),
}
const tallyEl = $('tally')
const selectionEl = $('selection')
const announce = $('announce')
const tips = setupTooltips()

// Raccourcis dans les infobulles : ⌘ sur Mac, Ctrl ailleurs.
const mac = /Mac|iPhone|iPad/.test(navigator.platform)
buttons.undo.dataset.tip = `Annuler (${mac ? '⌘Z' : 'Ctrl+Z'})`
buttons.redo.dataset.tip = `Rétablir (${mac ? '⇧⌘Z' : 'Ctrl+Maj+Z'})`
if (!document.fullscreenEnabled) buttons.fullscreen.hidden = true

let wasFinished = false

function updateInterface() {
  const c = panel.collection
  const finished = isFinished(c)
  const revealed = settings.showN
  buttons.undo.disabled = !panel.canUndo
  buttons.redo.disabled = !panel.canRedo
  buttons.group.disabled = orderToProcess(c, panel.selection) === null
  buttons.restart.disabled = panel.atStart
  buttons.reveal.setAttribute('aria-pressed', String(revealed))
  buttons.reveal.dataset.tip = revealed ? 'Masquer N' : 'Afficher N'
  buttons.reveal.setAttribute('aria-label', buttons.reveal.dataset.tip)
  tips.refresh(buttons.reveal)

  tallyEl.hidden = !settings.tally
  if (settings.tally) renderTally(tallyEl, c, revealed, finished)
  if (settings.selectionCounter) renderSelection(selectionEl, c, panel.selection, revealed)
  else selectionEl.hidden = true

  // Fin de collection : signal discret, une seule fois par arrivée. N n'est jamais annoncé.
  if (finished && !wasFinished) {
    tallyEl.classList.remove('arrived')
    void tallyEl.offsetWidth
    tallyEl.classList.add('arrived')
    announce.textContent = settings.tally ? 'Collection finie : le tableau donne l’écriture de N.' : 'Collection finie.'
  }
  if (!finished) announce.textContent = ''
  wasFinished = finished
}

function newDraw(first = false) {
  panel = createPanel(first)
  camera = OVERVIEW
  anim = null
  wasFinished = isFinished(panel.collection)
  redraw(true)
}

const act = (done: boolean) => { if (done) redraw(true) }
buttons.new.addEventListener('click', () => newDraw())
buttons.restart.addEventListener('click', () => act(panel.restart()))
buttons.group.addEventListener('click', () => act(panel.group() !== null))
buttons.undo.addEventListener('click', () => act(panel.undo()))
buttons.redo.addEventListener('click', () => act(panel.redo()))
buttons.overview.addEventListener('click', () => { camera = OVERVIEW; redraw(true) })
buttons.reveal.addEventListener('click', () => applySettings({ ...settings, showN: !settings.showN }))
buttons.fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen()
})
document.addEventListener('fullscreenchange', () => {
  const on = document.fullscreenElement !== null
  buttons.fullscreen.setAttribute('aria-pressed', String(on))
  buttons.fullscreen.dataset.tip = on ? 'Quitter le plein écran' : 'Plein écran'
  buttons.fullscreen.setAttribute('aria-label', buttons.fullscreen.dataset.tip)
})

function applySettings(next: Settings) {
  const restart = needsRestart(settings, next)
  settings = next
  saveSettings(storage, settings)
  if (restart) newDraw()
  else {
    panel.openLayout = settings.openLayout
    redraw(false)
  }
}
const dialog = bindSettingsDialog($<HTMLDialogElement>('settings-dialog'), () => settings, applySettings)
buttons.settings.addEventListener('click', dialog.open)

// --- Gestes ---

const gesture = bindInput($('overlay'), {
  panel: () => panel,
  view,
  changed: redraw,
  zoomAt: (k, x, y) => { camera = zoomAt(clampCamera(camera, ...size()), ...size(), k, x, y); redraw(true) },
  panBy: (dx, dy) => { camera = panBy(clampCamera(camera, ...size()), ...size(), dx, dy); redraw(true) },
  overview: () => { camera = OVERVIEW; redraw(true) },
  dropping: (shown) => { pendingShown = shown },
  // Rangement rapide (a, z, e…) : il donne l'écriture de N d'un coup, donc seulement quand N est affiché
  // (et toujours en développement).
  quickKeys: () => import.meta.env.DEV || settings.showN,
})

new ResizeObserver(() => {
  renderer.resize()
  redraw(true)
}).observe(document.querySelector('.stage')!)

newDraw(true)
