import { typedAddress, type FromLine } from './cabinetLines.ts'
import { changes, isBought, type Change } from './changes.ts'
import { daysAfter } from './dates.ts'
import { BOXES, type ProjectDocument } from './project.ts'
import { isOrdered } from './purchases.ts'
import { installTasks, label, tasks } from './tasks.ts'

// One thing that could be bought: its `price` is for the whole Purchase, in cents, and its `leadTime` is in days.
export type SelectionOption = { id: string; name: string; maker?: string; link?: string; price?: number; leadTime?: number; notes?: string }
// The options for one Purchase, and which is chosen, if any. The Purchase is that of its Change or, with no `changeId`, one of
// its own, such as paint. `name` is what the Purchase is called, or with a Change what it was called when the Selection was
// made, for when that is gone. `allowance`, in cents, is only for one with no Change: any other uses its Change's. `needed` is a needed-by date (`YYYY-MM-DD`) typed in place of the one worked out.
export type Selection = { id: string; changeId?: string; name: string; allowance?: number; needed?: string; options: SelectionOption[]; chosenId?: string }

export const selections = (doc: ProjectDocument): Selection[] => doc.selections ?? []

// Whether a Selection is tied to no Change, and so has a Purchase of its own.
export const hasOwnPurchase = (s: Selection) => s.changeId === undefined
export const ownSelections = (doc: ProjectDocument) => selections(doc).filter(hasOwnPurchase)
// The id of the Purchase a Selection is for. One of its own can't be taken for a Change's, which starts with a Change Kind.
const OWN = 'selection:'
export const purchaseId = (s: Selection): string => s.changeId ?? `${OWN}${s.id}`
export const isOwnPurchase = (id: string) => id.startsWith(OWN)

export const chosenOption = (s: Selection) => s.options.find((o) => o.id === s.chosenId)
export const SELECTION_STATUSES = ['open', 'chosen'] as const
export const selectionStatus = (s: Selection): (typeof SELECTION_STATUSES)[number] => (chosenOption(s) ? 'chosen' : 'open')

// The Change a Selection is for, unless it has none or that is gone from the plan.
const selectionChange = (doc: ProjectDocument, s: Selection) => changes(doc).find((c) => c.id === s.changeId)
export const isChangeGone = (doc: ProjectDocument, s: Selection) => !hasOwnPurchase(s) && !selectionChange(doc, s)
export function selectionName(doc: ProjectDocument, s: Selection): string {
  const c = selectionChange(doc, s)
  return c ? label(c.elementKind) : s.name
}

// Whether the Purchase of a Change can have a Selection: any but a Cabinet's, which Cabinet Lines price.
const canSelect = (c: Change) => isBought(c) && !(c.elementKind in BOXES && BOXES[c.elementKind as keyof typeof BOXES].group === 'cabinets')
// The Changes whose Purchase can be given a Selection, and has none yet.
export const purchasesToSelect = (doc: ProjectDocument): Change[] =>
  changes(doc).filter((c) => canSelect(c) && !selections(doc).some((s) => s.changeId === c.id))

// Starts a Selection for the Purchase of a Change; refused for one that can't have one.
export function addSelection(doc: ProjectDocument, id: string, changeId: string): ProjectDocument {
  const c = purchasesToSelect(doc).find((c) => c.id === changeId)
  return c ? { ...doc, selections: [...selections(doc), { id, changeId, name: label(c.elementKind), options: [] }] } : doc
}

// Starts a Selection tied to no Change, which has a Purchase of its own; one with no name is refused.
export const addOwnSelection = (doc: ProjectDocument, id: string, name: string): ProjectDocument =>
  name.trim() ? { ...doc, selections: [...selections(doc), { id, name: name.trim(), options: [] }] } : doc

// Deletes a Selection. A Purchase of its own goes too, unless it is ordered or delivered: that one keeps the Selection's name.
export function deleteSelection(doc: ProjectDocument, id: string): ProjectDocument {
  const own = ownSelections(doc).find((s) => s.id === id)
  const next = { ...doc, selections: selections(doc).filter((s) => s.id !== id) }
  if (!own || !doc.purchaseDetails) return next
  const { [purchaseId(own)]: details, ...others } = doc.purchaseDetails
  return { ...next, purchaseDetails: details && isOrdered(details) ? { ...others, [purchaseId(own)]: { ...details, name: own.name } } : others }
}

const update = (doc: ProjectDocument, id: string, change: (s: Selection) => Selection): ProjectDocument =>
  ({ ...doc, selections: selections(doc).map((s) => (s.id === id ? change(s) : s)) })

