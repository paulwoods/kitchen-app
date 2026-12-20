import type { ProjectDocument } from './project.ts'
import { editTask, tasks, type Trade } from './tasks.ts'

// A person or company the Owner-Builder hires, working in one or more Trades.
export type Subcontractor = { id: string; name: string; contact: string; trades: Trade[] }

// A Subcontractor's offer to do a set of Tasks (by Task id) for `price`, in cents. At most one accepted Quote covers
// any given Task.
export type Quote = { id: string; subcontractorId: string; price: number; taskIds: string[]; accepted?: true }

export const subcontractors = (doc: ProjectDocument): Subcontractor[] => doc.subcontractors ?? []
export const quotes = (doc: ProjectDocument): Quote[] => doc.quotes ?? []

export function addSubcontractor(doc: ProjectDocument, sub: Subcontractor): ProjectDocument {
  return { ...doc, subcontractors: [...subcontractors(doc), sub] }
}

// Records a Quote; one for an unknown Subcontractor, covering no Task or at a negative price is refused.
export function addQuote(doc: ProjectDocument, quote: Omit<Quote, 'accepted'>): ProjectDocument {
  const known = subcontractors(doc).some((s) => s.id === quote.subcontractorId)
  return known && quote.taskIds.length && quote.price >= 0 ? { ...doc, quotes: [...quotes(doc), quote] } : doc
}

// Why a Quote can't be accepted: another accepted Quote already covers some of its Tasks. `undefined` if it can.
export function whyNotAccept(doc: ProjectDocument, id: string): string | undefined {
  const q = quotes(doc).find((x) => x.id === id)
  if (!q) return undefined
  // Only Tasks that still exist count: a deleted one can't be paid for twice.
  const shared = (x: Quote) => tasks(doc).filter((t) => x.taskIds.includes(t.id) && q.taskIds.includes(t.id))
  const rival = quotes(doc).find((x) => x.accepted && x.id !== id && shared(x).length)
  if (!rival) return undefined
  const names = shared(rival).map((t) => t.name)
  const who = subcontractors(doc).find((s) => s.id === rival.subcontractorId)?.name
  return `${who}'s accepted Quote already covers ${new Intl.ListFormat('en').format(names)}.`
}

// Accepts a Quote and assigns its Subcontractor to its Tasks, unless another accepted Quote covers one of them (see
// `whyNotAccept`).
export function acceptQuote(doc: ProjectDocument, id: string): ProjectDocument {
  const quote = quotes(doc).find((q) => q.id === id)
  if (!quote || whyNotAccept(doc, id)) return doc
  const done: ProjectDocument = { ...doc, quotes: quotes(doc).map((q) => (q === quote ? { ...q, accepted: true as const } : q)) }
  return quote.taskIds.reduce((d, t) => editTask(d, t, { subcontractorId: quote.subcontractorId }), done)
}

// Withdraws a Quote's acceptance. Who is assigned to its Tasks stays as it is: nothing is changed automatically.
export function withdrawQuote(doc: ProjectDocument, id: string): ProjectDocument {
  if (!quotes(doc).some((q) => q.id === id && q.accepted)) return doc
  return { ...doc, quotes: quotes(doc).map(({ accepted, ...q }) => (q.id === id ? q : { ...q, ...(accepted && { accepted }) })) }
}

// The Tasks assigned to someone other than the Subcontractor of the accepted Quote covering them, keyed by Task id,
// mapped to that Quote. Only a warning.
export function quoteMismatches(doc: ProjectDocument): Map<string, Quote> {
  const covering = quotes(doc).filter((q) => q.accepted)
  const mismatches = new Map<string, Quote>()
  for (const t of tasks(doc)) {
    const q = covering.find((x) => x.taskIds.includes(t.id))
    if (q && q.subcontractorId !== t.subcontractorId) mismatches.set(t.id, q)
  }
  return mismatches
}
