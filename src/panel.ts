/** Un cadre : collection, sélection, historique, monde. Aucun accès au DOM. */

import { drop } from './drag'
import { group, openBox, type OpenLayout } from './group'
import { canRedo, canUndo, createHistory, record, redo, undo, type History } from './history'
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
  /** Appelé quand la collection change (action, annuler, rétablir) : l'écran l'anime. */
  onChange: ((before: Collection, after: Collection) => void) | null = null

  /** Disposition des éléments à l'ouverture d'une boîte (réglage). */
  openLayout: OpenLayout = 'scatter'

  constructor(n: number, base: number, aspect: number, seed: number) {
    this.rng = createRng(seed)
    const world = createWorld(n, aspect)
    const collection = createCollection(base, scatter(n, world, this.rng))
    this.initial = { collection, selection: new Set(), world }
    this.history = createHistory(this.initial)
  }

  /** L'état de départ, pour recommencer. */
  private readonly initial: PanelState

  /** La collection est-elle celle du départ ? */
  get atStart() { return this.collection === this.initial.collection }

  /** Revient aux objets de départ, au même endroit : une action comme une autre, qui s'annule. */
  restart(): boolean {
    if (this.collection === this.initial.collection) return false
    this.commit({ ...this.initial, selection: new Set() })
    return true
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
    const before = this.collection
    this.history = record(this.history, this.state, after)
    this.changed(before)
  }

  private changed(before: Collection) {
    this.version++
    this.onChange?.(before, this.collection)
  }

  get canUndo() { return canUndo(this.history) }
  get canRedo() { return canRedo(this.history) }

  /** Annuler redonne aussi la sélection d'avant l'action. */
  undo(): boolean {
    if (!this.canUndo) return false
    const before = this.collection
    this.history = undo(this.history, this.state)
    this.changed(before)
    return true
  }

  redo(): boolean {
    if (!this.canRedo) return false
    const before = this.collection
    this.history = redo(this.history, this.state)
    this.changed(before)
    return true
  }

  /** Ouvre une boîte libre : ses éléments sortent autour de son centre, les voisins s'écartent. */
  open(id: number): boolean {
    const box = this.collection.items.find((it) => it.id === id)
    if (!box || box.order === 0) return false
    // Ramenés dans le cadre si besoin, puis les voisins qui gênent s'écartent.
    const opened = openBox(this.collection, id, this.openLayout === 'scatter' ? this.rng : undefined)
    const placed = drop(opened, box.children.map((ch) => ch.id), this.world, 0, 0)
    const selection = new Set(this.selection)
    selection.delete(id)
    this.commit({ collection: placed.collection, selection, world: placed.world })
    return true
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
