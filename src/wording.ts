import { affectedTasks } from './domain/affected.ts'
import type { Problem } from './domain/attention.ts'
import type { Attachment } from './domain/attachments.ts'
import { payments, type Payment } from './domain/budget.ts'
import type { lineTotals } from './domain/cabinetLines.ts'
import { GUIDELINES, type ClearanceWarning } from './domain/clearance.ts'
import { formatLength } from './domain/length.ts'
import { gateWarnings, permits, type Permit } from './domain/permits.ts'
import { BOXES, OPENINGS, UTILITIES, boxName, isCasework, isMolding, proposedPlan, servedElements, spaceOf, type Box, type Cabinet, type Plan, type ProjectDocument } from './domain/project.ts'
import { deliveryWarnings, expectedDelivery, purchases, type Purchase } from './domain/purchases.ts'
import { chosenOption, decideBy, isChangeGone, isOwnPurchase, overriddenPrice, purchaseId, type Selection } from './domain/selections.ts'
import { quoteMismatches, quotes, subcontractors, type Quote } from './domain/subcontractors.ts'
import { INSPECTIONS, inspectionTaskId, lastingId, owedBy, phaseOrderWarnings, tasks, type InspectionRecord, type Task } from './domain/tasks.ts'
import type { QuantityCost } from './domain/unitPrices.ts'
import { dollars, titled } from './useScreen.tsx'

// What the screens and the Project Packet both tell the Owner-Builder, said once so they always agree.

export const subcontractorName = (doc: ProjectDocument, id?: string) => subcontractors(doc).find((s) => s.id === id)?.name

// A box's own name if it has one; a Cabinet's code; otherwise a Served Element's kind, numbered when the plan has more than one of its
// kind ("Sink 2"), counting named ones too so numbers never shift on a rename.
export function servedName(plan: Plan, b: Box) {
  if (b.name) return b.name
  const same = servedElements(plan).filter((o) => o.kind === b.kind)
  return same.length > 1 ? `${BOXES[b.kind].label} ${same.findIndex((o) => o.id === b.id) + 1}` : boxName(b)
}

// A box's kind in full where it stands alone: "Wall Cabinet", not "Wall".
export const boxKindLabel = (kind: Box['kind']) => `${BOXES[kind].label}${BOXES[kind].group === 'cabinets' && kind !== 'island' && isCasework(kind as Cabinet['kind']) ? ' Cabinet' : ''}`

// Every Space and Plan Element of the Proposed Plan by id, named so that the Owner-Builder can tell which is meant: "Sink
// (Kitchen)" or, for one with no name of its own, 'Wall 144" (Kitchen)'. Those still named alike are numbered.
// ponytail: the numbers go by the plan's order, so they shift when one of them is removed; name the Cabinets to tell them apart.
export function planNames(doc: ProjectDocument): Map<string, string> {
  const plan = proposedPlan(doc)
  const cabinet = (c: Cabinet) => c.name ?? c.code ?? `${boxKindLabel(c.kind)}${isMolding(c.kind) ? '' : ` ${formatLength(c.width)}`}`
  const elements = [
    ...plan.cabinets.map((c) => [c.id, cabinet(c)]),
    ...servedElements(plan).map((b) => [b.id, servedName(plan, b)]),
    ...plan.countertops.map((c) => [c.id, 'Countertop']),
    ...plan.backsplashes.map((b) => [b.id, 'Backsplash']),
    ...plan.flooring.map((f) => [f.id, 'Flooring']),
    ...plan.walls.map((w) => [w.id, `Wall ${formatLength(w.length)}`]),
    ...plan.openings.map((o) => [o.id, `${OPENINGS[o.kind].label} ${formatLength(o.width)}`]),
    ...plan.utilityPoints.map((u) => [u.id, UTILITIES[u.kind].label]),
  ].map(([id, name]) => {
    const space = spaceOf(plan, id)?.name
    return [id, space ? `${name} (${space})` : name]
  })
  const alike = new Map<string, string[]>()
  const named = [...plan.spaces.map((s) => [s.id, s.name]), ...elements]
  for (const [id, name] of named) alike.set(name, [...(alike.get(name) ?? []), id])
  return new Map(named.map(([id, name]) => {
    const same = alike.get(name)!
    return [id, same.length > 1 ? `${name} #${same.indexOf(id) + 1}` : name]
  }))
}
// The names of what a Punch Item is about, less any no longer on the Proposed Plan.
export const aboutNames = (names: Map<string, string>, about: string[] = []) => [...names].filter(([id]) => about.includes(id)).map(([, name]) => name)

