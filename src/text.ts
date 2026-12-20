/** Textes de l'interface : nombres, noms des ordres, tableau de comptage, compteur de sélection. Aucun accès au DOM. */

import { emblemOf, LOGISTICS, maxOrder } from './emblems'
import { countByOrder, type Collection, type Rng, type Selection } from './model'

const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/** Nombre entier à la française, groupé par une espace insécable : 3 407. */
export function formatNumber(n: number): string {
  return integer.format(n)
}

/** Nom d'un ordre, celui de son emblème : œuf(s), boîte(s) de 10 œufs, carton(s) de 100 œufs, lot(s) de 1 000 œufs… */
export function orderName(order: number, base: number, plural = true): string {
  const e = emblemOf(base, order)
  if (!e) return plural ? 'œufs' : 'œuf'
  return `${plural ? e.plural : e.name} de ${formatNumber(base ** order)} œufs`
}

/**
 * Nom accordé au nombre, sans la contenance : 1 œuf, 3 œufs, 1 camion, 2 cartons. En base 2, où tous
 * les rangs au-dessus de 1 sont des lots, la contenance les distingue : 1 lot de 8.
 */
export function shortName(order: number, base: number, count: number): string {
  const e = emblemOf(base, order)
  if (!e) return count > 1 ? 'œufs' : 'œuf'
  const name = count > 1 ? e.plural : e.name
  return order > 1 && maxOrder(base) > LOGISTICS.length ? `${name} de ${formatNumber(base ** order)}` : name
}

export interface Term {
  readonly order: number
  readonly text: string
}

/**
 * La phrase (niveau « phrase ») : un terme par rang présent, dans un ordre tiré au hasard,
 * qui change à chaque geste : « 2 cartons et 3 œufs et 1 camion ». Elle vaut toujours N.
 * Sans tirage (`null`), elle est ordonnée du plus grand rang au plus petit, comme l'écriture de N.
 */
export function phrase(c: Collection, rng: Rng | null): Term[] {
  const terms: Term[] = []
  countByOrder(c.items).forEach((n, order) => {
    if (n) terms.push({ order, text: `${formatNumber(n)} ${shortName(order, c.base, n)}` })
  })
  if (!rng) return terms.reverse()
  for (let i = terms.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[terms[i], terms[j]] = [terms[j], terms[i]]
  }
  return terms
}

/** Accord : « sélectionnées » pour les boîtes et les palettes. */
const agree = (order: number, base: number, word: string) => (emblemOf(base, order)?.feminine ? `${word}es` : `${word}s`)

export interface Column {
  readonly order: number
  /** Ce qui s'affiche : le nombre, ou « ? » tant qu'il en reste au moins b et que N est masqué. */
  readonly value: string
  /** Texte accessible, sans jamais donner N quand il est masqué. */
  readonly label: string
}

/**
 * Tableau de comptage : une colonne par ordre, du plus grand présent jusqu'aux objets,
 * pour se lire comme l'écriture de N en base b. Avec N masqué, une colonne affiche « ? »
 * tant qu'il reste au moins b éléments libres de cet ordre (SPECS §5).
 */
export function tally(c: Collection, revealed: boolean): Column[] {
  const counts = countByOrder(c.items)
  const columns: Column[] = []
  for (let order = counts.length - 1; order >= 0; order--) {
    const n = counts[order]
    const hidden = !revealed && n >= c.base
    const value = hidden ? '?' : formatNumber(n)
    const name = orderName(order, c.base, n !== 1)
    columns.push({ order, value, label: hidden ? `${orderName(order, c.base)} : au moins ${formatNumber(c.base)}, à ranger` : `${value} ${name}` })
  }
  return columns
}

export interface Chip {
  readonly order: number
  readonly text: string
  readonly label: string
}

/**
 * Compteur de sélection : un nombre par ordre présent, du plus petit au plus grand.
 * « 7 / 10 » sous b ; au-delà, « au moins 10 » si N est masqué, le nombre exact sinon.
 */
export function selectionCount(c: Collection, selection: Selection, revealed: boolean): Chip[] {
  const counts = countByOrder(c.items.filter((it) => selection.has(it.id)))
  const b = formatNumber(c.base)
  const chips: Chip[] = []
  counts.forEach((n, order) => {
    if (!n) return
    const text = n < c.base ? `${formatNumber(n)} / ${b}` : revealed ? formatNumber(n) : `au moins ${b}`
    chips.push({ order, text, label: `${orderName(order, c.base)} ${agree(order, c.base, 'sélectionné')} : ${text}` })
  })
  return chips
}
