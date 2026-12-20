import { proposedPlan, spaceOf, type ElementKind, type Plan, type ProjectDocument } from './project.ts'

export type ChangeKind = 'add' | 'remove' | 'relocate'
export type PlanElementKind = ElementKind | 'wall' | 'countertop' | 'flooring'
// `id` is stable across recomputation, so Tasks and Purchases can be keyed by it later. `space` names the Space it
// falls in: where a Remove stood in the Existing Plan, where an Add or Relocate stands in the Proposed Plan.
export type Change = { id: string; kind: ChangeKind; elementId: string; elementKind: PlanElementKind; space?: string }

// Every Plan Element of a plan (Spaces are not Plan Elements), with `at`: whatever places it, so a difference is a
// Relocate. A Wall's length and an Opening's width are sizes, not positions: an Opening is placed by its centre.
type Located = { id: string; kind: PlanElementKind; at: string }
function elements(plan: Plan): Located[] {
  const el = (id: string, kind: PlanElementKind, at: unknown) => ({ id, kind, at: JSON.stringify(at) })
  return [
    ...plan.walls.map((w) => el(w.id, 'wall', [w.start, w.angle])),
    ...plan.openings.map((o) => el(o.id, o.kind, [o.wallId, o.offset + o.width / 2])),
    ...[...plan.cabinets, ...plan.appliances, ...plan.fixtures].map((b) => el(b.id, b.kind, [b.position, b.angle])),
    ...plan.countertops.map((a) => el(a.id, 'countertop', a.points)),
    ...plan.flooring.map((a) => el(a.id, 'flooring', a.points)),
    ...plan.utilityPoints.map((u) => el(u.id, u.kind, u.position)),
  ]
}

// The Changes from the Existing Plan to the Proposed Plan, matched by Plan Element id (ADR-0001). Derived, never stored.
export function changes(doc: ProjectDocument): Change[] {
  const proposed = proposedPlan(doc)
  const before = elements(doc.existingPlan)
  const after = new Map(elements(proposed).map((e) => [e.id, e]))
  const inBefore = new Set(before.map((e) => e.id))
  const change = (kind: ChangeKind, e: Located): Change => {
    const space = spaceOf(kind === 'remove' ? doc.existingPlan : proposed, e.id)?.name
    return { id: `${kind}:${e.id}`, kind, elementId: e.id, elementKind: e.kind, ...(space && { space }) }
  }
  return [
    ...before.flatMap((e) => {
      const now = after.get(e.id)
      return !now ? [change('remove', e)] : now.at !== e.at ? [change('relocate', e)] : []
    }),
    ...[...after.values()].filter((e) => !inBefore.has(e.id)).map((e) => change('add', e)),
  ]
}
