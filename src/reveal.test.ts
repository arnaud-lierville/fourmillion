import { describe, expect, it } from 'vitest'
import { createRng } from './model'
import { Panel } from './panel'
import { DEFAULTS, parseSettings } from './settings'
import { phrase, shortName } from './text'

describe('voir : quatre niveaux', () => {
  it('tableau à « ? » par défaut ; les anciens réglages sont repris', () => {
    expect(DEFAULTS.reveal).toBe('hidden')
    expect(parseSettings({ reveal: 'phrase' }).reveal).toBe('phrase')
    expect(parseSettings({ reveal: 'off' }).reveal).toBe('off')
    expect(parseSettings({ reveal: 'tout' }).reveal).toBe('hidden')
    // « Afficher N » coché : le tableau ; case « Tableau de comptage » décochée : rien.
    expect(parseSettings({ showN: true }).reveal).toBe('table')
    expect(parseSettings({ reveal: 'none', tally: false }).reveal).toBe('off')
    expect(parseSettings({ reveal: 'none', tally: true }).reveal).toBe('hidden')
  })

  it('noms accordés : 1 œuf, 3 œufs, 1 camion, 2 cartons', () => {
    expect(shortName(0, 10, 1)).toBe('œuf')
    expect(shortName(0, 10, 3)).toBe('œufs')
    expect(shortName(2, 10, 2)).toBe('cartons')
    expect(shortName(6, 3, 1)).toBe('camion')
  })

  it('la phrase vaut N, sans rang vide, dans un ordre qui change', () => {
    const p = new Panel(1203, 10, 1, 1)
    p.groupAll(3)
    const c = p.collection
    const orders = new Set<string>()
    for (let seed = 1; seed < 30; seed++) {
      const terms = phrase(c, createRng(seed))
      expect(terms.map((t) => t.text).sort()).toEqual(['1 lot', '2 cartons', '3 œufs'].sort())
      orders.add(terms.map((t) => t.order).join())
    }
    expect(orders.size).toBeGreaterThan(1)
    expect(phrase(new Panel(347, 10, 1, 1).collection, createRng(1))).toEqual([{ order: 0, text: '347 œufs' }])
  })
})

describe('phrase : ordonner, base 2', () => {
  it('sans tirage, du plus grand rang au plus petit', () => {
    const p = new Panel(1203, 10, 1, 1)
    p.groupAll(3)
    expect(phrase(p.collection, null).map((t) => t.text)).toEqual(['1 lot', '2 cartons', '3 œufs'])
  })

  it('base 2 : la contenance distingue les lots', () => {
    const p = new Panel(13, 2, 1, 1)
    p.groupAll(3)
    expect(phrase(p.collection, null).map((t) => t.text)).toEqual(['1 lot de 8', '1 lot de 4', '1 œuf'])
    expect(shortName(1, 2, 3)).toBe('boîtes')
  })
})
