/** Tableau de comptage et compteur de sélection (SPECS §5, §7). */

import { boxLayout } from './box'
import { emblemOf } from './emblems'
import type { Collection, Selection } from './model'
import { CORNER, orderColors } from './renderer'
import { phrase, selectionCount, tally } from './text'
import type { Rng } from './model'

/** Tracés de l'emblème d'un ordre, dans sa couleur (grille de 24) ; l'œuf est rempli. */
function emblemPaths(base: number, order: number): string {
  const { fill, stroke } = orderColors(order)
  if (order === 0) return `<path d="${emblemOf(base, 1)!.paths[0]}" fill="${fill}"/>`
  return `<g fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${emblemOf(base, order)!.paths.map((d) => `<path d="${d}"/>`).join('')}</g>`
}

/** L'icône seule d'un ordre (phrase, menu « Tout ranger »). */
export function emblemIcon(base: number, order: number, size = 20): string {
  return `<svg class="emblem" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true">${emblemPaths(base, order)}</svg>`
}

/** Taille de l'icône dans une silhouette (au moins), ou au-dessus d'une silhouette trop plate, en px. */
const ICON_MIN = 11
const ICON_ABOVE = 12

/** Petite silhouette d'un ordre, comme sur la scène, en SVG ; son emblème dedans s'il y tient, sinon au-dessus. */
export function badge(base: number, order: number): string {
  const { fill, stroke } = orderColors(order)
  // Un œuf : le contour de l'icône Lucide `egg`, rempli.
  if (order === 0) return `<svg class="badge" viewBox="3 1 18 22" width="10" height="12" aria-hidden="true"><path d="${emblemOf(base, 1)!.paths[0]}" fill="${fill}"/></svg>`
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
  const icon = (size: number, x: number, y: number) => `<g transform="translate(${x} ${y}) scale(${size / 24})">${emblemPaths(base, order)}</g>`
  const shape = `<rect width="${bw}" height="${bh}" rx="${r}" fill="${fill}"/>${lines}`
  const inner = Math.min(bw, bh) * 0.62
  if (inner >= ICON_MIN) {
    return `<svg class="badge" viewBox="0 0 ${bw} ${bh}" width="${bw}" height="${bh}" aria-hidden="true">${shape}${icon(inner, (bw - inner) / 2, (bh - inner) / 2)}</svg>`
  }
  // Boîte trop plate : l'icône au-dessus de la silhouette.
  const W = Math.max(bw, ICON_ABOVE), H = ICON_ABOVE + 2 + bh
  return `<svg class="badge" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${icon(ICON_ABOVE, (W - ICON_ABOVE) / 2, 0)}<g transform="translate(${(W - bw) / 2} ${ICON_ABOVE + 2})">${shape}</g></svg>`
}

/** Le tableau : une colonne par ordre ; vert quand la collection est finie. */
export function renderTally(el: HTMLElement, c: Collection, revealed: boolean, finished: boolean) {
  const columns = tally(c, revealed)
  el.classList.toggle('done', finished)
  el.innerHTML =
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

/** Icône Lucide `arrow-down-wide-narrow` du bouton « Ordonner ». */
const SORT_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 16 4 4 4-4" /><path d="M7 20V4" /><path d="M11 4h10" /><path d="M11 8h7" /><path d="M11 12h4" /></svg>'

/**
 * La phrase : « 2 cartons [icône] et 3 œufs [icône] », dans un ordre tiré au hasard (ou ordonnée sans
 * tirage) ; verte quand la collection est finie. Le bouton « Ordonner » la suit, s'il y a de quoi ordonner.
 */
export function renderPhrase(el: HTMLElement, c: Collection, rng: Rng | null, finished: boolean) {
  const terms = phrase(c, rng)
  el.classList.toggle('done', finished)
  el.innerHTML =
    `<p class="phrase" aria-label="${terms.map((t) => t.text).join(' et ')}${finished ? ', collection finie' : ''}">` +
    terms.map((t) => `<span class="term">${t.text} ${emblemIcon(c.base, t.order)}</span>`).join('<span class="and"> et </span>') +
    '</p>' +
    (terms.length > 1
      ? `<button type="button" class="icon sort" data-tip="Ordonner la phrase" aria-label="Ordonner la phrase, du plus grand au plus petit" aria-pressed="${!rng}">${SORT_ICON}</button>`
      : '')
}
