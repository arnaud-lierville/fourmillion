import { describe, expect, it } from 'vitest'
import { boxLayout, gridLines, toLocal, toWorld } from './box'
import { clusters, group, MAX_TILT, openBox, orderToProcess } from './group'
import { canRedo, canUndo, createHistory, record, redo, undo } from './history'
import {
  checkCollection, countByOrder, createCollection, createObject, createRng, drawN, isFinished,
  type Collection, type Item, type Rng,
} from './model'

const randomPoints = (rng: Rng, n: number, size = 100) =>
  Array.from({ length: n }, () => ({ x: rng() * size, y: rng() * size }))

/** Boîte d'ordre k bien formée, faite d'objets neufs. */
function buildBox(c: { base: number; nextId: number }, order: number, x: number, y: number): Item {
  if (order === 0) return createObject(c.nextId++, x, y)
  const children = Array.from({ length: c.base }, () => buildBox(c, order - 1, x, y))
  return { id: c.nextId++, order, x, y, angle: 0, children }
}

/** Collection libre comptant counts[k] éléments d'ordre k, tous sélectionnés. */
function fromCounts(base: number, counts: number[], rng: Rng): { c: Collection; all: Set<number> } {
  const state = { base, nextId: 0 }
  const items: Item[] = []
  counts.forEach((n, order) => {
    for (let i = 0; i < n; i++) items.push(buildBox(state, order, rng() * 100, rng() * 100))
  })
  const n = counts.reduce((s, k, order) => s + k * base ** order, 0)
  return { c: { base, n, items, nextId: state.nextId }, all: new Set(items.map((it) => it.id)) }
}

/** Tous les identifiants d'objets contenus, triés. */
const objectIds = (items: readonly Item[]): number[] =>
  items.flatMap((it) => (it.order === 0 ? [it.id] : objectIds(it.children))).sort((a, b) => a - b)

describe('modèle', () => {
  it('le générateur à graine est reproductible', () => {
    const a = createRng(42), b = createRng(42)
    const xs = Array.from({ length: 5 }, a)
    expect(Array.from({ length: 5 }, b)).toEqual(xs)
    expect(xs.every((x) => x >= 0 && x < 1)).toBe(true)
  })

  it('tire N dans la tranche haute de la plage, sans dépasser le total', () => {
    const rng = createRng(1)
    for (let i = 0; i < 500; i++) {
      const a = drawN(rng, 100); expect(a).toBeGreaterThanOrEqual(20); expect(a).toBeLessThanOrEqual(100)
      const b = drawN(rng, 1000); expect(b).toBeGreaterThanOrEqual(101); expect(b).toBeLessThanOrEqual(1000)
      const c = drawN(rng, 10000, 4); expect(c).toBeGreaterThanOrEqual(1001); expect(c).toBeLessThanOrEqual(2500)
      const d = drawN(rng, 10000, 2); expect(d).toBeGreaterThanOrEqual(3001); expect(d).toBeLessThanOrEqual(5000)
      const e = drawN(rng, 3000); expect(e).toBeGreaterThanOrEqual(1001); expect(e).toBeLessThanOrEqual(3000)
      const f = drawN(rng, 10000); expect(f).toBeGreaterThanOrEqual(3001)
    }
  })

  it('une collection neuve respecte l\'invariant et n\'est finie que si N < b', () => {
    const c = createCollection(10, randomPoints(createRng(2), 347))
    expect(checkCollection(c)).toBeNull()
    expect(isFinished(c)).toBe(false)
    expect(isFinished(createCollection(10, randomPoints(createRng(2), 9)))).toBe(true)
  })
})

describe('rangement : exemples de référence (b = 10)', () => {
  const cases: [string, number[], number | null, number[]][] = [
    ['7 objets', [7], null, [7]],
    ['23 objets', [23], 0, [3, 2]],
    ['17 objets, 12 boîtes de 10', [17, 12], 0, [7, 13]],
    ['7 objets, 12 boîtes de 10', [7, 12], 1, [7, 2, 1]],
    ['7 objets, 4 boîtes de 10, 3 boîtes de 100', [7, 4, 3], null, [7, 4, 3]],
  ]
  for (const [label, counts, order, expected] of cases) {
    it(label, () => {
      const { c, all } = fromCounts(10, counts, createRng(3))
      const r = group(c, all, createRng(4))
      expect(r.order).toBe(order)
      expect(countByOrder(r.collection.items)).toEqual(expected)
      expect(checkCollection(r.collection)).toBeNull()
      if (order === null) {
        expect(r.collection).toBe(c)
        expect(r.selection).toBe(all)
      } else {
        expect(r.selection.size).toBe(0)
      }
    })
  }

  it('ne juge que la sélection, pas le reste de la collection', () => {
    const { c } = fromCounts(10, [30], createRng(5))
    const some = new Set(c.items.slice(0, 7).map((it) => it.id))
    expect(orderToProcess(c, some)).toBeNull()
    expect(group(c, some, createRng(6)).order).toBeNull()
  })
})

