import { describe, expect, it } from 'vitest'
import { dragTargets } from './drag'
import { ItemIndex } from './grid'
import { extend, inPolygon } from './lasso'
import { checkCollection, countByOrder, createCollection, createRng, isFinished } from './model'
import { Panel } from './panel'
import { createWorld, findOverlap, placeBoxes, scatter, settle } from './place'
import { overlaps, shapeOf } from './shape'

describe('géométrie', () => {
  it('rectangles inclinés : recouvrement et contact', () => {
    const a = { x: 0, y: 0, angle: 0, hw: 1, hh: 1, round: false }
    expect(overlaps(a, { ...a, x: 1.9 })).toBe(true)
    expect(overlaps(a, { ...a, x: 2 })).toBe(false)
    // Incliné de 45°, son coin avance de √2 : il touche à 2,3 mais plus à 2,5.
    expect(overlaps(a, { ...a, x: 2.3, angle: Math.PI / 4 })).toBe(true)
    expect(overlaps(a, { ...a, x: 2.5, angle: Math.PI / 4 })).toBe(false)
    expect(overlaps(a, { x: 1.4, y: 1.4, angle: 0, hw: 0.5, hh: 0.5, round: true })).toBe(false)
    expect(overlaps(a, { x: 1.3, y: 0, angle: 0, hw: 0.5, hh: 0.5, round: true })).toBe(true)
  })

  it('lasso : appartenance et tracé allégé', () => {
    const square = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }]
    expect(inPolygon({ x: 5, y: 5 }, square)).toBe(true)
    expect(inPolygon({ x: 11, y: 5 }, square)).toBe(false)
    const path = [{ x: 0, y: 0 }]
    expect(extend(path, { x: 1, y: 0 }, 2)).toBe(false)
    expect(extend(path, { x: 3, y: 0 }, 2)).toBe(true)
  })

  it('index : clic exact, clic avec tolérance, lasso', () => {
    const c = createCollection(10, [{ x: 0, y: 0 }, { x: 5, y: 0 }, { x: 20, y: 20 }])
    const index = ItemIndex.of(c)
    expect(index.at({ x: 0.3, y: 0 })).toBe(0)
    expect(index.at({ x: 0.7, y: 0 })).toBeNull()
    expect(index.nearest({ x: 0.7, y: 0 }, 1)).toBe(0)
    expect(index.nearest({ x: 3, y: 0 }, 1)).toBeNull()
    expect(index.inPolygon([{ x: -1, y: -1 }, { x: 6, y: -1 }, { x: 6, y: 1 }, { x: -1, y: 1 }]).sort()).toEqual([0, 1])
  })
})

describe('pose', () => {
  it('dispersion : sans chevauchement, dans le monde', () => {
    const world = createWorld(10000, 1.6)
    const c = createCollection(10, scatter(10000, world, createRng(1)))
    expect(findOverlap(c, world)).toBeNull()
  })

  it('les éléments qui gênent sont poussés ; les autres ne bougent pas', () => {
    const world = createWorld(100, 1)
    const c = createCollection(10, scatter(100, world, createRng(2)))
    // Un objet posé sur un autre : celui-ci est poussé, l'objet posé reste.
    const items = c.items.map((it) => (it.id === 0 ? { ...it, x: c.items[1].x + 0.3, y: c.items[1].y } : it))
    const r = settle({ ...c, items }, new Set([0]), world)
    expect(findOverlap(r.collection, r.world)).toBeNull()
    expect(r.collection.items[0]).toEqual(items[0])
    const moved = r.collection.items.filter((it, i) => it !== items[i]).map((it) => it.id)
    expect(moved).toEqual([1])
  })

  it('une boîte se pose au centre de son contenu quand la place est libre', () => {
    const world = createWorld(100, 1)
    const box = { id: 99, order: 1, x: 12, y: 12, angle: 0.1, children: [] }
    const c = { base: 10, n: 10, items: [box], nextId: 100 }
    const r = placeBoxes(c, [99], world)
    expect(r.collection.items[0]).toEqual(box)
  })

  it('s\'il n\'y a vraiment plus de place, le monde s\'agrandit', () => {
    const world = { x0: 0, y0: 0, x1: 4, y1: 4 }
    const box = { id: 0, order: 2, x: 2, y: 2, angle: 0, children: [] }
    const r = placeBoxes({ base: 10, n: 100, items: [box], nextId: 1 }, [0], world)
    expect(r.world.x1 - r.world.x0).toBeGreaterThan(4)
    expect(findOverlap(r.collection, r.world)).toBeNull()
  })
})

