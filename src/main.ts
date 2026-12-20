import './style.css'
import { clampPan, clampZoom, zoomPan } from './camera'
import { maxOrder } from './emblems'
import { Frame, type FrameHost } from './frame'
import { QUICK_KEYS } from './input'
import { orderToProcess } from './group'
import { createRng, MAX_BASE, MAX_TOTAL, MIN_BASE } from './model'
import { Panel } from './panel'
import { baseOf, bindSettingsDialog, REVEALS, type Reveal, drawAll, drawOther, loadSettings, MAX_PANELS, needsRestart, saveSettings, type Settings } from './settings'
import { bindMenu } from './menu'
import { emblemIcon } from './tally'
import { shortName } from './text'
import { setLightPalette } from './renderer'
import { bindTheme } from './theme'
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
  hasFooter: () => settings.reveal !== 'off',
}

// --- Question d'accueil ---

/**
 * À chaque nouvelle partie (arrivée, nouveau tirage, nombre de cadres), une question au centre :
 * elle disparaît au premier geste ou à la première touche, sans bloquer ce geste.
 */
const questionEl = $('question')
function askQuestion() {
  const text = frames.length > 1 ? 'Qui a le plus d’œufs ?' : 'Combien y a-t-il d’œufs ?'
  questionEl.replaceChildren(Object.assign(document.createElement('span'), { textContent: text }))
  questionEl.classList.add('shown')
  host.announce(text)
}
function dismissQuestion() {
  questionEl.classList.remove('shown')
}
framesEl.addEventListener('pointerdown', dismissQuestion, { capture: true })
framesEl.addEventListener('wheel', dismissQuestion, { capture: true, passive: true })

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
  askQuestion()
  changed()
}

// --- Barre ---

const REVEAL_NAMES: Record<Reveal, string> = { off: 'rien', hidden: 'tableau à « ? »', phrase: 'phrase', table: 'tableau' }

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
  theme: $<HTMLButtonElement>('theme'),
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
  setLabel(buttons.reveal, `Voir : ${REVEAL_NAMES[settings.reveal]}`)
  for (const fr of frames) {
    fr.update({
      reveal: settings.reveal,
      selectionCounter: settings.selectionCounter,
      ownBase: !settings.sameBase,
      active: multi && fr === f,
    })
  }
}

/** Les boutons agissent sur le cadre actif. */
const onActive = (act: (p: Panel) => boolean) => () => {
  const f = active ?? frames[0]
  dismissQuestion()
  if (act(f.panel)) f.redraw(true)
}
buttons.new.addEventListener('click', () => newDraw())
buttons.restart.addEventListener('click', onActive((p) => p.restart()))
buttons.group.addEventListener('click', onActive((p) => p.group() !== null))
buttons.undo.addEventListener('click', onActive((p) => p.undo()))
buttons.redo.addEventListener('click', onActive((p) => p.redo()))
buttons.frames.addEventListener('click', () => setPanelCount((frames.length % MAX_PANELS) + 1))
buttons.overview.addEventListener('click', () => host.overview())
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

/** Mode clair ou sombre : la page par ses variables CSS, la scène par sa palette ; le bouton mène à l'autre mode. */
const theme = bindTheme(storage, (t) => {
  setLightPalette(t === 'light')
  setLabel(buttons.theme, t === 'light' ? 'Mode sombre' : 'Mode clair')
  for (const f of frames) f.recolor()
})
buttons.theme.addEventListener('click', () => theme.toggle())

/** Aide : une modale fixe, sans N ni nombre ; elle se ferme par la croix, Échap ou un clic à côté. */
const helpDialog = $<HTMLDialogElement>('help-dialog')
helpDialog.querySelector<HTMLElement>('[data-undo]')!.textContent = mac ? '⌘Z' : 'Ctrl+Z'
const openHelp = () => helpDialog.showModal()
$('help').addEventListener('click', openHelp)
helpDialog.addEventListener('click', (e) => { if (e.target === helpDialog) helpDialog.close() })

// --- Menus de la barre ---

/** Icônes des niveaux, reprises du bouton (une seule copie des tracés Lucide). */
const levelIcon = (level: Reveal) => buttons.reveal.querySelector(`.lvl-${level}`)!.outerHTML
const CHECK = '<svg class="check-mark" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg>'

/** « Voir » : rien, tableau à « ? », phrase ou tableau ; et le compteur de sélection. */
const revealMenu = bindMenu(
  buttons.reveal,
  $('reveal-menu'),
  () =>
    REVEALS.map(
      (level) =>
        `<button type="button" role="menuitemradio" aria-checked="${settings.reveal === level}" data-level="${level}">${levelIcon(level)}<span>${REVEAL_NAMES[level]}</span>${CHECK}</button>`,
    ).join('') +
    '<hr role="separator" />' +
    `<button type="button" role="menuitemcheckbox" aria-checked="${settings.selectionCounter}" data-counter>${CHECK}<span>Compteur de sélection</span></button>`,
  (item) => {
    if (item.dataset.counter !== undefined) {
      applySettings({ ...settings, selectionCounter: !settings.selectionCounter })
      return true
    }
    applySettings({ ...settings, reveal: item.dataset.level as Reveal })
  },
)

/**
 * « Tout ranger » : tous les rangs de la base du cadre actif, même ceux que son N n'atteint pas (sinon la liste
 * trahirait N). Noms courts, sans nombre (« jusqu'aux cartons »), sauf en base 2 où ils distinguent les lots.
 */
const groupMenu = bindMenu(
  buttons.groupAll,
  $('group-menu'),
  () => {
    const base = (active ?? frames[0]).panel.collection.base
    return Array.from({ length: maxOrder(base) }, (_, k) => {
      const order = k + 1
      return `<button type="button" role="menuitem" data-order="${order}">${emblemIcon(base, order)}<span>jusqu’aux ${shortName(order, base, 2)}</span><kbd>${QUICK_KEYS[k] ?? ''}</kbd></button>`
    }).join('')
  },
  (item) => onActive((p) => p.groupAll(Number(item.dataset.order)))(),
)

// --- Clavier : il agit sur le cadre actif ---

window.addEventListener('keydown', (e) => {
  // La modale a ses propres touches ; un champ garde les siennes ; un bouton qui a le focus garde Entrée et Espace.
  if (document.querySelector('dialog[open]') || revealMenu.isOpen() || groupMenu.isOpen()) return
  const target = e.target instanceof Element ? e.target : null
  if (target?.closest('input, select, textarea')) return
  if ((e.key === 'Enter' || e.key === ' ') && target?.closest('button')) return
  if (!['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) dismissQuestion()
  if (e.key === '?') {
    e.preventDefault()
    openHelp()
    return
  }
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
