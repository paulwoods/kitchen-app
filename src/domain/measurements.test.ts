import { describe, expect, it } from 'vitest'
import { INCH as IN } from './length.ts'
import { changes, drawnPlan, type PlanScreen } from './changes.ts'
import { addMeasurement, dragTape, drawnMeasurements, endPoint, measurable, measurementsShown, removeMeasurement, showMeasurements, snapEnd, tapeReach, withShownAs } from './measurements.ts'
import { createProject, deleteElement, drawCountertop, drawFlooring, duplicateElement, duplicateProject, editPlan, moveElement, placeElement, replaceElement, restoreElement, setBoxSize, setWallLength, setWallThickness, type Plan, type Point, type ProjectDocument } from './project.ts'
import { centeredWall } from './testWalls.ts'

const at = (x: number, y: number): Point => ({ x: x * IN, y: y * IN })
const plan = (...cmds: ((p: Plan) => Plan)[]): ProjectDocument => cmds.reduce((doc, cmd) => editPlan(doc, 'existing', cmd), createProject('p', 'Kitchen'))
// Walls 4" thick round a room, their center lines 120" by 100".
const wall = (id: string, from: Point, to: Point) => (p: Plan) => centeredWall(p, id, from, to, 4 * IN)
const room = [wall('n', at(0, 0), at(120, 0)), wall('e', at(120, 0), at(120, 100)), wall('s', at(120, 100), at(0, 100)), wall('w', at(0, 100), at(0, 0))]
// An Island 40" by 20", which stands free, its corners at (40, 40) and (80, 60).
const island = (p: Plan) => setBoxSize(placeElement(p, 'i', 'island', at(60, 50)), 'i', { width: 40 * IN, depth: 20 * IN })

const items = (doc: ProjectDocument, screen: PlanScreen = 'existing') => measurable(drawnPlan(doc, screen))
const inches = ({ x, y }: Point) => [x / IN, y / IN].map((v) => Math.round(v * 100) / 100)
// Where an end clicked at `p` lands, within 3" of it, in inches.
const lands = (doc: ProjectDocument, p: Point, first?: Point) => inches(snapEnd(items(doc), p, 3 * IN, first).at)

describe('where an end lands', () => {
  it('is an item\'s own corner, before the middle or the rest of an edge', () => {
    expect(lands(plan(island), at(41, 42))).toEqual([40, 40])
    expect(lands(plan((p) => setBoxSize(island(p), 'i', { width: 4 * IN })), at(60, 41))).toEqual([58, 40]) // 2" from a corner, 1" from the middle
  })

  it('is where the edges of two items cross', () => {
    const top = (p: Plan) => drawCountertop(p, 't', [at(50, 30), at(100, 30), at(100, 55), at(50, 55)])
    expect(lands(plan(island, top), at(51, 41))).toEqual([50, 40])
  })

  it('is a corner of the faces of two Walls that meet, inside or outside', () => {
    expect(lands(plan(...room), at(3, 3.5))).toEqual([2, 2])
    expect(lands(plan(...room), at(-3, -1))).toEqual([-2, -2])
    // where one ends partway along another
    const stub = wall('stub', at(60, 0), at(60, 50))
    expect(lands(plan(...room, stub), at(63, 3))).toEqual([62, 2])
  })

  it('is the middle of an edge, a Wall\'s being of the face you see', () => {
    expect(lands(plan(island), at(61, 39))).toEqual([60, 40])
    const deep = plan(...room, (p) => setWallThickness(p, 'w', 24 * IN)) // however thick that is, the north one's face runs from 2" to 118"
    expect(lands(deep, at(61, 3))).toEqual([60, 2])
  })

  it('is straight across from the first end, before anywhere else along the edge', () => {
    expect(lands(plan(island), at(72, 41), at(70, 10))).toEqual([70, 40])
    expect(lands(plan(island), at(72, 41), at(90, 10))).toEqual([72, 40]) // past the end of the edge
    expect(lands(plan(island), at(72, 41))).toEqual([72, 40]) // the first end itself
  })

  it('is the nearest spot along an edge, or else the nearest inch of floor', () => {
    expect(lands(plan(island), at(70.5, 42))).toEqual([70.5, 40])
    expect(lands(plan(island), at(70.4, 30.6))).toEqual([70, 31])
    expect(lands(plan(...room), at(30, 0.5))).toEqual([30, 2]) // a face, not the center line
  })

  it('is on a jamb of an Opening, a Flooring or the center of a Utility Point, but never on a Space or a Backsplash', () => {
    const door = plan(wall('n', at(0, 0), at(120, 0)), (p) => placeElement(p, 'd', 'door', at(60, 0)))
    expect(lands(door, at(43, 1.5))).toEqual([44, 2])
    expect(lands(plan((p) => drawFlooring(p, 'f', [at(0, 0), at(50, 0), at(50, 50), at(0, 50)], 'Oak')), at(49, 1))).toEqual([50, 0])
    expect(lands(plan((p) => placeElement(p, 'o', 'outlet', at(20, 20))), at(21, 22))).toEqual([20, 20])
    const others = plan()
    others.existingPlan.spaces.push({ id: 's', name: 'Kitchen', points: [at(0, 0), at(50, 0), at(50, 50)] })
    expect(lands(others, at(1, 1))).toEqual([1, 1])
  })
})

