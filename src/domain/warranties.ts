import { monthsAfter } from './dates.ts'
import type { ProjectDocument } from './project.ts'
import { purchases } from './purchases.ts'
import { quotes } from './subcontractors.ts'

export const LENGTH_UNITS = ['months', 'years', 'lifetime'] as const
export type LengthUnit = (typeof LENGTH_UNITS)[number]
export type WarrantyLength = { unit: 'months' | 'years'; count: number } | { unit: 'lifetime' }

// A promise to put right one Purchase, or the work of one Quote. `name` is what that was called when the Warranty was added, to
// name it by once it is gone. `start` is only what the Owner-Builder typed (see `warrantyStart`), `YYYY-MM-DD`.
export type Warranty = { id: string; for: { purchaseId: string } | { quoteId: string }; name: string; length: WarrantyLength; start?: string; givenBy?: string; terms?: string }

export const warranties = (doc: ProjectDocument): Warranty[] => doc.warranties ?? []

// Whether a length can be one: a whole number of months or years, 1 or more, or a lifetime, which has no number.
export function isLength(v: unknown): v is WarrantyLength {
  if (typeof v !== 'object' || v === null) return false
  const { unit, count } = v as { unit?: unknown; count?: unknown }
  return unit === 'lifetime' ? count === undefined : (unit === 'months' || unit === 'years') && Number.isInteger(count) && (count as number) >= 1
}

// What a Warranty can be added for: every Purchase that isn't returned, and the accepted Quotes.
export const warrantyTargets = (doc: ProjectDocument) => ({ purchases: purchases(doc).filter((p) => p.status !== 'returned'), quotes: quotes(doc).filter((q) => q.accepted) })

// Records a Warranty; one for anything else, or with a length that can't be one, is refused.
export function addWarranty(doc: ProjectDocument, w: Warranty): ProjectDocument {
  const targets = warrantyTargets(doc)
  const f = w.for
  const known = 'purchaseId' in f ? targets.purchases.some((p) => p.id === f.purchaseId) : targets.quotes.some((q) => q.id === f.quoteId)
  return known && isLength(w.length) ? { ...doc, warranties: [...warranties(doc), w] } : doc
}

export function editWarranty(doc: ProjectDocument, id: string, change: Partial<Pick<Warranty, 'length' | 'start' | 'givenBy' | 'terms'>>): ProjectDocument {
  if (!warranties(doc).some((w) => w.id === id) || (change.length && !isLength(change.length))) return doc
  return { ...doc, warranties: warranties(doc).map((w) => (w.id === id ? { ...w, ...change } : w)) }
}

export const deleteWarranty = (doc: ProjectDocument, id: string): ProjectDocument =>
  warranties(doc).some((w) => w.id === id) ? { ...doc, warranties: warranties(doc).filter((w) => w.id !== id) } : doc

// The day it starts: as typed, or else the day its Purchase was delivered, read as recorded so it is still known once its Change is gone.
export const warrantyStart = (doc: ProjectDocument, w: Warranty): string | undefined =>
  w.start ?? ('purchaseId' in w.for ? doc.purchaseDetails?.[w.for.purchaseId]?.delivered : undefined)

// The last day it covers; undefined if it hasn't started, is for a lifetime or runs past any date the calendar can hold.
export function warrantyEnd(doc: ProjectDocument, w: Warranty): string | undefined {
  const start = warrantyStart(doc, w)
  if (!start || w.length.unit === 'lifetime') return undefined
  return monthsAfter(start, w.length.count * (w.length.unit === 'years' ? 12 : 1))
}

export function isEnded(doc: ProjectDocument, w: Warranty, today: string): boolean {
  const end = warrantyEnd(doc, w)
  return !!end && end < today
}

// Why a Warranty may no longer hold: its Purchase is returned, its Quote isn't accepted, or either isn't in the Project.
export function warrantyMark(doc: ProjectDocument, { for: f }: Warranty): 'returned' | 'not accepted' | 'gone' | undefined {
  if ('purchaseId' in f) {
    const p = purchases(doc).find((x) => x.id === f.purchaseId)
    return !p ? 'gone' : p.status === 'returned' ? 'returned' : undefined
  }
  const q = quotes(doc).find((x) => x.id === f.quoteId)
  return !q ? 'gone' : q.accepted ? undefined : 'not accepted'
}

// Every Warranty: the soonest to end first, then those for a lifetime, those not started, and those ended or marked.
export function sortedWarranties(doc: ProjectDocument, today: string): Warranty[] {
  const place = (w: Warranty) => (warrantyMark(doc, w) || isEnded(doc, w, today) ? 3 : !warrantyStart(doc, w) ? 2 : w.length.unit === 'lifetime' ? 1 : 0)
  const key = (w: Warranty) => `${place(w)} ${warrantyEnd(doc, w) ?? '~'}` // one with no end after those with one
  return warranties(doc).map((w) => ({ w, key: key(w) })).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).map(({ w }) => w)
}
