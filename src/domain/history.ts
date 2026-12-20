// Undo/redo: history is a stack of documents, since every edit is a pure document → document function.
// ponytail: unbounded and per-session; cap the past if memory ever matters.
export type History<T> = { past: T[]; present: T; future: T[] }

export const startHistory = <T>(present: T): History<T> => ({ past: [], present, future: [] })

export const commit = <T>(h: History<T>, next: T): History<T> =>
  next === h.present ? h : { past: [...h.past, h.present], present: next, future: [] }

export const undo = <T>(h: History<T>): History<T> =>
  h.past.length ? { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] } : h

export const redo = <T>(h: History<T>): History<T> =>
  h.future.length ? { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) } : h
