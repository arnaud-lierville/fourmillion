/** Réglages : valeurs, conservation dans le navigateur, modale (SPECS §7). */

import type { OpenLayout } from './group'
import { drawN, MAX_BASE, MAX_TOTAL, MIN_BASE, randomInt, type DrawRange, type Rng } from './model'

export type RangeChoice = DrawRange | 'exact'
export type Reveal = 'none' | 'phrase' | 'table'
export const REVEALS: readonly Reveal[] = ['none', 'phrase', 'table']
/** Tirage des cadres : indépendants, ou proches (même nombre de chiffres, écart faible ou deux chiffres échangés). */
export type DrawMode = 'independent' | 'near'
export const MAX_PANELS = 4

export interface Settings {
  /** Plage de tirage, ou un N précis. */
  readonly range: RangeChoice
  readonly exactN: number
  /** Ce qu'on voit de N : rien (tableau à « ? »), une phrase, ou le tableau avec tous ses nombres. */
  readonly reveal: Reveal
  readonly tally: boolean
  readonly selectionCounter: boolean
  readonly base: number
  readonly openLayout: OpenLayout
  /** Nombre de cadres, de 1 à 4. */
  readonly panels: number
  readonly sameBase: boolean
  /** Base de chaque cadre quand elles peuvent différer. */
  readonly bases: readonly number[]
  readonly drawMode: DrawMode
}

export const DEFAULTS: Settings = {
  range: 1000,
  exactN: 347,
  reveal: 'none',
  tally: true,
  selectionCounter: true,
  base: 10,
  openLayout: 'scatter',
  panels: 1,
  sameBase: true,
  bases: [10, 10, 10, 10],
  drawMode: 'independent',
}

const KEY = 'fourmillion.settings'

const clampInt = (v: unknown, min: number, max: number, fallback: number) =>
  typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : fallback

/** Réglages lus d'une valeur quelconque : chaque champ invalide reprend sa valeur par défaut. */
export function parseSettings(raw: unknown): Settings {
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const bool = (k: keyof Settings) => (typeof o[k] === 'boolean' ? (o[k] as boolean) : (DEFAULTS[k] as boolean))
  return {
    range: o.range === 100 || o.range === 1000 || o.range === 10000 || o.range === 'exact' ? o.range : DEFAULTS.range,
    exactN: clampInt(o.exactN, 1, MAX_TOTAL, DEFAULTS.exactN),
    // Ancien réglage « Afficher N » : oui devient le tableau.
    reveal: REVEALS.includes(o.reveal as Reveal) ? (o.reveal as Reveal) : o.showN === true ? 'table' : DEFAULTS.reveal,
    tally: bool('tally'),
    selectionCounter: bool('selectionCounter'),
    base: clampInt(o.base, MIN_BASE, MAX_BASE, DEFAULTS.base),
    openLayout: o.openLayout === 'grid' || o.openLayout === 'scatter' ? o.openLayout : DEFAULTS.openLayout,
    panels: clampInt(o.panels, 1, MAX_PANELS, DEFAULTS.panels),
    sameBase: bool('sameBase'),
    bases: DEFAULTS.bases.map((d, i) => clampInt(Array.isArray(o.bases) ? o.bases[i] : undefined, MIN_BASE, MAX_BASE, d)),
    drawMode: o.drawMode === 'near' || o.drawMode === 'independent' ? o.drawMode : DEFAULTS.drawMode,
  }
}

export function loadSettings(storage: Pick<Storage, 'getItem'> | null): Settings {
  try {
    return parseSettings(JSON.parse(storage?.getItem(KEY) ?? 'null'))
  } catch {
    return DEFAULTS
  }
}

export function saveSettings(storage: Pick<Storage, 'setItem'> | null, s: Settings) {
  try {
    storage?.setItem(KEY, JSON.stringify(s))
  } catch {
    // Stockage indisponible (navigation privée…) : les réglages durent le temps de la page.
  }
}

/** Base du cadre i. */
export const baseOf = (s: Settings, i: number) => (s.sameBase ? s.base : s.bases[i])

/** Changer N, la base ou le mode de tirage recommence les cadres (tous : leurs N sont liés). */
export function needsRestart(a: Settings, b: Settings): boolean {
  if (a.range !== b.range || a.drawMode !== b.drawMode) return true
  if (a.range === 'exact' && a.exactN !== b.exactN) return true
  for (let i = 0; i < Math.max(a.panels, b.panels); i++) if (baseOf(a, i) !== baseOf(b, i)) return true
  return false
}

/** N du prochain tirage, pour un cadre seul. */
export function drawFor(s: Settings, rng: Rng, panels = 1): number {
  if (s.range === 'exact') return Math.min(s.exactN, Math.floor(MAX_TOTAL / panels))
  return drawN(rng, s.range, panels)
}

