/** Réglages : valeurs, conservation dans le navigateur, modale (SPECS §7). */

import type { OpenLayout } from './group'
import { drawN, MAX_BASE, MAX_TOTAL, MIN_BASE, type DrawRange, type Rng } from './model'

export type RangeChoice = DrawRange | 'exact'

export interface Settings {
  /** Plage de tirage, ou un N précis. */
  readonly range: RangeChoice
  readonly exactN: number
  readonly showN: boolean
  readonly tally: boolean
  readonly selectionCounter: boolean
  readonly base: number
  readonly openLayout: OpenLayout
}

export const DEFAULTS: Settings = {
  range: 1000,
  exactN: 347,
  showN: false,
  tally: true,
  selectionCounter: true,
  base: 10,
  openLayout: 'scatter',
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
    showN: bool('showN'),
    tally: bool('tally'),
    selectionCounter: bool('selectionCounter'),
    base: clampInt(o.base, MIN_BASE, MAX_BASE, DEFAULTS.base),
    openLayout: o.openLayout === 'grid' || o.openLayout === 'scatter' ? o.openLayout : DEFAULTS.openLayout,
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

/** Changer N ou b recommence la collection. */
export function needsRestart(a: Settings, b: Settings): boolean {
  if (a.base !== b.base || a.range !== b.range) return true
  return a.range === 'exact' && a.exactN !== b.exactN
}

/** N du prochain tirage. */
export function drawFor(s: Settings, rng: Rng, panels = 1): number {
  if (s.range === 'exact') return Math.min(s.exactN, Math.floor(MAX_TOTAL / panels))
  return drawN(rng, s.range, panels)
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
      showN: field<HTMLInputElement>('showN').checked,
      tally: field<HTMLInputElement>('tally').checked,
      selectionCounter: field<HTMLInputElement>('selectionCounter').checked,
      base: Number(field<HTMLSelectElement>('base').value),
      openLayout: field<RadioNodeList>('openLayout').value,
    })

  const sync = () => {
    exact.disabled = field<RadioNodeList>('range').value !== 'exact'
    const invalid = !exact.disabled && read().exactN !== Number(exact.value)
    exact.setAttribute('aria-invalid', String(invalid))
    warning.hidden = !needsRestart(current(), read())
  }

  const open = () => {
    const s = current()
    field<RadioNodeList>('range').value = String(s.range)
    exact.value = String(s.exactN)
    field<HTMLInputElement>('showN').checked = s.showN
    field<HTMLInputElement>('tally').checked = s.tally
    field<HTMLInputElement>('selectionCounter').checked = s.selectionCounter
    field<HTMLSelectElement>('base').value = String(s.base)
    field<RadioNodeList>('openLayout').value = s.openLayout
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
