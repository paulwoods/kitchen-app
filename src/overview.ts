import { needsAttention } from './domain/attention.ts'
import { payments } from './domain/budget.ts'
import { clearanceWarnings } from './domain/clearance.ts'
import { changes } from './domain/changes.ts'
import { daysAfter } from './domain/dates.ts'
import { hookupWarnings } from './domain/hookups.ts'
import { permitSuggestions, permits } from './domain/permits.ts'
import { proposedPlan, type ProjectDocument } from './domain/project.ts'
import { PURCHASE_STATUSES, expectedDelivery, isOrdered, purchases } from './domain/purchases.ts'
import { decideBy, isChangeGone, purchaseId, selectionName, selectionStatus, selections } from './domain/selections.ts'
import { quotes } from './domain/subcontractors.ts'
import { INSPECTIONS, INSPECTION_RESULTS, STATUSES, inspectionTaskId, tasks } from './domain/tasks.ts'
import { warranties, warrantyEnd, warrantyMark } from './domain/warranties.ts'
import { writeFilters } from './filters.ts'
import type { Screen } from './router.ts'
import { changeName, titled } from './useScreen.tsx'
import { AFFECTED_QUOTE, PERMIT_DECISIONS, affectedPurchase, inspectionNote, permitName, quoteName, taskNotes, warningNote, warrantyName } from './wording.ts'

// What the Overview says of a Project, worked out from it.

// Whether the Overview has Start here open at first: the Project has no Changes, and no work or money recorded that outlives them.
// A Subcontractor, Cabinet Line or Allowance alone doesn't count.
export const startHereStartsOpen = (doc: ProjectDocument) =>
  [changes, tasks, purchases, quotes, permits, payments, warranties].every((list) => !list(doc).length)

// A line of the Overview: what it is about, what it says of it, up to a `date` if it has one, and the screen that has it,
// with the search or filters that show it there.
export type Line = { name: string; text: string; date?: string; screen: Screen; search: string }

// One thing that needs attention, in its own screen's words.
export type AttentionLine = Line & { serious: boolean }

export function attentionLines(doc: ProjectDocument): AttentionLine[] {
  const all = new Map(tasks(doc).map((t) => [t.id, t]))
  const notes = taskNotes(doc)
  const names = new Map(changes(doc).map((c) => [c.id, changeName(c)]))
  const bought = purchases(doc)
  const suggestions = permitSuggestions(doc)
  const warnings = [...clearanceWarnings(doc), ...hookupWarnings(doc)]
  // By its Task's id, which a deleted Task's result keeps.
  const inspections = new Map(permits(doc).flatMap((p) => INSPECTIONS.map((kind) => [inspectionTaskId(p.id, kind), { permit: p, kind }] as const)))
  return needsAttention(doc).map(({ serious, on, id, why }): AttentionLine => {
    if (on === 'quote') return { serious, name: `Quote: ${quoteName(doc, quotes(doc).find((q) => q.id === id)!)}`, text: AFFECTED_QUOTE, screen: 'subcontractors', search: '' }
    if (on === 'purchase') {
      const p = bought.find((x) => x.id === id)!
      return { serious, name: p.name, text: affectedPurchase(p), screen: 'purchases', search: writeFilters({ attention: 'yes' }) }
    }
    if (on === 'suggestion') {
      const { type } = suggestions.find((s) => s.changeId === id)!
      return { serious, name: names.get(id)!, text: `${titled(type)} Permit suggested: ${PERMIT_DECISIONS.undecided}`, screen: 'permits', search: writeFilters({ type }) }
    }
    if (on === 'plan') return { serious, ...warningNote(proposedPlan(doc), warnings.find((w) => w.id === id)!), screen: 'proposed', search: '' }
    if (why === 'failed') { // recorded on Permits, so put right there
      const { permit, kind } = inspections.get(id)!
      return { serious, name: `${permitName(permit)}, ${titled(kind)}`, text: inspectionNote(permit.inspections![kind]!), screen: 'permits', search: writeFilters({ type: permit.type }) }
    }
    const t = all.get(id)!
    if (why === 'blocked') return { serious, name: t.name, text: titled(t.status), screen: 'tasks', search: writeFilters({ status: t.status }) }
    return { serious, name: t.name, text: notes(t).filter((n) => n.why === why).map((n) => n.text).join(' '), screen: 'tasks', search: writeFilters({ attention: 'yes' }) }
  })
}

