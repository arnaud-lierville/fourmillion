import './style.css'
import { clampPan, clampZoom, zoomPan } from './camera'
import { maxOrder } from './emblems'
import { Frame, type FrameHost } from './frame'
import { QUICK_KEYS } from './input'
import { orderToProcess } from './group'
import { createRng, MAX_BASE, MAX_TOTAL, MIN_BASE } from './model'
import { Panel } from './panel'
import { baseOf, bindSettingsDialog, REVEALS, type Reveal, drawAll, drawOther, loadSettings, MAX_PANELS, needsRestart, saveSettings, type Settings } from './settings'
import { emblemIcon } from './tally'
import { orderName } from './text'
import { setupTooltips } from './tooltip'

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T
const storage = (() => { try { return localStorage } catch { return null } })()
let settings = loadSettings(storage)

/**
 * Pour le développement et les essais : l'adresse peut imposer N, b et la graine du premier tirage
 * (premier cadre), par exemple ?n=347&b=10&seed=1. Ces valeurs ne sont pas conservées.
 */
const params = new URLSearchParams(location.search)
const forced = { n: Number(params.get('n')) || null, base: Number(params.get('b')) || null, seed: Number(params.get('seed')) || null }

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)')
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
const framesEl = $('frames')
const announceEl = $('announce')

const frames: Frame[] = []
let active: Frame | null = null
/** Zoom commun : 1 = vue d'ensemble du cadre le plus contraint. */
let zoom = 1
let spaceHeld = false

/** Échelle de la vue d'ensemble : celle du cadre le plus contraint, pour qu'un objet ait partout la même taille. */
const overviewScale = () => Math.min(...frames.map((f) => f.fit()))
const scale = () => {
  const s0 = overviewScale()
  return s0 * clampZoom(zoom, s0)
}

function makePanel(n: number, base: number, aspect: number, seed = randomSeed()): Panel {
  const p = new Panel(n, base, aspect, seed)
  p.openLayout = settings.openLayout
  return p
}

// --- Dessin ---

let frame = 0
const schedule = () => {
  if (!frame) frame = requestAnimationFrame(draw)
}
function draw(now: number) {
  frame = 0
  let animating = false
  for (const f of frames) animating = f.draw(now) || animating
  if (animating) schedule()
}

let interfaceQueued = false
const changed = () => {
  schedule()
  if (!interfaceQueued) {
    interfaceQueued = true
    queueMicrotask(() => { interfaceQueued = false; updateInterface() })
  }
}

const host: FrameHost = {
  scale,
  zoomAt: (target, k, x, y) => {
    const s0 = overviewScale()
    const before = s0 * clampZoom(zoom, s0)
    zoom = clampZoom(zoom * k, s0)
    const ratio = (s0 * zoom) / before
    // Zoom commun : le point visé reste sous le pointeur dans ce cadre ; les autres gardent leur centre.
    for (const f of frames) {
      const p = f === target ? zoomPan(f.pan, f.width, f.height, ratio, x, y) : zoomPan(f.pan, f.width, f.height, ratio)
      f.pan = clampPan(p, f.panel.world, f.width, f.height, s0 * zoom)
      f.redraw(true)
    }
  },
  overview: () => {
    zoom = 1
    for (const f of frames) { f.pan = { x: 0, y: 0 }; f.redraw(true) }
  },
  activate: (f) => {
    if (active !== f) { active = f; changed() }
  },
  changed,
  spaceHeld: () => spaceHeld,
  reducedMotion: () => reducedMotion.matches,
  setBase: (f, base) => {
    const i = frames.indexOf(f)
    const bases = [...settings.bases]
    bases[i] = base
    settings = { ...settings, bases }
    saveSettings(storage, settings)
    // Même N, autre base : le cadre recommence.
    f.setPanel(makePanel(f.panel.collection.n, base, f.aspect))
    host.activate(f)
  },
  announce: (text) => { announceEl.textContent = text },
}

// --- Cadres ---

/** Disposition pour `count` cadres : les cadres en trop sont retirés, les autres se mesurent à nouveau. */
function layout(count: number) {
  framesEl.className = `frames n-${count}`
  while (frames.length > count) frames.pop()!.el.remove()
  for (const f of frames) f.resize()
}

/** Nouveau tirage : tous les cadres ensemble, pour garder leur lien (N différents, proches ou non). */
function newDraw(first = false) {
  const count = settings.panels
  layout(count)
  const seed = (first && forced.seed) || randomSeed()
  const ns = drawAll(settings, createRng(seed), count)
  if (first && forced.n) ns[0] = Math.min(Math.floor(MAX_TOTAL / count), Math.max(1, forced.n))
  for (let i = 0; i < count; i++) {
    const base = i === 0 && first && forced.base ? Math.min(MAX_BASE, Math.max(MIN_BASE, forced.base)) : baseOf(settings, i)
    const s = i === 0 ? seed : randomSeed()
    if (frames[i]) frames[i].setPanel(makePanel(ns[i], base, frames[i].aspect, s))
    else frames.push(new Frame(host, framesEl, (aspect) => makePanel(ns[i], base, aspect, s)))
  }
  afterLayout()
}

