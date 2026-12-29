import { changeSnapshots } from './changes.ts'
import type { ProjectDocument } from './project.ts'
import { isOrdered, purchases } from './purchases.ts'
import { quotes } from './subcontractors.ts'
import { tasks } from './tasks.ts'

// Work a mid-Project edit has made wrong (ADR-0003): only flags, nothing is changed. A Change is altered when it no
// longer comes to what it did when the work was done or the item ordered.

// Whether a Change comes to something else than it did. Compared field by field, whatever their order: Postgres keeps a
// saved Project's fields in an order of its own.
const inOrder = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)
const canonical = (snapshot: unknown) => JSON.stringify(snapshot, inOrder)
function altered(then: string, now?: string): boolean {
  if (now === undefined) return true
  if (then === now) return false
  try {
    const [was, is] = [JSON.parse(then), JSON.parse(now)] // each [Change Kind, what it comes to]
    // A Cabinet Code still blank at the time and filled in since says nothing about what was ordered or done.
    if (is[1]?.code && !was[1]?.code) delete is[1].code
    return canonical(was) !== canonical(is)
  } catch {
    return true // not one this app recorded, so it matches nothing
  }
}

// The done Tasks, by id, whose Change has disappeared or been altered since they were marked done.
export function affectedTasks(doc: ProjectDocument): Set<string> {
  const now = changeSnapshots(doc)
  return new Set(tasks(doc).filter((t) => t.status === 'done' && t.changeId && (t.orphaned || (t.doneFor && altered(t.doneFor, now.get(t.changeId))))).map((t) => t.id))
}

// The accepted Quotes, by id, covering an affected Task: to renegotiate.
export function affectedQuotes(doc: ProjectDocument): Set<string> {
  const affected = affectedTasks(doc)
  return new Set(quotes(doc).filter((q) => q.accepted && q.taskIds.some((id) => affected.has(id))).map((q) => q.id))
}

// The Purchases at or past ordered, by id, whose Change has disappeared or been altered since, or whose Selection was deleted: to
// cancel or return.
export function affectedPurchases(doc: ProjectDocument): Set<string> {
  const now = changeSnapshots(doc)
  return new Set(purchases(doc).filter((p) => isOrdered(p) && (p.orphaned || (p.orderedFor && altered(p.orderedFor, now.get(p.id))))).map((p) => p.id))
}
