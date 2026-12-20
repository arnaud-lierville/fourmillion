/** Tableau de comptage et compteur de sélection (SPECS §5, §7). */

import { boxLayout } from './box'
import type { Collection, Selection } from './model'
import { CORNER, orderColors } from './renderer'
import { formatNumber, selectionCount, tally } from './text'

/** Petite silhouette d'un ordre, comme sur la scène (sans l'emblème), en SVG. */
export function badge(base: number, order: number): string {
  const { fill, stroke } = orderColors(order)
  if (order === 0) return `<svg class="badge" viewBox="0 0 12 12" width="12" height="12" aria-hidden="true"><circle cx="6" cy="6" r="5" fill="${fill}"/></svg>`
  const { w, h } = boxLayout(base, order)
  const k = 26 / Math.max(w, h)
  const bw = w * k, bh = h * k
  const r = CORNER[Math.min(order, 4)] * Math.min(bw, bh)
  const strokes = Math.min(order, 4)
  let lines = ''
  for (let i = 0; i < strokes; i++) {
    const inset = 0.75 + i * 2.2
    if (bw - 2 * inset <= 0 || bh - 2 * inset <= 0) break
    lines += `<rect x="${inset}" y="${inset}" width="${bw - 2 * inset}" height="${bh - 2 * inset}" rx="${Math.max(0, r - inset)}" fill="none" stroke="${stroke}" stroke-width="1.2"/>`
  }
  return `<svg class="badge" viewBox="0 0 ${bw} ${bh}" width="${bw}" height="${bh}" aria-hidden="true"><rect width="${bw}" height="${bh}" rx="${r}" fill="${fill}"/>${lines}</svg>`
}

/** Le tableau : une colonne par ordre ; vert quand la collection est finie. N affiché à gauche s'il est demandé. */
export function renderTally(el: HTMLElement, c: Collection, revealed: boolean, finished: boolean) {
  const columns = tally(c, revealed)
  const n = revealed ? `<div class="n">N = ${formatNumber(c.n)}${c.base !== 10 ? `<small>base ${c.base}</small>` : ''}</div>` : ''
  el.classList.toggle('done', finished)
  el.innerHTML =
    n +
    `<ol class="columns" aria-label="Tableau de comptage${finished ? ', collection finie' : ''}">` +
    columns
      .map((col) => `<li aria-label="${col.label}"><span class="head">${badge(c.base, col.order)}</span><span class="value${col.value === '?' ? ' unknown' : ''}">${col.value}</span></li>`)
      .join('') +
    '</ol>'
}

/** Le compteur : un nombre par ordre sélectionné ; vide sans sélection. */
export function renderSelection(el: HTMLElement, c: Collection, selection: Selection, revealed: boolean) {
  const chips = selectionCount(c, selection, revealed)
  el.hidden = chips.length === 0
  el.innerHTML = chips.map((ch) => `<span class="chip" aria-label="${ch.label}">${badge(c.base, ch.order)}${ch.text}</span>`).join('')
}
