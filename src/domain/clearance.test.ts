import { describe, expect, it } from 'vitest'
import { acceptClearance, acceptedClearances, clearanceWarnings } from './clearance.ts'
import { changes, drawnPlan } from './changes.ts'
import { createProject, deleteElement, editPlan, moveElement, placeElement, setBoxCode, setBoxFinish, setBoxName, setBoxSize, type Plan } from './project.ts'

const IN = 16
// A 24" by 24" dishwasher centred on 0, 0 and a sink 32" wide: `gap` inches to the right of it, and as far down.
const withSink = (p: Plan, id: string, gap: number, down = 0) => {
  const placed = setBoxSize(placeElement(p, id, 'sink', { x: 0, y: 0 }), id, { width: 32 * IN, depth: 22 * IN })
  return moveElement(placed, id, { x: (12 + gap + 16) * IN, y: down * IN })
}
const kitchen = (edit: (p: Plan) => Plan) => editPlan(createProject('p', 'k'), 'existing', (p) => edit(placeElement(p, 'dw', 'dishwasher', { x: 0, y: 0 })))
const found = (edit: (p: Plan) => Plan) => clearanceWarnings(kitchen(edit))

describe('a dishwasher too far from the sink', () => {
  it('is more than 36" from it, measured between the two, with a marker half way', () => {
    expect(found((p) => withSink(p, 's', 40))).toEqual([{ id: 'dishwasher-sink:dw,s', rule: 'dishwasher-sink', ids: ['dw', 's'], measurement: 40 * IN, at: { x: 32 * IN, y: 0 } }])
    expect(found((p) => withSink(p, 's', 36))).toEqual([])
    expect(found((p) => withSink(p, 's', 30))).toEqual([])
    const [just] = found((p) => setBoxSize(withSink(p, 's', 36), 's', { width: 32 * IN - 2 }))
    expect(just.measurement).toBe(36 * IN + 1)
    expect(found((p) => setBoxSize(withSink(p, 's', 36), 's', { width: 32 * IN + 2 }))).toEqual([])
  })

  it('is measured in a straight line, corner to corner or corner to side, whichever way the two are turned', () => {
    expect(found((p) => withSink(p, 's', 30, 12 + 40 + 11))[0].measurement).toBe(50 * IN)
    // On its end, the sink is 22" across, so 5" further off.
    expect(found((p) => setBoxSize(withSink(p, 's', 40), 's', { angle: 90 }))[0].measurement).toBe(45 * IN)
    // A corner of a dishwasher turned askew is 12√2" from its middle.
    expect(found((p) => setBoxSize(withSink(p, 's', 56), 'dw', { angle: 45 }))[0]).toMatchObject({ measurement: 816, at: { y: 0 } })
  })

  it('is marked in the middle of where the two face each other, even when they line up at one end only', () => {
    // The dishwasher spans 12" either side of 0; the sink, 22" deep, from 12" above to 10" below.
    expect(found((p) => withSink(p, 's', 40, -1))[0].at).toEqual({ x: 32 * IN, y: -1 * IN })
    const wide = (p: Plan) => setBoxSize(withSink(p, 's', 40, 3), 's', { depth: 30 * IN }) // from 12" above to 18" below
    expect(found(wide)[0].at).toEqual({ x: 32 * IN, y: 0 })
  })

  it('is none for one that overlaps the sink, even with no corner of either in the other', () => {
    const cross = (p: Plan) => setBoxSize(moveElement(withSink(p, 's', 0), 's', { x: -28 * IN, y: 0 }), 's', { width: 400 * IN, depth: 10 * IN })
    expect(found((p) => setBoxSize(cross(p), 'dw', { width: 10 * IN, depth: 400 * IN }))).toEqual([])
  })

  it('goes by the nearest sink, and is none with no sink', () => {
    expect(found((p) => withSink(withSink(p, 'far', 60), 'near', 30))).toEqual([])
    expect(found((p) => withSink(withSink(p, 'far', 60), 'near', 40)).map((w) => w.ids)).toEqual([['dw', 'near']])
    expect(found((p) => p)).toEqual([])
  })

  it('is looked for at each dishwasher', () => {
    const two = (at: number) => found((p) => placeElement(withSink(p, 's', 40), 'dw2', 'dishwasher', { x: at * IN, y: 0 })).map((w) => w.ids[0])
    expect(two(-60)).toEqual(['dw', 'dw2'])
    expect(two(110)).toEqual(['dw'])
  })
})

