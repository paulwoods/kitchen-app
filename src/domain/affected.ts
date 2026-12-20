import { changeSnapshots } from './changes.ts'
import type { ProjectDocument } from './project.ts'
import { isOrdered, purchases } from './purchases.ts'
import { quotes } from './subcontractors.ts'
import { tasks } from './tasks.ts'

// Work a mid-Project edit has made wrong (ADR-0003): only flags, nothing is changed. A Change is altered when it no
// longer comes to what it did when the work was done or the item ordered.

// The done Tasks, by id, whose Change has disappeared or been altered since they were marked done.
export function affectedTasks(doc: ProjectDocument): Set<string> {
  const now = changeSnapshots(doc)
  return new Set(tasks(doc).filter((t) => t.status === 'done' && t.changeId && (t.orphaned || (t.doneFor && t.doneFor !== now.get(t.changeId)))).map((t) => t.id))
}

// The accepted Quotes, by id, covering an affected Task: to renegotiate.
export function affectedQuotes(doc: ProjectDocument): Set<string> {
  const affected = affectedTasks(doc)
  return new Set(quotes(doc).filter((q) => q.accepted && q.taskIds.some((id) => affected.has(id))).map((q) => q.id))
}

// The Purchases at or past ordered, by Change id, whose Change has disappeared or been altered since: to cancel or
// return.
export function affectedPurchases(doc: ProjectDocument): Set<string> {
  const now = changeSnapshots(doc)
  return new Set(purchases(doc).filter((p) => isOrdered(p) && (p.orphaned || (p.orderedFor && p.orderedFor !== now.get(p.changeId)))).map((p) => p.changeId))
}
