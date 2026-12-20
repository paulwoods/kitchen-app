import { changes } from './changes.ts'
import { BOXES, type ProjectDocument } from './project.ts'
import { label, tasks, type Task } from './tasks.ts'

export const PURCHASE_STATUSES = ['needed', 'ordered', 'delivered', 'returned'] as const
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number]

// What the Owner-Builder recorded of a Purchase, as the Project document stores it, keyed by its Change id. Prices
// are in cents, Lead Time in days and dates `YYYY-MM-DD`. `quoteId` is a Quote whose price includes it, so the
// Budget leaves its own price out once that Quote is accepted.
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
}

// A buyable item the Project needs, for an Add or Replace of a Cabinet, Countertop, Appliance, Fixture or Flooring.
export type Purchase = PurchaseDetails & { changeId: string; name: string; status: PurchaseStatus }

// Every Purchase of the Project: derived from its Changes, never stored, with the Owner-Builder's details on top.
// Small materials (wire, pipe, drywall) are never Purchases: Walls, Openings and Utility Points buy nothing.
export function purchases(doc: ProjectDocument): Purchase[] {
  return changes(doc)
    .filter((c) => (c.kind === 'add' || c.kind === 'replace') && (c.elementKind in BOXES || c.elementKind === 'countertop' || c.elementKind === 'flooring'))
    .map((c) => ({ changeId: c.id, name: label(c.elementKind), status: 'needed', ...doc.purchaseDetails?.[c.id] }))
}

// Records details of a Purchase, on top of those already recorded; an unknown Purchase leaves the document as it was.
export function editPurchase(doc: ProjectDocument, changeId: string, details: PurchaseDetails): ProjectDocument {
  if (!purchases(doc).some((p) => p.changeId === changeId)) return doc
  const all = doc.purchaseDetails ?? {}
  return { ...doc, purchaseDetails: { ...all, [changeId]: { ...all[changeId], ...details } } }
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
