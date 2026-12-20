import { describe, expect, it } from 'vitest'
import { emblemOf, GENERIC, LOGISTICS, maxOrder } from './emblems'
import { MAX_BASE } from './model'
import { Panel } from './panel'
import { orderName, selectionCount } from './text'

describe('emblèmes de la logistique', () => {
  it('rangs atteignables avec 10 000 objets', () => {
    expect([2, 3, 4, 5, 10, 11, 12].map(maxOrder)).toEqual([13, 8, 6, 5, 4, 3, 3])
  })

  it('une icône par rang dès la base 3 ; la boîte partout en base 2', () => {
    for (let b = 3; b <= MAX_BASE; b++) {
      const icons = Array.from({ length: maxOrder(b) }, (_, k) => emblemOf(b, k + 1)!.icon)
      expect(new Set(icons).size).toBe(icons.length)
    }
    expect(emblemOf(3, 8)!.icon).toBe('warehouse')
    for (let k = 1; k <= 13; k++) expect(emblemOf(2, k)).toBe(GENERIC)
    expect(emblemOf(10, 0)).toBeNull()
  })

  it('noms logistiques, avec le nombre d\'objets contenus', () => {
    expect(LOGISTICS.map((e) => e.name)).toEqual(['colis', 'lot', 'palette', 'conteneur', 'camion', 'train', 'cargo', 'entrepôt'])
    expect(orderName(1, 10)).toBe('colis de 10')
    expect(orderName(2, 10, false)).toBe('lot de 100')
    expect(orderName(1, 2)).toBe('boîtes de 2')
  })

  it('accord : palettes sélectionnées, lots sélectionnés', () => {
    const p = new Panel(1230, 10, 1, 1)
    p.groupAll(3)
    const c = p.collection
    const sel = new Set(c.items.filter((it) => it.order >= 2).map((it) => it.id))
    const labels = selectionCount(c, sel, true).map((ch) => ch.label)
    expect(labels.some((l) => l.startsWith('palettes de') && l.includes('sélectionnées'))).toBe(true)
    expect(labels.some((l) => l.startsWith('lots de') && l.includes('sélectionnés'))).toBe(true)
  })
})
