import { needsAttention, type Problem } from './domain/attention.ts'
import { affectedPurchases } from './domain/affected.ts'
import { PDF, type Attachment } from './domain/attachments.ts'
import { budget, payments } from './domain/budget.ts'
import { cabinetLines, cabinetRows } from './domain/cabinetLines.ts'
import { changes } from './domain/changes.ts'
import { PERMIT_TYPES, permitSuggestions, permits } from './domain/permits.ts'
import type { ProjectDocument } from './domain/project.ts'
import { PURCHASE_STATUSES, purchases } from './domain/purchases.ts'
import { SELECTION_STATUSES, selectionName, selectionStatus, selections } from './domain/selections.ts'
import { quotes, subcontractors } from './domain/subcontractors.ts'
import { INSPECTIONS, STATUSES, TRADES, inspectionTaskId, tasks } from './domain/tasks.ts'
import { isEnded, warranties } from './domain/warranties.ts'
import type { Screen } from './router.ts'
import { changeName, localDay, titled } from './useScreen.tsx'
import { ENDED, PERMIT_DECISIONS, UNLINKED, aboutNames, affectedPurchase, attachmentRows, coveringQuote, paidFor, paymentTargets, permitName, planNames, selectionNotes, subcontractorName, taskNotes, warrantyGiver, warrantyMarkText, warrantyName } from './wording.ts'

// What each list can be searched and filtered by, and what is set, which the address keeps.

type FilterName = 'trade' | 'status' | 'subcontractor' | 'type' | 'attention'
export type Filters = Partial<Record<'q' | FilterName, string>> // `q` is the search
// A row as the filters see it: what it says in words, and its value for each filter (a Subcontractor has several Trades).
export type Row = { id: string; words: (string | undefined)[]; is?: Partial<Record<FilterName, readonly string[]>> }
// A filter, named as its heading reads, and each value it can have with the words for it.
export type Choice = { name: FilterName; label: string; options: (readonly [value: string, text: string])[] }

export const ATTENTION = 'Needs attention'
export const HIRED = TRADES.filter((t) => t !== 'owner-builder')
const choice = (name: FilterName, label: string, values: readonly string[]): Choice => ({ name, label, options: values.map((v) => [v, titled(v)]) })
const attentionChoice: Choice = { name: 'attention', label: ATTENTION, options: [['yes', ATTENTION]] }
function attention(doc: ProjectDocument, on: Problem['on']) {
  const ids = new Set(needsAttention(doc).filter((p) => p.on === on).map((p) => p.id))
  return (id: string) => (ids.has(id) ? ['yes'] : [])
}

function taskRows(doc: ProjectDocument): Row[] {
  const notes = taskNotes(doc)
  const flagged = attention(doc, 'task')
  const names = planNames(doc)
  return tasks(doc).map((t) => ({
    id: t.id,
    words: [t.name, titled(t.status), subcontractorName(doc, t.subcontractorId) ?? 'Unassigned', titled(t.trade), titled(t.phase), ...notes(t).map((n) => n.text), ...(t.punch ? ['Punch list', ...aboutNames(names, t.about)] : [])],
    is: { trade: [t.trade], status: [t.status], subcontractor: t.subcontractorId ? [t.subcontractorId] : [], attention: flagged(t.id) },
  }))
}

function purchaseRows(doc: ProjectDocument): Row[] {
  const affected = affectedPurchases(doc)
  const flagged = attention(doc, 'purchase')
  return purchases(doc).map((p) => {
    const quote = quotes(doc).find((q) => q.id === p.quoteId)
    return {
      id: p.id,
      words: [p.name, p.item, p.supplier, titled(p.status), quote && coveringQuote(doc, quote), affected.has(p.id) ? affectedPurchase(p) : undefined],
      is: { status: [p.status], attention: flagged(p.id) },
    }
  })
}

const selectionRows = (doc: ProjectDocument): Row[] =>
  selections(doc).map((s) => ({
    id: s.id,
    words: [selectionName(doc, s), titled(selectionStatus(s)), ...s.options.flatMap((o) => [o.name, o.maker, o.notes]), ...selectionNotes(doc, s).map((n) => n.text)],
    is: { status: [selectionStatus(s)] },
  }))

const subcontractorRows = (doc: ProjectDocument): Row[] => subcontractors(doc).map((s) => ({ id: s.id, words: [s.name, s.contact, ...s.trades.map(titled)], is: { trade: s.trades } }))

// The suggestions, by their Change's id, then the Permits recorded.
function permitRows(doc: ProjectDocument): Row[] {
  const names = new Map(changes(doc).map((c) => [c.id, changeName(c)]))
  const scheduled = new Map(tasks(doc).map((t) => [t.id, t.start ? '' : 'Not scheduled: see Tasks']))
  return [
    ...permitSuggestions(doc).map((s) => ({ id: s.changeId, words: [names.get(s.changeId), titled(s.type), PERMIT_DECISIONS[s.decision ?? 'undecided']], is: { type: [s.type] } })),
    ...permits(doc).map((p) => ({
      id: p.id,
      words: [
        permitName(p), ...p.changeIds.map((id) => names.get(id) ?? `${id} (gone)`),
        ...INSPECTIONS.flatMap((kind) => [titled(kind), titled(p.inspections?.[kind]?.result ?? 'pending'), p.inspections?.[kind]?.notes, scheduled.get(inspectionTaskId(p.id, kind)) ?? 'Task deleted']),
      ],
      is: { type: [p.type] },
    })),
  ]
}

