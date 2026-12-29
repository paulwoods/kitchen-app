import { fromChosenLine, webAddress, type FromLine } from './cabinetLines.ts'
import { changeSnapshots, changes } from './changes.ts'
import { BOXES, type ProjectDocument } from './project.ts'
import { label, tasks, type Task } from './tasks.ts'
import { quantityCostOf, type QuantityCost } from './unitPrices.ts'

export const PURCHASE_STATUSES = ['needed', 'ordered', 'delivered', 'returned'] as const
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number]

// What the Owner-Builder recorded of a Purchase, as the Project document stores it, keyed by its Change id. Prices
// are in cents, Lead Time in days and dates `YYYY-MM-DD`. `quoteId` is a Quote whose price includes it, so the
// Budget leaves its own price out once that Quote is accepted. `orderedFor` is what its Change came to (see
// `changeSnapshots`) when it was ordered, and `orderedFrom` what the chosen Cabinet Line said of it then: both
// set by `editPurchase`, never typed in.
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
  orderedFrom?: FromLine
}

// A buyable item the Project needs, for an Add or Replace of a Cabinet, Countertop, Appliance, Fixture or Flooring.
// `link` is the company's page for an Item that comes from a Cabinet Line. An `orphaned` one was ordered for a Change that
// no longer exists. `quantity` is what its area comes to by the Unit Price of its material, only while it has no `price`: it
// follows the plan and the Unit Price even once ordered, and is never Committed.
export type Purchase = PurchaseDetails & { changeId: string; name: string; status: PurchaseStatus; link?: string; quantity?: QuantityCost; orphaned?: true }

const isNeeded = (p: PurchaseDetails) => (p.status ?? 'needed') === 'needed'
// At or past ordered, and not sent back.
export const isOrdered = (p: PurchaseDetails) => p.status === 'ordered' || p.status === 'delivered'

// What a Cabinet Line says of a Purchase wherever the Owner-Builder typed nothing: the chosen one's as it stands while
// the Purchase is needed, then as it was when ordered.
const lineValues = (doc: ProjectDocument, changeId: string, d: PurchaseDetails = {}) =>
  isNeeded(d) ? fromChosenLine(doc, changeId) : d.orderedFrom
const typed = (d: PurchaseDetails = {}): PurchaseDetails => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined))
// The two together. The link is the Cabinet Line's Item's, so one typed has none; it is checked again, as a Project file
// can hold any address.
const withLineValues = (doc: ProjectDocument, changeId: string): PurchaseDetails & { link?: string } => {
  const d = doc.purchaseDetails?.[changeId]
  const from = lineValues(doc, changeId, d)
  return { ...from, ...typed(d), link: d?.item === undefined ? webAddress(from?.link) : undefined }
}

// Every Purchase of the Project: derived from its Changes, never stored, with the Owner-Builder's details on top;
// then those ordered for a Change since gone, so they can be cancelled or returned. Small materials (wire, pipe,
// drywall) are never Purchases: Walls, Openings and Utility Points buy nothing.
export function purchases(doc: ProjectDocument): Purchase[] {
  const current = changes(doc)
    .filter((c) => (c.kind === 'add' || c.kind === 'replace') && (c.elementKind in BOXES || c.elementKind === 'countertop' || c.elementKind === 'flooring'))
    .map((c): Purchase => {
      const p: Purchase = { changeId: c.id, name: [label(c.elementKind), c.code].filter(Boolean).join(' '), status: 'needed', ...withLineValues(doc, c.id) }
      const quantity = p.price === undefined ? quantityCostOf(doc, c) : undefined
      return quantity ? { ...p, quantity } : p
    })
  const gone = Object.entries(doc.purchaseDetails ?? {})
    .filter(([id, d]) => isOrdered(d) && !current.some((p) => p.changeId === id))
    .map(([changeId, d]): Purchase => ({ changeId, name: d.item ?? d.orderedFrom?.item ?? 'Purchase', status: 'needed', ...withLineValues(doc, changeId), orphaned: true }))
  return [...current, ...gone]
}

// Records details of a Purchase, on top of those already recorded; an unknown Purchase leaves the document as it was.
// Ordering it records what its Change then came to, so a later edit of the Change flags it, and what the chosen Cabinet
// Line said of it, so a later edit or choice of one leaves it alone.
export function editPurchase(doc: ProjectDocument, changeId: string, details: Omit<PurchaseDetails, 'orderedFor' | 'orderedFrom'>): ProjectDocument {
  const p = purchases(doc).find((x) => x.changeId === changeId)
  if (!p) return doc
  const all = doc.purchaseDetails ?? {}
  const next = { ...all[changeId], ...details }
  const orderedFor = !isOrdered(next) ? undefined : isOrdered(p) ? p.orderedFor : changeSnapshots(doc).get(changeId)
  const orderedFrom = isNeeded(next) ? undefined : isNeeded(p) ? fromChosenLine(doc, changeId) : p.orderedFrom
  return { ...doc, purchaseDetails: { ...all, [changeId]: { ...next, orderedFor, orderedFrom } } }
}

// The date some days after another, both `YYYY-MM-DD`; undefined if it is past any the calendar can hold.
export function daysAfter(date: string, days: number): string | undefined {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().slice(0, 10)
}

// When a Purchase is expected: as recorded, or else its order date plus its Lead Time (unknown if that runs past any
// date the calendar can hold).
export function expectedDelivery(p: Purchase): string | undefined {
  if (p.expected || !p.ordered || p.leadTime === undefined) return p.expected
  return daysAfter(p.ordered, p.leadTime)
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
    const installs = (t: Task) => t.changeId === p.changeId && (t.phase === 'install' || t.id.startsWith(`${p.changeId}/Install `))
    for (const t of all) if (installs(t) && t.start && t.start < due) warnings.set(t.id, p)
  }
  return warnings
}
