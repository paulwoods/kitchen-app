import { affectedTasks } from './domain/affected.ts'
import type { Problem } from './domain/attention.ts'
import type { Attachment } from './domain/attachments.ts'
import { payments, type Payment } from './domain/budget.ts'
import type { lineTotals } from './domain/cabinetLines.ts'
import { GUIDELINES, type ClearanceWarning, type LandingPlace } from './domain/clearance.ts'
import { changes, WAS, type PlanWarning } from './domain/changes.ts'
import { outletsOf, type HookupWarning } from './domain/hookups.ts'
import { formatLength } from './domain/length.ts'
import type { ItemRef, MeasuredEnd } from './domain/measurements.ts'
import { gateWarnings, permits, type Permit } from './domain/permits.ts'
import { BOXES, CUTOUT_LENGTHS, OPENINGS, SERVICES, UTILITIES, boxName, circuitText, isCasework, isMolding, proposedPlan, servedElements, spaceOf, type Box, type Cabinet, type Cutout, type Hookups, type Plan, type ProjectDocument, type UtilityKind, type UtilityPoint } from './domain/project.ts'
import { deliveryWarnings, expectedDelivery, purchases, type Purchase } from './domain/purchases.ts'
import { chosenOption, decideBy, isChangeGone, isOwnPurchase, overriddenPrice, purchaseId, type Selection } from './domain/selections.ts'
import { quoteMismatches, quotes, subcontractors, type Quote } from './domain/subcontractors.ts'
import { INSPECTIONS, inspectionTaskId, lastingId, owedBy, phaseOrderWarnings, tasks, waitWarnings, type InspectionRecord, type Task } from './domain/tasks.ts'
import type { QuantityCost } from './domain/unitPrices.ts'
import { warranties, warrantyEnd, warrantyMark, warrantyStart, warrantyTargets, type Warranty, type WarrantyLength } from './domain/warranties.ts'
import { changeName, dollars, titled } from './useScreen.tsx'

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

// What an end of a Measurement is on, such as "Base Cabinet B24, corner", given how to find the item on the plan.
export function measuredEndText(plan: Plan, end: MeasuredEnd, drawnId: (ref: ItemRef) => string | undefined): string {
  if ('at' in end) return 'The floor'
  const name = (ref: ItemRef) => {
    const id = drawnId(ref)
    const box = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].find((b) => b.id === id)
    const own = box && (box.name ?? ('code' in box ? box.code : undefined))
    const wall = plan.walls.find((w) => w.id === id)
    const opening = plan.openings.find((o) => o.id === id)
    const point = plan.utilityPoints.find((u) => u.id === id)
    const kind = box ? (own || BOXES[box.kind].group === 'cabinets' ? `${boxKindLabel(box.kind)}${own ? ` ${own}` : ''}` : servedName(plan, box))
      : wall ? `Wall ${formatLength(wall.length)}`
      : opening ? `${OPENINGS[opening.kind].label} ${formatLength(opening.width)}`
      : point ? UTILITIES[point.kind].label
      : plan.countertops.some((c) => c.id === id) ? 'Countertop' : 'Flooring'
    return id?.endsWith(WAS) ? `${kind} (old place)` : kind
  }
  if ('crossing' in end) return `${end.crossing.map((e) => name(e.on)).join(' and ')}, where they cross`
  const isPoint = plan.utilityPoints.some((u) => u.id === drawnId(end.on))
  const where = 'corner' in end ? (isPoint ? 'center' : 'corner') : end.off === 'middle' ? 'middle of an edge' : end.off === 'square' ? 'edge, straight across' : 'edge'
  return `${name(end.on)}, ${where}`
}

// What a Subcontractor still owes, to note as they are paid, such as "Ace Cabinets still owes 3 Punch Items."; undefined if nothing.
export function stillOwes(doc: ProjectDocument, subcontractorId?: string): string | undefined {
  const open = subcontractorId ? owedBy(subcontractorId, tasks(doc)).length : 0
  return open ? `${subcontractorName(doc, subcontractorId) ?? '?'} still owes ${open} Punch ${open === 1 ? 'Item' : 'Items'}.` : undefined
}

