import { describe, expect, it } from 'vitest'
import { emblemOf, LOGISTICS, maxOrder } from './emblems'
import { MAX_BASE } from './model'
import { Panel } from './panel'
import { orderName, selectionCount } from './text'

describe('emblèmes : on transporte des œufs', () => {
  it('rangs atteignables avec 10 000 objets', () => {
    expect([2, 3, 4, 5, 10, 11, 12].map(maxOrder)).toEqual([13, 8, 6, 5, 4, 3, 3])
  })

  it('une icône par rang dès la base 3', () => {
    for (let b = 3; b <= MAX_BASE; b++) {
      const icons = Array.from({ length: maxOrder(b) }, (_, k) => emblemOf(b, k + 1)!.icon)
      expect(new Set(icons).size).toBe(icons.length)
    }
    expect(LOGISTICS.map((e) => e.icon)).toEqual(['egg', 'package', 'boxes', 'forklift', 'container', 'truck', 'ship', 'warehouse'])
    expect(emblemOf(3, 8)!.icon).toBe('warehouse')
    expect(emblemOf(10, 0)).toBeNull()
  })

  it('base 2 : boîte d\'œufs au rang 1, puis des lots', () => {
    expect(emblemOf(2, 1)!.icon).toBe('egg')
    for (let k = 2; k <= 13; k++) expect(emblemOf(2, k)!.icon).toBe('boxes')
    expect(orderName(1, 2)).toBe('boîtes de 2 œufs')
    expect(orderName(3, 2, false)).toBe('lot de 8 œufs')
  })

  it('noms, avec le nombre d\'œufs contenus', () => {
    expect(LOGISTICS.map((e) => e.name)).toEqual(['boîte', 'carton', 'lot', 'palette', 'conteneur', 'camion', 'cargo', 'entrepôt'])
    expect(orderName(0, 10)).toBe('œufs')
    expect(orderName(1, 10)).toBe('boîtes de 10 œufs')
    expect(orderName(2, 10, false)).toBe('carton de 100 œufs')
  })

  it('accord : boîtes sélectionnées, cartons sélectionnés', () => {
    const p = new Panel(1230, 10, 1, 1)
    p.groupAll(2)
    const c = p.collection
    const sel = new Set(c.items.filter((it) => it.order >= 1).map((it) => it.id))
    const labels = selectionCount(c, sel, true).map((ch) => ch.label)
    expect(labels.some((l) => l.startsWith('boîtes de') && l.includes('sélectionnées'))).toBe(true)
    expect(labels.some((l) => l.startsWith('cartons de') && l.includes('sélectionnés'))).toBe(true)
  })
})
