import { expect, it } from 'vitest'
import { centerOf, createProject, drawMolding, placeElement, setBoxSize, spotOn, stackedAt, type ElementKind, type Plan, type Point } from './project.ts'

const IN = 16
const EMPTY = createProject('p', 'k').existingPlan
const AT = { x: 100 * IN, y: 100 * IN }
const put = (plan: Plan, id: string, kind: ElementKind, at: Point = AT) => placeElement(plan, id, kind, at)
// Placed right there: `placeElement` moves a Cabinet beside another at its height.
const stack = (plan: Plan, id: string, kind: ElementKind, elevation: number): Plan => {
  const placed = setBoxSize(put(plan, id, kind), id, { elevation })
  return { ...placed, cabinets: placed.cabinets.map((c) => (c.id === id ? { ...c, position: AT } : c)) }
}
const rectangle = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]
const topped = (plan: Plan, points: Point[]): Plan => ({ ...plan, countertops: [{ id: 'top', points, height: 36 * IN }] })
const ids = (plan: Plan, p: Point = AT) => stackedAt(plan, p).map((e) => e.id)

it('lists what is at a spot from highest to lowest, whatever order it was placed in', () => {
  const plan = stack(stack(stack(EMPTY, 'middle', 'wall-cabinet', 54 * IN), 'low', 'base-cabinet', 0), 'high', 'wall-cabinet', 84 * IN)
  expect(ids(plan)).toEqual(['high', 'middle', 'low'])
})

it('lists a Countertop just above the Cabinets it covers, below a sink set in it', () => {
  const plan = put(put(put(EMPTY, 'wall', 'wall-cabinet'), 'sink', 'sink'), 'base', 'base-cabinet')
  const run = topped(put(plan, 'next', 'base-cabinet', { x: AT.x + 24 * IN, y: AT.y }), rectangle(88 * IN, 88 * IN, 48 * IN, 26 * IN))
  expect(ids(run)).toEqual(['wall', 'sink', 'top', 'base'])
  expect(ids(run, { x: AT.x + 30 * IN, y: AT.y })).toEqual(['top', 'next'])
  expect(ids(run, { x: AT.x, y: 88 * IN - 8 })).toEqual(['top']) // its outline is as wide as it is drawn
})

it('leaves out Walls, Openings, Flooring, Spaces and Utility Points', () => {
  const area = { points: rectangle(0, 0, 200 * IN, 200 * IN) }
  const plan = put({ ...EMPTY, flooring: [{ ...area, id: 'f', material: 'Oak' }], spaces: [{ ...area, id: 's', name: 'Kitchen' }] }, 'drain', 'drain')
  expect(ids(put(plan, 'base', 'base-cabinet'))).toEqual(['base'])
})

it('goes by how a Cabinet is turned, and by the lines of a molding', () => {
  const at = { x: AT.x, y: AT.y + 14 * IN } // past the Island's front, until it is turned
  const plan = put(EMPTY, 'i', 'island')
  expect(ids(setBoxSize(plan, 'i', { depth: 24 * IN }), at)).toEqual([])
  expect(ids(setBoxSize(plan, 'i', { depth: 24 * IN, angle: 90 }), at)).toEqual(['i'])
  const corner = { x: AT.x + 48 * IN, y: AT.y }
  const side = { x: corner.x + 5 * IN, y: AT.y - 6 * IN } // beside the second line, where its grip is
  const crown = drawMolding(EMPTY, 'c', 'crown-molding', [AT, corner])
  expect(ids(crown, { ...side, x: corner.x + IN })).toEqual([])
  const round = drawMolding(EMPTY, 'c', 'crown-molding', [AT, corner, { x: corner.x, y: AT.y - 12 * IN }])
  expect(ids(round, { ...side, x: corner.x + IN })).toEqual(['c'])
  expect(ids(round, side)).toEqual([])
  expect(ids(round, spotOn(round, 'c', side))).toEqual(['c'])
  const loop = drawMolding(EMPTY, 'c', 'crown-molding', rectangle(AT.x, AT.y, 48 * IN, 24 * IN), true)
  expect(ids(loop, { x: AT.x + 24 * IN, y: AT.y + 12 * IN })).toEqual([]) // within the loop, but not on it
})

it('takes a press beside a thin End Panel as one on it, and not on its neighbour', () => {
  const plan = put(put(EMPTY, 'base', 'base-cabinet'), 'panel', 'base-end-panel', { x: AT.x + 13 * IN, y: AT.y })
  const { position } = plan.cabinets.find((c) => c.id === 'panel')!
  for (const off of [-8, 8]) expect(ids(plan, spotOn(plan, 'panel', { x: position.x + off, y: position.y }))).toEqual(['panel'])
})

it("takes a point on an L-shaped Countertop as its center, though its middle is off it", () => {
  const l = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 10 }, { x: 10, y: 10 }, { x: 10, y: 100 }, { x: 0, y: 100 }].map((p) => ({ x: p.x * IN, y: p.y * IN }))
  const plan = topped(put(EMPTY, 'base', 'base-cabinet', { x: 50 * IN, y: 5 * IN }), l)
  expect(ids(plan, centerOf(plan, 'top'))).toEqual(['top', 'base'])
  expect(centerOf(plan, 'base')).toEqual(plan.cabinets[0].position)
})