// What a Subcontractor still owes, to note as they are paid, such as "Ace Cabinets still owes 3 Punch Items."; undefined if nothing.
export function stillOwes(doc: ProjectDocument, subcontractorId?: string): string | undefined {
  const open = subcontractorId ? owedBy(subcontractorId, tasks(doc)).length : 0
  return open ? `${subcontractorName(doc, subcontractorId) ?? '?'} still owes ${open} Punch ${open === 1 ? 'Item' : 'Items'}.` : undefined
}

// What a Clearance Warning says: its rule, then the items, the distance it measures and the guideline.
const AISLE_BETWEEN = ['between fronts', 'between the counter edge of one and the front of the other', 'between counter edges']
export function clearanceNote(plan: Plan, { rule, ids, measurement, counters, doors }: ClearanceWarning): { name: string; text: string } {
  const [one, other] = ids.map((id) => {
    const opening = plan.openings.find((o) => o.id === id)
    if (opening) return OPENINGS[opening.kind].label
    const cabinet = plan.cabinets.find((c) => c.id === id)
    return cabinet ? (cabinet.name ?? cabinet.code ?? boxKindLabel(cabinet.kind)) : servedName(plan, servedElements(plan).find((b) => b.id === id)!)
  })
  if (rule === 'work-aisle') return { name: 'Work aisle too narrow', text: `${one} and ${other} are ${formatLength(measurement)} apart ${AISLE_BETWEEN[counters ?? 0]}. The guideline is ${formatLength(GUIDELINES[rule])} at least.` }
  if (rule === 'door-conflict') {
    const hit = doors ? `${one} and ${other}, both open, overlap by ${formatLength(measurement)}.` : `${one}, open, reaches ${formatLength(measurement)} into ${other}.`
    return { name: 'Door conflict', text: `${hit} The guideline is that an open door hits no Cabinet, Appliance or other door.` }
  }
  if (rule === 'range-window') return { name: 'Range or cooktop under a window', text: `${one} has ${formatLength(measurement)} of its width under ${other}. The guideline is that none of it is.` }
  return { name: 'Dishwasher too far from sink', text: `${one} is ${formatLength(measurement)} from ${other}, the nearest. The guideline is ${formatLength(GUIDELINES[rule])} at most.` }
}
// What it says once accepted, such as `Accepted: dishwasher too far from sink, 40"`.
export function acceptedNote(plan: Plan, w: ClearanceWarning) {
  const { name } = clearanceNote(plan, w)
  return `Accepted: ${name[0].toLowerCase()}${name.slice(1)}, ${formatLength(w.measurement)}`
}

// Everything to note about each Task: its warnings, and an Inspection's result. `tone` is the class it is shown in, and
// `why` the problem it tells of, on one that needs attention.
export type Note = { text: string; tone: string; why?: Problem['why'] }
export const inspectionNote = ({ result, notes }: InspectionRecord) => `${titled(result)}${notes ? `: ${notes}` : ''}`
export function taskNotes(doc: ProjectDocument): (t: Task) => Note[] {
  const warnings = phaseOrderWarnings(doc)
  const mismatches = quoteMismatches(doc)
  const late = deliveryWarnings(doc)
  const gated = gateWarnings(doc)
  const affected = affectedTasks(doc)
  return (t) => {
    const before = warnings.get(t.id)
    const purchase = late.get(t.id)
    const permit = gated.get(t.id)
    const quote = mismatches.get(t.id)
    return [
      t.orphaned && { tone: 'warning', why: 'orphaned', text: 'Orphaned: its Change is gone.' },
      affected.has(t.id) && { tone: 'affected', why: 'affected', text: `Done, but its Change has ${t.orphaned ? 'gone' : 'changed'} since: this work may be wrong now.` },
      before && { tone: 'warning', why: 'early', text: `Starts before ${before.name} (${titled(before.phase)}).` },
      purchase && { tone: 'warning', why: 'early', text: `Starts before its ${purchase.name} is expected (${expectedDelivery(purchase)}).` },
      permit && { tone: 'warning', why: 'early', text: `Starts before the rough-in inspection of its ${titled(permit.type)} Permit has passed.` },
      t.inspection && { tone: t.inspection.result, text: inspectionNote(t.inspection) },
      quote && { tone: 'warning', text: `Its accepted Quote is from ${subcontractorName(doc, quote.subcontractorId) ?? '?'}.` },
    ].filter((n): n is Note => !!n)
  }
}

