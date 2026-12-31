import { describe, expect, it } from 'vitest'
import { changes, changeSnapshots } from './changes.ts'
import { INCH as IN } from './length.ts'
import { checkProject } from './projectFile.ts'
import { createProject, deleteElement, editPlan, placeElement, setWallLength, wallEnd, wallPoint, type Plan, type Point, type ProjectDocument, type Wall } from './project.ts'
import { corners } from './walls.ts'

// Projects saved when Walls met at points on their centerlines, and were drawn half their thickness past them.
const at = (x: number, y: number): Point => ({ x: x * IN, y: y * IN })
const wall = (id: string, start: Point, length: number, angle: number, thickness = 4.5): Wall => ({ id, start, length: length * IN, angle, thickness: thickness * IN, loadBearing: false })
const NEW = createProject('p', 'k')
const old = (walls: Wall[], rest: Partial<Plan> = {}): ProjectDocument => ({ ...NEW, ownLengths: undefined, existingPlan: { ...NEW.existingPlan, walls, ...rest } })
const converted = (doc: ProjectDocument) => checkProject(JSON.parse(JSON.stringify(doc)))
const wallsOf = (doc: ProjectDocument) => converted(doc).existingPlan.walls
const inches = (walls: Wall[]) => walls.map((w) => [w.start.x / IN, w.start.y / IN, w.length / IN])

const ROOM = [wall('n', at(0, 0), 120, 0), wall('e', at(120, 0), 96, 90), wall('s', at(120, 96), 120, 180), wall('w', at(0, 96), 96, 270)]

