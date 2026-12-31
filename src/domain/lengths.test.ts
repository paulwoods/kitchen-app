import { describe, expect, it } from 'vitest'
import { INCH as IN } from './length.ts'
import { changes, drawnPlan, type PlanScreen } from './changes.ts'
import { dragLength, lengthReach, movedLengths } from './lengths.ts'
import { lettering } from './lettering.ts'
import { fittedView, printLayout } from './print.ts'
import { createProject, deleteElement, duplicateElement, duplicateProject, editPlan, moveElement, placeElement, replaceElement, restoreElement, setBoxSize, setWallThickness, type Plan, type Point, type ProjectDocument } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { centeredWall } from './testWalls.ts'

const at = (x: number, y: number): Point => ({ x: x * IN, y: y * IN })
// A Wall 4" thick from (0, 0) to (120, 0) with a window in it from 42" to 78", and an Island 40" by 20" about (60, 100), its front at y 110.
const doc = [
  (p: Plan) => centeredWall(p, 'w', at(0, 0), at(120, 0), 4 * IN),
  (p: Plan) => placeElement(p, 'o', 'window', at(60, 0)),
  (p: Plan) => setBoxSize(placeElement(p, 'i', 'island', at(60, 100)), 'i', { width: 40 * IN, depth: 20 * IN }),
].reduce((d, cmd) => editPlan(d, 'existing', cmd), createProject('p', 'Kitchen'))

// At one unit to the pixel, so a Wall's length is usually 12 units off its face and snaps within 8; `by` is in inches.
const drag = (d: ProjectDocument, id: string, by: [number, number], page: PlanScreen = 'existing', upp = 1) => dragLength(d, page, id, at(30, 30), at(30 + by[0], 30 + by[1]), upp, 8 * upp)
// The ends of the moved lengths of a page, by item, in inches.
const ends = (d: ProjectDocument, page: PlanScreen = 'existing') =>
  Object.fromEntries(movedLengths(d, page).map((l) => [l.id, lengthReach([l]).map(({ x, y }) => [x, y].map((v) => Math.round((v / IN) * 100) / 100))]))
const edit = (d: ProjectDocument, ...cmd: ((p: Plan) => Plan)[]) => cmd.reduce((d, c) => editPlan(d, 'existing', c), d)
const propose = (d: ProjectDocument, cmd: (p: Plan) => Plan) => editPlan(d, 'proposed', cmd)

describe('dragging a length', () => {
  it('moves it square to its side, in whole inches from the item, and ignores movement along the side', () => {
    // usually 3/4" off the Wall's face at y -2, so 10" more is 10 3/4" off
    expect(ends(drag(doc, 'w', [0, -10]))).toEqual({ w: [[0, -13], [120, -13]] })
    expect(ends(drag(doc, 'w', [25, -10]))).toEqual(ends(drag(doc, 'w', [0, -10])))
    expect(ends(drag(doc, 'o', [0, 10]))).toEqual({ o: [[42, 13], [78, 13]] })
    // its middle is usually 3" inside the front
    expect(ends(drag(doc, 'i', [0, 13]))).toEqual({ i: [[40, 120], [80, 120]] })
    expect(ends(drag(doc, 'i', [7, 13.3]))).toEqual({ i: [[40, 120], [80, 120]] })
  })

  it('moves it to either side', () => {
    expect(ends(drag(doc, 'w', [0, 20]))).toEqual({ w: [[0, 17], [120, 17]] })
    expect(ends(drag(doc, 'o', [0, -20]))).toEqual({ o: [[42, -17], [78, -17]] })
    expect(ends(drag(doc, 'i', [0, -27]))).toEqual({ i: [[40, 80], [80, 80]] })
    expect(ends(drag(doc, 'i', [0, -37]))).toEqual({ i: [[40, 70], [80, 70]] })
  })

  it('never puts it within a Wall', () => {
    expect(ends(drag(doc, 'w', [0, 3.5]))).toEqual({ w: [[0, 2], [120, 2]] })
  })

  it('goes on from where it was, and snaps back to its usual place, as if never moved', () => {
    const moved = drag(doc, 'i', [0, 13])
    expect(ends(drag(moved, 'i', [0, 5]))).toEqual({ i: [[40, 125], [80, 125]] })
    expect(drag(moved, 'i', [0, -12.7])).toEqual(doc)
    expect(ends(drag(moved, 'i', [0, -12]))).toEqual({ i: [[40, 108], [80, 108]] }) // more than 8 pixels off
    expect(drag(drag(doc, 'w', [0, -10]), 'w', [0, 10], 'existing')).toEqual(doc)
    expect('movedLengths' in drag(moved, 'i', [0, -12.7])).toBe(false)
  })

  it('is back in its usual place when it rounds to that, though zoomed in it is further than the snap', () => {
    const zoomed = (d: ProjectDocument, by: number) => drag(d, 'i', [0, by], 'existing', 0.5)
    expect(zoomed(doc, 5 / 16)).toBe(doc) // 10 pixels
    expect(zoomed(zoomed(doc, 2), -2 + 5 / 16)).toEqual(doc)
  })

  it('leaves the Project as it is when it ends where it was', () => {
    expect(drag(doc, 'i', [9, 0.4])).toBe(doc)
    const moved = drag(doc, 'i', [0, 13])
    expect(drag(moved, 'i', [9, 0.4])).toBe(moved)
    const near = drag(doc, 'w', [0, -3])
    expect(drag(near, 'w', [5, 0], 'existing', 5)).toBe(near) // within reach of the usual place, zoomed out
    expect(drag(doc, 'nothing', [0, 10])).toBe(doc)
  })
})