// Quotes covering exactly the same Tasks, to compare side by side, in the order the first of each set was recorded.
export function quoteGroups(doc: ProjectDocument): { covers: string; group: Quote[] }[] {
  const all = tasks(doc)
  const taskName = (id: string) => all.find((t) => t.id === id)?.name ?? 'a Task that no longer exists'
  const groups = new Map<string, Quote[]>()
  for (const q of quotes(doc)) {
    const key = [...q.taskIds].sort().join('\n')
    groups.set(key, [...(groups.get(key) ?? []), q])
  }
  return [...groups.values()].map((group) => ({ covers: `Covers ${new Intl.ListFormat('en').format(group[0].taskIds.map(taskName))}`, group }))
}
export const AFFECTED_QUOTE = 'Covers done work the Proposed Plan has since changed: renegotiate?'

export const quoteName = (doc: ProjectDocument, q: Quote) => `${subcontractorName(doc, q.subcontractorId) ?? '?'}, ${dollars(q.price)}`
export const coveringQuote = (doc: ProjectDocument, q: Quote) => `${quoteName(doc, q)}${q.accepted ? ' (accepted)' : ''}`
const whatHappened = (p: Purchase) => (!p.orphaned ? 'Its Change has changed' : isOwnPurchase(p.id) ? 'Its Selection was deleted' : 'Its Change is gone')
export const affectedPurchase = (p: Purchase) => `${whatHappened(p)} since it was ordered: cancel or return it?`

// What to note about a Selection: that its Change is gone, or why its Purchase differs from the chosen option.
export function selectionNotes(doc: ProjectDocument, s: Selection): Note[] {
  if (isChangeGone(doc, s)) return [{ tone: 'warning', text: 'No longer on the plan: its Change is gone.' }]
  const typed = overriddenPrice(doc, s)
  const status = doc.purchaseDetails?.[purchaseId(s)]?.status ?? 'needed'
  return [
    typed !== undefined && { tone: 'warning', text: `The price typed on its Purchase, ${dollars(typed)}, counts instead of the chosen option's, ${dollars(chosenOption(s)!.price!)}.` },
    status !== 'needed' && { tone: 'pending', text: `Its Purchase is ${status}, and keeps the values it was ordered with.` },
  ].filter((n): n is Note => !!n)
}
// Its decide-by date, or what it is missing; blank once its Change is gone.
export function decideByText(doc: ProjectDocument, s: Selection): string {
  if (isChangeGone(doc, s)) return ''
  const { needed, leadTime, date } = decideBy(doc, s)
  if (date) return date
  if (needed && leadTime !== undefined) return 'None: the longest Lead Time is too long'
  return `None: ${[!needed && 'no needed-by date', leadTime === undefined && 'no option has a Lead Time'].filter(Boolean).join(', and ')}`
}

// An area, and what it comes to by the Unit Price of its material, e.g. "42.5 sq ft × $65.00 = $2,762.50".
export const area = (squareFeet: number) => `${squareFeet.toLocaleString('en-US')} sq ft`
export const quantityText = (q: QuantityCost) => `${area(q.squareFeet)} × ${dollars(q.unitPrice)}`
export const quantitySum = (q: QuantityCost) => `${quantityText(q)} = ${dollars(q.cost)}`
export const NO_MATERIAL = 'no material set'