// What a Clearance Warning says: its rule, then the items, the distance it measures and the guideline.
const AISLE_BETWEEN = ['between fronts', 'between the counter edge of one and the front of the other', 'between counter edges']
const LANDING_PLACE_WORDS: Record<LandingPlace, string> = { across: 'across from it', over: 'above or below it' }
export function clearanceNote(plan: Plan, warning: ClearanceWarning): { name: string; text: string } {
  const [one, other] = warning.ids.map((id) => {
    const opening = plan.openings.find((o) => o.id === id)
    if (opening) return OPENINGS[opening.kind].label
    if (plan.walls.some((w) => w.id === id)) return 'Wall'
    const cabinet = plan.cabinets.find((c) => c.id === id)
    return cabinet ? (cabinet.name ?? cabinet.code ?? boxKindLabel(cabinet.kind)) : servedName(plan, servedElements(plan).find((b) => b.id === id)!)
  })
  if ('places' in warning) {
    const { measurement, needs, handle, places } = warning
    const anyOf = [handle ? 'there' : 'on one side', ...places.map((place) => LANDING_PLACE_WORDS[place])]
    return { name: 'Too little landing area', text: `${one}: ${formatLength(measurement)} of counter beside ${handle ? 'its handle' : 'it'}; it needs ${formatLength(needs)} ${new Intl.ListFormat('en', { type: 'disjunction' }).format(anyOf)}.` }
  }
  if (warning.rule === 'landing-area') {
    const { measurement: [left, right], needs } = warning
    return { name: 'Too little landing area', text: `${one}: ${formatLength(left)} of counter on the left and ${formatLength(right)} on the right; it needs ${formatLength(needs[0])} on one side and ${formatLength(needs[1])} on the other.` }
  }
  const { rule, measurement, counters, doors } = warning
  if (rule === 'work-aisle') return { name: 'Work aisle too narrow', text: `${one} and ${other} are ${formatLength(measurement)} apart ${AISLE_BETWEEN[counters ?? 0]}. The guideline is ${formatLength(GUIDELINES[rule])} at least.` }
  if (rule === 'door-conflict') {
    const hit = doors ? `${one} and ${other}, both open, overlap by ${formatLength(measurement)}.` : `${one}, open, reaches ${formatLength(measurement)} into ${other}.`
    return { name: 'Door conflict', text: `${hit} The guideline is that an open door hits no Cabinet, Appliance or other door.` }
  }
  if (rule === 'walkway') return { name: 'Walkway too narrow', text: `There is ${formatLength(measurement)} to walk through between ${one} and ${other}. The guideline is ${formatLength(GUIDELINES[rule])} at least.` }
  if (rule === 'dishwasher-side') return { name: 'Too little room beside dishwasher', text: `There is ${formatLength(measurement)} to stand between ${one} and ${other}. The guideline is ${formatLength(GUIDELINES[rule])} at least.` }
  if (rule === 'range-window') return { name: 'Range or cooktop under a window', text: `${one} has ${formatLength(measurement)} of its width under ${other}. The guideline is that none of it is.` }
  return { name: 'Dishwasher too far from sink', text: `${one} is ${formatLength(measurement)} from ${other}, the nearest. The guideline is ${formatLength(GUIDELINES[rule])} at most.` }
}