/**
 * N de chaque cadre, tous différents. Le premier suit la plage (ou le N précis) ; les autres sont
 * tirés de même (« indépendants »), ou proches du premier (« proches », et toujours avec un N précis).
 */
export function drawAll(s: Settings, rng: Rng, panels: number): number[] {
  const first = drawFor(s, rng, panels)
  const ns = [first]
  while (ns.length < panels) ns.push(drawOther(s, rng, panels, first, ns))
  return ns
}

/** Un N de plus, différent de ceux déjà tirés. */
export function drawOther(s: Settings, rng: Rng, panels: number, first: number, taken: readonly number[]): number {
  const limit = Math.floor(MAX_TOTAL / panels)
  for (let attempt = 0; attempt < 200; attempt++) {
    const n = s.drawMode === 'near' || s.range === 'exact' ? near(first, rng) : drawN(rng, s.range, panels)
    if (n >= 1 && n <= limit && !taken.includes(n)) return n
  }
  // Repli, très rare : le premier N libre.
  for (let n = 1; ; n++) if (!taken.includes(n)) return n
}

/** Un N proche : même nombre de chiffres, et deux chiffres échangés (1 304 → 1 340) ou un écart d'au plus 5 %. */
export function near(n: number, rng: Rng): number {
  const digits = String(n).split('')
  if (digits.length > 1 && rng() < 0.5) {
    const i = randomInt(rng, 0, digits.length - 1)
    const j = randomInt(rng, 0, digits.length - 1)
    const swapped = [...digits]
    ;[swapped[i], swapped[j]] = [swapped[j], swapped[i]]
    if (swapped[0] !== '0') return Number(swapped.join(''))
  }
  const step = randomInt(rng, 1, Math.max(2, Math.round(n * 0.05)))
  const m = rng() < 0.5 ? n - step : n + step
  return String(m).length === digits.length ? m : n
}

// --- Modale ---

/**
 * Relie la modale de réglages : elle s'ouvre sur les réglages en cours, dit si valider recommencera
 * la collection, et n'applique rien avant « Valider ».
 */
export function bindSettingsDialog(dialog: HTMLDialogElement, current: () => Settings, apply: (s: Settings) => void) {
  const form = dialog.querySelector('form')!
  const field = <T extends Element | RadioNodeList>(name: string) => form.elements.namedItem(name) as T
  const warning = dialog.querySelector<HTMLElement>('[data-restart]')!
  const exact = field<HTMLInputElement>('exactN')

  const read = (): Settings =>
    parseSettings({
      range: (() => { const v = field<RadioNodeList>('range').value; return v === 'exact' ? 'exact' : Number(v) })(),
      exactN: Number(exact.value),
      reveal: field<RadioNodeList>('reveal').value as Reveal,
      tally: field<HTMLInputElement>('tally').checked,
      selectionCounter: field<HTMLInputElement>('selectionCounter').checked,
      base: Number(field<HTMLSelectElement>('base').value),
      openLayout: field<RadioNodeList>('openLayout').value,
      panels: current().panels,
      sameBase: field<HTMLInputElement>('sameBase').checked,
      // Sans base commune, chaque cadre garde la sienne ; en revenant à une base commune, c'est celle choisie ici.
      bases: current().sameBase ? current().bases.map(() => Number(field<HTMLSelectElement>('base').value)) : current().bases,
      drawMode: field<RadioNodeList>('drawMode').value,
    })

  const sync = () => {
    exact.disabled = field<RadioNodeList>('range').value !== 'exact'
    const invalid = !exact.disabled && read().exactN !== Number(exact.value)
    exact.setAttribute('aria-invalid', String(invalid))
    field<HTMLSelectElement>('base').disabled = !field<HTMLInputElement>('sameBase').checked
    warning.hidden = !needsRestart(current(), read())
  }

  const open = () => {
    const s = current()
    field<RadioNodeList>('range').value = String(s.range)
    exact.value = String(s.exactN)
    field<RadioNodeList>('reveal').value = s.reveal
    field<HTMLInputElement>('tally').checked = s.tally
    field<HTMLInputElement>('selectionCounter').checked = s.selectionCounter
    field<HTMLSelectElement>('base').value = String(s.base)
    field<RadioNodeList>('openLayout').value = s.openLayout
    field<HTMLInputElement>('sameBase').checked = s.sameBase
    field<RadioNodeList>('drawMode').value = s.drawMode
    sync()
    dialog.showModal()
  }

  form.addEventListener('input', sync)
  form.addEventListener('submit', (e) => {
    // Le bouton « Annuler » ferme sans rien changer ; « Valider » applique.
    if ((e.submitter as HTMLButtonElement | null)?.value !== 'ok') return
    apply(read())
  })
  return { open }
}
