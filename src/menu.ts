/**
 * Menu déroulant sous un bouton de la barre (« Voir N », « Tout ranger ») : s'ouvre au clic,
 * se parcourt aux flèches, se valide avec Entrée ou Espace, se ferme avec Échap ou un clic ailleurs.
 */

export interface Menu {
  readonly isOpen: () => boolean
  readonly close: (refocus?: boolean) => void
}

/**
 * `build` donne le contenu à chaque ouverture : des boutons de rôle menuitem, menuitemradio ou
 * menuitemcheckbox. `pick` reçoit le bouton choisi ; s'il rend `true`, le menu reste ouvert
 * (case à cocher) et son contenu est refait.
 */
export function bindMenu(button: HTMLButtonElement, menu: HTMLElement, build: () => string, pick: (item: HTMLButtonElement) => boolean | void): Menu {
  const items = () => [...menu.querySelectorAll<HTMLButtonElement>('[role^=menuitem]')]
  const isOpen = () => !menu.hidden

  const open = () => {
    menu.innerHTML = build()
    menu.hidden = false
    button.setAttribute('aria-expanded', 'true')
    const all = items()
    ;(all.find((it) => it.getAttribute('aria-checked') === 'true' && it.role === 'menuitemradio') ?? all[0])?.focus()
  }
  const close = (refocus = false) => {
    if (!isOpen()) return
    menu.hidden = true
    button.setAttribute('aria-expanded', 'false')
    if (refocus) button.focus()
  }

  button.addEventListener('click', () => (isOpen() ? close() : open()))
  menu.addEventListener('click', (e) => {
    const item = (e.target as Element).closest<HTMLButtonElement>('[role^=menuitem]')
    if (!item) return
    const index = items().indexOf(item)
    if (pick(item) === true) {
      menu.innerHTML = build()
      items()[index]?.focus()
    } else close(true)
  })
  menu.addEventListener('keydown', (e) => {
    const all = items()
    const i = all.indexOf(document.activeElement as HTMLButtonElement)
    const go = (j: number) => all[(j + all.length) % all.length]?.focus()
    if (e.key === 'ArrowDown') go(i + 1)
    else if (e.key === 'ArrowUp') go(i - 1)
    else if (e.key === 'Home') go(0)
    else if (e.key === 'End') go(all.length - 1)
    else if (e.key === 'Escape') close(true)
    else if (e.key === 'Tab') { close(); return }
    else return
    e.preventDefault()
    e.stopPropagation()
  })
  document.addEventListener('pointerdown', (e) => {
    if (!(e.target instanceof Node) || (!menu.contains(e.target) && !button.contains(e.target))) close()
  })
  return { isOpen, close }
}
