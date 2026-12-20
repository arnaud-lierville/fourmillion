/** Textes de l'interface. */

const integer = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 })

/** Nombre entier à la française, groupé par une espace insécable : 3 407. */
export function formatNumber(n: number): string {
  return integer.format(n)
}