it('checks the Proposed Plan, which is the Existing Plan until it is edited, and shows on that plan alone', () => {
  const doc = kitchen((p) => withSink(p, 's', 40))
  expect((['existing', 'proposed', 'change-plan'] as const).map((s) => drawnPlan(doc, s).warnings.length)).toEqual([0, 1, 0])
  expect(clearanceWarnings(editPlan(doc, 'proposed', (p) => deleteElement(p, 's')))).toEqual([])
  expect(clearanceWarnings(editPlan(doc, 'proposed', (p) => moveElement(p, 's', { x: 2 * IN, y: 0 })))[0].measurement).toBe(42 * IN)
})

describe('accepting a Clearance Warning', () => {
  const ID = 'dishwasher-sink:dw,s'
  const doc = kitchen((p) => withSink(p, 's', 40))
  const accepted = acceptClearance(doc, ID, true)
  const propose = (edit: (p: Plan) => Plan) => editPlan(accepted, 'proposed', edit)
  const slide = (...ids: string[]) => (by: number) => propose((p) => ids.reduce((q, id) => moveElement(q, id, { x: by * IN, y: 0 }), p))
  const ids = (d: typeof doc) => [clearanceWarnings(d), acceptedClearances(d)].map((all) => all.map((w) => w.id))

  it('takes it off the warnings, and the plan, until that is undone', () => {
    expect(ids(doc)).toEqual([[ID], []])
    expect(ids(accepted)).toEqual([[], [ID]])
    expect(acceptedClearances(accepted)).toEqual(clearanceWarnings(doc))
    expect(drawnPlan(accepted, 'proposed').warnings).toEqual([])
    expect(ids(acceptClearance(accepted, ID, false))).toEqual([[ID], []])
  })

  it('lasts while the measurement is the same, and no longer when it is larger or smaller', () => {
    expect(ids(slide('s')(1))).toEqual([[ID], []])
    expect(ids(slide('s')(-1))).toEqual([[ID], []])
    expect(ids(slide('dw', 's')(30))).toEqual([[], [ID]])
    expect(ids(propose((p) => setBoxFinish(setBoxName(p, 'dw', 'Main DW'), 's', 'Steel')))).toEqual([[], [ID]])
    const withCabinet = acceptClearance(kitchen((p) => placeElement(withSink(p, 's', 40), 'c', 'base-cabinet', { x: 0, y: 200 * IN })), ID, true)
    expect(ids(editPlan(withCabinet, 'proposed', (p) => setBoxCode(p, 'c', 'B24')))).toEqual([[], [ID]])
  })

  it('can be done again at the new measurement', () => {
    expect(ids(acceptClearance(slide('s')(1), ID, true))).toEqual([[], [ID]])
  })

  it('leaves every other as it was, even one that names the same item', () => {
    const two = kitchen((p) => placeElement(withSink(p, 's', 40), 'dw2', 'dishwasher', { x: -60 * IN, y: 0 }))
    expect(ids(acceptClearance(two, ID, true))).toEqual([['dishwasher-sink:dw2,s'], [ID]])
  })

  it('is forgotten without an error when an item is deleted, and does nothing to a warning there is not', () => {
    expect(ids(propose((p) => deleteElement(p, 's')))).toEqual([[], []])
    expect(acceptClearance(doc, 'dishwasher-sink:dw,gone', true)).toBe(doc)
  })

  it('is no edit of the Proposed Plan, and makes no Change', () => {
    expect(accepted).not.toHaveProperty('proposedPlan')
    expect(changes(accepted)).toEqual([])
  })
})
