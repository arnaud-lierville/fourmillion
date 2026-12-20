/**
 * Un cadre à l'écran (SPECS §8) : sa scène, ses gestes, ses animations, son tableau de comptage
 * et son compteur de sélection. La logique est dans `Panel` ; l'échelle et le zoom sont communs.
 */

import { DURATION, poseAt, posesAt, transition, type Pose, type Transition } from './anim'
import { clampPan, fitScale, NO_PAN, viewOf, type Pan, type View } from './camera'
import { bindInput, type Input } from './input'
import { createRng, isFinished, MAX_BASE, MIN_BASE, type Collection } from './model'
import type { Panel } from './panel'
import { drawnOf, Renderer, type Drawn } from './renderer'
import type { Reveal } from './settings'
import { emblemIcon, renderPhrase, renderSelection, renderTally } from './tally'

export interface FrameHost {
  /** Échelle commune de la vue (px par unité du monde). */
  scale: () => number
  /** Zoom commun, autour du point (x, y) de ce cadre. */
  zoomAt: (frame: Frame, k: number, x: number, y: number) => void
  overview: () => void
  activate: (frame: Frame) => void
  /** Quelque chose a changé : redessiner et remettre l'interface à jour. */
  changed: () => void
  spaceHeld: () => boolean
  reducedMotion: () => boolean
  /** Base choisie dans le sélecteur du cadre. */
  setBase: (frame: Frame, base: number) => void
  announce: (text: string) => void
  /** Le bas du cadre est-il visible (tout niveau « Voir » sauf « rien ») ? Pour mesurer le cadre dès sa création. */
  hasFooter: () => boolean
}

export interface Display {
  /** Ce qu'on voit en bas du cadre : rien, le tableau à « ? », une phrase, ou le tableau entier. */
  readonly reveal: Reveal
  readonly selectionCounter: boolean
  /** Afficher le sélecteur de base (bases propres à chaque cadre). */
  readonly ownBase: boolean
  /** Signaler le cadre actif (plusieurs cadres). */
  readonly active: boolean
}

export class Frame {
  readonly el: HTMLElement
  readonly input: Input
  pan: Pan = NO_PAN
  private renderer: Renderer
  private anim: { tr: Transition; start: number } | null = null
  private pendingShown: Map<number, Pose> | null = null
  private sceneDirty = true
  private overlayDirty = true
  private wasFinished = false
  /** La phrase garde son ordre tant que la collection ne change pas (ni zoom ni sélection ne la mélangent). */
  private phrase: { collection: Collection; seed: number; finished: boolean; sorted: boolean } | null = null
  private phraseSeed = 1
  private tallyEl: HTMLElement
  private footerEl: HTMLElement
  private selectionEl: HTMLElement
  private baseEl: HTMLSelectElement

  private _panel!: Panel

  /** Le cadre se place dans `parent`, se mesure, puis crée sa collection aux proportions du cadre. */
  constructor(private host: FrameHost, parent: HTMLElement, makePanel: (aspect: number) => Panel) {
    this.el = document.createElement('section')
    this.el.className = 'frame'
    this.el.innerHTML = `
      <div class="stage">
        <canvas class="scene" aria-hidden="true"></canvas>
        <canvas class="overlay" aria-hidden="true"></canvas>
        <label class="frame-base" hidden>${emblemIcon(MIN_BASE, 1, 18)}boîtes de <select aria-label="Nombre d’œufs par boîte dans ce cadre">${
          Array.from({ length: MAX_BASE - MIN_BASE + 1 }, (_, i) => `<option>${i + MIN_BASE}</option>`).join('')
        }</select> œufs</label>
        <div class="selection" aria-live="polite" hidden></div>
      </div>
      <footer class="tally-bar"><div class="tally"></div></footer>`
    const $ = <T extends Element>(sel: string) => this.el.querySelector(sel) as T
    this.renderer = new Renderer($('.scene'), $('.overlay'))
    this.tallyEl = $('.tally')
    this.footerEl = $('.tally-bar')
    this.selectionEl = $('.selection')
    this.baseEl = $('.frame-base select')
    this.baseEl.addEventListener('change', () => host.setBase(this, Number(this.baseEl.value)))
    this.el.addEventListener('focusin', () => host.activate(this))
    // « Ordonner la phrase » : jusqu'au prochain geste qui change la collection.
    this.tallyEl.addEventListener('click', (e) => {
      if (!(e.target as Element).closest('.sort') || !this.phrase) return
      host.activate(this)
      this.phrase.sorted = true
      this.renderPhrase()
      this.tallyEl.querySelector<HTMLButtonElement>('.sort')?.focus()
    })

    this.input = bindInput($('.overlay'), {
      panel: () => this.panel,
      view: () => this.view(),
      changed: (scene) => this.redraw(scene),
      zoomAt: (k, x, y) => host.zoomAt(this, k, x, y),
      panBy: (dx, dy) => {
        this.pan = clampPan({ x: this.pan.x + dx, y: this.pan.y + dy }, this.panel.world, this.width, this.height, host.scale())
        this.redraw(true)
      },
      overview: () => host.overview(),
      dropping: (shown) => { this.pendingShown = shown },
      spaceHeld: host.spaceHeld,
      activate: () => host.activate(this),
    })
    this.footerEl.hidden = !host.hasFooter()
    parent.append(this.el)
    this.renderer.resize()
    this._panel = makePanel(this.aspect)
    this.attach(this._panel)
  }

  /** Proportions du cadre (largeur / hauteur), pour le monde d'une nouvelle collection. */
  get aspect() { return this.width / Math.max(1, this.height) }