// What a Cabinet Line's totals leave out, e.g. "2 Cabinets not priced, 1 not supplied"; blank if nothing.
export function leftOut({ unpriced, notSupplied }: ReturnType<typeof lineTotals>): string {
  const parts = [[unpriced, 'not priced'], [notSupplied, 'not supplied']].filter(([n]) => n)
  return parts.map(([n, what], i) => `${n} ${i ? '' : n === 1 ? 'Cabinet ' : 'Cabinets '}${what}`).join(', ')
}
export const TOTAL_COVERS = 'Cabinets only, before tax and shipping'

export const PERMIT_REMINDER = 'Only a guide: your building authority decides what needs a Permit.'
export const PERMIT_DECISIONS = { confirmed: 'Needs one', dismissed: 'Dismissed', undecided: 'Undecided' }
export const permitName = (p: Permit) => `${titled(p.type)} Permit${p.number ? ` ${p.number}` : ''}`

// The Budget's line for money that no Change calls for.
export const UNLINKED = 'Not tied to a Change'

// Everything a Payment can be for, by name, keyed `<kind>:<id>`.
export const paymentTargets = (doc: ProjectDocument) =>
  new Map<string, [string, Payment['for']]>([
    ...quotes(doc).map((q): [string, [string, Payment['for']]] => [`quote:${q.id}`, [`Quote: ${quoteName(doc, q)}`, { quoteId: q.id }]]),
    ...purchases(doc).map((p): [string, [string, Payment['for']]] => [`purchase:${p.id}`, [`Purchase: ${p.name}${p.item ? ` (${p.item})` : ''}`, { purchaseId: p.id }]]),
    ...permits(doc).map((p): [string, [string, Payment['for']]] => [`permit:${p.id}`, [`Permit: ${titled(p.type)}${p.number ? ` ${p.number}` : ''}`, { permitId: p.id }]]),
  ])
export const paidFor = (targets: ReturnType<typeof paymentTargets>, f: Payment['for']) =>
  [...targets.values()].find(([, t]) => JSON.stringify(t) === JSON.stringify(f))?.[0] ?? 'something since deleted'

// The key of what an Attachment is attached to, `<kind>:<id>` as a Payment's is. A Task keeps its key when it is orphaned
// and kept. An Inspection's is its Task's, on whichever screen it is.
export const taskRecord = (id: string) => `task:${lastingId(id)}`

// Everything an Attachment can be attached to, by name.
export const attachmentRecords = (doc: ProjectDocument) =>
  new Map<string, string>([
    ...tasks(doc).map((t): [string, string] => [taskRecord(t.id), t.punch ? `Punch Item: ${t.name}` : `Task: ${t.name} (${titled(t.phase)})`]),
    ...permits(doc).flatMap((p) => INSPECTIONS.map((kind): [string, string] => [taskRecord(inspectionTaskId(p.id, kind)), `Inspection: ${titled(kind)}, ${permitName(p)}`])),
    ...[...paymentTargets(doc)].map(([key, [name]]): [string, string] => [key, name]),
    ...payments(doc).map((p): [string, string] => [`payment:${p.id}`, `Payment: ${dollars(p.amount)} on ${p.date}${p.payee ? ` to ${p.payee}` : ''}`]),
  ])

// A Project's Attachments with what each is attached to, those whose record is `gone` first.
export function attachmentRows(doc: ProjectDocument, all: Attachment[] = []): (Attachment & { to: string; gone: boolean })[] {
  const records = attachmentRecords(doc)
  const rows = all.map((a) => {
    const kind = a.record.startsWith(taskRecord('permit:')) ? 'Inspection' : titled(a.record.split(':')[0])
    return { ...a, to: records.get(a.record) ?? `Its ${kind} is gone.`, gone: !records.has(a.record) }
  })
  return [...rows.filter((a) => a.gone), ...rows.filter((a) => !a.gone)]
}