describe('regroupement des voisins', () => {
  it('laisse libres les éléments les plus éloignés du centre', () => {
    const rng = createRng(7)
    const cluster = Array.from({ length: 20 }, () => ({ x: 50 + rng() * 4, y: 50 + rng() * 4 }))
    const far = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 50, y: 100 }]
    const c = createCollection(10, [...cluster, ...far])
    const r = group(c, new Set(c.items.map((it) => it.id)), createRng(8))
    const free = r.collection.items.filter((it) => it.order === 0).map((it) => it.id)
    expect(free.sort()).toEqual([20, 21, 22])
  })

  it('forme des boîtes de voisins : deux tas éloignés ne se mélangent pas', () => {
    const rng = createRng(9)
    const left = Array.from({ length: 10 }, () => ({ x: rng() * 5, y: rng() * 5 }))
    const right = Array.from({ length: 10 }, () => ({ x: 95 + rng() * 5, y: rng() * 5 }))
    const { groups, rest } = clusters([...left, ...right], 10)
    expect(rest).toEqual([])
    for (const g of groups) {
      const sides = new Set(g.map((p) => p.x < 50))
      expect(sides.size).toBe(1)
    }
  })

  it('pose chaque boîte au centre de son contenu, inclinée d\'au plus 12°', () => {
    const c = createCollection(10, randomPoints(createRng(10), 50))
    const r = group(c, new Set(c.items.map((it) => it.id)), createRng(11))
    for (const box of r.boxes) {
      const mx = box.children.reduce((s, ch) => s + ch.x, 0) / 10
      const my = box.children.reduce((s, ch) => s + ch.y, 0) / 10
      expect(box.x).toBeCloseTo(mx)
      expect(box.y).toBeCloseTo(my)
      expect(Math.abs(box.angle)).toBeLessThanOrEqual(MAX_TILT)
    }
  })

  it('range 10 000 objets d\'un coup en moins de 100 ms', () => {
    const c = createCollection(10, randomPoints(createRng(12), 10000, 1000))
    const all = new Set(c.items.map((it) => it.id))
    const t0 = performance.now()
    const r = group(c, all, createRng(13))
    const ms = performance.now() - t0
    expect(r.boxes.length).toBe(1000)
    // L'objectif vaut pour un ordinateur de classe ; les machines partagées de l'intégration continue sont
    // plus lentes et irrégulières : on y garde une marge, pour ne pas bloquer la publication.
    const ci = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CI
    expect(ms).toBeLessThan(ci ? 400 : 100)
  })
})

describe('ouverture', () => {
  it('ranger puis ouvrir redonne les mêmes éléments', () => {
    const c = createCollection(10, randomPoints(createRng(14), 23))
    const r = group(c, new Set(c.items.map((it) => it.id)), createRng(15))
    let opened = r.collection
    for (const box of r.boxes) opened = openBox(opened, box.id)
    expect(opened.items.map((it) => it.id).sort((a, b) => a - b)).toEqual(c.items.map((it) => it.id))
    expect(checkCollection(opened)).toBeNull()
  })

  it('une boîte de 100 redonne 10 boîtes de 10, à leur place dans la boîte', () => {
    const { c } = fromCounts(10, [0, 0, 1], createRng(16))
    const box = { ...c.items[0], x: 40, y: 30, angle: 0.1 }
    const opened = openBox({ ...c, items: [box] }, box.id)
    expect(countByOrder(opened.items)).toEqual([0, 10])
    expect(opened.items.map((it) => it.id)).toEqual(box.children.map((ch) => ch.id))
    const { slots } = boxLayout(10, 2)
    opened.items.forEach((it, i) => {
      expect(toLocal(box, it).x).toBeCloseTo(slots[i].x)
      expect(toLocal(box, it).y).toBeCloseTo(slots[i].y)
      expect(it.angle).toBe(0.1)
    })
    expect(objectIds(opened.items)).toEqual(objectIds([box]))
  })

  it('ouvrir un objet ne change rien', () => {
    const c = createCollection(10, [{ x: 0, y: 0 }])
    expect(openBox(c, 0)).toBe(c)
  })
})