/**
 * Change le nombre de cadres : les collections encore affichées sont gardées, sauf celles qui
 * dépassent la nouvelle limite (10 000 objets en tout) : elles sont retirées au sort.
 */
function setPanelCount(count: number) {
  settings = { ...settings, panels: count }
  saveSettings(storage, settings)
  layout(count)
  const limit = Math.floor(MAX_TOTAL / count)
  const rng = createRng(randomSeed())
  const taken = frames.map((f) => f.panel.collection.n).filter((n) => n <= limit)
  const first = taken[0] ?? drawAll(settings, rng, count)[0]
  frames.forEach((f, i) => {
    if (f.panel.collection.n <= limit) return
    const n = i === 0 && !taken.length ? first : drawOther(settings, rng, count, first, taken)
    taken.push(n)
    f.setPanel(makePanel(n, baseOf(settings, i), f.aspect))
  })
  for (let i = frames.length; i < count; i++) {
    const n = taken.length ? drawOther(settings, rng, count, first, taken) : first
    taken.push(n)
    frames.push(new Frame(host, framesEl, (aspect) => makePanel(n, baseOf(settings, i), aspect)))
  }
  afterLayout()
}

function afterLayout() {
  zoom = 1
  for (const f of frames) { f.pan = { x: 0, y: 0 }; f.redraw(true) }
  if (!active || !frames.includes(active)) active = frames[0]
  changed()
}

// --- Barre ---

const REVEAL_NAMES: Record<Reveal, string> = { none: 'caché', phrase: 'phrase', table: 'tableau' }

const buttons = {
  new: $<HTMLButtonElement>('new'),
  restart: $<HTMLButtonElement>('restart'),
  frames: $<HTMLButtonElement>('frames-count'),
  group: $<HTMLButtonElement>('group'),
  groupAll: $<HTMLButtonElement>('group-all'),
  undo: $<HTMLButtonElement>('undo'),
  redo: $<HTMLButtonElement>('redo'),
  overview: $<HTMLButtonElement>('overview'),
  reveal: $<HTMLButtonElement>('reveal'),
  fullscreen: $<HTMLButtonElement>('fullscreen'),
  settings: $<HTMLButtonElement>('settings'),
}
const tips = setupTooltips()
const mac = /Mac|iPhone|iPad/.test(navigator.platform)
buttons.undo.dataset.tip = `Annuler (${mac ? '⌘Z' : 'Ctrl+Z'})`
buttons.redo.dataset.tip = `Rétablir (${mac ? '⇧⌘Z' : 'Ctrl+Maj+Z'})`
if (!document.fullscreenEnabled) buttons.fullscreen.hidden = true

const setLabel = (b: HTMLButtonElement, text: string) => {
  b.dataset.tip = text
  b.setAttribute('aria-label', text)
  tips.refresh(b)
}

function updateInterface() {
  const f = active ?? frames[0]
  if (!f) return
  const p = f.panel
  const multi = frames.length > 1
  buttons.undo.disabled = !p.canUndo
  buttons.redo.disabled = !p.canRedo
  buttons.group.disabled = orderToProcess(p.collection, p.selection) === null
  buttons.restart.disabled = p.atStart
  buttons.frames.dataset.count = String(frames.length)
  setLabel(buttons.frames, `Cadres : ${frames.length} (changer)`)
  buttons.reveal.dataset.level = settings.reveal
  setLabel(buttons.reveal, `N : ${REVEAL_NAMES[settings.reveal]} (changer)`)
  for (const fr of frames) {
    fr.update({
      reveal: settings.reveal,
      tally: settings.tally,
      selectionCounter: settings.selectionCounter,
      ownBase: !settings.sameBase,
      active: multi && fr === f,
    })
  }
}