describe('a moved length', () => {
  it('is moved on its own page only, and is no Change', () => {
    for (const page of ['existing', 'proposed', 'change-plan'] as const) {
      const moved = drag(drag(doc, 'i', [0, 13], page), 'w', [0, -10], page)
      for (const p of ['existing', 'proposed', 'change-plan'] as const) expect(Object.keys(ends(moved, p))).toEqual(p === page ? ['w', 'i'] : [])
      expect(changes(moved)).toEqual([])
      expect([moved.existingPlan, moved.proposedPlan]).toEqual([doc.existingPlan, doc.proposedPlan])
    }
  })

  it('keeps its distance and side as its item is moved, turned or resized', () => {
    const front = drag(doc, 'i', [0, 13]) // 10" past the front
    expect(ends(edit(front, (p) => moveElement(p, 'i', at(5, 30))))).toEqual({ i: [[45, 150], [85, 150]] })
    expect(ends(edit(front, (p) => setBoxSize(p, 'i', { depth: 30 * IN })))).toEqual({ i: [[40, 125], [80, 125]] })
    expect(ends(edit(front, (p) => setBoxSize(p, 'i', { angle: 90 })))).toEqual({ i: [[40, 80], [40, 120]] })
    const back = drag(doc, 'i', [0, -37]) // 20" behind the back
    expect(ends(edit(back, (p) => setBoxSize(p, 'i', { depth: 30 * IN })))).toEqual({ i: [[40, 65], [80, 65]] })
    const inside = drag(doc, 'i', [0, -9]) // 12" inside the front
    expect(ends(inside)).toEqual({ i: [[40, 98], [80, 98]] })
    expect(ends(edit(inside, (p) => setBoxSize(p, 'i', { depth: 30 * IN })))).toEqual({ i: [[40, 103], [80, 103]] })
    expect(ends(edit(inside, (p) => setBoxSize(p, 'i', { depth: 8 * IN })))).toEqual({ i: [[40, 96], [80, 96]] }) // not out of the back
    const wall = drag(drag(doc, 'w', [0, -10]), 'o', [0, 10])
    expect(ends(edit(wall, (p) => moveElement(p, 'o', at(10, 0))))).toEqual({ w: [[0, -13], [120, -13]], o: [[52, 13], [88, 13]] })
    const thick = edit(wall, (p) => setWallThickness(p, 'w', 8 * IN))
    const { y } = thick.existingPlan.walls[0].start
    expect(ends(thick)).toEqual({ w: [[0, y / IN - 15], [120, y / IN - 15]], o: [[42, y / IN + 15], [78, y / IN + 15]] })
  })

  it('goes to what replaces its item, and to what replaces that', () => {
    const moved = drag(doc, 'i', [0, 13], 'proposed')
    const replaced = propose(moved, (p) => replaceElement(p, 'i', 'j'))
    expect(ends(replaced, 'proposed')).toEqual({ j: [[40, 120], [80, 120]] })
    expect(ends(propose(replaced, (p) => replaceElement(p, 'j', 'k')), 'proposed')).toEqual({ k: [[40, 120], [80, 120]] })
  })

  it('of a ghost is apart from that of the item moved or put in its place', () => {
    const relocated = propose(doc, (p) => moveElement(p, 'i', at(0, 60)))
    const ghost = drag(relocated, 'i@was', [0, 13], 'change-plan')
    expect(ends(ghost, 'change-plan')).toEqual({ 'i@was': [[40, 120], [80, 120]] })
    const both = drag(ghost, 'i', [0, 23], 'change-plan')
    expect(ends(both, 'change-plan')).toEqual({ i: [[40, 190], [80, 190]], 'i@was': [[40, 120], [80, 120]] })
    expect(ends(drag(both, 'i@was', [0, -13], 'change-plan'), 'change-plan')).toEqual({ i: [[40, 190], [80, 190]] })
    // once the item is removed there is only the ghost, which keeps its own
    expect(ends(propose(both, (p) => deleteElement(p, 'i')), 'change-plan')).toEqual({ i: [[40, 120], [80, 120]] })
    const replaced = propose(drag(doc, 'i', [0, 13], 'change-plan'), (p) => moveElement(replaceElement(p, 'i', 'j'), 'j', at(0, 60))) // apart, or the ghost would have no width of its own
    expect(Object.keys(ends(replaced, 'change-plan'))).toEqual(['j'])
    expect(Object.keys(ends(drag(replaced, 'i', [0, 23], 'change-plan'), 'change-plan')).sort()).toEqual(['i', 'j'])
  })

  it('comes back with a removed item', () => {
    const moved = drag(doc, 'i', [0, 13], 'proposed')
    const removed = propose(moved, (p) => deleteElement(p, 'i'))
    expect(ends(removed, 'proposed')).toEqual({})
    expect(ends(restoreElement(removed, 'i'), 'proposed')).toEqual(ends(moved, 'proposed'))
  })

  it('is unused while its width is written after its name', () => {
    const moved = drag(edit(doc, (p) => placeElement(p, 's', 'sink', at(200, 200))), 's', [0, 13])
    const over = edit(moved, (p) => moveElement(p, 's', at(-140, -100)))
    expect(lettering(over.existingPlan).some((l) => l.id === 's' && l.measures === undefined)).toBe(true)
    expect(lettering(over.existingPlan).some((l) => l.id === 's' && l.measures !== undefined)).toBe(false)
    expect(ends(over)).toEqual({})
    expect(ends(edit(over, (p) => moveElement(p, 's', at(140, 100))))).toEqual(ends(moved))
  })

  it('is kept in a Duplicate of the Project and in its file, but not in a Duplicate of its item', () => {
    const moved = drag(drag(doc, 'i', [0, 13]), 'w', [0, -10])
    expect(ends(duplicateProject(moved, 'q', 'Copy'))).toEqual(ends(moved))
    expect(ends(importProject(exportProject(moved)).project)).toEqual(ends(moved))
    expect(ends(edit(moved, (p) => duplicateElement(p, 'i', 'copy')))).toEqual(ends(moved))
  })

  it('is taken in by the printed plan and the fitted view', () => {
    const far = drag(doc, 'i', [0, 203]) // its ends at y 310
    const [before, after] = [doc, far].map((d) => {
      const { plan, marks } = drawnPlan(d, 'existing')
      const reach = lengthReach(movedLengths(d, 'existing'))
      return [fittedView(plan, marks, reach), printLayout(plan, marks, reach).view].map((v) => v.y + v.h)
    })
    expect(before.every((y) => y < 310 * IN)).toBe(true)
    expect(after.every((y) => y > 310 * IN)).toBe(true)
  })
})