describe('boîtes', () => {
  it('grilles de la spécification', () => {
    expect(gridLines(10)).toEqual([5, 5])
    expect(gridLines(12)).toEqual([4, 4, 4])
    expect(gridLines(9)).toEqual([3, 3, 3])
    expect(gridLines(5)).toEqual([3, 2])
    expect(gridLines(7)).toEqual([4, 3])
    expect(gridLines(11)).toEqual([6, 5])
    expect(gridLines(2)).toEqual([2])
  })

  it('base 10 : barquette allongée, caisse presque carrée, palette allongée, conteneur presque carré', () => {
    const ratio = (k: number) => { const { w, h } = boxLayout(10, k); return Math.max(w, h) / Math.min(w, h) }
    expect(ratio(1)).toBeGreaterThan(1.8)
    expect(ratio(2)).toBeLessThan(1.3)
    expect(ratio(3)).toBeGreaterThan(1.5)
    expect(ratio(4)).toBeLessThan(1.3)
  })

  for (let base = 2; base <= 12; base++) {
    it(`base ${base} : b places sans chevauchement, chaque ordre nettement plus grand, taille raisonnable`, () => {
      for (let order = 1; order <= 14; order++) {
        const box = boxLayout(base, order)
        const child = boxLayout(base, order - 1)
        expect(box.slots.length).toBe(base)
        expect(box.w * box.h).toBeGreaterThanOrEqual(1.55 * child.w * child.h)
        box.slots.forEach((a, i) => box.slots.slice(i + 1).forEach((b) => {
          const apart = Math.abs(a.x - b.x) >= child.w || Math.abs(a.y - b.y) >= child.h
          expect(apart).toBe(true)
        }))
      }
      // La plus grande boîte possible (10 000 objets au plus) reste de taille raisonnable.
      const top = Math.floor(Math.log(10000) / Math.log(base))
      const { w, h } = boxLayout(base, top)
      expect(Math.max(w, h)).toBeLessThan(60)
    })
  }

  it('repère de la boîte : aller-retour', () => {
    const box = { x: 3, y: -2, angle: 0.2 }
    const p = toWorld(box, toLocal(box, { x: 7, y: 5 }))
    expect(p.x).toBeCloseTo(7)
    expect(p.y).toBeCloseTo(5)
  })
})

describe('historique', () => {
  it('annuler et rétablir, la sélection d\'avant revient', () => {
    let h = createHistory({ v: 0, sel: 'aucune' })
    h = record(h, { v: 0, sel: 'trois' }, { v: 1, sel: 'aucune' })
    expect(canUndo(h)).toBe(true)
    h = undo(h)
    expect(h.present).toEqual({ v: 0, sel: 'trois' })
    expect(canRedo(h)).toBe(true)
    h = redo(h)
    expect(h.present).toEqual({ v: 1, sel: 'aucune' })
    h = undo(h)
    h = record(h, h.present, { v: 2, sel: 'aucune' })
    expect(canRedo(h)).toBe(false)
    expect(undo(createHistory(1))).toEqual(createHistory(1))
  })
})

describe('invariant sur 200 actions au hasard', () => {
  for (const base of [2, 3, 5, 10, 12]) {
    for (const n of [1, 37, 347, 2500]) {
      it(`b = ${base}, N = ${n}`, () => {
        const rng = createRng(base * 10007 + n)
        type State = { c: Collection; sel: ReadonlySet<number> }
        let h = createHistory<State>({ c: createCollection(base, randomPoints(rng, n)), sel: new Set() })
        for (let step = 0; step < 200; step++) {
          const { c, sel } = h.present
          const roll = rng()
          if (roll < 0.5) {
            // Sélection au hasard : une part des éléments libres, ajoutée à la sélection en cours.
            const share = rng()
            const added = new Set(sel)
            for (const it of c.items) if (rng() < share) added.add(it.id)
            const r = group(c, added, rng)
            if (r.order === null) h = { ...h, present: { c, sel: added } }
            else h = record(h, { c, sel: added }, { c: r.collection, sel: r.selection })
          } else if (roll < 0.75) {
            const boxes = c.items.filter((it) => it.order > 0)
            if (boxes.length) {
              const box = boxes[Math.floor(rng() * boxes.length)]
              const next = new Set(sel); next.delete(box.id)
              h = record(h, { c, sel }, { c: openBox(c, box.id), sel: next })
            }
          } else if (roll < 0.9) h = undo(h)
          else h = redo(h)
          expect(checkCollection(h.present.c)).toBeNull()
          expect(objectIds(h.present.c.items)).toHaveLength(n)
        }
      })
    }
  }
})
