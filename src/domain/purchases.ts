import { fromChosenLine, webAddress, type FromLine } from './cabinetLines.ts'
import { changeSnapshots, changes, isBought } from './changes.ts'
import { daysAfter } from './dates.ts'
import { proposedPlan, servedElements, type Cutout, type ProjectDocument } from './project.ts'
import { fromChosenOption, ownSelections, purchaseId } from './selections.ts'
import { installTasks, label, tasks } from './tasks.ts'
import { quantityCostOf, type QuantityCost } from './unitPrices.ts'

export const PURCHASE_STATUSES = ['needed', 'ordered', 'delivered', 'returned'] as const
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number]

// What the Owner-Builder recorded of a Purchase, as the Project document stores it, keyed by its Purchase's id. Prices
// are in cents, Lead Time in days and dates `YYYY-MM-DD`. `quoteId` is a Quote whose price includes it, so the
// Budget leaves its own price out once that Quote is accepted. `orderedFor` is what its Change came to (see
// `changeSnapshots`) when it was ordered, and `orderedFrom` what the chosen Cabinet Line or option said of it then: both
// set by `editPurchase`, never typed in. `name` is what the Selection it was ordered for was called, once that is deleted.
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
  name?: string
}

// A buyable item the Project needs, for an Add or Replace of a Cabinet, Countertop, Backsplash, Appliance, Fixture or Flooring, or for a
// Selection tied to no Change. Its `id` is its Change's, or else made from its Selection's (see `purchaseId`).
// `link` is the company's page for an Item that comes from a Cabinet Line or an option of its Selection. An `orphaned` one was ordered for a Change or
// Selection that no longer exists. `quantity` is what its area comes to by the Unit Price of its material, only while it has no `price`: it
// follows the plan and the Unit Price even once ordered, and is never Committed. `cutout` is its item's, as the plan has it now.
export type Purchase = PurchaseDetails & { id: string; name: string; status: PurchaseStatus; link?: string; quantity?: QuantityCost; cutout?: Cutout; orphaned?: true }

const isNeeded = (p: PurchaseDetails) => (p.status ?? 'needed') === 'needed'
// At or past ordered, and not sent back.
export const isOrdered = (p: PurchaseDetails) => p.status === 'ordered' || p.status === 'delivered'

// What the chosen Cabinet Line says of a Cabinet, or the chosen option of its Selection of anything else.
const fromChosen = (doc: ProjectDocument, id: string) => fromChosenLine(doc, id) ?? fromChosenOption(doc, id)
// The same wherever the Owner-Builder typed nothing: as it stands while the Purchase is needed, then as it was when ordered.
const lineValues = (doc: ProjectDocument, id: string, d: PurchaseDetails = {}) =>
  isNeeded(d) ? fromChosen(doc, id) : d.orderedFrom
const typed = (d: PurchaseDetails = {}): PurchaseDetails => Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined))
// The two together. The link is that Item's, so one typed has none; it is checked again, as a Project file
// can hold any address.
const withLineValues = (doc: ProjectDocument, id: string): PurchaseDetails & { link?: string } => {
  const d = doc.purchaseDetails?.[id]
  const from = lineValues(doc, id, d)
  return { ...from, ...typed(d), link: d?.item === undefined ? webAddress(from?.link) : undefined }
}

// Every Purchase of the Project: derived from its Changes and the Selections tied to none, never stored, with the
// Owner-Builder's details on top; then those ordered for a Change or Selection since gone, so they can be cancelled or returned. Small materials (wire, pipe,
// drywall) are never Purchases: Walls, Openings and Utility Points buy nothing.
export function purchases(doc: ProjectDocument): Purchase[] {
  const cutouts = new Map(servedElements(proposedPlan(doc)).map((b) => [b.id, b.cutout]))
  const current = changes(doc)
    .filter(isBought)
    .map((c): Purchase => {
      const p: Purchase = { id: c.id, name: [label(c.elementKind), c.code].filter(Boolean).join(' '), status: 'needed', ...withLineValues(doc, c.id), cutout: cutouts.get(c.elementId) }
      const quantity = p.price === undefined ? quantityCostOf(doc, c) : undefined
      return quantity ? { ...p, quantity } : p
    })
  const own = ownSelections(doc).map((s): Purchase => ({ id: purchaseId(s), name: s.name, status: 'needed', ...withLineValues(doc, purchaseId(s)) }))
  const known = new Set([...current, ...own].map((p) => p.id))
  const gone = Object.entries(doc.purchaseDetails ?? {})
    .filter(([id, d]) => isOrdered(d) && !known.has(id))
    .map(([id, d]): Purchase => ({ id, name: d.item ?? d.orderedFrom?.item ?? 'Purchase', status: 'needed', ...withLineValues(doc, id), orphaned: true }))
  return [...current, ...own, ...gone]
}

// Records details of a Purchase, on top of those already recorded; an unknown Purchase leaves the document as it was.
// Ordering it records what its Change then came to, so a later edit of the Change flags it, and what the chosen Cabinet
// Line or option said of it, so a later edit or choice of one leaves it alone.
export function editPurchase(doc: ProjectDocument, id: string, details: Omit<PurchaseDetails, 'orderedFor' | 'orderedFrom' | 'name'>): ProjectDocument {
  const p = purchases(doc).find((x) => x.id === id)
  if (!p) return doc
  const all = doc.purchaseDetails ?? {}
  const next = { ...all[id], ...details }
  const orderedFor = !isOrdered(next) ? undefined : isOrdered(p) ? p.orderedFor : changeSnapshots(doc).get(id)
  const orderedFrom = isNeeded(next) ? undefined : isNeeded(p) ? fromChosen(doc, id) : p.orderedFrom
  return { ...doc, purchaseDetails: { ...all, [id]: { ...next, orderedFor, orderedFrom } } }
}

// When a Purchase is expected: as recorded, or else its order date plus its Lead Time (unknown if that runs past any
// date the calendar can hold).
export function expectedDelivery(p: Purchase): string | undefined {
  if (p.expected || !p.ordered || p.leadTime === undefined) return p.expected
  return daysAfter(p.ordered, p.leadTime)
}

// The install Tasks scheduled before their Purchase is expected, keyed by Task id, mapped to that Purchase.
// Silent once the Purchase is delivered. Only a warning: nothing is refused.
export function deliveryWarnings(doc: ProjectDocument): Map<string, Purchase> {
  const all = tasks(doc)
  const warnings = new Map<string, Purchase>()
  for (const p of purchases(doc)) {
    const due = expectedDelivery(p)
    if (!due || p.status === 'delivered') continue
    for (const t of installTasks(all, p.id)) if (t.start && t.start < due) warnings.set(t.id, p)
  }
  return warnings
}