describe('a Project saved when a Wall was measured from corner to corner', () => {
  it('has a closed room\'s Walls trimmed back to its Corners', () => {
    const walls = wallsOf(old(ROOM))
    expect(inches(walls)).toEqual([[2.25, 0, 115.5], [120, 2.25, 91.5], [117.75, 96, 115.5], [0, 93.75, 91.5]])
    expect(corners(walls).map((c) => c.square)).toEqual([true, true, true, true])
  })

  it('has a Wall that ends on another trimmed back to its face, and the other as it was', () => {
    expect(inches(wallsOf(old([wall('a', at(0, 0), 120, 0), wall('t', at(60, 0), 50, 90)])))).toEqual([[0, 0, 120], [60, 2.25, 47.75]])
    expect(inches(wallsOf(old([wall('a', at(0, 0), 120, 0, 6.5), wall('t', at(60, 50), 50, 270)])))).toEqual([[0, 0, 120], [60, 50, 46.75]])
  })

  it('keeps the Length of an end that meets nothing, and of Walls that cross', () => {
    const walls = [wall('a', at(0, 0), 120, 0), wall('x', at(60, -40), 80, 90), wall('far', at(0, 200), 50, 0)]
    expect(wallsOf(old(walls))).toEqual(walls)
  })

  it('has Walls that touch at an angle, or stop a little short, brought together', () => {
    for (const angle of [15, 45, 135, 230, 300]) {
      const walls = wallsOf(old([wall('a', at(0, 0), 60, 0), wall('b', wallEnd(wall('a', at(0, 0), 60, 0)), 60, angle, 6.5)]))
      expect(corners(walls), `${angle}°`).toHaveLength(1)
    }
    expect(corners(wallsOf(old([wall('a', at(0, 0), 60, 0), wall('b', at(60, 1), 60, 90)])))).toHaveLength(1)
  })

  it('has Walls in line meet end to end, and a third there stop at their faces', () => {
    const walls = wallsOf(old([wall('a', at(0, 0), 60, 0), wall('b', at(60, 0), 40, 0), wall('t', at(60, 0), 50, 90)]))
    expect(inches(walls)).toEqual([[0, 0, 60], [60, 0, 40], [60, 2.25, 47.75]])
    expect(inches(wallsOf(old([wall('a', at(0, 0), 60, 0), wall('b', at(63, 0), 40, 0)])))).toEqual([[0, 0, 61.5], [61.5, 0, 41.5]])
  })

  it('keeps every item where it stands, on both plans, with no new Change', () => {
    let doc: ProjectDocument = { ...old(ROOM), ownLengths: true } // the commands want a Project as it is now
    doc = editPlan(doc, 'existing', (p) => placeElement(placeElement(p, 'door', 'door', at(60, 0)), 'cab', 'base-cabinet', at(20, 10)))
    doc = editPlan(doc, 'existing', (p) => ({ ...p, backsplashes: [{ id: 'splash', wallId: 'n', side: 1, offset: 20 * IN, width: 40 * IN, height: 18 * IN, elevation: 36 * IN }] }))
    doc = editPlan(doc, 'proposed', (p) => deleteElement(setWallLength(p, 's', 100 * IN), 'w')) // the West Wall is removed
    const before = changes(doc)
    const spots = (d: ProjectDocument) => [d.existingPlan, d.proposedPlan!].map((p) => [
      ...p.openings.map((o) => wallPoint(p.walls.find((w) => w.id === o.wallId)!, o.offset)),
      ...p.backsplashes.map((b) => wallPoint(p.walls.find((w) => w.id === b.wallId)!, b.offset)),
      ...p.cabinets.flatMap((c) => [c.position, wallPoint(p.walls.find((w) => w.id === c.wall!.wallId)!, c.wall!.along)]),
    ])
    const after = converted({ ...doc, ownLengths: undefined })
    expect(spots(after)).toEqual(spots(doc))
    expect(after.existingPlan.openings[0].offset).toBe(doc.existingPlan.openings[0].offset - 2.25 * IN)
    expect(changes(after).map((c) => [c.id, c.kind])).toEqual(before.map((c) => [c.id, c.kind]))
    expect(after.proposedPlan!.walls[0]).toEqual(after.existingPlan.walls[0]) // though the Wall beside it is gone
  })

  it('has work done for a Change still done for it as it stands', () => {
    let doc: ProjectDocument = { ...old(ROOM), ownLengths: true }
    doc = editPlan(doc, 'proposed', (p) => placeElement(setWallLength(p, 's', 100 * IN), 'win', 'window', at(60, 0)))
    doc = { ...doc, ownLengths: undefined, taskOverrides: Object.fromEntries([...changeSnapshots(doc)].map(([id, doneFor]) => [id, { doneFor }])) as ProjectDocument['taskOverrides'] }
    const after = converted(doc)
    expect(Object.values(after.taskOverrides!).map((t) => t!.doneFor)).toEqual([...changeSnapshots(after).values()])
  })

  it('leaves room for an Opening right at an end', () => {
    const { existingPlan } = converted(old(ROOM, { openings: [{ id: 'o', kind: 'window', wallId: 'n', offset: 0, width: 36 * IN, height: 48 * IN, sillHeight: 36 * IN }] }))
    expect(existingPlan.openings[0].offset).toBe(0)
  })

  it('goes by what is at an end on the plan that has it there', () => {
    const doc = old(ROOM, { openings: [{ id: 'o', kind: 'cased-opening', wallId: 'n', offset: 44 * IN, width: 36 * IN, height: 80 * IN, sillHeight: 0 }] })
    const shorter = { ...doc, proposedPlan: { ...doc.existingPlan, walls: doc.existingPlan.walls.map((w) => (w.id === 'n' ? { ...w, length: 80 * IN } : w)) } }
    const { walls } = converted(shorter).existingPlan
    expect(inches(walls)[0]).toEqual([2.25, 0, 115.5])
    expect(corners(walls)).toHaveLength(4)
  })

  it('is converted once, and a new one not at all', () => {
    const once = converted(old(ROOM))
    expect(converted(once)).toEqual(once)
    const fresh = { ...NEW, existingPlan: { ...NEW.existingPlan, walls: ROOM } }
    expect(converted(fresh).existingPlan.walls).toEqual(ROOM)
  })
})