// `doc` with a Measurement made on a page by clicking at two points, and where its ends are now, in inches.
const measure = (doc: ProjectDocument, a: Point, b: Point, page: PlanScreen = 'existing', id = 'm') => {
  const [from, first] = [snapEnd(items(doc, page), a, 3 * IN).end, snapEnd(items(doc, page), a, 3 * IN).at]
  return addMeasurement(doc, { id, page, from, to: snapEnd(items(doc, page), b, 3 * IN, first).end })
}
const ends = (doc: ProjectDocument, page: PlanScreen = 'existing') => drawnMeasurements(doc, page).map(({ points }) => points.map(inches))
const existing = (doc: ProjectDocument, cmd: (p: Plan) => Plan) => editPlan(doc, 'existing', cmd)
const proposed = (doc: ProjectDocument, cmd: (p: Plan) => Plan) => editPlan(doc, 'proposed', cmd)
const by = (x: number, y: number, id = 'i') => (p: Plan) => moveElement(p, id, at(x, y))

describe('dragging a tape off its line', () => {
  const REACH = 3 * IN
  // Down and to the right, 60" across and 80" down: square to it, 5" is 4" across and 3" up.
  const slanted = measure(plan(), at(0, 0), at(60, 80))
  const level = measure(plan(), at(20, 80), at(100, 80))
  const drag = (doc: ProjectDocument, from: Point, to: Point) => dragTape(doc, drawnMeasurements(doc, 'existing')[0], from, to, REACH)
  const offset = (doc: ProjectDocument) => doc.measurements![0].offset! / IN
  const reach = (doc: ProjectDocument) => tapeReach(drawnMeasurements(doc, 'existing')).map(inches)

  it('moves it square to the line, to either side, in whole inches, and ignores movement along the line', () => {
    expect(offset(drag(level, at(50, 80), at(50, 90)))).toBe(10)
    expect(offset(drag(level, at(50, 80), at(90, 69.6)))).toBe(-10)
    expect(offset(drag(slanted, at(30, 40), at(38, 34)))).toBe(-10)
    expect(offset(drag(slanted, at(30, 40), at(38 + 6, 34 + 8)))).toBe(-10)
  })

  it('goes on from where it was, and snaps back onto its line', () => {
    const off = drag(level, at(50, 80), at(50, 90))
    expect(offset(drag(off, at(50, 91), at(50, 96)))).toBe(15)
    expect(offset(drag(off, at(50, 91), at(50, 84.5)))).toBe(4)
    expect(offset(drag(off, at(50, 91), at(50, 84)))).toBe(0)
    expect(offset(drag(off, at(50, 91), at(50, 78)))).toBe(0)
  })

  it('leaves the Project as it is when it ends where it was, even that near its line', () => {
    expect(drag(level, at(50, 80), at(70, 82))).toBe(level)
    const near = { ...level, measurements: [{ ...level.measurements![0], offset: 2 * IN }] } // dragged there when zoomed in
    expect(drag(near, at(50, 82), at(70, 82))).toBe(near)
  })

  it('keeps the distance, and reaches as far as the tape', () => {
    const off = drag(level, at(50, 80), at(50, 90))
    expect(ends(off)).toEqual(ends(level))
    expect(reach(off)).toEqual([[20, 80], [100, 80], [20, 90], [100, 90]])
    expect(reach(drag(slanted, at(30, 40), at(38, 34)))).toEqual([[0, 0], [60, 80], [8, -6], [68, 74]])
  })

  it('keeps its offset, on the same side from the first end to the second, as an item is moved or turned, and in a Duplicate', () => {
    const doc = measure(plan(island), at(40, 40), at(80, 40)) // the Island's back edge, left to right
    const off = drag(doc, at(60, 40), at(60, 30))
    expect(reach(off).slice(2)).toEqual([[40, 30], [80, 30]])
    expect(reach(existing(off, by(6, 5))).slice(2)).toEqual([[46, 35], [86, 35]])
    expect(reach(existing(off, (p) => setBoxSize(p, 'i', { angle: 90 }))).slice(2)).toEqual([[80, 30], [80, 70]]) // still behind it
    expect(reach(duplicateProject(off, 'q', 'Copy'))).toEqual(reach(off))
  })
})

