import { describe, expect, it } from 'vitest'
import { fitScale } from './camera'
import { createRng } from './model'
import { Panel } from './panel'
import { baseOf, DEFAULTS, drawAll, near, needsRestart, parseSettings } from './settings'

describe('tirage des cadres', () => {
  it('indépendants : N tous différents, total au plus 10 000', () => {
    for (let seed = 1; seed < 200; seed++) {
      const ns = drawAll({ ...DEFAULTS, range: 10000, drawMode: 'independent' }, createRng(seed), 4)
      expect(new Set(ns).size).toBe(4)
      expect(ns.every((n) => n >= 1001 && n <= 2500)).toBe(true)
    }
  })

  it('proches : même nombre de chiffres, deux chiffres échangés ou écart d\'au plus 5 %', () => {
    const rng = createRng(3)
    for (let i = 0; i < 500; i++) {
      const n = 1304
      const m = near(n, rng)
      expect(String(m)).toHaveLength(4)
      const swapped = [...String(n)].sort().join('') === [...String(m)].sort().join('')
      expect(swapped || Math.abs(m - n) <= Math.round(n * 0.05)).toBe(true)
    }
    for (let seed = 1; seed < 100; seed++) {
      const ns = drawAll({ ...DEFAULTS, drawMode: 'near' }, createRng(seed), 3)
      expect(new Set(ns).size).toBe(3)
      expect(new Set(ns.map((n) => String(n).length)).size).toBe(1)
    }
  })

  it('un N précis va au premier cadre ; les autres en sont proches', () => {
    const ns = drawAll({ ...DEFAULTS, range: 'exact', exactN: 347 }, createRng(1), 2)
    expect(ns[0]).toBe(347)
    expect(ns[1]).not.toBe(347)
    expect(String(ns[1])).toHaveLength(3)
  })
})

describe('bases et réglages des cadres', () => {
  it('base commune, ou propre à chaque cadre', () => {
    const s = { ...DEFAULTS, base: 5, bases: [10, 2, 3, 4] }
    expect(baseOf(s, 1)).toBe(5)
    expect(baseOf({ ...s, sameBase: false }, 1)).toBe(2)
  })

  it('passer à des bases propres ne recommence rien ; changer le mode de tirage recommence', () => {
    const own = { ...DEFAULTS, sameBase: false, bases: [10, 10, 10, 10] }
    expect(needsRestart(DEFAULTS, own)).toBe(false)
    expect(needsRestart(own, { ...own, sameBase: true, base: 2 })).toBe(true)
    expect(needsRestart(DEFAULTS, { ...DEFAULTS, drawMode: 'independent' })).toBe(true)
    expect(needsRestart(DEFAULTS, { ...DEFAULTS, panels: 3 })).toBe(false)
  })

  it('réglages lus : nombre de cadres et bases bornés', () => {
    expect(parseSettings({ panels: 7, bases: [2, 99, 'x'] })).toMatchObject({ panels: 2, bases: [2, 10, 10, 10] })
  })
})

describe('cadres indépendants', () => {
  it('annuler dans un cadre ne touche pas les autres', () => {
    const a = new Panel(300, 10, 1, 1)
    const b = new Panel(400, 10, 1, 2)
    a.groupAll(1)
    b.groupAll(1)
    const bState = b.collection
    a.undo()
    expect(b.collection).toBe(bState)
    expect(b.canUndo).toBe(true)
  })

  it('échelle commune : celle du cadre le plus contraint, la même pour tous', () => {
    const small = new Panel(100, 10, 1, 3)
    const big = new Panel(2500, 10, 1, 4)
    const s = Math.min(fitScale(small.world, 500, 500), fitScale(big.world, 500, 500))
    expect(s).toBe(fitScale(big.world, 500, 500))
  })
})