// Sets the date it is needed by, in place of the one worked out from its Tasks; `undefined` goes back to that.
export const setNeededBy = (doc: ProjectDocument, id: string, needed: string | undefined): ProjectDocument => update(doc, id, (s) => ({ ...s, needed }))

// Sets the Allowance of a Selection tied to no Change, in cents (`undefined` clears it); a negative one is refused.
export const setSelectionAllowance = (doc: ProjectDocument, id: string, allowance: number | undefined): ProjectDocument =>
  (allowance === undefined || (Number.isFinite(allowance) && allowance >= 0)) && ownSelections(doc).some((s) => s.id === id) ? update(doc, id, (s) => ({ ...s, allowance })) : doc

// Adds an option under a fresh id; one with no name is refused.
export const addOption = (doc: ProjectDocument, id: string, optionId: string, name: string): ProjectDocument =>
  name.trim() ? update(doc, id, (s) => ({ ...s, options: [...s.options, { id: optionId, name: name.trim() }] })) : doc

// Edits an option. A blank name, a negative price, a Lead Time not in whole days or a link that is no web address is refused.
export function editOption(doc: ProjectDocument, id: string, optionId: string, edit: Partial<Omit<SelectionOption, 'id'>>): ProjectDocument {
  const { name, link, price, leadTime } = edit
  const address = link?.trim() ? typedAddress(link) : undefined
  if ((name !== undefined && !name.trim()) || (link?.trim() && !address)) return doc
  if ((price !== undefined && !(Number.isFinite(price) && price >= 0)) || (leadTime !== undefined && !(Number.isInteger(leadTime) && leadTime >= 0))) return doc
  const clean = { ...edit, ...(name !== undefined && { name: name.trim() }), ...('link' in edit && { link: address }) }
  return update(doc, id, (s) => ({ ...s, options: s.options.map((o) => (o.id === optionId ? { ...o, ...clean } : o)) }))
}

export const deleteOption = (doc: ProjectDocument, id: string, optionId: string): ProjectDocument =>
  update(doc, id, (s) => ({ ...s, options: s.options.filter((o) => o.id !== optionId), chosenId: s.chosenId === optionId ? undefined : s.chosenId }))

// Chooses an option in place of any other, or none; one that isn't there is refused.
export const chooseOption = (doc: ProjectDocument, id: string, optionId: string | undefined): ProjectDocument =>
  optionId === undefined || selections(doc).some((s) => s.id === id && s.options.some((o) => o.id === optionId)) ? update(doc, id, (s) => ({ ...s, chosenId: optionId })) : doc

// What the chosen option says of a Purchase, as the chosen Cabinet Line does of a Cabinet's. Checked again that its Change
// can have a Selection, as a Project file can hold one for any.
export function fromChosenOption(doc: ProjectDocument, id: string): FromLine | undefined {
  const s = selections(doc).find((s) => purchaseId(s) === id)
  const o = s && chosenOption(s)
  if (!o) return undefined
  const c = selectionChange(doc, s)
  return hasOwnPurchase(s) || (c && canSelect(c)) ? { item: o.name, supplier: o.maker, price: o.price, link: o.link, leadTime: o.leadTime } : undefined
}

// The price typed on the Purchase, if it counts in place of another from the chosen option.
export function overriddenPrice(doc: ProjectDocument, s: Selection): number | undefined {
  const typed = doc.purchaseDetails?.[purchaseId(s)]?.price
  const price = chosenOption(s)?.price
  return price === undefined || typed === price ? undefined : typed
}

// The last day to choose and still have any option arrive in time: the day it is `needed`, as typed or else when the first
// Task that installs it starts (none does if it is tied to no Change), less the longest `leadTime` among its options. None while either is missing.
export type DecideBy = { needed?: string; leadTime?: number; date?: string }
export function decideBy(doc: ProjectDocument, s: Selection): DecideBy {
  const needed = s.needed ?? installTasks(tasks(doc), purchaseId(s)).flatMap((t) => t.start ?? []).sort()[0]
  const leadTimes = s.options.flatMap((o) => o.leadTime ?? [])
  const leadTime = leadTimes.length ? Math.max(...leadTimes) : undefined
  const date = needed && leadTime !== undefined ? daysAfter(needed, -leadTime) : undefined
  return { ...(needed && { needed }), ...(leadTime !== undefined && { leadTime }), ...(date && { date }) }
}
