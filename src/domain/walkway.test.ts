import { describe, expect, it } from 'vitest'
import { acceptClearance, acceptedClearances, clearanceWarnings as allWarnings } from './clearance.ts'
import { createProject, editPlan, moveElement, placeElement, setBoxSize, unframe, type Box, type BoxKind, type Countertop, type Opening, type Plan, type Point, type ProjectDocument } from './project.ts'
import { clearanceNote } from '../wording.ts'

const IN = 16
type Edit = (p: Plan) => Plan
const walkways = (doc: ProjectDocument) => allWarnings(doc).filter((w) => w.rule === 'walkway')
const project = (...edits: Edit[]) => editPlan(createProject('p', 'k'), 'existing', (p) => edits.reduce((q, edit) => edit(q), p))
const found = (...edits: Edit[]) => walkways(project(...edits))
// What each names and measures, in inches.
const said = (...edits: Edit[]) => found(...edits).map((w) => [...w.ids, (w.measurement as number) / IN])

// Everything here is in inches. A Wall 4" thick along the middle of its line.
const wall = (id: string, x0: number, y0: number, x1: number, y1: number): Edit => (p) => ({
  ...p,
  walls: [...p.walls, { id, start: { x: x0 * IN, y: y0 * IN }, length: Math.hypot(x1 - x0, y1 - y0) * IN, angle: (Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI, thickness: 4 * IN, loadBearing: false }],
})
// The floor of a room: its Walls' faces are at these.
const room = (x0: number, y0: number, x1: number, y1: number, id = ''): Edit => (p) =>
  [wall(`${id}top`, x0 - 2, y0 - 2, x1 + 2, y0 - 2), wall(`${id}right`, x1 + 2, y0 - 2, x1 + 2, y1 + 2), wall(`${id}bottom`, x1 + 2, y1 + 2, x0 - 2, y1 + 2), wall(`${id}left`, x0 - 2, y1 + 2, x0 - 2, y0 - 2)].reduce((q, edit) => edit(q), p)
// A doorway centred this far along a Wall.
const door = (id: string, wallId: string, along: number, width = 32, kind: 'door' | 'cased-opening' = 'door'): Edit => (p) => ({
  ...p,
  openings: [...p.openings, { id, kind, wallId, offset: (along - width / 2) * IN, width: width * IN, height: 80 * IN, sillHeight: 0, ...(kind === 'door' && { doorType: 'swing', hinge: 'start', side: 1 }) } as Opening],
})
// An item covering x0 to x1 and y0 to y1, its front the way `angle` turns it: 0 is down.
const box = (id: string, kind: BoxKind, x0: number, y0: number, x1: number, y1: number, angle = 0): Edit => (p) => {
  const [w, d] = angle % 180 ? [y1 - y0, x1 - x0] : [x1 - x0, y1 - y0]
  const placed = setBoxSize(placeElement({ ...p, walls: [] }, id, kind, { x: 0, y: 0 }), id, { width: w * IN, depth: d * IN })
  const put = <B extends Box>(all: B[]) => all.map((b) => (b.id === id ? { ...b, angle, position: { x: ((x0 + x1) / 2) * IN, y: ((y0 + y1) / 2) * IN } } : b))
  return { ...placed, walls: p.walls, cabinets: put(placed.cabinets), appliances: put(placed.appliances), fixtures: put(placed.fixtures) }
}
const top = (id: string, ...pts: [number, number][]): Edit => (p) => ({ ...p, countertops: [...p.countertops, { id, points: pts.map(([x, y]) => ({ x: x * IN, y: y * IN })), height: 36 * IN } as Countertop] })
// An Island whose counter's edges, with the usual Overhang, are at these.
const island = (id: string, x0: number, y0: number, x1: number, y1: number) => box(id, 'island', x0 + 1.5, y0 + 1.5, x1 - 1.5, y1 - 1.5)
const turned = (plan: Plan, by: number): Plan => {
  const at = (q: Point) => { const { x, y } = unframe({ x: 0, y: 0 }, by, q.x, q.y); return { x: Math.round(x), y: Math.round(y) } }
  const turn = <B extends Box>(all: B[]) => all.map((b) => ({ ...b, angle: b.angle + by, position: at(b.position) }))
  return { ...plan, walls: plan.walls.map((w) => ({ ...w, start: at(w.start), angle: (w.angle + by + 360) % 360 })), cabinets: turn(plan.cabinets), appliances: turn(plan.appliances), fixtures: turn(plan.fixtures), countertops: plan.countertops.map((t) => ({ ...t, points: t.points.map(at) })) }
}

// A room 144" by 240", with the door in the Wall at the top and the sink against the one at the bottom, and an Island across the
// middle: `left` from the Wall on its left, and `right` from the other.
const sink: Edit = (p) => box('s', 'sink', 57, 217, 87, 239, 180)(box('sc', 'base-cabinet', 54, 216, 90, 240, 180)(p))
const kitchen = (left: number, right: number): Edit[] => [room(0, 0, 144, 240), door('d', 'top', 74), sink, island('i', left, 100, 144 - right, 140)]

describe('a walkway less than 36" wide', () => {
  it('is between the end of an Island and a Wall, if that is the only way from the door to the sink', () => {
    const [w, ...more] = found(...kitchen(30, 0))
    expect(more).toEqual([])
    expect(w).toEqual({ id: 'walkway:i,left', rule: 'walkway', ids: ['i', 'left'], measurement: 30 * IN, at: { x: 15 * IN, y: 120 * IN } })
    expect(found(...kitchen(36, 0))).toEqual([])
    expect(said(...kitchen(36 - 1 / 16, 0))).toEqual([['i', 'left', 36 - 1 / 16]])
  })

  it('is none if there is a good way around it', () => {
    expect(found(...kitchen(30, 42))).toEqual([])
    expect(found(...kitchen(30, 36))).toEqual([])
  })

  it('is on the widest way, where all are too narrow', () => {
    expect(said(...kitchen(30, 33))).toEqual([['i', 'right', 33]])
  })

  it('is each narrow spot along the way', () => {
    const both = (gap: number) => [room(0, 0, 144, 400), door('d', 'top', 74), box('r', 'range', 60, 374, 90, 400, 180), island('i', 30, 100, 144, 140), island('j', 0, 140 + gap, 114, 180 + gap)]
    expect(said(...both(80))).toEqual([['i', 'left', 30], ['j', 'right', 30]])
    expect(said(...both(80), door('e', 'left', 40))).toEqual([['i', 'left', 30], ['j', 'right', 30]])
  })

  it('is each narrow spot along one Wall, with room between them', () => {
    expect(said(room(0, 0, 144, 400), door('d', 'top', 74), door('e', 'bottom', 74), box('i', 'tall-cabinet', 0, 100, 114, 124), box('j', 'tall-cabinet', 0, 250, 112, 274))).toEqual([['i', 'right', 30], ['j', 'right', 32]])
  })

  it('is one spot however many trips pass it', () => {
    expect(said(...kitchen(30, 0), door('e', 'top', 30), door('f', 'bottom', 122), box('f1', 'fridge', 108, 210, 144, 240, 180))).toEqual([['i', 'left', 30]])
  })

  it('is one along a whole run, at its narrowest', () => {
    const run = (deep: number): Edit[] => [room(0, 0, 54, 240), door('d', 'top', 39, 30), door('e', 'bottom', 19, 30), ...[0, 1, 2, 3].map((i) => box(`c${i}`, 'tall-cabinet', 0, 60 + i * 30, i === 2 ? deep : 24, 90 + i * 30, 270))]
    expect(said(...run(24))).toEqual([['c0', 'right', 30]])
    expect(said(...run(27))).toEqual([['c2', 'right', 27]])
  })

  it('has nothing to do with a small gap, or the width of a door', () => {
    expect(found(...kitchen(60, 0), box('f', 'fridge', 100, 210, 136, 240, 180), box('t', 'tall-cabinet', 139, 216, 144, 240, 180))).toEqual([])
    expect(found(room(0, 0, 144, 240), door('d', 'top', 74, 30), sink)).toEqual([])
    expect(found(room(0, 0, 144, 240), door('d', 'top', 74, 28, 'cased-opening'), sink)).toEqual([])
  })

  it('fits a hall just as wide, right up to a door at its end', () => {
    const hall = (width: number) => [room(0, 0, width, 200), door('d', 'top', width / 2 + 2, 30), door('e', 'bottom', width / 2 + 2, 30)]
    expect(found(...hall(36))).toEqual([])
    expect(said(...hall(34))).toEqual([['left', 'right', 34]])
  })

  it('takes no notice of a Wall Cabinet over it, nor of a wall oven off the floor', () => {
    expect(found(...kitchen(42, 0), box('w', 'wall-cabinet', 0, 100, 12, 140, 270))).toEqual([])
    const oven = (elevation: number): Edit => (p) => { const q = box('o', 'wall-oven', 0, 105, 24, 135, 90)(p); return { ...q, appliances: q.appliances.map((a) => (a.id === 'o' ? { ...a, elevation } : a)) } }
    expect(found(...kitchen(42, 0), oven(30 * IN))).toEqual([])
    expect(said(...kitchen(42, 0), oven(0))).toEqual([['i', 'o', 18]])
  })

  it('is measured from the edge of a Countertop, whose items it names', () => {
    const [a, b, s, i] = kitchen(42, 0)
    expect(said(a, b, s, i, top('t', [32, 98], [144, 98], [144, 142], [32, 142]))).toEqual([['i', 'left', 32]])
    // One around an inside corner.
    expect(said(a, b, box('r', 'range', 0, 214, 30, 240, 180), box('c1', 'base-cabinet', 120, 80, 144, 200, 90), box('c2', 'base-cabinet', 40, 100, 120, 124), top('t', [28, 98], [118, 98], [118, 80], [144, 80], [144, 200], [118, 200], [118, 126], [28, 126]))).toEqual([['c2', 'left', 28]])
  })

  it('is narrowed by an End Panel that stands on the floor', () => {
    expect(said(...kitchen(37, 0), box('e', 'tall-end-panel', 34, 100, 37, 140))).toEqual([['e', 'left', 34]])
  })
})

describe('a doorway', () => {
  it('blocked by a Cabinet gives a warning of 0"', () => {
    const [w, ...more] = found(...kitchen(60, 0), box('t', 'tall-cabinet', 50, 0, 98, 24))
    expect(more).toEqual([])
    expect(w).toMatchObject({ ids: ['t', 'top'], measurement: 0, at: { x: 72 * IN, y: 0 } })
  })
  it('with something close in front of it gives the distance', () => {
    expect(said(...kitchen(60, 0), box('t', 'tall-cabinet', 40, 20, 104, 44))).toEqual([['t', 'top', 20]])
  })
  it('with something close in front of it has only that spot, if there is a good way on from there', () => {
    for (const x of [70, 78, 84, 90]) expect(said(room(0, 0, 144, 240), door('d', 'top', x + 2), sink, island('i', 42, 30, 111, 70)), `${x}`).toEqual([['i', 'top', 30]])
  })
  it('too close to a corner names its two Walls, and the way on still goes round no corner', () => {
    // A door 15" wide right in the corner, where no circle more than 30" wide reaches it, and an Island across the room.
    expect(said(room(0, 0, 144, 240), door('d', 'top', 9.5, 15), sink, island('i', 30, 100, 144, 140))).toEqual([['left', 'top', 30], ['i', 'left', 30]].sort())
  })
  it('is never gone through on the way to another', () => {
    // Two rooms side by side, the doors between them giving a way around an Island that has none in its own room.
    const rooms = [room(0, 0, 144, 240), room(148, 0, 300, 240, 'n'), door('a', 'right', 60), door('b', 'right', 200)]
    expect(found(...rooms, sink)).toEqual([])
    expect(said(...rooms, sink, island('i', 30, 100, 144, 140))).toEqual([['i', 'left', 30]])
  })
  it('has no way to a room it does not open into', () => {
    expect(found(room(0, 0, 144, 100), room(0, 104, 144, 240, 'n'), door('d', 'top', 74), sink)).toEqual([])
  })
  it('on an outside Wall has no way around the outside', () => {
    expect(said(...kitchen(30, 0), door('e', 'right', 200))).toEqual([['i', 'left', 30]])
    // Nor where the room isn't closed yet.
    const open = [wall('top', -2, -2, 146, -2), wall('left', -2, -2, -2, 242), wall('right', 146, -2, 146, 242), door('d', 'top', 74), sink]
    expect(said(...open, island('i', 30, 100, 144, 140))).toEqual([['i', 'left', 30]])
  })
  it('is needed for there to be a walkway', () => {
    const [a, , ...rest] = kitchen(30, 0)
    expect(found(a, ...rest)).toEqual([])
  })
})

it('closed off by what stands on the floor gives one warning of 0", at what blocks it', () => {
  expect(said(...kitchen(0, 0))).toEqual([['i', 'right', 0]])
  expect(said(...kitchen(0, 72), box('t', 'tall-cabinet', 72, 100, 144, 124))).toMatchObject([[expect.any(String), expect.any(String), 0]])
})

describe('beside a work aisle that is too narrow', () => {
  // Two runs that face each other, 34" from counter edge to counter edge, between two doors.
  const runs = (id = 'b') => [0, 1, 2].flatMap((i) => [box(`a${i}`, 'base-cabinet', 0, 60 + i * 30, 24, 90 + i * 30, 270), box(`${id}${i}`, 'base-cabinet', 61, 60 + i * 30, 85, 90 + i * 30, 90)])
  const doc = project(room(0, 0, 85, 240), door('d', 'top', 44), door('e', 'bottom', 44), ...runs())
  it('there is no other warning, also once it is accepted', () => {
    const of = (d: ProjectDocument) => allWarnings(d).map((w) => [w.rule, w.measurement])
    expect(of(doc)).toEqual([['work-aisle', 34 * IN]])
    const accepted = acceptClearance(doc, allWarnings(doc)[0].id, true)
    expect(of(accepted)).toEqual([])
    expect(acceptedClearances(accepted)).toHaveLength(1)
  })
  it('there is none at its end, where the next Cabinet begins, or for an End Panel a little further out', () => {
    const run = [[20, 60], [60, 90], [90, 120], [120, 150], [150, 200]].map(([x0, x1], i) => box(`c${i}`, 'base-cabinet', x0, 0, x1, 24))
    const across = project(room(0, 0, 200, 160), door('d', 'left', 119), door('e', 'right', 45), ...run, box('i', 'island', 60, 61, 148.5, 141))
    expect(allWarnings(across).filter((w) => w.rule === 'work-aisle')).toHaveLength(1)
    expect(walkways(across)).toEqual([])
    expect(walkways(editPlan(doc, 'existing', box('ep', 'base-end-panel', 0, 150, 26, 150.75)))).toEqual([])
  })
  it('one much narrower inside it still has its own', () => {
    const stub = editPlan(doc, 'existing', wall('stub', 26, 105, 40, 105))
    expect(walkways(stub).map((w) => [...w.ids, w.measurement])).toEqual([['b1', 'stub', 19.5 * IN]])
  })
})

it('is the same with the whole kitchen turned', () => {
  for (const by of [90, 180, 270, 17, 45, 200.5]) {
    const turn = (...edits: Edit[]) => walkways(editPlan(project(...edits), 'existing', (p) => turned(p, by)))
    expect(turn(...kitchen(36, 0)), `${by}`).toEqual([])
    expect(turn(...kitchen(30, 42)), `${by}`).toEqual([])
    const [w, ...more] = turn(...kitchen(30, 0))
    expect(more).toEqual([])
    expect(w.id).toBe('walkway:i,left')
    expect(Math.abs((w.measurement as number) - 30 * IN), `${by}`).toBeLessThanOrEqual(1)
    const at = unframe({ x: 0, y: 0 }, by, 15 * IN, 120 * IN)
    expect(Math.hypot(w.at.x - at.x, w.at.y - at.y)).toBeLessThan(IN)
  }
})

it('is as many warnings when turned, where a doorway is itself a narrow spot', () => {
  const plan = project(room(0, 0, 96, 177), door('d', 'top', 61), box('f', 'fridge', 21, 147, 57, 177, 180), box('t', 'tall-cabinet', 38, 19, 75, 44), box('u', 'tall-cabinet', 41, 63, 80, 84))
  const ids = (doc: ProjectDocument) => walkways(doc).map((w) => w.id)
  expect(ids(plan)).toHaveLength(1)
  for (const by of [17, 45, 90, 200.5]) expect(ids(editPlan(plan, 'existing', (p) => turned(p, by))), `${by}`).toEqual(ids(plan))
})

it('once accepted, stays hidden until its width changes', () => {
  const doc = acceptClearance(project(...kitchen(30, 0)), 'walkway:i,left', true)
  const after = (edit: Edit) => walkways(editPlan(doc, 'existing', edit)).map((w) => w.measurement)
  expect(walkways(doc)).toEqual([])
  expect(after(box('t', 'tall-cabinet', 0, 0, 24, 24))).toEqual([])
  expect(after(box('i2', 'island', 60, 40, 90, 60))).toEqual([])
  expect(after((p) => moveElement(p, 'i', { x: -IN, y: 0 }))).toEqual([29 * IN])
  expect(walkways(acceptClearance(doc, 'walkway:i,left', false))).toHaveLength(1)
})

it('names both things and the width, a Wall last', () => {
  const other = project(room(0, 0, 144, 240, 'a-'), door('d', 'a-top', 74), sink, island('i', 30, 100, 144, 140))
  expect(walkways(other)).toMatchObject([{ id: 'walkway:a-left,i', ids: ['i', 'a-left'] }])
  const doc = project(...kitchen(30, 0))
  expect(clearanceNote(doc.existingPlan, walkways(doc)[0])).toEqual({ name: 'Walkway too narrow', text: 'There is 30" to walk through between Island and Wall. The guideline is 36" at least.' })
})
