import { describe, expect, it } from 'vitest'
import { createCollection, createRng } from './model'
import { Panel } from './panel'
import { DEFAULTS, drawFor, loadSettings, needsRestart, parseSettings, saveSettings } from './settings'
import { formatNumber, orderName, selectionCount, tally } from './text'

/** Tous les textes affichés ou lus à voix haute. */
const texts = (cols: { value?: string; text?: string; label: string }[]) => cols.flatMap((c) => [c.value ?? c.text ?? '', c.label])

describe('N masqué (SPECS §5)', () => {
  it('au départ, le tableau dit « ? » et aucun texte ne contient N', () => {
    const c = createCollection(10, Array.from({ length: 347 }, (_, i) => ({ x: i, y: 0 })))
    const cols = tally(c, false)
    expect(cols.map((col) => col.value)).toEqual(['?'])
    for (const t of texts(cols)) expect(t).not.toMatch(/347/)
  })

  it('une colonne donne son nombre dès qu\'il en reste moins de b', () => {
    const panel = new Panel(347, 10, 1.6, 1)
    panel.groupAll(1)
    expect(tally(panel.collection, false).map((c) => c.value)).toEqual(['?', '7'])
    panel.groupAll(2)
    expect(tally(panel.collection, false).map((c) => c.value)).toEqual(['3', '4', '7'])
  })

  it('le compteur de sélection dit « 7 / 10 », puis « au moins 10 », sans jamais donner N', () => {
    const panel = new Panel(347, 10, 1.6, 2)
    const ids = panel.collection.items.map((it) => it.id)
    panel.addToSelection(ids.slice(0, 7))
    expect(selectionCount(panel.collection, panel.selection, false).map((c) => c.text)).toEqual(['7 / 10'])
    panel.addToSelection(ids)
    const chips = selectionCount(panel.collection, panel.selection, false)
    expect(chips.map((c) => c.text)).toEqual(['au moins 10'])
    for (const t of texts(chips)) expect(t).not.toMatch(/347/)
  })

  it('avec N affiché, les nombres exacts sont donnés partout', () => {
    const panel = new Panel(347, 10, 1.6, 3)
    expect(tally(panel.collection, true)[0].value).toBe('347')
    panel.addToSelection(panel.collection.items.map((it) => it.id))
    expect(selectionCount(panel.collection, panel.selection, true)[0].text).toBe('347')
  })

  it('une colonne vide au milieu affiche 0 ; jamais de lettre, même en base 12', () => {
    const panel = new Panel(150, 12, 1.6, 4)
    panel.groupAll(3)
    // 150 = 1 × 144 + 0 × 12 + 6
    expect(tally(panel.collection, false).map((c) => c.value)).toEqual(['1', '0', '6'])
    const p11 = new Panel(143, 12, 1.6, 5)
    p11.groupAll(3)
    expect(tally(p11.collection, false).map((c) => c.value)).toEqual(['11', '11'])
  })
})

describe('textes', () => {
  it('noms des ordres et grands nombres', () => {
    expect(orderName(0, 10)).toBe('œufs')
    expect(orderName(1, 10, false)).toBe('boîte de 10 œufs')
    expect(orderName(3, 10)).toMatch(/^lots de 1[\u00a0\u202f]000 œufs$/)
    expect(orderName(2, 2)).toBe('lots de 4 œufs')
    expect(formatNumber(3407)).toMatch(/^3[\u00a0\u202f]407$/)
  })
})

describe('réglages', () => {
  it('valeurs par défaut de la spécification', () => {
    expect(DEFAULTS).toMatchObject({ range: 3000, reveal: 'off', selectionCounter: true, base: 10, openLayout: 'scatter', panels: 2, sameBase: true, drawMode: 'near' })
  })

  it('un réglage invalide reprend sa valeur par défaut', () => {
    expect(parseSettings({ base: 13, range: 50, exactN: 0, showN: 'oui', openLayout: 'grid' })).toEqual({ ...DEFAULTS, openLayout: 'grid' })
    expect(parseSettings(null)).toEqual(DEFAULTS)
  })

  it('conservés dans le navigateur', () => {
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    saveSettings(storage, { ...DEFAULTS, base: 5, reveal: 'phrase' })
    expect(loadSettings(storage)).toEqual({ ...DEFAULTS, base: 5, reveal: 'phrase' })
    expect(loadSettings({ getItem: () => '{oups' })).toEqual(DEFAULTS)
  })

  it('changer N ou b recommence ; le reste non', () => {
    expect(needsRestart(DEFAULTS, { ...DEFAULTS, base: 2 })).toBe(true)
    expect(needsRestart(DEFAULTS, { ...DEFAULTS, range: 100 })).toBe(true)
    expect(needsRestart(DEFAULTS, { ...DEFAULTS, exactN: 12 })).toBe(false)
    expect(needsRestart({ ...DEFAULTS, range: 'exact' }, { ...DEFAULTS, range: 'exact', exactN: 12 })).toBe(true)
    expect(needsRestart(DEFAULTS, { ...DEFAULTS, reveal: 'off', selectionCounter: false, openLayout: 'grid' })).toBe(false)
  })

  it('N précis, ou tiré dans la plage', () => {
    expect(drawFor({ ...DEFAULTS, range: 'exact', exactN: 347 }, createRng(1))).toBe(347)
    const n = drawFor({ ...DEFAULTS, range: 100 }, createRng(1))
    expect(n).toBeGreaterThanOrEqual(20)
    expect(n).toBeLessThanOrEqual(100)
  })
})

describe('recommencer', () => {
  it('revient au départ, au même endroit, et s\'annule', () => {
    const panel = new Panel(50, 10, 1.6, 6)
    const start = panel.collection
    expect(panel.atStart).toBe(true)
    expect(panel.restart()).toBe(false)
    panel.groupAll(1)
    expect(panel.restart()).toBe(true)
    expect(panel.collection).toBe(start)
    panel.undo()
    expect(panel.collection.items.length).toBe(5)
  })
})
