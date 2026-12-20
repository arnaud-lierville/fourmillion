import { describe, expect, it } from 'vitest'
import { DURATION, poseAt, posesAt, transition } from './anim'
import { clampPan, clampZoom, fitScale, NO_PAN, toWorldPoint, viewOf, zoomPan } from './camera'
import { checkCollection, countByOrder, createCollection, isFinished } from './model'
import { Panel } from './panel'
import { findOverlap } from './place'

describe('animation', () => {
  it('dure moins de 600 ms', () => expect(DURATION).toBeLessThan(600))

  it('rangement : les objets glissent dans la boîte puis disparaissent, la boîte apparaît', () => {
    const panel = new Panel(23, 10, 1.6, 1)
    const before = panel.collection
    panel.groupAll(1)
    const after = panel.collection
    const tr = transition(before, after)
    const box = after.items.find((it) => it.order === 1)!
    const child = box.children[0]
    // Au début, l'objet est à sa place d'origine, la boîte invisible.
    const p0 = posesAt(tr, 0)
    expect(p0.get(child.id)).toMatchObject({ x: before.items.find((it) => it.id === child.id)!.x, alpha: 1 })
    expect(p0.has(box.id)).toBe(false)
    // À la fin, l'objet a disparu et la boîte est là, à sa place.
    const p1 = posesAt(tr, 1)
    expect(p1.has(child.id)).toBe(false)
    expect(p1.get(box.id)).toMatchObject({ x: box.x, y: box.y, scale: 1, alpha: 1 })
    expect(tr.animated.has(box.id)).toBe(true)
  })

  it('ouverture : les éléments partent du centre de la boîte ; elle s\'efface', () => {
    const panel = new Panel(10, 10, 1.6, 2)
    panel.groupAll(1)
    const before = panel.collection
    const box = before.items[0]
    panel.open(box.id)
    const tr = transition(before, panel.collection)
    const child = panel.collection.items[0]
    const start = tr.sprites.find((s) => s.item.id === child.id)!
    expect(start.from).toMatchObject({ x: box.x, y: box.y, alpha: 0 })
    expect(posesAt(tr, 1).get(child.id)).toMatchObject({ x: child.x, y: child.y, alpha: 1 })
    expect(posesAt(tr, 1).has(box.id)).toBe(false)
  })

  it('un élément qui ne bouge pas n\'est pas animé', () => {
    const c = createCollection(10, [{ x: 1, y: 1 }, { x: 5, y: 5 }])
    const moved = { ...c, items: [c.items[0], { ...c.items[1], x: 9 }] }
    const tr = transition(c, moved)
    expect([...tr.animated]).toEqual([1])
  })

  it('une animation interrompue repart de là où on voit les éléments', () => {
    const c = createCollection(10, [{ x: 0, y: 0 }])
    const b = { ...c, items: [{ ...c.items[0], x: 10 }] }
    const mid = posesAt(transition(c, b), 0.5)
    const again = transition(b, { ...c, items: [{ ...c.items[0], x: 20 }] }, mid)
    expect(poseAt(again.sprites[0], 0)!.x).toBeCloseTo(mid.get(0)!.x)
  })
})