const cabinetLineRows = (doc: ProjectDocument): Row[] =>
  cabinetRows(doc).map((r) => ({ id: r.changeId, words: [r.name, r.code, r.finish, r.insideFinish, r.finishedSides, r.notes, ...cabinetLines(doc).map((l) => (l.notSupplied.includes(r.changeId) ? 'Not supplied' : l.codes[r.changeId]))] }))

// The Changes, what is tied to none if there is any, then the Payments.
function budgetRows(doc: ProjectDocument): Row[] {
  const targets = paymentTargets(doc)
  return [
    ...changes(doc).map((c) => ({ id: c.id, words: [changeName(c)] })),
    ...(Object.values(budget(doc).unlinked).some(Boolean) ? [{ id: UNLINKED, words: [UNLINKED] }] : []),
    ...payments(doc).map((p) => ({ id: p.id, words: [paidFor(targets, p.for), p.payee] })),
  ]
}

function warrantyRows(doc: ProjectDocument): Row[] {
  const today = localDay(new Date())
  return warranties(doc).map((w) => ({ id: w.id, words: [warrantyName(doc, w), w.givenBy ?? warrantyGiver(doc, w), w.terms, warrantyMarkText(doc, w), isEnded(doc, w, today) ? ENDED.text : undefined] }))
}

const attachmentListRows = (doc: ProjectDocument, all?: Attachment[]): Row[] =>
  attachmentRows(doc, all).map((a) => ({ id: a.id, words: [a.name, a.to, a.type === PDF ? 'PDF' : undefined] }))

// Each filtered screen's rows, in no order that matters, its filters, and what one row and several are called.
export type FilteredScreen = Exclude<Screen, 'overview' | 'existing' | 'proposed' | 'change-plan' | 'elevations' | '3d-model' | 'packet'>
export const LISTS: Record<FilteredScreen, { one: string; many: string; rows: (doc: ProjectDocument, attachments?: Attachment[]) => Row[]; choices: (doc: ProjectDocument) => Choice[] }> = {
  tasks: {
    one: 'Task', many: 'Tasks', rows: taskRows,
    choices: (doc) => [
      choice('trade', 'Trade', TRADES), choice('status', 'status', STATUSES),
      { name: 'subcontractor', label: 'Subcontractor', options: subcontractors(doc).map((s) => [s.id, s.name]) }, attentionChoice,
    ],
  },
  purchases: { one: 'Purchase', many: 'Purchases', rows: purchaseRows, choices: () => [choice('status', 'status', PURCHASE_STATUSES), attentionChoice] },
  selections: { one: 'Selection', many: 'Selections', rows: selectionRows, choices: () => [choice('status', 'status', SELECTION_STATUSES)] },
  warranties: { one: 'Warranty', many: 'Warranties', rows: warrantyRows, choices: () => [] },
  subcontractors: { one: 'Subcontractor', many: 'Subcontractors', rows: subcontractorRows, choices: () => [choice('trade', 'Trade', HIRED)] },
  permits: { one: 'Permit or suggestion', many: 'Permits and suggestions', rows: permitRows, choices: () => [choice('type', 'type', PERMIT_TYPES)] },
  cabinets: { one: 'Cabinet', many: 'Cabinets', rows: cabinetLineRows, choices: () => [] },
  attachments: { one: 'Attachment', many: 'Attachments', rows: attachmentListRows, choices: () => [] },
  budget: { one: 'line', many: 'lines', rows: budgetRows, choices: () => [] },
}

const wordsOf = (q = '') => q.toLowerCase().split(/\s+/).filter(Boolean)
// Whether a row has every word of the search somewhere in what it says, and the value of every filter set.
export function matches(row: Row, { q, ...set }: Filters): boolean {
  const said = row.words.join('\n').toLowerCase()
  return wordsOf(q).every((w) => said.includes(w)) && Object.entries(set).every(([name, value]) => row.is?.[name as FilterName]?.includes(value))
}

// What the address sets, less anything this list doesn't have.
export function readFilters(search: string, choices: Choice[]): Filters {
  const params = new URLSearchParams(search)
  const known = choices.filter(({ name, options }) => options.some(([value]) => value === params.get(name))).map(({ name }) => name)
  return Object.fromEntries((['q', ...known] as const).flatMap((name) => (params.get(name) ? [[name, params.get(name)!]] : [])))
}

export function writeFilters(filters: Filters): string {
  const search = new URLSearchParams(Object.entries(filters).filter(([, value]) => value)).toString()
  return search && `?${search}`
}

// What is set, in words, for the top of a printed list, e.g. ["Trade: Electrician", "Needs attention", "Search: “sink”"].
export const describeFilters = (filters: Filters, choices: Choice[]): string[] => [
  ...choices.flatMap(({ name, label, options }) => {
    const text = options.find(([value]) => value === filters[name])?.[1]
    return text ? [text === label ? label : `${titled(label)}: ${text}`] : []
  }),
  ...(wordsOf(filters.q).length ? [`Search: “${filters.q!.trim()}”`] : []),
]
