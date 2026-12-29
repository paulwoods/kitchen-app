import { describe, expect, it } from 'vitest'
import { acceptClearance, acceptedClearances, clearanceWarnings } from './clearance.ts'
import { changes, drawnPlan } from './changes.ts'
import { BOXES, createProject, deleteElement, drawCountertop, drawWall, editPlan, moveElement, placeElement, setBoxCode, setBoxFinish, setBoxName, setBoxSize, setOverhang, type BoxKind, type BoxSize, type Plan, type Point } from './project.ts'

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

// An item with its middle at x, y, in inches: turned 0 its front faces down the plan, and turned 180, up it.
const put = (id: string, kind: BoxKind, x: number, y: number, angle = 0, size: BoxSize = {}) => (p: Plan) => setBoxSize(placeElement(p, id, kind, { x: x * IN, y: y * IN }), id, { angle, ...size })
const wall = (id: string, from: Point, to: Point) => (p: Plan) => drawWall(p, id, { x: from.x * IN, y: from.y * IN }, { x: to.x * IN, y: to.y * IN })
const counter = (id: string, x0: number, y0: number, x1: number, y1: number) => (p: Plan) =>
  drawCountertop(p, id, [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => ({ x: x * IN, y: y * IN })))
const project = (...edits: ((p: Plan) => Plan)[]) => editPlan(createProject('p', 'k'), 'existing', (p) => edits.reduce((q, edit) => edit(q), p))
const aisles = (...edits: ((p: Plan) => Plan)[]) => clearanceWarnings(project(...edits)).filter((w) => w.rule === 'work-aisle')
// Two Base Cabinets, 24" by 24", one above the other with this much between their fronts: the upper one's is at 12".
const across = (gap: number) => [put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 0, 24 + gap, 180)]