  get panel() { return this._panel }
  get width() { return this.renderer.width }
  get height() { return this.renderer.height }
  get gesture() { return this.input.gesture }

  /** Nouvelle collection dans ce cadre (nouveau tirage, autre base). */
  setPanel(panel: Panel) {
    this._panel.onChange = null
    this._panel = panel
    this.attach(panel)
  }

  private attach(panel: Panel) {
    panel.onChange = (before, after) => this.animate(before, after)
    this.anim = null
    this.pan = NO_PAN
    this.wasFinished = isFinished(panel.collection)
    this.redraw(true)
  }

  private renderPhrase() {
    const p = this.phrase!
    renderPhrase(this.tallyEl, p.collection, p.sorted ? null : createRng(p.seed), p.finished)
  }

  /** Mesure le cadre (après un changement de disposition). */
  resize() {
    this.renderer.resize()
    this.redraw(true)
  }

  /** Échelle de la vue d'ensemble de ce cadre seul. */
  fit(): number {
    return fitScale(this.panel.world, this.width, this.height)
  }

  view(): View {
    return viewOf(this.panel.world, this.width, this.height, this.host.scale(), this.pan)
  }

  redraw(scene = true) {
    if (scene) this.sceneDirty = true
    this.overlayDirty = true
    this.host.changed()
  }

  private animate(before: Collection, after: Collection) {
    const now = performance.now()
    const shown = this.anim ? posesAt(this.anim.tr, (now - this.anim.start) / DURATION) : new Map<number, Pose>()
    if (this.pendingShown) for (const [id, p] of this.pendingShown) shown.set(id, p)
    this.pendingShown = null
    this.anim = this.host.reducedMotion() ? null : { tr: transition(before, after, shown), start: now }
    this.redraw(true)
  }

  /** Dessine ce qui a changé ; vrai si une animation continue. */
  draw(now: number): boolean {
    const panel = this.panel
    const v = this.view()
    const t = this.anim ? (now - this.anim.start) / DURATION : 1
    if (this.anim && t >= 1) {
      this.anim = null
      this.sceneDirty = true
    }
    const drag = this.gesture.drag
    if (this.sceneDirty) {
      const hidden = new Set<number>(drag?.ids ?? [])
      if (this.anim) for (const id of this.anim.tr.animated) hidden.add(id)
      this.renderer.drawScene(panel.collection, panel.selection, panel.world, v, hidden)
      this.sceneDirty = false
    }
    if (this.overlayDirty || this.anim) {
      const drawn: Drawn[] = []
      if (this.anim) {
        for (const s of this.anim.tr.sprites) {
          const p = poseAt(s, t)
          if (p) drawn.push({ it: s.item, ...p, selected: panel.selection.has(s.item.id) })
        }
      }
      if (drag) {
        const ids = new Set(drag.ids)
        for (const it of panel.collection.items) if (ids.has(it.id)) drawn.push(drawnOf(it, panel.selection.has(it.id), drag.dx, drag.dy))
      }
      this.renderer.drawOverlay(v, panel.collection.base, { lasso: this.gesture.lasso, drawn })
      this.overlayDirty = false
    }
    return this.anim !== null
  }

  /** Après un changement de mode : la scène, la phrase et l'œuf du sélecteur de base reprennent leurs couleurs. */
  recolor() {
    const label = this.baseEl.parentElement!
    label.querySelector('.emblem')?.replaceWith(document.createRange().createContextualFragment(emblemIcon(MIN_BASE, 1, 18)))
    if (this.phrase) this.renderPhrase()
    this.redraw(true)
  }

  /** Tableau, compteur, base, cadre actif ; signal de fin (jamais N). */
  update(d: Display) {
    const c = this.panel.collection
    const finished = isFinished(c)
    this.el.classList.toggle('active', d.active)
    const baseLabel = this.baseEl.parentElement!
    baseLabel.hidden = !d.ownBase
    if (d.ownBase) this.baseEl.value = String(c.base)
    // Rien : le bas du cadre disparaît, la scène prend la place ; sinon le tableau (à « ? » ou entier) ou la phrase.
    const off = d.reveal === 'off'
    if (this.footerEl.hidden !== off) {
      this.footerEl.hidden = off
      this.resize()
    }
    const showTally = d.reveal === 'table' || d.reveal === 'hidden'
    if (off) this.phrase = null
    else if (showTally) {
      this.phrase = null
      renderTally(this.tallyEl, c, d.reveal === 'table', finished)
    } else if (d.reveal === 'phrase') {
      const p = this.phrase
      if (!p || p.collection !== c || p.finished !== finished) {
        // Même collection : même ordre (et toujours ordonnée si on l'a demandé) ; sinon, nouveau mélange.
        const same = p !== null && p.collection === c
        this.phrase = { collection: c, seed: same ? p.seed : this.phraseSeed++, finished, sorted: same && p.sorted }
        this.renderPhrase()
      }
    }
    if (d.selectionCounter) renderSelection(this.selectionEl, c, this.panel.selection, d.reveal === 'phrase' || d.reveal === 'table')
    else this.selectionEl.hidden = true
    if (finished && !this.wasFinished) {
      // Le halo vert : sur le tableau ou la phrase, ou sur le contour du cadre au niveau « rien ».
      const target = off ? this.el : this.tallyEl
      target.classList.remove('arrived')
      void target.offsetWidth
      target.classList.add('arrived')
      this.host.announce(showTally ? 'Collection finie : le tableau donne l’écriture de N.' : 'Collection finie.')
    }
    this.el.classList.toggle('done', off && finished)
    this.wasFinished = finished
  }
}
