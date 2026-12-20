/** Mode clair ou sombre (SPECS §7) : celui du système, jusqu'à ce qu'on choisisse avec le bouton. */

export type Theme = 'light' | 'dark'
const KEY = 'fourmillion.theme'

const systemLight = matchMedia('(prefers-color-scheme: light)')

function stored(storage: Storage | null): Theme | null {
  try {
    const v = storage?.getItem(KEY)
    return v === 'light' || v === 'dark' ? v : null
  } catch {
    return null
  }
}

/**
 * Applique le mode à la page et appelle `onChange` à chaque changement (au départ compris).
 * Sans choix conservé, la page suit le système, même s'il change en cours de route.
 */
export function bindTheme(storage: Storage | null, onChange: (theme: Theme) => void) {
  let choice = stored(storage)
  const current = (): Theme => choice ?? (systemLight.matches ? 'light' : 'dark')
  const apply = () => {
    const t = current()
    document.documentElement.dataset.theme = t
    onChange(t)
  }
  systemLight.addEventListener('change', () => { if (!choice) apply() })
  apply()
  return {
    current,
    toggle() {
      choice = current() === 'light' ? 'dark' : 'light'
      try { storage?.setItem(KEY, choice) } catch { /* navigation privée : le choix vaut pour la visite */ }
      apply()
    },
  }
}