describe('ouvrir, annuler, rétablir', () => {
  it('ouvrir une boîte de 100 : 10 boîtes de 10, sans chevauchement, dans le cadre', () => {
    const panel = new Panel(347, 10, 1.6, 3)
    panel.groupAll(2)
    const hundred = panel.collection.items.find((it) => it.order === 2)!
    expect(panel.open(hundred.id)).toBe(true)
    expect(countByOrder(panel.collection.items)).toEqual([7, 14, 2])
    expect(checkCollection(panel.collection)).toBeNull()
    expect(findOverlap(panel.collection, panel.world)).toBeNull()
  })

  it('ouvrir en désordre (par défaut) : même contenu, sans chevauchement, autour de la boîte, inclinaisons variées', () => {
    const panel = new Panel(347, 10, 1.6, 8)
    expect(panel.openLayout).toBe('scatter')
    panel.groupAll(2)
    const hundred = panel.collection.items.find((it) => it.order === 2)!
    panel.open(hundred.id)
    const out = panel.collection.items.filter((it) => hundred.children.some((ch) => ch.id === it.id))
    expect(out).toHaveLength(10)
    expect(new Set(out.map((it) => it.angle.toFixed(6))).size).toBeGreaterThan(1)
    expect(findOverlap(panel.collection, panel.world)).toBeNull()
    expect(checkCollection(panel.collection)).toBeNull()
  })

  it('ouvrir en grille : places de la grille, inclinaison de la boîte', () => {
    const panel = new Panel(100, 10, 1.6, 9)
    panel.openLayout = 'grid'
    panel.groupAll(1)
    const box = panel.collection.items[0]
    panel.open(box.id)
    expect(panel.collection.items.filter((it) => it.order === 0 && box.children.some((ch) => ch.id === it.id)).every((it) => it.angle === box.angle)).toBe(true)
  })

  it('ouvrir un objet ne fait rien', () => {
    const panel = new Panel(20, 10, 1.6, 4)
    expect(panel.open(panel.collection.items[0].id)).toBe(false)
    expect(panel.canUndo).toBe(false)
  })

  it('annuler redonne la collection et la sélection d\'avant ; rétablir refait', () => {
    const panel = new Panel(30, 10, 1.6, 5)
    const start = panel.collection
    const ids = start.items.slice(0, 12).map((it) => it.id)
    panel.addToSelection(ids)
    panel.group()
    const grouped = panel.collection
    expect(panel.undo()).toBe(true)
    expect(panel.collection).toBe(start)
    expect([...panel.selection].sort((a, b) => a - b)).toEqual(ids)
    expect(panel.redo()).toBe(true)
    expect(panel.collection).toBe(grouped)
    expect(panel.selection.size).toBe(0)
    expect(panel.redo()).toBe(false)
  })

  it('chaque changement de collection est signalé à l\'écran', () => {
    const panel = new Panel(30, 10, 1.6, 6)
    const seen: string[] = []
    panel.onChange = (a, b) => seen.push(`${a.items.length}→${b.items.length}`)
    panel.groupAll(1)
    panel.undo()
    panel.redo()
    expect(seen).toEqual(['30→3', '3→30', '30→3'])
  })

  it('partie au hasard avec ouvertures et annulations : toujours sans chevauchement', () => {
    const panel = new Panel(2000, 10, 1.6, 7)
    for (let i = 0; i < 30; i++) {
      if (i % 3 === 0) panel.groupAll(1 + (i % 4))
      else if (i % 3 === 1) {
        const box = panel.collection.items.find((it) => it.order > 0)
        if (box) panel.open(box.id)
      } else panel.undo()
      expect(findOverlap(panel.collection, panel.world)).toBeNull()
      expect(checkCollection(panel.collection)).toBeNull()
    }
    while (!isFinished(panel.collection)) panel.groupAll(5)
  })
})

describe('vue', () => {
  const world = { x0: 0, y0: 0, x1: 160, y1: 100 }
  const s0 = fitScale(world, 1000, 700)
  it('vue d\'ensemble : le monde entier, centré', () => {
    const v = viewOf(world, 1000, 700, s0, NO_PAN)
    expect(toWorldPoint(v, { x: 0, y: 0 }).x).toBeLessThanOrEqual(0)
    expect(160 * v.scale).toBeLessThanOrEqual(1000)
  })

  it('zoomer garde le point visé sous le pointeur ; un autre cadre garde son centre', () => {
    const target = toWorldPoint(viewOf(world, 1000, 700, s0, NO_PAN), { x: 300, y: 200 })
    const pan = zoomPan(NO_PAN, 1000, 700, 3, 300, 200)
    const after = toWorldPoint(viewOf(world, 1000, 700, 3 * s0, pan), { x: 300, y: 200 })
    expect(after.x).toBeCloseTo(target.x)
    expect(after.y).toBeCloseTo(target.y)
    expect(zoomPan({ x: 10, y: -4 }, 1000, 700, 2)).toEqual({ x: 20, y: -8 })
  })

  it('ni en deçà de la vue d\'ensemble, ni au-delà d\'un objet de 90 px ; le monde ne s\'échappe pas', () => {
    expect(clampZoom(0.5, s0)).toBe(1)
    expect(clampZoom(1000, s0) * s0).toBeCloseTo(90)
    expect(clampPan({ x: 500, y: 0 }, world, 1000, 700, s0)).toEqual({ x: 0, y: 0 })
  })
})