describe('a work aisle too narrow', () => {
  it('is under 42" between counter edges, with a marker in the middle of it', () => {
    expect(aisles(...across(41))).toEqual([{ id: 'work-aisle:a,b', rule: 'work-aisle', ids: ['a', 'b'], measurement: 38 * IN, at: { x: 0, y: 32.5 * IN }, counters: 2 }])
    expect(aisles(...across(44))[0].measurement).toBe(41 * IN)
    expect(aisles(...across(45))).toEqual([])
    expect(aisles(...across(46))).toEqual([])
    const nudged = (depth: number) => aisles(...across(45), (p) => setBoxSize(p, 'a', { depth: 24 * IN + depth })).map((w) => w.measurement)
    expect(nudged(2)).toEqual([42 * IN - 1])
    expect(nudged(-2)).toEqual([])
  })

  it('goes by the Overhang of the Project where no Countertop is drawn', () => {
    const at = (overhang: number) => clearanceWarnings(setOverhang(project(...across(44)), overhang * IN)).map((w) => w.measurement)
    expect(at(0)).toEqual([])
    expect(at(1)).toEqual([])
    expect(at(3)).toEqual([38 * IN])
  })

  it('goes by the edge of a Countertop where there is one', () => {
    const cover = (over: number) => [counter('t', -14, -12, 14, 12 + over), counter('u', -14, 24 + 44 - 12 - over, 14, 24 + 44 + 12)]
    expect(aisles(...across(44), ...cover(1.5))).toEqual(aisles(...across(44)))
    expect(aisles(...across(44), ...cover(0))).toEqual([])
    expect(aisles(...across(44), ...cover(12))[0].measurement).toBe(20 * IN)
    // One that covers an item beside it, but not this one, changes nothing.
    expect(aisles(...across(44), counter('t', 12, -12, 40, 30))[0].measurement).toBe(41 * IN)
  })

  it('is marked across its narrowest part', () => {
    // The Countertop reaches 6" further over the right half of the Cabinet.
    const stepped = (p: Plan) => drawCountertop(p, 't', [[-12, -12], [12, -12], [12, 18], [0, 18], [0, 12], [-12, 12]].map(([x, y]) => ({ x: x * IN, y: y * IN })))
    expect(aisles(...across(44), stepped)[0]).toMatchObject({ measurement: 36.5 * IN, at: { x: 6 * IN, y: (18 + 36.5 / 2) * IN } })
  })

  it('is measured from the front of an item no Countertop goes on', () => {
    const facing = (kind: BoxKind, gap: number, depth = BOXES[kind].depth) => aisles(put('f', 'fridge', 0, 0), put('g', kind, 0, 15 + gap + depth / IN / 2, 180))
    expect(facing('range', 40)).toMatchObject([{ ids: ['f', 'g'], measurement: 40 * IN, counters: 0 }])
    expect(facing('range', 42)).toEqual([])
    expect(facing('tall-cabinet', 40)[0].measurement).toBe(40 * IN)
    expect(facing('dishwasher', 40)).toMatchObject([{ measurement: 38.5 * IN, counters: 1 }])
  })

  it('is only between items that stand on the floor', () => {
    const facing = (kind: BoxKind, size: BoxSize = {}) => aisles(put('a', 'base-cabinet', 0, 0), put('b', kind, 0, 60, 180, size)).length
    for (const kind of ['base-cabinet', 'tall-cabinet', 'island', 'range', 'fridge', 'dishwasher'] as const) expect(facing(kind), kind).toBe(1)
    for (const kind of ['wall-cabinet', 'base-end-panel', 'tall-end-panel', 'hood', 'microwave', 'sink', 'faucet', 'cooktop'] as const) expect(facing(kind), kind).toBe(0)
    expect(facing('wall-oven', { elevation: 0 })).toBe(1)
    expect(facing('wall-oven')).toBe(0)
  })

  it('is one warning for two runs facing each other, naming the narrowest pair', () => {
    const run = (name: string, y: number, angle: number) => [0, 1, 2, 3].map((i) => put(`${name}${i}`, 'base-cabinet', i * 24, y, angle))
    const [upper, lower] = [run('a', 0, 0), run('b', 24 + 41, 180)]
    const even = aisles(...upper, ...lower)
    expect(even.map((w) => w.ids)).toEqual([['a0', 'b0']])
    expect(aisles(...[...upper, ...lower].reverse())).toEqual(even)
    expect(aisles(...upper, ...lower, (p) => setBoxSize(p, 'b2', { depth: 30 * IN })).map((w) => [w.ids, w.measurement])).toEqual([[['a2', 'b2'], 35 * IN]])
    // A gap in a run, such as for a filler or a bin, does not make two of it.
    expect(aisles(...upper, ...lower, (p) => deleteElement(p, 'b1'))).toHaveLength(1)
  })

  it('is one for each of two aisles, on either side of an Island or of a Wall across them', () => {
    const island = [put('i', 'island', 0, 65), put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 0, 130, 180)]
    expect(aisles(...island).map((w) => [w.ids, w.measurement])).toEqual([[['a', 'i'], 32 * IN], [['b', 'i'], 32 * IN]])
    const rooms = [...across(41), put('c', 'base-cabinet', 60, 0), put('d', 'base-cabinet', 60, 65, 180)]
    expect(aisles(...rooms)).toHaveLength(1)
    expect(aisles(...rooms, wall('w', { x: 30, y: -20 }, { x: 30, y: 90 })).map((w) => w.ids)).toEqual([['a', 'b'], ['c', 'd']])
  })

  it('is a separate one past a wide break in the runs, or a partition drawn as several Walls', () => {
    const pair = (n: number, x: number, gap: number) => [put(`a${n}`, 'base-cabinet', x, 0), put(`b${n}`, 'base-cabinet', x, 24 + gap, 180)]
    const ids = (...edits: ((p: Plan) => Plan)[]) => aisles(...edits).map((w) => w.ids[0])
    expect(ids(...pair(1, 0, 41), ...pair(2, 66, 40))).toEqual(['a2']) // 42" between them
    expect(ids(...pair(1, 0, 41), ...pair(2, 67, 40))).toEqual(['a2', 'a1'])
    const partition = [wall('w1', { x: 30, y: -20 }, { x: 30, y: 32 }), wall('w2', { x: 30, y: 32 }, { x: 30, y: 90 })]
    expect(ids(...pair(1, 0, 41), ...pair(2, 60, 41), ...partition)).toEqual(['a1', 'a2'])
    expect(ids(...pair(1, 0, 41), ...pair(2, 60, 41), partition[0])).toEqual(['a1']) // open at one side
  })

  it('goes by both Countertops where two meet part way along an item', () => {
    const items = [put('a', 'base-cabinet', 0, 0, 0, { width: 36 * IN }), put('c', 'base-cabinet', 30, 0), put('b', 'base-cabinet', 13, 68, 180, { width: 9 * IN })]
    const whole = aisles(...items, counter('t', -18, -12, 42, 13.5))
    expect(whole).toMatchObject([{ measurement: 41 * IN }])
    expect(aisles(...items, counter('t', -18, -12, 8, 13.5), counter('u', 8, -12, 42, 13.5))).toEqual(whole)
  })

  it('is checked at every side of an Island, however it is turned', () => {
    // 48" wide and 36" deep: the Cabinet faces its front, its back, then each end.
    for (const [turn, reach] of [[180, 18], [0, 18], [90, 24], [270, 24]]) {
      const facing = (gap: number) => aisles(put('a', 'base-cabinet', 0, 0), put('i', 'island', 0, 12 + gap + reach, turn)).map((w) => w.measurement)
      expect(facing(41), `turned ${turn}`).toEqual([38 * IN])
      expect(facing(45), `turned ${turn}`).toEqual([])
    }
  })

  it('is none between items that touch, stand back to back, or whose widths do not overlap', () => {
    expect(aisles(put('a', 'base-cabinet', 0, 0), put('i', 'island', 0, 30))).toEqual([])
    expect(aisles(put('a', 'base-cabinet', 0, 0, 180), put('b', 'base-cabinet', 0, 60))).toEqual([])
    expect(aisles(put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 0, 60))).toEqual([])
    expect(aisles(put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 24, 60, 180))).toEqual([])
    expect(aisles(put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 23, 60, 180))).toHaveLength(1)
  })

  it('is none with a Wall or another item between, but is one beside what stands in only part of it', () => {
    expect(aisles(...across(41), wall('w', { x: -40, y: 32 }, { x: 40, y: 32 }))).toEqual([])
    expect(aisles(...across(41), wall('w', { x: -40, y: 32 }, { x: 0, y: 32 }))).toMatchObject([{ at: { x: 6 * IN } }])
    expect(aisles(...across(41), put('f', 'fridge', 0, 32, 90)).map((w) => w.ids)).not.toContainEqual(['a', 'b'])
    expect(aisles(...across(41), put('h', 'wall-cabinet', 0, 32))).toHaveLength(1)
  })

  it('is only between fronts within 1/2° of parallel', () => {
    const turned = (angle: number) => aisles(put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 0, 60, angle)).length
    expect([179.5, 180.5, 179.4, 180.6, 90].map(turned)).toEqual([1, 1, 0, 0, 0])
  })

  it('takes no account of the Countertop that turns a corner with the run beside it', () => {
    // A U: runs up and down the plan from each other, and one between them at the left, all under one Countertop.
    const u = [put('a', 'base-cabinet', 36, 0), put('b', 'base-cabinet', 36, 65, 180), put('l', 'base-cabinet', 12, 32.5, 270, { width: 89 * IN })]
    const top = (p: Plan) => drawCountertop(p, 't', [[0, -12], [48, -12], [48, 13.5], [25.5, 13.5], [25.5, 51.5], [48, 51.5], [48, 77], [0, 77]].map(([x, y]) => ({ x: x * IN, y: y * IN })))
    expect(aisles(...u, top)).toMatchObject([{ ids: ['a', 'b'], measurement: 38 * IN }])
    expect(aisles(...u, top)).toEqual(aisles(...u))
  })

  it('is measured for a dishwasher built into an Island, as for the Island', () => {
    expect(aisles(put('i', 'island', 0, 0), put('dw', 'dishwasher', 0, 6), put('b', 'base-cabinet', 0, 18 + 41 + 12, 180))).toMatchObject([{ measurement: 38 * IN }])
  })

  it('is accepted at its measurement, whichever way round the two were placed', () => {
    const doc = project(...across(41))
    const accepted = acceptClearance(doc, 'work-aisle:a,b', true)
    expect(clearanceWarnings(accepted)).toEqual([])
    expect(acceptedClearances(accepted)).toHaveLength(1)
    const both = (p: Plan) => ['a', 'b'].reduce((q, id) => moveElement(q, id, { x: 0, y: 90 * IN }), p)
    expect(clearanceWarnings(editPlan(accepted, 'proposed', both))).toEqual([])
    expect(clearanceWarnings(editPlan(accepted, 'proposed', (p) => moveElement(p, 'b', { x: 0, y: IN })))).toHaveLength(1)
    expect(clearanceWarnings(acceptClearance(accepted, 'work-aisle:a,b', false))).toHaveLength(1)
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

  it('causes no error once an item is deleted, and does nothing to a warning there is not', () => {
    expect(ids(propose((p) => deleteElement(p, 's')))).toEqual([[], []])
    expect(acceptClearance(doc, 'dishwasher-sink:dw,gone', true)).toBe(doc)
  })

  it('is no edit of the Proposed Plan, and makes no Change', () => {
    expect(accepted).not.toHaveProperty('proposedPlan')
    expect(changes(accepted)).toEqual([])
  })
})
