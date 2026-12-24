import { changeSnapshots, changes } from './changes.ts'
import { BOXES, type ProjectDocument } from './project.ts'
import { label, tasks, type Task } from './tasks.ts'

export const PURCHASE_STATUSES = ['needed', 'ordered', 'delivered', 'returned'] as const
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number]

// What the Owner-Builder recorded of a Purchase, as the Project document stores it, keyed by its Change id. Prices
// are in cents, Lead Time in days and dates `YYYY-MM-DD`. `quoteId` is a Quote whose price includes it, so the
// Budget leaves its own price out once that Quote is accepted. `orderedFor` is what its Change came to (see
// `changeSnapshots`) when it was ordered: set by `editPurchase`, never typed in.
export type PurchaseDetails = {
  status?: PurchaseStatus
  item?: string
  supplier?: string
  price?: number
  ordered?: string
  leadTime?: number
  expected?: string
  delivered?: string
  quoteId?: string
  orderedFor?: string
}

// A buyable item the Project needs, for an Add or Replace of a Cabinet, Countertop, Appliance, Fixture or Flooring.
// An `orphaned` one was ordered for a Change that no longer exists.
export type Purchase = PurchaseDetails & { changeId: string; name: string; status: PurchaseStatus; orphaned?: true }

// At or past ordered, and not sent back.
export const isOrdered = (p: PurchaseDetails) => p.status === 'ordered' || p.status === 'delivered'

// Every Purchase of the Project: derived from its Changes, never stored, with the Owner-Builder's details on top;
// then those ordered for a Change since gone, so they can be cancelled or returned. Small materials (wire, pipe,
// drywall) are never Purchases: Walls, Openings and Utility Points buy nothing.
export function purchases(doc: ProjectDocument): Purchase[] {
  const current = changes(doc)
    .filter((c) => (c.kind === 'add' || c.kind === 'replace') && (c.elementKind in BOXES || c.elementKind === 'countertop' || c.elementKind === 'flooring'))
    .map((c): Purchase => ({ changeId: c.id, name: [label(c.elementKind), c.code].filter(Boolean).join(' '), status: 'needed', ...doc.purchaseDetails?.[c.id] }))
  const gone = Object.entries(doc.purchaseDetails ?? {})
    .filter(([id, d]) => isOrdered(d) && !current.some((p) => p.changeId === id))
    .map(([changeId, d]): Purchase => ({ changeId, name: d.item ?? 'Purchase', status: 'needed', ...d, orphaned: true }))
  return [...current, ...gone]
}

// Records details of a Purchase, on top of those already recorded; an unknown Purchase leaves the document as it was.
// Ordering it records what its Change then came to, so a later edit of the Change flags it.
export function editPurchase(doc: ProjectDocument, changeId: string, details: Omit<PurchaseDetails, 'orderedFor'>): ProjectDocument {
  const p = purchases(doc).find((x) => x.changeId === changeId)
  if (!p) return doc
  const all = doc.purchaseDetails ?? {}
  const next = { ...all[changeId], ...details }
  const orderedFor = !isOrdered(next) ? undefined : isOrdered(p) ? p.orderedFor : changeSnapshots(doc).get(changeId)
  return { ...doc, purchaseDetails: { ...all, [changeId]: { ...next, orderedFor } } }
}

// When a Purchase is expected: as recorded, or else its order date plus its Lead Time (unknown if that runs past any
// date the calendar can hold).
export function expectedDelivery(p: Purchase): string | undefined {
  if (p.expected || !p.ordered || p.leadTime === undefined) return p.expected
  const due = new Date(`${p.ordered}T00:00:00Z`)
  due.setUTCDate(due.getUTCDate() + p.leadTime)
  return Number.isNaN(due.getTime()) ? undefined : due.toISOString().slice(0, 10)
}

// The install Tasks scheduled before their Purchase is expected, keyed by Task id, mapped to that Purchase. An
// install Task is one of the Purchase's Change in the install Phase, or the step that installs it (Flooring goes in
// during finish). Silent once the Purchase is delivered. Only a warning: nothing is refused.
export function deliveryWarnings(doc: ProjectDocument): Map<string, Purchase> {
  const all = tasks(doc)
  const warnings = new Map<string, Purchase>()
  for (const p of purchases(doc)) {
    const due = expectedDelivery(p)
    if (!due || p.status === 'delivered') continue
    const installs = (t: Task) => t.changeId === p.changeId && (t.phase === 'install' || t.id === `${p.changeId}/Install ${p.name}`)
    for (const t of all) if (installs(t) && t.start && t.start < due) warnings.set(t.id, p)
  }
  return warnings
}
