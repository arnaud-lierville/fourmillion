/**
 * Annuler, rétablir. Les états sont immuables et partagent leurs éléments :
 * garder un état ne coûte qu'une référence.
 */

export interface History<T> {
  readonly past: readonly T[]
  readonly present: T
  readonly future: readonly T[]
}

export function createHistory<T>(present: T): History<T> {
  return { past: [], present, future: [] }
}

/**
 * Enregistre une action. `before` est l'état juste avant, tel qu'on le voit
 * (avec la sélection du moment) : c'est lui qu'annuler redonnera.
 */
export function record<T>(h: History<T>, before: T, after: T): History<T> {
  return { past: [...h.past, before], present: after, future: [] }
}

export const canUndo = (h: History<unknown>) => h.past.length > 0
export const canRedo = (h: History<unknown>) => h.future.length > 0

/** `current` remplace l'état présent avant de le mettre de côté (la sélection a pu changer depuis). */
export function undo<T>(h: History<T>, current: T = h.present): History<T> {
  if (!canUndo(h)) return h
  return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [current, ...h.future] }
}

export function redo<T>(h: History<T>, current: T = h.present): History<T> {
  if (!canRedo(h)) return h
  return { past: [...h.past, current], present: h.future[0], future: h.future.slice(1) }
}
