/**
 * Emblèmes des boîtes : une échelle d'icônes de la logistique, une par rang, avec son nom (SPECS §6).
 * Tracés recopiés des icônes Lucide officielles (lucide-icons/lucide, dossier icons), un tracé par élément :
 * cercles et lignes brisées sont réécrits en tracés équivalents. Aucun accès au DOM.
 */

import { MAX_TOTAL } from './model'

export interface Emblem {
  /** Nom de l'icône Lucide. */
  readonly icon: string
  readonly name: string
  readonly plural: string
  readonly feminine: boolean
  /** Tracés SVG dans une grille de 24, à dessiner en traits de 2. */
  readonly paths: readonly string[]
}

/** Du rang 1 au rang 8 : colis, lot, palette, conteneur, camion, train, cargo, entrepôt. */
export const LOGISTICS: readonly Emblem[] = [
  {
    icon: 'package',
    name: 'colis',
    plural: 'colis',
    feminine: false,
    paths: [
      'M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z',
      'M12 22V12',
      'M3.29 7L12 12L20.71 7',
      'm7.5 4.27 9 5.15',
    ],
  },
  {
    icon: 'boxes',
    name: 'lot',
    plural: 'lots',
    feminine: false,
    paths: [
      'M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3z',
      'm7 16.5-4.74-2.85',
      'm7 16.5 5-3',
      'M7 16.5v5.17',
      'M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5z',
      'm17 16.5-5-3',
      'm17 16.5 4.74-2.85',
      'M17 16.5v5.17',
      'M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0z',
      'M12 8 7.26 5.15',
      'm12 8 4.74-2.85',
      'M12 13.5V8',
    ],
  },
  {
    icon: 'forklift',
    name: 'palette',
    plural: 'palettes',
    feminine: true,
    paths: [
      'M12 12H5a2 2 0 0 0-2 2v5',
      'M15 19h7',
      'M16 19V2',
      'M6 12V7a2 2 0 0 1 2-2h2.172a2 2 0 0 1 1.414.586l3.828 3.828A2 2 0 0 1 16 10.828',
      'M7 19h4',
      'M11 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
      'M3 19a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    ],
  },
  {
    icon: 'container',
    name: 'conteneur',
    plural: 'conteneurs',
    feminine: false,
    paths: [
      'M22 7.7c0-.6-.4-1.2-.8-1.5l-6.3-3.9a1.72 1.72 0 0 0-1.7 0l-10.3 6c-.5.2-.9.8-.9 1.4v6.6c0 .5.4 1.2.8 1.5l6.3 3.9a1.72 1.72 0 0 0 1.7 0l10.3-6c.5-.3.9-1 .9-1.5Z',
      'M10 21.9V14L2.1 9.1',
      'm10 14 11.9-6.9',
      'M14 19.8v-8.1',
      'M18 17.5V9.4',
    ],
  },
  {
    icon: 'truck',
    name: 'camion',
    plural: 'camions',
    feminine: false,
    paths: [
      'M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2',
      'M15 18H9',
      'M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14',
      'M15 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
      'M5 18a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
    ],
  },
  {
    icon: 'train-front',
    name: 'train',
    plural: 'trains',
    feminine: false,
    paths: [
      'M8 3.1V7a4 4 0 0 0 8 0V3.1',
      'm9 15-1-1',
      'm15 15 1-1',
      'M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z',
      'm8 19-2 3',
      'm16 19 2 3',
    ],
  },
  {
    icon: 'ship',
    name: 'cargo',
    plural: 'cargos',
    feminine: false,
    paths: [
      'M12 2v2',
      'M12 9.189V13',
      'M19 12V6a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6',
      'M19.38 19A11.6 11.6 0 0 0 21 13l-8.188-3.639a2 2 0 0 0-1.624 0L3 13.001a11.6 11.6 0 0 0 2.81 7.76',
      'M2 20c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1s1.2 1 2.5 1c2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1',
    ],
  },
  {
    icon: 'warehouse',
    name: 'entrepôt',
    plural: 'entrepôts',
    feminine: false,
    paths: [
      'M18 21V10a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1v11',
      'M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 1.132-1.803l7.95-3.974a2 2 0 0 1 1.837 0l7.948 3.974A2 2 0 0 1 22 8z',
      'M6 13h12',
      'M6 17h12',
    ],
  },
]

/** Quand l'échelle ne suffit pas (base 2) : la même boîte à tous les rangs. */
export const GENERIC: Emblem = { ...LOGISTICS[0], name: 'boîte', plural: 'boîtes', feminine: true }

/** Rang le plus haut qu'une base peut atteindre avec au plus MAX_TOTAL objets. */
export function maxOrder(base: number): number {
  let order = 0
  for (let size = base; size <= MAX_TOTAL; size *= base) order++
  return order
}

/** Emblème d'un rang : l'échelle logistique si elle couvre tous les rangs de la base, sinon la boîte générique. */
export function emblemOf(base: number, order: number): Emblem | null {
  if (order < 1) return null
  return maxOrder(base) <= LOGISTICS.length ? LOGISTICS[order - 1] : GENERIC
}
