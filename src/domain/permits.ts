import { changes, type Change } from './changes.ts'
import { UTILITIES, type ProjectDocument, type UtilityKind } from './project.ts'
import { INSPECTIONS, inspectionTaskId, tasks, type InspectionKind, type InspectionRecord } from './tasks.ts'

export { INSPECTIONS, INSPECTION_RESULTS, inspectionTaskId, type InspectionKind, type InspectionRecord, type InspectionResult } from './tasks.ts'

export const PERMIT_TYPES = ['building', 'plumbing', 'electrical', 'mechanical'] as const
export type PermitType = (typeof PERMIT_TYPES)[number]
export type PermitDecision = 'confirmed' | 'dismissed'

// A Permit as the Owner-Builder recorded it: the fee in cents, dates `YYYY-MM-DD`, the Changes it covers by id and
// the results of its Inspections so far (absent is pending).
export type Permit = {
  id: string
  type: PermitType
  number?: string
  applied?: string
  issued?: string
  expires?: string
  fee?: number
  changeIds: string[]
  inspections?: Partial<Record<InspectionKind, InspectionRecord>>
}

// A Change that probably needs a Permit, of `type`, and what the Owner-Builder decided about it, if anything yet.
export type PermitSuggestion = { changeId: string; type: PermitType; decision?: PermitDecision }

const UTILITY_PERMITS: Record<string, PermitType> = { plumbing: 'plumbing', gas: 'plumbing', electrical: 'electrical', hvac: 'mechanical' }

// The Permit a Change probably needs, by rule: the app cannot know the local ones, so it only suggests.
function suggestedType(c: Change): PermitType | undefined {
  if (c.kind === 'remove' && c.elementKind === 'wall') return 'building'
  if (!(c.elementKind in UTILITIES)) return undefined
  if (c.kind === 'add' || c.kind === 'relocate') return UTILITY_PERMITS[UTILITIES[c.elementKind as UtilityKind].group]
  if (c.kind === 'modify' && c.differences?.some((d) => d.property === 'rating')) return 'electrical'
}

// Every Permit suggestion: derived from the Changes, never stored, with the Owner-Builder's decision on top.
export function permitSuggestions(doc: ProjectDocument): PermitSuggestion[] {
  return changes(doc).flatMap((c) => {
    const type = suggestedType(c)
    const decision = doc.permitDecisions?.[c.id]
    return type ? [{ changeId: c.id, type, ...(decision && { decision }) }] : []
  })
}

// Confirms or dismisses a suggestion (`undefined` undoes the decision); a Change with no suggestion is left alone.
export function decidePermit(doc: ProjectDocument, changeId: string, decision: PermitDecision | undefined): ProjectDocument {
  if (!permitSuggestions(doc).some((s) => s.changeId === changeId)) return doc
  const decisions = { ...doc.permitDecisions }
  if (decision) decisions[changeId] = decision
  else delete decisions[changeId]
  return { ...doc, permitDecisions: decisions }
}

export const permits = (doc: ProjectDocument): Permit[] => doc.permits ?? []

export function addPermit(doc: ProjectDocument, permit: Permit): ProjectDocument {
  return { ...doc, permits: [...permits(doc), permit] }
}

// Edits what was recorded of a Permit; an unknown Permit leaves the document as it was.
export function editPermit(doc: ProjectDocument, id: string, change: Partial<Omit<Permit, 'id' | 'inspections'>>): ProjectDocument {
  if (!permits(doc).some((p) => p.id === id)) return doc
  return { ...doc, permits: permits(doc).map((p) => (p.id === id ? { ...p, ...change } : p)) }
}

// Deletes a Permit, and with it its Inspections and whatever the Owner-Builder made of their Tasks.
export function deletePermit(doc: ProjectDocument, id: string): ProjectDocument {
  if (!permits(doc).some((p) => p.id === id)) return doc
  const taskOverrides = { ...doc.taskOverrides }
  for (const kind of INSPECTIONS) delete taskOverrides[inspectionTaskId(id, kind)]
  return { ...doc, permits: permits(doc).filter((p) => p.id !== id), ...(doc.taskOverrides && { taskOverrides }) }
}

export function recordInspection(doc: ProjectDocument, permitId: string, kind: InspectionKind, record: InspectionRecord): ProjectDocument {
  if (!permits(doc).some((p) => p.id === permitId)) return doc
  return { ...doc, permits: permits(doc).map((p) => (p.id === permitId ? { ...p, inspections: { ...p.inspections, [kind]: record } } : p)) }
}

// The close-up Tasks scheduled before their Permit's rough-in Inspection has passed, keyed by Task id, mapped to that
// Permit. A close-up Task starting no later than the day the Inspection is planned for (its end, else its start) is
// too early, as is any while it is unscheduled, deleted or failed. Only a warning: nothing is refused.
export function gateWarnings(doc: ProjectDocument): Map<string, Permit> {
  const all = tasks(doc)
  const warnings = new Map<string, Permit>()
  for (const p of permits(doc)) {
    const rough = all.find((t) => t.id === inspectionTaskId(p.id, 'rough-in'))
    const result = rough?.inspection?.result ?? 'pending'
    if (result === 'passed') continue
    const day = rough?.end ?? rough?.start
    for (const t of all) {
      const covered = t.phase === 'close-up' && t.changeId && p.changeIds.includes(t.changeId)
      if (covered && t.start && (result === 'failed' || !day || t.start <= day)) warnings.set(t.id, p)
    }
  }
  return warnings
}