describe('what an end does when its item changes', () => {
  const floor = at(20, 80)

  it('stays on its corner as the item is moved, turned or resized, while one on the floor stays put', () => {
    const doc = measure(plan(island), at(40, 40), floor)
    expect(ends(doc)).toEqual([[[40, 40], [20, 80]]])
    expect(ends(existing(doc, by(6, 0)))).toEqual([[[46, 40], [20, 80]]])
    expect(ends(existing(doc, (p) => setBoxSize(p, 'i', { angle: 90 })))).toEqual([[[70, 30], [20, 80]]])
    expect(ends(existing(doc, (p) => setBoxSize(p, 'i', { width: 60 * IN })))).toEqual([[[30, 40], [20, 80]]])
  })

  it('stays in the middle of its edge, or as far from the nearer corner', () => {
    const wider = (p: Plan) => setBoxSize(p, 'i', { width: 60 * IN }) // from 30" to 90"
    expect(ends(existing(measure(plan(island), at(60, 40), floor), wider))[0][0]).toEqual([60, 40])
    expect(ends(existing(measure(plan(island), at(45, 40), floor), wider))[0][0]).toEqual([35, 40])
    expect(ends(existing(measure(plan(island), at(75, 40), floor), wider))[0][0]).toEqual([85, 40])
    const narrow = (p: Plan) => setBoxSize(p, 'i', { width: 4 * IN })
    expect(ends(existing(measure(plan(island), at(75, 40), floor), narrow))[0][0]).toEqual([58, 40]) // no room for 5": the end of the edge
  })

  it('stays where two items cross, or once they no longer do, on the one that moves more freely', () => {
    const top = (p: Plan) => drawCountertop(p, 't', [at(50, 30), at(100, 30), at(100, 55), at(50, 55)])
    const doc = measure(plan(island, top), at(50, 40), floor)
    expect(ends(existing(doc, by(0, 5, 'i')))[0][0]).toEqual([50, 45])
    expect(ends(existing(doc, by(-5, 0, 't')))[0][0]).toEqual([45, 40])
    // once those two edges no longer cross, but the items do, another crossing on one of the two edges
    expect(ends(existing(doc, by(30, 0, 'i')))[0][0]).toEqual([100, 40])
    expect(ends(existing(doc, by(70, 0, 'i')))[0][0]).toEqual([110, 40]) // clear of the Countertop
    // a Cabinet standing through a Wall's face, and then away from it
    const against = measure(plan(wall('n', at(0, 0), at(120, 0)), island, by(0, -45)), at(40, 2), floor) // from y = -5" to 15"
    expect(ends(against)[0][0]).toEqual([40, 2])
    expect(ends(existing(against, by(10, 45)))[0][0]).toEqual([50, 40])
    expect([[50, 2], [70, 2]]).toContainEqual(ends(existing(against, (p) => setBoxSize(p, 'i', { angle: 90 })))[0][0]) // turned, still through it
  })

  it('stays straight across from the first end, sliding along its edge as far as it goes', () => {
    // from the Island's right-hand back corner to the east Wall's face, at 118"
    const doc = measure(plan(...room, island), at(80, 40), at(117, 41))
    expect(ends(doc)).toEqual([[[80, 40], [118, 40]]])
    expect(ends(existing(doc, by(0, 12)))).toEqual([[[80, 52], [118, 52]]])
    expect(ends(existing(doc, by(-10, 12)))).toEqual([[[70, 52], [118, 52]]])
    expect(ends(existing(doc, by(0, 70)))).toEqual([[[80, 110], [118, 98]]]) // past the corner of the room
  })

  it('follows a Wall that is made longer, which measures as long as it says', () => {
    const doc = measure(plan(wall('n', at(0, 0), at(120, 0))), at(121, 2), floor)
    expect(ends(existing(doc, (p) => setWallLength(p, 'n', 140 * IN)))[0][0]).toEqual([140, 2])
  })

  it('goes with its item, and comes back with it on a Restore', () => {
    const doc = measure(proposed(plan(...room, island), by(1, 0)), at(41, 40), at(3, 41), 'proposed')
    const without = proposed(doc, (p) => deleteElement(p, 'i'))
    expect(ends(doc, 'proposed')).toHaveLength(1)
    expect(ends(without, 'proposed')).toEqual([])
    expect(ends(proposed(doc, (p) => deleteElement(p, 'w')), 'proposed')).toEqual([])
    expect(ends(restoreElement(without, 'i'), 'proposed')).toEqual([[[40, 40], [2, 40]]])
  })

  it('goes over to the replacement, however often it is replaced', () => {
    const doc = measure(plan(island), at(40, 40), floor, 'proposed')
    const once = proposed(doc, (p) => by(6, 0, 'j')(replaceElement(p, 'i', 'j')))
    expect(ends(once, 'proposed')).toEqual([[[46, 40], [20, 80]]])
    expect(ends(proposed(once, (p) => replaceElement(p, 'j', 'k')), 'proposed')).toEqual([[[46, 40], [20, 80]]])
    expect(ends(proposed(measure(once, at(46, 40), floor, 'proposed', 'm2'), (p) => replaceElement(p, 'j', 'k')), 'proposed')).toHaveLength(2)
  })

  it('is not copied with its item', () => {
    const doc = existing(measure(plan(island), at(40, 40), floor), (p) => duplicateElement(p, 'i', 'copy'))
    expect(doc.existingPlan.cabinets).toHaveLength(2)
    expect(ends(doc)).toHaveLength(1)
  })
})