/** Les boutons agissent sur le cadre actif. */
const onActive = (act: (p: Panel) => boolean) => () => {
  const f = active ?? frames[0]
  if (act(f.panel)) f.redraw(true)
}
buttons.new.addEventListener('click', () => newDraw())
buttons.restart.addEventListener('click', onActive((p) => p.restart()))
buttons.group.addEventListener('click', onActive((p) => p.group() !== null))
buttons.undo.addEventListener('click', onActive((p) => p.undo()))
buttons.redo.addEventListener('click', onActive((p) => p.redo()))
buttons.frames.addEventListener('click', () => setPanelCount((frames.length % MAX_PANELS) + 1))
buttons.overview.addEventListener('click', () => host.overview())
buttons.reveal.addEventListener('click', () =>
  applySettings({ ...settings, reveal: REVEALS[(REVEALS.indexOf(settings.reveal) + 1) % REVEALS.length] }),
)
buttons.fullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) void document.exitFullscreen()
  else void document.documentElement.requestFullscreen()
})
document.addEventListener('fullscreenchange', () => {
  const on = document.fullscreenElement !== null
  buttons.fullscreen.setAttribute('aria-pressed', String(on))
  setLabel(buttons.fullscreen, on ? 'Quitter le plein écran' : 'Plein écran')
})

function applySettings(next: Settings) {
  const restart = needsRestart(settings, next)
  settings = next
  saveSettings(storage, settings)
  if (restart) newDraw()
  else {
    for (const f of frames) f.panel.openLayout = settings.openLayout
    changed()
  }
}
const dialog = bindSettingsDialog($<HTMLDialogElement>('settings-dialog'), () => settings, applySettings)
buttons.settings.addEventListener('click', dialog.open)

// --- Tout ranger jusqu'à un rang (menu) ---

const menu = $<HTMLDivElement>('group-menu')
const menuItems = () => [...menu.querySelectorAll<HTMLButtonElement>('[role=menuitem]')]

/** Tous les rangs de la base du cadre actif, même ceux que son N n'atteint pas (sinon la liste trahirait N). */
function openMenu() {
  const f = active ?? frames[0]
  const base = f.panel.collection.base
  menu.innerHTML = Array.from({ length: maxOrder(base) }, (_, k) => {
    const order = k + 1
    const key = QUICK_KEYS[k] ?? ''
    return `<button type="button" role="menuitem" data-order="${order}">${emblemIcon(base, order)}<span>jusqu’aux ${orderName(order, base)}</span><kbd>${key}</kbd></button>`
  }).join('')
  menu.hidden = false
  buttons.groupAll.setAttribute('aria-expanded', 'true')
  menuItems()[0]?.focus()
}
function closeMenu(refocus = false) {
  if (menu.hidden) return
  menu.hidden = true
  buttons.groupAll.setAttribute('aria-expanded', 'false')
  if (refocus) buttons.groupAll.focus()
}
buttons.groupAll.addEventListener('click', () => (menu.hidden ? openMenu() : closeMenu()))
menu.addEventListener('click', (e) => {
  const item = (e.target as Element).closest<HTMLButtonElement>('[role=menuitem]')
  if (!item) return
  closeMenu(true)
  onActive((p) => p.groupAll(Number(item.dataset.order)))()
})
menu.addEventListener('keydown', (e) => {
  const items = menuItems()
  const i = items.indexOf(document.activeElement as HTMLButtonElement)
  const go = (j: number) => items[(j + items.length) % items.length]?.focus()
  if (e.key === 'ArrowDown') go(i + 1)
  else if (e.key === 'ArrowUp') go(i - 1)
  else if (e.key === 'Home') go(0)
  else if (e.key === 'End') go(items.length - 1)
  else if (e.key === 'Escape' || e.key === 'Tab') closeMenu(e.key === 'Escape')
  else return
  if (e.key !== 'Tab') e.preventDefault()
  e.stopPropagation()
})
document.addEventListener('pointerdown', (e) => {
  if (!(e.target as Element).closest('.menu-anchor')) closeMenu()
})

// --- Clavier : il agit sur le cadre actif ---

window.addEventListener('keydown', (e) => {
  // La modale a ses propres touches ; un champ garde les siennes ; un bouton qui a le focus garde Entrée et Espace.
  if (document.querySelector('dialog[open]') || !menu.hidden) return
  const target = e.target instanceof Element ? e.target : null
  if (target?.closest('input, select, textarea')) return
  if ((e.key === 'Enter' || e.key === ' ') && target?.closest('button')) return
  if (e.key === ' ') {
    e.preventDefault()
    if (!spaceHeld) { spaceHeld = true; for (const f of frames) f.input.refreshCursor() }
    return
  }
  const f = active ?? frames[0]
  if (f && f.input.handleKey(e)) e.preventDefault()
})
const releaseSpace = () => {
  if (!spaceHeld) return
  spaceHeld = false
  for (const f of frames) f.input.refreshCursor()
}
window.addEventListener('keyup', (e) => { if (e.key === ' ') releaseSpace() })
window.addEventListener('blur', releaseSpace)

new ResizeObserver(() => {
  for (const f of frames) f.resize()
}).observe(framesEl)

newDraw(true)