// The services an item takes, or is linked to, in a sentence.
const SERVICE_WORDS: Record<UtilityKind, string> = { gas: 'gas', 'water-supply': 'a water supply', drain: 'a drain', 'exhaust-vent': 'an exhaust vent', outlet: 'an outlet', switch: 'a switch', light: 'a light', 'hvac-register': 'an HVAC register' }
const listed = (words: string[]) => new Intl.ListFormat('en').format(words)
// All an item takes, such as "120 V 15 A, water supply, drain"; blank if nothing.
export const hookupsText = (hookups: Hookups = {}) => [circuitText(hookups), ...SERVICES.filter((s) => hookups[s]).map((s) => UTILITIES[s].label.toLowerCase())].filter(Boolean).join(', ')
// The lengths given of a cutout, such as `28 1/2" wide, 20 1/2" deep`; blank if none. No length breaks across lines, where 20 1/2" could be read as 20.
const CUTOUT_WORDS = { width: 'wide', height: 'high', depth: 'deep' }
export const cutoutText = (cutout: Cutout = {}) => CUTOUT_LENGTHS.flatMap((k) => (cutout[k] === undefined ? [] : [`${formatLength(cutout[k])} ${CUTOUT_WORDS[k]}`.replaceAll(' ', '\u00a0')])).join(', ')
// A Utility Point with what is known of its circuit, such as "Outlet 120 V 20 A".
export const utilityPointText = (u: UtilityPoint) => [UTILITIES[u.kind].label, circuitText(u)].filter(Boolean).join(' ')

// What a Hookup Warning says: the item, what it takes and what is linked to it.
export function hookupNote(plan: Plan, { ids: [id], hookup, takes, linked }: HookupWarning): { name: string; text: string } {
  const item = servedName(plan, servedElements(plan).find((b) => b.id === id)!)
  // Of an outlet, what is known, and what isn't of all that is checked.
  const outlet = (u: UtilityPoint) => {
    const unknown = (['volts', 'amps'] as const).filter((k) => takes[k] !== undefined && u[k] === undefined)
    const known = circuitText(u)
    return [known, unknown.length && `${known ? 'with' : 'of'} unknown ${unknown.join(' and ')}`].filter(Boolean).join(' ')
  }
  const outlets = hookup === 'circuit' ? outletsOf(linked).map(outlet) : []
  const is = outlets.length ? `its ${outlets.length > 1 ? 'outlets are' : 'outlet is'} ${listed(outlets)}`
    : linked.length ? `is linked only to ${listed([...new Set(linked.map((u) => SERVICE_WORDS[u.kind]))])}`
    : 'no Utility Point is linked to it'
  return { name: 'Hookup not provided', text: `${item} takes ${hookup === 'circuit' ? circuitText(takes) : SERVICE_WORDS[hookup]}, but ${is}.` }
}

// What a warning on the Proposed Plan says, of either kind.
export const warningNote = (plan: Plan, w: PlanWarning) => (w.rule === 'hookup' ? hookupNote(plan, w) : clearanceNote(plan, w))
// What it says once accepted, such as `Accepted: dishwasher too far from sink, 40"`; a Hookup Warning says all it did.
export function acceptedNote(plan: Plan, w: PlanWarning) {
  const { name, text } = warningNote(plan, w)
  if (w.rule === 'hookup') return `Accepted: ${text}`
  const measured = 'places' in w ? `${formatLength(w.measurement)} beside ${w.handle ? 'its handle' : 'it'}` : w.rule === 'landing-area' ? `${formatLength(w.measurement[0])} on the left and ${formatLength(w.measurement[1])} on the right` : formatLength(w.measurement)
  return `Accepted: ${name[0].toLowerCase()}${name.slice(1)}, ${measured}`
}

// Names a Task where it is told of `beside` another: with its Change, unless that is the other's too, as in "Close up for
// Remove Wall (Kitchen)".
export type TaskNamer = (t: Task, beside: Task) => string
export function taskNamer(doc: ProjectDocument): TaskNamer {
  const names = new Map(changes(doc).map((c) => [c.id, changeName(c)]))
  return (t, beside) => {
    const change = t.changeId === beside.changeId ? undefined : names.get(t.changeId ?? '')
    if (!change) return t.name
    return change.startsWith(t.name) ? change : `${t.name} for ${change}`
  }
}