// A Task starting, a Punch Item to fix, a Purchase expected, a Selection to decide by or a Warranty ending on a `date`, or
// `overdue` since then, which a Warranty never is.
export type ComingLine = Line & { overdue: boolean; date: string }
export const COMING_DAYS = 14
const WARRANTY_DAYS = 30 // time to look for what to claim

// What is overdue on the date `today`, then what comes in the next 14 days, or 30 for a Warranty, each by date.
export function comingUp(doc: ProjectDocument, today: string): ComingLine[] {
  const last = daysAfter(today, COMING_DAYS)!
  const lastEnd = daysAfter(today, WARRANTY_DAYS)!
  const soon = (date?: string) => !!date && date >= today && date <= last
  const line = (overdue: boolean, date: string, name: string, text: string, screen: Screen): ComingLine => ({ overdue, date, name, text, screen, search: writeFilters({ q: name }) })
  const lines = [
    ...tasks(doc).filter((t) => t.status !== 'done').flatMap((t) => {
      if (t.punch) {
        if (t.end && t.end < today) return [line(true, t.end, t.name, 'Overdue: fix by', 'tasks')]
        return soon(t.end) ? [line(false, t.end!, t.name, 'Fix by', 'tasks')] : []
      }
      const due = t.end ?? t.start
      if (due && due < today) return [line(true, due, t.name, `Overdue: planned ${t.end ? 'end' : 'start'}`, 'tasks')]
      return soon(t.start) ? [line(false, t.start!, t.name, 'Starts', 'tasks')] : []
    }),
    ...purchases(doc).filter((p) => p.status === 'needed' || p.status === 'ordered').flatMap((p) => {
      const due = expectedDelivery(p)
      if (p.status === 'ordered' && due && due < today) return [line(true, due, p.name, 'Overdue: expected', 'purchases')]
      return soon(due) ? [line(false, due!, p.name, 'Expected', 'purchases')] : []
    }),
    ...selections(doc).filter((s) => selectionStatus(s) === 'open' && !isChangeGone(doc, s) && !isOrdered(doc.purchaseDetails?.[purchaseId(s)] ?? {})).flatMap((s) => {
      const { date } = decideBy(doc, s)
      if (date && date < today) return [line(true, date, selectionName(doc, s), 'Overdue: decide by', 'selections')]
      return soon(date) ? [line(false, date!, selectionName(doc, s), 'Decide by', 'selections')] : []
    }),
    ...warranties(doc).flatMap((w) => {
      const end = warrantyEnd(doc, w)
      return end && end >= today && end <= lastEnd && !warrantyMark(doc, w) ? [line(false, end, warrantyName(doc, w), 'Warranty ends', 'warranties')] : []
    }),
  ]
  return lines.sort((a, b) => Number(b.overdue) - Number(a.overdue) || a.date.localeCompare(b.date))
}

const count = <K extends string>(kinds: readonly K[], each: K[]) => Object.fromEntries(kinds.map((k) => [k, each.filter((x) => x === k).length])) as Record<K, number>

// How many Tasks and Purchases have each status, and Inspections each result, as Permits lists them.
export const counts = (doc: ProjectDocument) => ({
  tasks: count(STATUSES, tasks(doc).map((t) => t.status)),
  purchases: count(PURCHASE_STATUSES, purchases(doc).map((p) => p.status)),
  inspections: count(INSPECTION_RESULTS, permits(doc).flatMap((p) => INSPECTIONS.map((kind) => p.inspections?.[kind]?.result ?? 'pending'))),
})
