/** Un cadre : collection, sélection, historique, monde. Aucun accès au DOM. */

import { drop } from './drag'
import { group } from './group'
import { createHistory, record, type History } from './history'
import { createCollection, createRng, type Collection, type Rng, type Selection } from './model'
import { createWorld, placeBoxes, scatter, type World } from './place'

export interface PanelState {
  readonly collection: Collection
  readonly selection: Selection
  readonly world: World
}

export class Panel {
  history: History<PanelState>
  private rng: Rng
  /** Augmente à chaque changement : le dessin sait quand se refaire. */
  version = 0

  constructor(n: number, base: number, aspect: number, seed: number) {
    this.rng = createRng(seed)
    const world = createWorld(n, aspect)
    const collection = createCollection(base, scatter(n, world, this.rng))
    this.history = createHistory({ collection, selection: new Set(), world })
  }

  get state() { return this.history.present }
  get collection() { return this.state.collection }
  get selection() { return this.state.selection }
  get world() { return this.state.world }

  /** Changer la sélection ne s'annule pas : seul l'état présent change. */
  private select(selection: Selection) {
    this.history = { ...this.history, present: { ...this.state, selection } }
    this.version++
  }

  private commit(after: PanelState) {
    this.history = record(this.history, this.state, after)
    this.version++
  }

  toggle(id: number) {
    const s = new Set(this.selection)
    if (!s.delete(id)) s.add(id)
    this.select(s)
  }

  clearSelection() {
    if (this.selection.size) this.select(new Set())
  }

  addToSelection(ids: readonly number[]) {
    if (ids.length) this.select(new Set([...this.selection, ...ids]))
  }

  /** Range la sélection ; renvoie l'ordre traité, ou null si rien n'a été rangé. */
  group(): number | null {
    const r = group(this.collection, this.selection, this.rng)
    if (r.order === null) return null
    const placed = placeBoxes(r.collection, r.boxes.map((b) => b.id), this.world)
    this.commit({ collection: placed.collection, selection: r.selection, world: placed.world })
    return r.order
  }

  /**
   * Range toute la collection, ordre après ordre, jusqu'aux boîtes d'ordre `top` :
   * à chaque ordre, autant de boîtes que possible avec ses éléments libres. Une seule action à annuler.
   * Renvoie faux si rien n'a été rangé.
   */
  groupAll(top: number): boolean {
    let collection = this.collection
    let world = this.world
    for (let k = 0; k < top; k++) {
      const all = new Set(collection.items.filter((it) => it.order === k).map((it) => it.id))
      const r = group(collection, all, this.rng)
      if (r.order === null) continue
      ;({ collection, world } = placeBoxes(r.collection, r.boxes.map((b) => b.id), world))
    }
    if (collection === this.collection) return false
    this.commit({ collection, selection: new Set(), world })
    return true
  }

  move(ids: readonly number[], dx: number, dy: number) {
    if (!ids.length || (dx === 0 && dy === 0)) return
    const placed = drop(this.collection, ids, this.world, dx, dy)
    this.commit({ ...this.state, collection: placed.collection, world: placed.world })
  }
}