describe('parties complètes : jamais de chevauchement', () => {
  for (const base of [10, 2]) {
    for (const n of [100, 1000, 10000]) {
      it(`b = ${base}, N = ${n}`, { timeout: 60000 }, () => {
        const rng = createRng(base * 31 + n)
        const panel = new Panel(n, base, 1.6, n + base)
        const check = () => {
          expect(checkCollection(panel.collection)).toBeNull()
          expect(findOverlap(panel.collection, panel.world)).toBeNull()
        }
        check()
        const items = () => panel.collection.items
        for (let step = 0; step < 60 && !isFinished(panel.collection); step++) {
          const roll = rng()
          if (roll < 0.6) {
            // Un lasso : les k éléments les plus proches d'un élément pris au hasard.
            const seed = items()[Math.floor(rng() * items().length)]
            const k = 1 + Math.floor(rng() * 3 * base)
            const near = [...items()]
              .sort((a, b) => Math.hypot(a.x - seed.x, a.y - seed.y) - Math.hypot(b.x - seed.x, b.y - seed.y))
              .slice(0, k)
            panel.addToSelection(near.map((it) => it.id))
            panel.group()
          } else if (roll < 0.85) {
            const it = items()[Math.floor(rng() * items().length)]
            const ids = dragTargets(panel.collection, panel.selection, it.id)
            panel.move(ids, (rng() - 0.5) * 30, (rng() - 0.5) * 30)
          } else {
            panel.addToSelection(items().map((it) => it.id))
            panel.group()
          }
          check()
        }
        // Finir la collection : tout sélectionner et ranger, ordre après ordre.
        while (!isFinished(panel.collection)) {
          panel.addToSelection(items().map((it) => it.id))
          expect(panel.group()).not.toBeNull()
          check()
        }
        const digits = countByOrder(panel.collection.items)
        expect(digits.reduce((s, d, k) => s + d * base ** k, 0)).toBe(n)
      })
    }
  }

  it('347 se range en 3 boîtes de 100, 4 boîtes de 10 et 7 objets', () => {
    const panel = new Panel(347, 10, 1.6, 347)
    while (!isFinished(panel.collection)) {
      panel.addToSelection(panel.collection.items.map((it) => it.id))
      panel.group()
    }
    expect(countByOrder(panel.collection.items)).toEqual([7, 4, 3])
  })

  it('rangement rapide : rang 1, puis jusqu\'au rang 2, en une seule action', () => {
    const panel = new Panel(347, 10, 1.6, 11)
    expect(panel.groupAll(1)).toBe(true)
    expect(countByOrder(panel.collection.items)).toEqual([7, 34])
    expect(panel.groupAll(2)).toBe(true)
    expect(countByOrder(panel.collection.items)).toEqual([7, 4, 3])
    expect(findOverlap(panel.collection, panel.world)).toBeNull()
    expect(panel.groupAll(5)).toBe(false)
    expect(panel.history.past).toHaveLength(2)
    const fresh = new Panel(347, 10, 1.6, 11)
    expect(fresh.groupAll(2)).toBe(true)
    expect(countByOrder(fresh.collection.items)).toEqual([7, 4, 3])
    expect(fresh.history.past).toHaveLength(1)
  })

  it('un lasso de 7 objets ne range rien ; un second lasso complète la sélection', () => {
    const panel = new Panel(30, 10, 1.6, 5)
    const ids = panel.collection.items.map((it) => it.id)
    panel.addToSelection(ids.slice(0, 7))
    expect(panel.group()).toBeNull()
    expect(panel.selection.size).toBe(7)
    panel.addToSelection(ids.slice(7, 12))
    expect(panel.group()).toBe(0)
    expect(countByOrder(panel.collection.items)).toEqual([20, 1])
    expect(panel.selection.size).toBe(0)
  })

  it('l\'emprise d\'une boîte suit la boîte fermée', () => {
    const s = shapeOf({ id: 0, order: 4, x: 0, y: 0, angle: 0, children: [] }, 10)
    expect(s.round).toBe(false)
    expect(s.hw).toBeGreaterThan(5)
  })
})
