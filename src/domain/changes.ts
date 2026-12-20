import { proposedPlan, spaceOf, type ElementKind, type Plan, type ProjectDocument } from './project.ts'

export type ChangeKind = 'add' | 'remove' | 'relocate' | 'replace' | 'modify'
export type PlanElementKind = ElementKind | 'wall' | 'countertop' | 'flooring'
// One property of a Modify, as stored: lengths are sixteenths of an inch; absent is undefined.
export type Difference = { property: string; before?: string | number | boolean; after?: string | number | boolean }
// `id` is stable across recomputation, so Tasks and Purchases can be keyed by it later. `space` names the Space it
// falls in: where a Remove stood in the Existing Plan, where any other Change stands in the Proposed Plan. A Replace
// names the new Plan Element and the one it `replaces`, and is keyed by the replaced one, so replacing the
// replacement keeps its id; a Modify lists its `differences`.
export type Change = {
  id: string
  kind: ChangeKind
  elementId: string
  elementKind: PlanElementKind
  space?: string
  replaces?: string
  differences?: Difference[]
}

// Fields that place a Plan Element or link it, rather than describe it: they never make a Modify. ponytail: every
// other field is a property, so a new placing field added to a Plan Element must be listed here or it shows as a Modify.
const PLACING = new Set(['id', 'kind', 'position', 'angle', 'wall', 'start', 'wallId', 'offset', 'points', 'servedId', 'replaces'])

// Every Plan Element of a plan (Spaces are not Plan Elements), with `at`: whatever places it, so a difference is a
// Relocate; and its other fields, its properties, so a difference is a Modify. A Wall's length and an Opening's width
// are sizes, not positions: an Opening is placed by its centre. A Cabinet against a Wall is placed by the middle of
// its back, so a deeper Cabinet is a Modify, not a Relocate.
type Located = { id: string; kind: PlanElementKind; at: string; props: Record<string, unknown>; replaces?: string }
function elements(plan: Plan): Located[] {
  const el = (e: { id: string; replaces?: string } & object, kind: PlanElementKind, at: unknown): Located => ({
    id: e.id,
    kind,
    at: JSON.stringify(at),
    props: Object.fromEntries(Object.entries(e).filter(([k]) => !PLACING.has(k))),
    replaces: e.replaces,
  })
  const backOf = (b: (typeof plan.cabinets)[number]) => {
    if (!b.wall) return b.position
    const rad = (b.angle * Math.PI) / 180
    return { x: Math.round(b.position.x + (b.depth / 2) * Math.sin(rad)), y: Math.round(b.position.y - (b.depth / 2) * Math.cos(rad)) }
  }
  return [
    ...plan.walls.map((w) => el(w, 'wall', [w.start, w.angle])),
    ...plan.openings.map((o) => el(o, o.kind, [o.wallId, o.offset + o.width / 2])),
    ...plan.cabinets.map((b) => el(b, b.kind, [backOf(b), b.angle])),
    ...[...plan.appliances, ...plan.fixtures].map((b) => el(b, b.kind, [b.position, b.angle])),
    ...plan.countertops.map((a) => el(a, 'countertop', a.points)),
    ...plan.flooring.map((a) => el(a, 'flooring', a.points)),
    ...plan.utilityPoints.map((u) => el(u, u.kind, u.position)),
  ]
}

function differences(before: Located, after: Located): Difference[] {
  const props = new Set([...Object.keys(before.props), ...Object.keys(after.props)])
  return [...props]
    .filter((p) => JSON.stringify(before.props[p]) !== JSON.stringify(after.props[p]))
    .map((property) => ({ property, before: before.props[property], after: after.props[property] }) as Difference)
}

// The Changes from the Existing Plan to the Proposed Plan, matched by Plan Element id (ADR-0001). Derived, never stored.
// A new Plan Element that replaces one gone from the Proposed Plan is a Replace, standing in for that Remove and Add.
export function changes(doc: ProjectDocument): Change[] {
  const proposed = proposedPlan(doc)
  const before = elements(doc.existingPlan)
  const after = new Map(elements(proposed).map((e) => [e.id, e]))
  const inBefore = new Set(before.map((e) => e.id))
  const isReplace = (e: Located) => !!e.replaces && inBefore.has(e.replaces) && !after.has(e.replaces)
  const replaced = new Set([...after.values()].filter(isReplace).map((e) => e.replaces))
  const change = (kind: ChangeKind, e: Located, extra: Partial<Change> = {}): Change => {
    const space = spaceOf(kind === 'remove' ? doc.existingPlan : proposed, e.id)?.name
    return { id: `${kind}:${extra.replaces ?? e.id}`, kind, elementId: e.id, elementKind: e.kind, ...(space && { space }), ...extra }
  }
  return [
    ...before.flatMap((e) => {
      const now = after.get(e.id)
      if (!now) return replaced.has(e.id) ? [] : [change('remove', e)]
      const diffs = differences(e, now)
      return [...(now.at !== e.at ? [change('relocate', e)] : []), ...(diffs.length ? [change('modify', e, { differences: diffs })] : [])]
    }),
    ...[...after.values()]
      .filter((e) => !inBefore.has(e.id))
      .map((e) => (isReplace(e) ? change('replace', e, { replaces: e.replaces }) : change('add', e))),
  ]
}