describe('on the Change Plan', () => {
  const start = plan(island)
  const measured = (doc: ProjectDocument, x: number, y: number) => measure(doc, at(x, y), at(20, 80), 'change-plan')
  const from = (doc: ProjectDocument) => ends(doc, 'change-plan').map(([a]) => a)

  it('keeps to the old place of a moved item, until the move is undone', () => {
    const doc = measured(proposed(start, by(50, 0)), 40, 40)
    expect(from(doc)).toEqual([[40, 40]])
    expect(from(proposed(doc, by(10, 0)))).toEqual([[40, 40]])
    expect(from(proposed(doc, by(-50, 0)))).toEqual([])
    expect(from(proposed(doc, (p) => deleteElement(p, 'i')))).toEqual([[40, 40]]) // removed: still drawn there
  })

  it('keeps to an item moved after it was measured', () => {
    expect(from(proposed(measured(start, 40, 40), by(50, 0)))).toEqual([[90, 40]])
  })

  it('goes over to a replacement, but not from the ghost of what was replaced', () => {
    const replace = (doc: ProjectDocument) => proposed(doc, (p) => by(50, 0, 'j')(replaceElement(p, 'i', 'j')))
    expect(from(replace(measured(start, 40, 40)))).toEqual([[90, 40]])
    expect(from(measured(replace(start), 40, 40))).toEqual([[40, 40]])
  })

  it('goes with an added item', () => {
    const added = measured(proposed(start, (p) => placeElement(p, 's', 'sink', at(200, 50))), 200 - 16.5, 39)
    expect(from(added)).toEqual([[183.5, 39]])
    expect(from(proposed(added, (p) => deleteElement(p, 's')))).toEqual([])
  })
})

describe('the Measurements of a Project', () => {
  const doc = measure(plan(island), at(40, 40), at(20, 80))

  it('show only on the page they were made on, and are never a Change', () => {
    expect([ends(doc), ends(doc, 'proposed'), ends(doc, 'change-plan')].map((e) => e.length)).toEqual([1, 0, 0])
    expect(changes(doc)).toEqual([])
    expect(changes(measure(doc, at(80, 40), at(0, 0), 'proposed'))).toEqual([])
  })

  it('go when they are deleted, and with a Duplicate', () => {
    expect(ends(duplicateProject(doc, 'q', 'Copy'))).toEqual(ends(doc))
    expect(ends(removeMeasurement(doc, 'm'))).toEqual([])
  })

  it('can be hidden on one page', () => {
    const hidden = showMeasurements(measure(doc, at(80, 40), at(0, 0), 'proposed', 'm2'), 'existing', false)
    expect([measurementsShown(hidden, 'existing'), measurementsShown(hidden, 'proposed')]).toEqual([false, true])
    expect([ends(hidden), ends(hidden, 'proposed')].map((e) => e.length)).toEqual([0, 1])
    expect(ends(showMeasurements(hidden, 'existing', true))).toHaveLength(1)
    expect(withShownAs(doc, hidden)).toEqual({ ...doc, measurementsHidden: ['existing'] })
    expect(withShownAs(hidden, doc)).not.toHaveProperty('measurementsHidden')
  })

  it('has a first end that can be found before there is a second', () => {
    expect(endPoint(items(doc), snapEnd(items(doc), at(41, 41), 3 * IN).end)).toEqual(at(40, 40))
  })
})
