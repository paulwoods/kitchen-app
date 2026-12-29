import { budget, type CostLine } from './budget.ts'
import { changes, type Change } from './changes.ts'
import { PLAN_KEYS, proposedPlan, type ProjectDocument } from './project.ts'

// What one Project has for a row: its Changes to that Plan Element, and what they are expected to cost together, in cents.
export type ComparisonSide = { changes: Change[]; expected: number }
// `id` names the Plan Element, or the Space of a changed ceiling; the row without one is the money not tied to a Change.
// A side is null if its Project has no Change there. Every difference is the second Project's less the first's.
export type ComparisonRow = { id?: string; sides: [ComparisonSide | null, ComparisonSide | null]; difference: number }
// `unshared`: no row has a Change on both sides.
export type Comparison = { totals: [CostLine, CostLine]; difference: number; rows: ComparisonRow[]; unshared: boolean }

// A Project's Changes by the Plan Element they are to, in the Budget's order. A replacement goes by the original it replaces.
// The Proposed Plan says which: the Change doesn't when the original was itself added, as that makes it an Add.
function byElement(doc: ProjectDocument, costs: Map<string, CostLine>) {
  const plan = proposedPlan(doc)
  const originals = new Map(PLAN_KEYS.flatMap((k) => (plan[k] as { id: string; replaces?: string }[]).map((e) => [e.id, e.replaces ?? e.id])))
  const sides = new Map<string, ComparisonSide>()
  for (const c of changes(doc)) {
    const id = originals.get(c.elementId) ?? c.elementId
    const side = sides.get(id) ?? { changes: [], expected: 0 }
    sides.set(id, { changes: [...side.changes, c], expected: side.expected + costs.get(c.id)!.expected })
  }
  return sides
}

// The first Project's keys in order, each of the second's own put before the next one they share, or last if there is none.
function inBothOrders(first: string[], second: string[]): string[] {
  const order = [...first]
  let next = order.length
  for (const id of second.toReversed()) {
    const at = order.indexOf(id)
    if (at < 0) order.splice(next, 0, id)
    else next = at
  }
  return order
}

// The Comparison of two Projects' Budgets: the largest difference first, whether up or down, and rows that differ by
// the same in the Budget's order. Derived, never stored.
export function comparison(first: ProjectDocument, second: ProjectDocument): Comparison {
  const [a, b] = [budget(first), budget(second)]
  const [left, right] = [byElement(first, a.byChange), byElement(second, b.byChange)]
  const row = (id: string | undefined, one: ComparisonSide | null, two: ComparisonSide | null): ComparisonRow => ({ id, sides: [one, two], difference: (two?.expected ?? 0) - (one?.expected ?? 0) })
  const rows = inBothOrders([...left.keys()], [...right.keys()]).map((id) => row(id, left.get(id) ?? null, right.get(id) ?? null))
  const unshared = !rows.some((r) => r.sides.every(Boolean))
  // Shown when the Budget screen shows it.
  if ([a, b].some((x) => Object.values(x.unlinked).some(Boolean))) rows.push(row(undefined, { changes: [], expected: a.unlinked.expected }, { changes: [], expected: b.unlinked.expected }))
  rows.sort((x, y) => Math.abs(y.difference) - Math.abs(x.difference))
  return { totals: [a.total, b.total], difference: b.total.expected - a.total.expected, rows, unshared }
}
