import { affectedPurchases, affectedQuotes, affectedTasks } from './affected.ts'
import { clearanceWarnings } from './clearance.ts'
import { hookupWarnings } from './hookups.ts'
import { gateWarnings, permitSuggestions, permits } from './permits.ts'
import type { ProjectDocument } from './project.ts'
import { deliveryWarnings } from './purchases.ts'
import { INSPECTIONS, inspectionTaskId, phaseOrderWarnings, tasks, waitWarnings } from './tasks.ts'

// One thing wrong with a Project: what it is `on`, by id (a Permit suggestion by its Change's, items on the Proposed Plan by their Clearance or Hookup Warning's), and why.
// `affected`: done, accepted or ordered for a Change that has since changed or gone, or for a Selection since deleted. An Inspection is a Task.
export type Problem = { serious: boolean; on: 'task' | 'quote' | 'purchase' | 'suggestion' | 'plan'; id: string; why: 'affected' | 'failed' | 'early' | 'orphaned' | 'blocked' | 'undecided' | 'clearance' | 'hookup' }

// Everything that needs the Owner-Builder's attention, the serious first. Derived, never stored.
export function needsAttention(doc: ProjectDocument): Problem[] {
  const all = tasks(doc)
  const problems = (serious: boolean, on: Problem['on'], why: Problem['why'], ids: Iterable<string>) => [...ids].map((id): Problem => ({ serious, on, id, why }))
  return [
    ...problems(true, 'task', 'affected', affectedTasks(doc)),
    ...problems(true, 'quote', 'affected', affectedQuotes(doc)),
    ...problems(true, 'purchase', 'affected', affectedPurchases(doc)),
    // Read from the Permit, which keeps the result even if the Inspection's Task is deleted.
    ...problems(true, 'task', 'failed', permits(doc).flatMap((p) => INSPECTIONS.filter((kind) => p.inspections?.[kind]?.result === 'failed').map((kind) => inspectionTaskId(p.id, kind)))),
    ...problems(false, 'task', 'early', new Set([waitWarnings, phaseOrderWarnings, deliveryWarnings, gateWarnings].flatMap((warnings) => [...warnings(doc).keys()]))),
    ...problems(false, 'task', 'orphaned', all.filter((t) => t.orphaned).map((t) => t.id)),
    ...problems(false, 'task', 'blocked', all.filter((t) => t.status === 'blocked').map((t) => t.id)),
    ...problems(false, 'suggestion', 'undecided', permitSuggestions(doc).filter((s) => !s.decision).map((s) => s.changeId)),
    ...problems(false, 'plan', 'clearance', clearanceWarnings(doc).map((w) => w.id)),
    ...problems(false, 'plan', 'hookup', hookupWarnings(doc).map((w) => w.id)),
  ]
}
