import { changes } from './changes.ts'
import { permits } from './permits.ts'
import type { ProjectDocument } from './project.ts'
import { purchases } from './purchases.ts'
import { ownSelections, purchaseId } from './selections.ts'
import { quotes } from './subcontractors.ts'
import { tasks } from './tasks.ts'
import type { QuantityCost } from './unitPrices.ts'

// Money actually paid, in cents, on `date` (`YYYY-MM-DD`), against a Quote, a Purchase (by its id) or a Permit.
export type Payment = { id: string; date: string; amount: number; payee: string; for: { quoteId: string } | { purchaseId: string } | { permitId: string } }

// What one Change costs, or the whole Project, in cents. Expected: accepted Quotes, Purchase prices not covered by an
// accepted Quote or, where none is typed, the quantity costs of Countertops, Backsplashes and Flooring, Permit fees and the Allowances
// nothing has superseded, plus Contingency. Committed: the same without quantity costs, Allowances or Contingency. Actual: the Payments. Owed: committed less actual.
export type CostLine = { expected: number; committed: number; actual: number; owed: number }
// `unlinked` is money tied to no Change of the Project as it stands: a Quote for Tasks added by hand, a Permit covering
// none, a Selection's own Purchase or Allowance, or one whose Change is gone. `quantities` are the quantity costs being counted, by Change id.
// `notPriced` are the ids of the Changes with no accepted Quote, Purchase price, quantity cost or Allowance; one of 0 is priced.
export type Budget = { total: CostLine; byChange: Map<string, CostLine>; unlinked: CostLine; quantities: Map<string, QuantityCost>; notPriced: string[] }

export const payments = (doc: ProjectDocument): Payment[] => doc.payments ?? []

// Shares `amount` among `keys`, a part for each (a key listed twice gets two); the cents left over go to the first.
// With no keys it is all `undefined`'s: tied to no Change.
function share(amount: number, keys: (string | undefined)[]): [string | undefined, number][] {
  if (!keys.length) return [[undefined, amount]]
  const counts = new Map<string | undefined, number>()
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1)
  const parts = [...counts].map(([k, n]): [string | undefined, number] => [k, Math.floor((amount * n) / keys.length)])
  parts[0][1] += amount - parts.reduce((sum, [, v]) => sum + v, 0)
  return parts
}

// The Budget, overall and per Change. Derived, never stored. A Quote is shared among the Changes of the Tasks it
// covers, by how many of them each has; a Permit fee evenly among the Changes it covers; a Payment as what it pays for.
export function budget(doc: ProjectDocument): Budget {
  const all = tasks(doc)
  const current = changes(doc).map((c) => c.id)
  type Raw = { base: number; committed: number; actual: number }
  const raw = new Map<string | undefined, Raw>([...current, undefined].map((k) => [k, { base: 0, committed: 0, actual: 0 }]))
  const add = (amount: number, keys: (string | undefined)[], fields: (keyof Raw)[]) => {
    for (const [k, v] of share(amount, keys)) {
      const r = raw.get(current.includes(k!) ? k : undefined)!
      for (const f of fields) r[f] += v
    }
  }
  const quoteKeys = (taskIds: string[]) => taskIds.map((id) => all.find((t) => t.id === id)?.changeId)
  const permitKeys = (id: string) => permits(doc).find((p) => p.id === id)?.changeIds ?? []

  const accepted = quotes(doc).filter((q) => q.accepted)
  const quoted = new Set(accepted.flatMap((q) => quoteKeys(q.taskIds)))
  for (const q of accepted) add(q.price, quoteKeys(q.taskIds), ['base', 'committed'])
  const priced = new Set<string>()
  const covered = new Set<string>()
  const quantities = new Map<string, QuantityCost>()
  for (const p of purchases(doc)) {
    const quote = accepted.some((q) => q.id === p.quoteId)
    if (quote) covered.add(p.id)
    if (p.price === undefined && !p.quantity) continue
    priced.add(p.id)
    if (quote) continue
    if (p.price !== undefined) add(p.price, [p.id], ['base', 'committed'])
    else if (p.quantity) {
      add(p.quantity.cost, [p.id], ['base'])
      quantities.set(p.id, p.quantity)
    }
  }
  for (const p of permits(doc)) if (p.fee) add(p.fee, p.changeIds, ['base', 'committed'])
  for (const id of current) {
    const allowance = doc.allowances?.[id]
    if (allowance && !quoted.has(id) && !priced.has(id)) add(allowance, [id], ['base'])
  }
  for (const s of ownSelections(doc)) {
    if (s.allowance && !covered.has(purchaseId(s)) && !priced.has(purchaseId(s))) add(s.allowance, [], ['base'])
  }
  for (const pay of payments(doc)) {
    const f = pay.for
    const keys = 'quoteId' in f ? quoteKeys(quotes(doc).find((q) => q.id === f.quoteId)?.taskIds ?? []) : 'purchaseId' in f ? [f.purchaseId] : permitKeys(f.permitId)
    add(pay.amount, keys, ['actual'])
  }

  const contingency = 1 + (doc.contingency ?? 0) / 100
  const line = ({ base, committed, actual }: Raw): CostLine => ({ expected: Math.round(base * contingency), committed, actual, owed: committed - actual })
  const byChange = new Map(current.map((id) => [id, line(raw.get(id)!)]))
  const unlinked = line(raw.get(undefined)!)
  const total = [...byChange.values(), unlinked].reduce((t, l) => ({ expected: t.expected + l.expected, committed: t.committed + l.committed, actual: t.actual + l.actual, owed: t.owed + l.owed }))
  const notPriced = current.filter((id) => !quoted.has(id) && !covered.has(id) && !priced.has(id) && doc.allowances?.[id] === undefined)
  return { total, byChange, unlinked, quantities, notPriced }
}

const isAmount = (v: number) => Number.isFinite(v) && v >= 0

// Sets a Change's Allowance in cents (`undefined` clears it); one for no current Change, or negative, is refused.
export function setAllowance(doc: ProjectDocument, changeId: string, cents: number | undefined): ProjectDocument {
  if ((cents !== undefined && !isAmount(cents)) || !changes(doc).some((c) => c.id === changeId)) return doc
  const allowances = { ...doc.allowances }
  if (cents === undefined) delete allowances[changeId]
  else allowances[changeId] = cents
  return { ...doc, allowances }
}

// Sets the Contingency, a percentage of the expected cost; a negative one is refused.
export function setContingency(doc: ProjectDocument, percent: number): ProjectDocument {
  return isAmount(percent) ? { ...doc, contingency: percent } : doc
}

// Records a Payment; a negative one, or one against a Quote, Purchase or Permit not recorded, is refused.
export function addPayment(doc: ProjectDocument, payment: Payment): ProjectDocument {
  const f = payment.for
  const known =
    'quoteId' in f ? quotes(doc).some((q) => q.id === f.quoteId)
    : 'purchaseId' in f ? purchases(doc).some((p) => p.id === f.purchaseId)
    : permits(doc).some((p) => p.id === f.permitId)
  return known && isAmount(payment.amount) ? { ...doc, payments: [...payments(doc), payment] } : doc
}

export function deletePayment(doc: ProjectDocument, id: string): ProjectDocument {
  return payments(doc).some((p) => p.id === id) ? { ...doc, payments: payments(doc).filter((p) => p.id !== id) } : doc
}