// Everything to note about each Task: its warnings, and an Inspection's result. `tone` is the class it is shown in, and
// `why` the problem it tells of, on one that needs attention.
export type Note = { text: string; tone: string; why?: Problem['why'] }
export const inspectionNote = ({ result, notes }: InspectionRecord) => `${titled(result)}${notes ? `: ${notes}` : ''}`
export function taskNotes(doc: ProjectDocument): (t: Task) => Note[] {
  const warnings = phaseOrderWarnings(doc)
  const waited = waitWarnings(doc)
  const named = taskNamer(doc)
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
      ...(waited.get(t.id) ?? []).map((on) => ({ tone: 'warning', why: 'early', text: `Starts before ${named(on, t)} ${on.end ? 'ends' : 'starts'}, which it waits on.` })),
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

const quoteTitle = (doc: ProjectDocument, q: Quote) => `Quote: ${quoteName(doc, q)}`
// A Purchase with its Item, if it has one, to tell it from others of its kind. One whose Change is gone goes by its Item alone.
const itemised = (p: Purchase) => `${p.name}${p.item && p.item !== p.name ? ` (${p.item})` : ''}`

// What a Warranty is for, by the name it has now, or had when the Warranty was added once it or its Change is gone.
export function warrantyName(doc: ProjectDocument, { for: f, name }: Warranty): string {
  if ('purchaseId' in f) {
    const p = purchases(doc).find((x) => x.id === f.purchaseId)
    return p && !p.orphaned ? itemised(p) : name
  }
  const q = quotes(doc).find((x) => x.id === f.quoteId)
  return q ? quoteTitle(doc, q) : name
}
// Everything one can be added for, with its name, keyed as a Payment's targets are.
export function warrantyOffers(doc: ProjectDocument) {
  const targets = warrantyTargets(doc)
  return new Map<string, Pick<Warranty, 'for' | 'name'>>([
    ...targets.purchases.map((p) => [`purchase:${p.id}`, { for: { purchaseId: p.id }, name: itemised(p) }] as const),
    ...targets.quotes.map((q) => [`quote:${q.id}`, { for: { quoteId: q.id }, name: quoteTitle(doc, q) }] as const),
  ])
}
// Who gives it unless the Owner-Builder says otherwise: its Purchase's Supplier, or its Quote's Subcontractor.
export function warrantyGiver(doc: ProjectDocument, { for: f }: Pick<Warranty, 'for'>): string | undefined {
  if ('purchaseId' in f) return purchases(doc).find((p) => p.id === f.purchaseId)?.supplier
  return subcontractorName(doc, quotes(doc).find((q) => q.id === f.quoteId)?.subcontractorId)
}
const WARRANTY_MARKS = { returned: 'Returned', 'not accepted': 'Quote not accepted', gone: 'No longer in the Project' }
export function warrantyMarkText(doc: ProjectDocument, w: Warranty): string | undefined {
  const mark = warrantyMark(doc, w)
  return mark && WARRANTY_MARKS[mark]
}
// Beside the end of one whose last day has passed.
export const ENDED: Note = { tone: 'pending', text: 'Ended' }
export const lengthText = (l: WarrantyLength) => (l.unit === 'lifetime' ? 'Lifetime' : `${l.count} ${l.count === 1 ? l.unit.slice(0, -1) : l.unit}`)
export const warrantyEndText = (doc: ProjectDocument, w: Warranty) =>
  !warrantyStart(doc, w) ? 'Not started' : w.length.unit === 'lifetime' ? 'Lifetime' : (warrantyEnd(doc, w) ?? 'After the year 9999')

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
    ...quotes(doc).map((q): [string, [string, Payment['for']]] => [`quote:${q.id}`, [quoteTitle(doc, q), { quoteId: q.id }]]),
    ...purchases(doc).map((p): [string, [string, Payment['for']]] => [`purchase:${p.id}`, [`Purchase: ${itemised(p)}`, { purchaseId: p.id }]]),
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
    ...warranties(doc).map((w): [string, string] => [`warranty:${w.id}`, `Warranty: ${warrantyName(doc, w)}, ${lengthText(w.length)}`]),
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
