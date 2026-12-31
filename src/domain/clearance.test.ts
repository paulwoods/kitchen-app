import { describe, expect, it } from 'vitest'
import { acceptClearance, acceptedClearances, clearanceWarnings as allWarnings } from './clearance.ts'
import { changes, drawnPlan } from './changes.ts'
import { BOXES, createProject, deleteElement, drawCountertop, drawWall, editPlan, flipDoor, moveElement, placeElement, setApplianceDoors, setBoxCode, setBoxFinish, setBoxName, setBoxSize, setDoorType, setOverhang, type ApplianceDoors, type Box, type BoxKind, type BoxSize, type DoorType, type Plan, type Point, type ProjectDocument } from './project.ts'

const IN = 16
// Landing areas are left out, as few of these items have any counter beside them: see landing.test.ts.
const clearanceWarnings = (doc: ProjectDocument) => allWarnings(doc).flatMap((w) => (w.rule === 'landing-area' ? [] : [w]))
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

  it('is none through the Corner between two Walls, solid as they are', () => {
    const wall = (id: string, x: number, y: number, angle: number) => ({ id, start: { x: x * IN, y: y * IN }, length: 60 * IN, angle, thickness: 4.5 * IN, loadBearing: false })
    // Two narrow Cabinets 30" or so apart, facing each other on a slant through the middle of the Corner at 0, 0.
    const across = (walls: Plan['walls']) => clearanceWarnings(editPlan(createProject('p', 'k'), 'existing', (p) => {
      const put = (q: Plan, id: string, at: number, angle: number) => {
        const placed = setBoxSize(placeElement(q, id, 'base-cabinet', { x: 0, y: 0 }), id, { width: 2 * IN })
        return { ...placed, cabinets: placed.cabinets.map((c) => (c.id === id ? { ...c, angle, position: { x: at * IN, y: -at * IN } } : c)) }
      }
      return { ...put(put(p, 'out', 20, 45), 'in', -20, 225), walls }
    }))
    expect(across([wall('left', -2.25, 0, 180), wall('down', 0, 2.25, 90)])).toEqual([])
    expect(across([wall('left', -9, 0, 180), wall('down', 0, 9, 90)])).toMatchObject([{ rule: 'work-aisle' }]) // too far apart to have a Corner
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
    const turned = (angle: number) => aisles(put('a', 'base-cabinet', 0, 0), put('b', 'base-cabinet', 0, 60), (p) => ({ ...p, cabinets: p.cabinets.map((c) => (c.id === 'b' ? { ...c, angle } : c)) })).length // odd angles come only from older Project files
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

const beside = (...edits: ((p: Plan) => Plan)[]) => clearanceWarnings(project(...edits)).filter((w) => w.rule === 'dishwasher-side')

describe('too little room to stand beside an open dishwasher', () => {
  // The dishwasher's sides are at -12" and 12", its front at 12", and its open door reaches to 39". The run beside it is round an inside
  // corner: a Cabinet 24" deep and 27" wide, its counter edge `gap` from the dishwasher's right side, or its left.
  const dw = put('dw', 'dishwasher', 0, 0)
  // Exactly there, as placing one snaps to the inch, and to a Wall.
  const exactly = (id: string, position: Point, angle?: number) => (p: Plan): Plan => {
    const there = <T extends Box>(boxes: T[]) => boxes.map((b) => (b.id === id ? { ...b, position, ...(angle !== undefined && { angle }) } : b))
    return { ...p, cabinets: there(p.cabinets), appliances: there(p.appliances) }
  }
  const set = (id: string, kind: BoxKind, x: number, y: number, angle: number, size: BoxSize = {}) => (p: Plan) => exactly(id, { x: x * IN, y: y * IN })(put(id, kind, x, y, angle, size)(p))
  const right = (gap: number, id = 'r', kind: BoxKind = 'base-cabinet', overhang = 1.5) => set(id, kind, 12 + gap + overhang + 12, 25.5, 90, { width: 27 * IN, depth: 24 * IN, elevation: 0 })
  const left = (gap: number, id = 'l') => set(id, 'base-cabinet', -(12 + gap + 1.5 + 12), 25.5, 270, { width: 27 * IN, depth: 24 * IN })
  const said = (...edits: ((p: Plan) => Plan)[]) => beside(dw, ...edits).map((w) => [w.ids[1], w.measurement / IN])

  it('is under 21" to a counter edge around an inside corner, with a marker between the two', () => {
    expect(beside(dw, right(6))).toEqual([{ id: 'dishwasher-side:dw,r', rule: 'dishwasher-side', ids: ['dw', 'r'], measurement: 6 * IN, at: { x: 15 * IN, y: 26.25 * IN } }])
    expect(said(right(21))).toEqual([])
    expect(said(right(21 - 1 / 16))).toEqual([['r', 21 - 1 / 16]])
  })

  it('is looked for on each side by itself', () => {
    expect(said(left(6))).toEqual([['l', 6]])
    expect(said(left(6), right(30))).toEqual([['l', 6]])
    expect(said(left(6), right(10)).sort()).toEqual([['l', 6], ['r', 10]])
  })

  it('names the nearest item on a side, and of those equally near, always the same one', () => {
    const run = [put('r1', 'base-cabinet', 32, 20, 90), put('r2', 'base-cabinet', 32, 44, 90)]
    expect(said(...run)).toEqual([['r1', 6.5]])
    expect(said(...run.reverse())).toEqual([['r1', 6.5]])
    expect(said(...run, exactly('r2', { x: 31 * IN, y: 44 * IN }))).toEqual([['r2', 5.5]])
  })

  it('is measured to the counter edge of what goes under one, and the front of anything else that stands on the floor', () => {
    for (const kind of ['base-cabinet', 'dishwasher', 'island'] as const) expect(said(right(6, 'r', kind))[0], kind).toEqual(['r', 6])
    for (const kind of ['tall-cabinet', 'range', 'fridge', 'wall-oven'] as const) expect(said(right(6, 'r', kind, 0)), kind).toEqual([['r', 6]])
    for (const kind of ['wall-cabinet', 'hood', 'microwave', 'base-end-panel', 'cooktop', 'sink'] as const) expect(said(right(6, 'r', kind, 0)), kind).toEqual([])
    expect(said(right(6, 'r', 'wall-oven', 0), (p) => setBoxSize(p, 'r', { elevation: 30 * IN }))).toEqual([])
    expect(clearanceWarnings(setOverhang(project(dw, right(6)), 0)).map((w) => w.measurement)).toEqual([7.5 * IN])
  })

  it('goes by the edge of a Countertop where there is one, though it turns the corner over the dishwasher', () => {
    // An L over both: along the dishwasher's run to 13 1/2", then down the run beside it, whose Cabinet starts at 19 1/2".
    const top = (edge: number) => (p: Plan) => drawCountertop(p, 't', [[-12, -12], [44, -12], [44, 39], [edge, 39], [edge, 13.5], [-12, 13.5]].map(([x, y]) => ({ x: x * IN, y: y * IN })))
    expect(said(right(6), top(18))).toEqual([['r', 6]])
    expect(said(right(6), top(16))).toEqual([['r', 4]])
    expect(said(right(21), top(34.5))).toEqual([]) // no Overhang there: 22 1/2" away
    for (const gap of [-1, 6]) expect(said(right(gap), top(12))).toEqual([['r', 0]]) // right up to the dishwasher
    expect(said(right(6), top(11))).toEqual([['r', 0]])
  })

  it('takes no account of where two Countertops meet along the run the dishwasher is in', () => {
    const tops = (seam: number, edge: number) => [counter('t', -48, -12, seam, 13.5), (p: Plan) => drawCountertop(p, 'u', [[seam, -12], [70, -12], [70, 39], [edge, 39], [edge, 13.5], [seam, 13.5]].map(([x, y]) => ({ x: x * IN, y: y * IN })))]
    expect(said(right(30), ...tops(22, 42))).toEqual([])
    expect(said(right(6), ...tops(13, 18))).toEqual([['r', 6]])
    expect(said(right(6), tops(12, 18)[1])).toEqual([['r', 6]]) // none drawn over the dishwasher yet
  })

  it('counts what stands out no further than the counter over the dishwasher', () => {
    const top = counter('t', -48, -12, 60, 13.5)
    expect(said(set('r', 'base-cabinet', 32, 1, 90), top)).toEqual([['r', 6.5]])
  })

  it('is measured to the back of an item turned away, which has no Overhang', () => {
    expect(said(set('r', 'base-cabinet', 12 + 6 + 12, 25.5, 270))).toEqual([['r', 6]])
  })

  it('is none for what is in line with the dishwasher, opposite it, or past where its door reaches', () => {
    expect(said(put('a', 'base-cabinet', 24, 0), put('b', 'base-cabinet', -24, 0), put('i', 'island', 0, 80))).toEqual([])
    expect(said(put('a', 'base-cabinet', 26, 20))).toEqual([]) // set forward, but facing the same way
    expect(said(put('i', 'island', 20, 60, 90))).toEqual([]) // not wholly to one side
    const from = (y: number) => said(put('r', 'base-cabinet', 32, y + 12, 90))
    expect(from(38)).toHaveLength(1)
    expect(from(39)).toEqual([])
    expect(said(put('r', 'base-cabinet', 32, 25, 45))).toEqual([])
  })

  it('is one for an Island by whichever of its sides faces the space, however it is turned', () => {
    // 48" wide and 36" deep.
    for (const [turn, reach] of [[0, 24], [90, 18], [180, 24], [270, 18]]) expect(said(set('i', 'island', 12 + 6 + 1.5 + reach, 40, turn)), `turned ${turn}`).toEqual([['i', 6]])
    expect(said(put('i', 'island', 0, 0), put('r', 'base-cabinet', 60, 25, 90))).toEqual([]) // built into it
  })

  it('is none for a Wall, nor for what is behind one', () => {
    const partition = wall('w', { x: 15, y: -20 }, { x: 15, y: 60 })
    expect(said(partition)).toEqual([])
    expect(said(right(6), partition)).toEqual([])
    expect(said(right(6), wall('w', { x: 15, y: -20 }, { x: 15, y: 20 }))).toEqual([['r', 6]]) // it ends part way
  })

  it('is the same with the whole kitchen turned', () => {
    const doc = (angle: number, gap: number) => {
      const turned = (id: string) => (p: Plan) => {
        const b = [...p.cabinets, ...p.appliances].find((o) => o.id === id)!
        const [c, s] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
        return exactly(id, { x: Math.round(b.position.x * c - b.position.y * s), y: Math.round(b.position.x * s + b.position.y * c) }, b.angle + angle)(p)
      }
      return beside(dw, right(gap), left(30), turned('r'), turned('l'), turned('dw'))
    }
    for (const angle of [30, 90, 137, 180, 270]) {
      const [warning, ...more] = doc(angle, 6)
      expect(warning.ids, `turned ${angle}`).toEqual(['dw', 'r'])
      expect(Math.abs(warning.measurement - 6 * IN), `turned ${angle}`).toBeLessThanOrEqual(1) // positions are whole sixteenths
      expect(more).toEqual([])
      expect(doc(angle, 21.25), `turned ${angle}`).toEqual([])
    }
  })

  it('is accepted at its measurement', () => {
    const accepted = acceptClearance(project(dw, right(6)), 'dishwasher-side:dw,r', true)
    expect(clearanceWarnings(accepted)).toEqual([])
    expect(clearanceWarnings(editPlan(accepted, 'proposed', exactly('r', { x: 32.5 * IN, y: 25.5 * IN }))).map((w) => w.measurement)).toEqual([7 * IN])
  })
})

const conflicts = (...edits: ((p: Plan) => Plan)[]) => clearanceWarnings(project(...edits)).filter((w) => w.rule === 'door-conflict')

describe('an open Appliance door that hits something', () => {
  // The dishwasher's front is at 12" and its door reaches to 39". The range beside it faces left, its front at x = `front` and its side at 15".
  const corner = (front: number) => [put('dw', 'dishwasher', 0, 0), put('r', 'range', front + 13, 30, 90)]

  it('is a dishwasher that opens into a range at a right angle, measured by how far in, with a marker on it', () => {
    expect(conflicts(...corner(10))).toEqual([{ id: 'door-conflict:dw,r', rule: 'door-conflict', ids: ['dw', 'r'], measurement: 2 * IN, at: { x: 11 * IN, y: 27 * IN } }])
  })

  it('reaches 27" for a dishwasher and 20" for a range or wall oven, whatever its height', () => {
    for (const [kind, reach] of [['dishwasher', 27], ['range', 20], ['wall-oven', 20]] as const) {
      const at = (gap: number, size: BoxSize = {}) => conflicts(put('a', kind, 0, 0, 0, { elevation: 0, ...size }), put('f', 'fridge', 0, BOXES[kind].depth / IN / 2 + gap + 15)).map((w) => w.measurement)
      expect(at(reach), kind).toEqual([])
      expect(at(reach + 1), kind).toEqual([])
      expect(at(reach - 1), kind).toEqual([IN])
      expect(at(reach - 1, { height: 60 * IN }), kind).toEqual([IN])
      // To the nearest a rounded place can tell: 1/8" is still touching.
      const deeper = (by: number) => at(reach, { depth: BOXES[kind].depth + by * 2 })
      expect([deeper(-3), deeper(2), deeper(3)], kind).toEqual([[], [], [3]])
    }
  })

  it('is none for one that only touches a Cabinet, at its side or a corner, and none for a door that is not checked', () => {
    expect(conflicts(put('dw', 'dishwasher', 0, 0), put('c', 'base-cabinet', 24, 24, 90))).toEqual([])
    expect(conflicts(put('dw', 'dishwasher', 0, 0), put('c', 'base-cabinet', 24, 51))).toEqual([])
    expect(conflicts(put('dw', 'dishwasher', 0, 0), put('c', 'base-cabinet', 23, 24, 90))).toHaveLength(1)
    for (const kind of ['cooktop', 'hood', 'base-cabinet'] as const) expect(conflicts(put('a', kind, 0, 0, 0, { elevation: 0 }), put('b', 'base-cabinet', 0, 30)), kind).toEqual([])
  })

  // A fridge 30" deep, and an Island this far in front of it.
  const facingIsland = (width: number, gap: number, ...edits: ((p: Plan) => Plan)[]) =>
    conflicts(put('f', 'fridge', 0, 0, 0, { width: width * IN }), put('i', 'island', 0, 15 + gap + BOXES.island.depth / IN / 2), ...edits).map((w) => w.measurement / IN)
  const hinged = (doors: ApplianceDoors) => (p: Plan) => setApplianceDoors(p, 'f', doors)

  it("reaches a fridge's full width for a single door, and half of it for each of a pair", () => {
    expect([20, 27, 28].map((gap) => facingIsland(28, gap))).toEqual([[8], [1], []])
    expect([17, 18].map((gap) => facingIsland(36, gap))).toEqual([[1], []])
    expect(facingIsland(36, 20, hinged('left'))).toEqual([16])
    expect(facingIsland(28, 14, hinged('pair'))).toEqual([])
  })

  it('goes by the quarter circle a fridge door passes over, from the side it is hinged on', () => {
    // A Cabinet whose corner is 24" to one side of the hinge on the left, and 24" out: further off than the door is long.
    const corner = (...edits: ((p: Plan) => Plan)[]) => conflicts(put('f', 'fridge', 0, 0, 0, { width: 30 * IN }), put('c', 'base-cabinet', 9 + 12, 15 + 24 + 12), ...edits)
    expect(corner(hinged('left'))).toEqual([])
    expect(corner(hinged('right'))).toMatchObject([{ ids: ['f', 'c'], measurement: 6 * IN }])
    expect(corner()).toEqual([]) // a pair
  })

  it("is with a microwave's door only at its own height, and not with a Cabinet it is built into", () => {
    const microwave = (elevation: number) => conflicts(put('m', 'microwave', 0, 0, 0, { elevation }), put('b', 'base-cabinet', 0, 30)).map((w) => w.ids)
    expect(microwave(66 * IN)).toEqual([])
    expect(microwave(10 * IN)).toEqual([['m', 'b']])
    const into = (p: Plan) => ({ ...p, appliances: p.appliances.map((a) => ({ ...a, position: { x: 0, y: 0 } })) })
    expect(conflicts(put('t', 'tall-cabinet', 0, 0, 0, { width: 33 * IN }), put('m', 'microwave', 0, 0, 0, { elevation: 40 * IN }), into)).toEqual([])
  })

  it('is one for two doors that meet, measured by how far into each other', () => {
    // Fronts 44" apart, for doors of 27" each.
    const facing = (gap: number) => conflicts(put('b', 'dishwasher', 0, 0), put('a', 'dishwasher', 0, 24 + gap, 180))
    expect(facing(44)).toEqual([{ id: 'door-conflict:a,b', rule: 'door-conflict', ids: ['a', 'b'], measurement: 10 * IN, at: { x: 0, y: 34 * IN }, doors: true }])
    expect(facing(54)).toEqual([])
    expect(facing(53)).toHaveLength(1)
    // Closer than one door, it is how far that reaches into the other Appliance.
    expect(facing(20)).toMatchObject([{ measurement: 7 * IN }])
    expect(facing(20)[0]).not.toHaveProperty('doors')
  })

  it('names the one whose door reaches further into the other first', () => {
    const facing = (gap: number) => conflicts(put('a', 'range', 0, 0), put('b', 'dishwasher', 0, 13 + gap + 12, 180))
    expect(facing(18)).toMatchObject([{ id: 'door-conflict:a,b', ids: ['b', 'a'], measurement: 9 * IN }])
  })

  it('is only with what is at its own height off the floor', () => {
    const under = (elevation: number) => conflicts(put('dw', 'dishwasher', 0, 0), put('w', 'wall-cabinet', 0, 24, 0, { elevation })).length
    expect(under(54 * IN)).toBe(0)
    expect(under(34 * IN)).toBe(0)
    expect(under(34 * IN - 1)).toBe(1)
  })

  it('is none with what the Appliance is built into, but is one with what stands in front of that', () => {
    // Dropped on a Cabinet that faces the same way, an Appliance would land beside it.
    const into = (id: string) => (p: Plan) => ({ ...p, appliances: p.appliances.map((a) => (a.id === id ? { ...a, position: { x: 0, y: 0 } } : a)) })
    const built = [put('i', 'island', 0, 0), put('dw', 'dishwasher', 0, 0), into('dw')]
    expect(conflicts(...built)).toEqual([])
    expect(conflicts(...built, put('c', 'base-cabinet', 0, 45, 180)).map((w) => w.ids)).toEqual([['dw', 'c']])
    expect(conflicts(put('t', 'tall-cabinet', 0, 0, 0, { width: 33 * IN, depth: 30 * IN }), put('o', 'wall-oven', 0, 0), into('o'))).toEqual([])
  })

  it('is measured for one turned askew', () => {
    // The corner of a Cabinet turned 45° is 12√2" from its middle.
    expect(conflicts(put('dw', 'dishwasher', 0, 0), put('c', 'base-cabinet', 0, 50, 45))).toMatchObject([{ measurement: Math.round((39 - 50 + 12 * Math.SQRT2) * IN) }])
  })

  it('is accepted until it measures otherwise', () => {
    const doc = project(...corner(10))
    const accepted = acceptClearance(doc, 'door-conflict:dw,r', true)
    expect(clearanceWarnings(accepted)).toEqual([])
    expect(acceptedClearances(accepted)).toHaveLength(1)
    expect(clearanceWarnings(acceptClearance(accepted, 'door-conflict:dw,r', false))).toHaveLength(1)
    expect(clearanceWarnings(editPlan(accepted, 'proposed', (p) => moveElement(p, 'r', { x: -IN, y: 0 })))).toMatchObject([{ measurement: 3 * IN }])
  })
})

describe('a door in a Wall that hits something', () => {
  // A 32" door 44" to 76" along the centreline of a Wall 4 1/2" thick, hinged at 44" and opening down the plan.
  const room = (...edits: ((p: Plan) => Plan)[]) => [wall('w', { x: 0, y: 0 }, { x: 200, y: 0 }), (p: Plan) => placeElement(p, 'd', 'door', { x: 60 * IN, y: 0 }), ...edits]
  const type = (doorType: DoorType) => (p: Plan) => setDoorType(p, 'd', doorType)
  const flip = (which: 'hinge' | 'side') => (p: Plan) => flipDoor(p, 'd', which)
  // A fridge across the Opening, 36" by 30", with its back this far from the Wall's centreline.
  const fridge = (y: number, x = 60) => put('f', 'fridge', x, y + 15)

  it('is a Swing door that opens into a fridge, until it is flipped to the other side of its Wall', () => {
    const hit = room(fridge(30))
    const [warning, ...rest] = conflicts(...hit)
    expect(rest).toEqual([])
    expect(warning).toMatchObject({ id: 'door-conflict:d,f', ids: ['d', 'f'], measurement: 2 * IN })
    // In the fridge, by its back, near the open end of the leaf.
    expect(warning.at.y).toBeGreaterThan(30 * IN)
    expect(warning.at.y).toBeLessThan(32 * IN)
    expect(conflicts(...hit, flip('side'))).toEqual([])
  })

  it('goes by the floor its leaf passes over, not by the square round that', () => {
    // At 32" by 32" from its hinge there is no door: a corner there is √2 times as far off as the leaf is long.
    const at = (x: number, y: number) => conflicts(...room(put('c', 'base-cabinet', 44 + x + 12, y + 12)))
    expect(at(23, 23)).toEqual([])
    expect(at(22, 22)).toMatchObject([{ measurement: Math.round((32 - 22 * Math.SQRT2) * IN) }])
    expect(conflicts(...room(put('c', 'base-cabinet', 44 + 22 + 12, 22 + 12), flip('hinge')))[0].measurement).toBeGreaterThan(9 * IN)
  })

  it('covers what each Door Type does', () => {
    // Items 14" and 30" out on the side it opens to, and 14" out on the other.
    const hits = (doorType: DoorType) => [fridge(14), fridge(30), put('f', 'fridge', 60, -14 - 15, 180)].map((f) => conflicts(...room(f, type(doorType))).map((w) => w.measurement / IN)[0] ?? 0)
    expect(hits('swing')).toEqual([18, 2, 0])
    expect(hits('double-swing')).toEqual([2, 0, 0])
    expect(hits('saloon')).toEqual([2, 0, 2])
    expect(hits('pocket')).toEqual([0, 0, 0])
    expect(hits('barn')).toEqual([0, 0, 0])
  })

  it('is measured at, just under and just over an overlap', () => {
    const deeper = (by: number) => conflicts(...room(put('f', 'fridge', 60, 32 + 15, 0, { depth: 30 * IN + 2 * by }))).map((w) => w.measurement)
    expect([deeper(-3), deeper(0), deeper(3)]).toEqual([[], [], [3]])
  })

  it('is with a door of an Appliance, or another door in a Wall, too, but not with what is over it', () => {
    expect(conflicts(...room(put('dw', 'dishwasher', 60, 32 + 20 + 12, 180)))).toMatchObject([{ ids: ['d', 'dw'], doors: true }])
    const second = (p: Plan) => placeElement(p, 'e', 'door', { x: 100 * IN, y: 0 })
    expect(conflicts(...room(second))).toEqual([]) // 44" to 76", and 84" to 116"
    const across = [wall('v', { x: 0, y: 50 }, { x: 200, y: 50 }), (p: Plan) => flipDoor(placeElement(p, 'e', 'door', { x: 60 * IN, y: 50 * IN }), 'e', 'side')]
    expect(conflicts(...room(...across))).toMatchObject([{ id: 'door-conflict:d,e', doors: true }])
    const over = (elevation: number) => conflicts(...room(put('w1', 'wall-cabinet', 60, 20, 0, { elevation }))).length
    expect([over(80 * IN), over(79 * IN)]).toEqual([0, 1])
  })

  it('is none with what stands against the Wall beside it, or on its other side', () => {
    const beside = (x: number) => conflicts(...room(put('c', 'base-cabinet', x, 14))).length
    expect([beside(32), beside(88)]).toEqual([0, 0])
    expect(conflicts(...room(put('c', 'base-cabinet', 60, -14)))).toEqual([])
  })
})

describe('a range or cooktop under a window', () => {
  // A 36" window, 42" to 78" along its Wall.
  const lit = (...edits: ((p: Plan) => Plan)[]) => clearanceWarnings(project(wall('w', { x: 0, y: 0 }, { x: 200, y: 0 }), (p) => placeElement(p, 'win', 'window', { x: 60 * IN, y: 0 }), ...edits)).filter((w) => w.rule === 'range-window')

  it('is a range with part of its width under one, with a marker there, and none for one beside it', () => {
    // 30" wide, so 78" is its middle; it stands 2 1/4" to 28 1/4" from the centreline of the Wall.
    expect(lit(put('r', 'range', 78, 14))).toEqual([{ id: 'range-window:r,win', rule: 'range-window', ids: ['r', 'win'], measurement: 15 * IN, at: { x: 70.5 * IN, y: 15.25 * IN } }])
    expect(lit(put('r', 'range', 60, 14))[0].measurement).toBe(30 * IN)
    expect(lit(put('r', 'range', 93, 14))).toEqual([])
    expect(lit(put('r', 'range', 94, 14))).toEqual([])
    const wider = (by: number) => lit(put('r', 'range', 93, 14, 0, { width: 30 * IN + 2 * by })).map((w) => w.measurement)
    expect([wider(-3), wider(3)]).toEqual([[], [3]])
  })

  it('is the same on either side of the Wall, but not for what backs onto another, or stands free', () => {
    expect(lit(put('r', 'range', 78, -14))).toMatchObject([{ measurement: 15 * IN, at: { x: 70.5 * IN, y: -15.25 * IN } }])
    expect(lit(wall('v', { x: 0, y: 100 }, { x: 200, y: 100 }), put('r', 'range', 60, 90))).toEqual([])
    expect(lit(put('r', 'range', 60, 60))).toEqual([])
  })

  it('goes by the Wall of the Cabinet a cooktop is in', () => {
    const cooktop = put('t', 'cooktop', 78, 14)
    expect(lit(put('c', 'base-cabinet', 78, 14, 0, { width: 36 * IN }), cooktop)).toMatchObject([{ id: 'range-window:t,win', measurement: 15 * IN }])
    expect(lit(cooktop)).toEqual([]) // in nothing
    expect(lit(put('c', 'wall-cabinet', 78, 8), cooktop)).toEqual([]) // only under one
    expect(lit(put('i', 'island', 78, 22), cooktop)).toEqual([])
    expect(lit(put('i', 'island', 78, 60), put('t', 'cooktop', 78, 60))).toEqual([])
  })

  it('is one for each window, and none for a door, or for another Appliance', () => {
    const two = (p: Plan) => placeElement(p, 'win2', 'window', { x: 100 * IN, y: 0 })
    expect(lit(two, put('r', 'range', 80, 14)).map((w) => [w.ids[1], w.measurement / IN])).toEqual([['win', 13], ['win2', 13]])
    expect(lit(put('d', 'dishwasher', 60, 14))).toEqual([])
    expect(lit((p) => placeElement(p, 'door', 'door', { x: 120 * IN, y: 0 }), put('r', 'range', 120, 14))).toEqual([])
  })

  it('is accepted until it measures otherwise', () => {
    const doc = project(wall('w', { x: 0, y: 0 }, { x: 200, y: 0 }), (p) => placeElement(p, 'win', 'window', { x: 60 * IN, y: 0 }), put('r', 'range', 78, 14))
    const accepted = acceptClearance(doc, 'range-window:r,win', true)
    expect(clearanceWarnings(accepted)).toEqual([])
    expect(clearanceWarnings(acceptClearance(accepted, 'range-window:r,win', false))).toHaveLength(1)
    expect(clearanceWarnings(editPlan(accepted, 'proposed', (p) => moveElement(p, 'r', { x: IN, y: 0 })))).toHaveLength(1)
  })
})

it('checks the Proposed Plan, which is the Existing Plan until it is edited, and shows on that plan alone', () => {
  const doc = kitchen((p) => withSink(p, 's', 40))
  expect((['existing', 'proposed', 'change-plan'] as const).map((s) => drawnPlan(doc, s).warnings.filter((w) => w.rule !== 'landing-area').length)).toEqual([0, 1, 0])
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
    expect(drawnPlan(accepted, 'proposed').warnings.filter((w) => w.rule !== 'landing-area')).toEqual([])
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
