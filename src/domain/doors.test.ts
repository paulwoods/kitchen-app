import { describe, expect, it } from 'vitest'
import { changePlan, changes, openingWall } from './changes.ts'
import { commit, redo, startHistory, undo } from './history.ts'
import { FOOT } from './length.ts'
import { printLayout } from './print.ts'
import { createProject, deleteElement, drawWall, duplicateProject, editPlan, flipDoor, joinWalls, moveElement, placeElement, restoreElement, setDoorType, setOpeningSize, setWallAngle, slideBlockedBy, wallJoins, type Door, type DoorType, type Plan, type ProjectDocument } from './project.ts'
import { centeredWall } from './testWalls.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'
import { affectedTasks } from './affected.ts'
import { purchases } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
const doorOf = (plan: Plan, id = 'd') => plan.openings.find((o) => o.id === id) as Door
// A 32" door in the middle of a 120" Wall drawn left to right, on both plans.
const project = editPlan(createProject('p', 'Kitchen'), 'existing', (p) => placeElement(drawWall(p, 'w', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'd', 'door', { x: 60 * IN, y: 0 }))
const flip = (doc: ProjectDocument, plan: 'existing' | 'proposed', which: 'hinge' | 'side') => editPlan(doc, plan, (p) => flipDoor(p, 'd', which))
const differences = (doc: ProjectDocument) => changes(doc).flatMap((c) => (c.kind === 'modify' ? c.differences : []))

describe('which way a door swings', () => {
  it('flipped on the Proposed Plan is a Modify with its Task, gone when flipped back', () => {
    const hinges = flip(project, 'proposed', 'hinge')
    expect(changes(hinges).map((c) => c.id)).toEqual(['modify:d'])
    expect(differences(hinges)).toEqual([{ property: 'hinge', before: 'left', after: 'right' }])
    expect(tasks(hinges).map((t) => t.name)).toEqual(['Change Door'])
    expect(differences(flip(hinges, 'proposed', 'side'))).toEqual([
      { property: 'hinge', before: 'left', after: 'right' },
      { property: 'side', before: 'bottom', after: 'top' },
    ])
    const back = flip(hinges, 'proposed', 'hinge')
    expect(changes(back)).toEqual([])
    expect(tasks(back)).toEqual([])
  })

  it('is told as it looks on the plan, whichever way its Wall runs', () => {
    const upright = editPlan(project, 'existing', (p) => setWallAngle(p, 'w', 90))
    expect(differences(flip(flip(upright, 'proposed', 'hinge'), 'proposed', 'side'))).toEqual([
      { property: 'hinge', before: 'top', after: 'bottom' },
      { property: 'side', before: 'left', after: 'right' },
    ])
  })

  it('flipped on the Existing Plan is a Correction, carried across where that direction is untouched', () => {
    const corrected = flip(flip(project, 'proposed', 'side'), 'existing', 'hinge')
    expect(doorOf(corrected.proposedPlan!)).toMatchObject({ hinge: 'end', side: -1 })
    expect(differences(corrected).map((d) => d?.property)).toEqual(['side'])
    expect(changes(flip(project, 'existing', 'hinge'))).toEqual([])
  })

  it('only doors have one', () => {
    const plan = placeElement(project.existingPlan, 'win', 'window', { x: 20 * IN, y: 0 })
    expect(flipDoor(plan, 'win', 'hinge')).toBe(plan)
  })

  it('survives a move, a resize, Restore, a duplicate, and export and import', () => {
    const flipped = flip(flip(project, 'existing', 'hinge'), 'existing', 'side')
    const way = { hinge: 'end', side: -1 }
    const edited = setOpeningSize(moveElement(flipped.existingPlan, 'd', { x: 10 * IN, y: 0 }), 'd', { width: 30 * IN })
    expect(doorOf(edited)).toMatchObject({ width: 30 * IN, ...way })
    expect(doorOf(restoreElement(editPlan(flipped, 'proposed', (p) => deleteElement(p, 'd')), 'd').proposedPlan!)).toMatchObject(way)
    expect(doorOf(duplicateProject(flipped, 'q', 'Copy').existingPlan)).toMatchObject(way)
    expect(importProject(exportProject(flipped)).project).toEqual(flipped)
  })

  it('is undone and redone', () => {
    const history = commit(startHistory(project), flip(project, 'existing', 'side'))
    expect(doorOf(undo(history).present.existingPlan).side).toBe(1)
    expect(doorOf(redo(undo(history)).present.existingPlan).side).toBe(-1)
  })

  it('looks the same after its Wall is joined with one drawn the other way', () => {
    // Two Walls drawn towards each other: the join keeps `a`, which runs against `b`.
    const two = drawWall(drawWall(createProject('p', 'k').existingPlan, 'a', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'b', { x: 240 * IN, y: 0 }, { x: 120 * IN, y: 0 })
    const doc = { ...createProject('p', 'k'), existingPlan: placeElement(two, 'd', 'door', { x: 180 * IN, y: 0 }) }
    const joined = joinWalls(doc, 'a', 'end').existingPlan
    expect(joined.walls).toHaveLength(1)
    expect(doorOf(joined)).toMatchObject({ wallId: 'a', hinge: 'end', side: -1 })
  })

  it('a Project saved before doors had one opens as it was drawn, with no Changes and no done Task flagged', () => {
    const bare = (plan: Plan) => ({ ...plan, openings: plan.openings.map(({ id, kind, wallId, offset, width, height, sillHeight }) => ({ id, kind, wallId, offset, width, height, sillHeight })) })
    const old = { ...project, existingPlan: bare(project.existingPlan), proposedPlan: bare(project.existingPlan) }
    const opened = checkProject(old)
    expect(opened.existingPlan).toEqual(project.existingPlan)
    expect(changes(opened)).toEqual([])
    // What a done Task recorded then is what it records now.
    const taller = { ...old, proposedPlan: { ...old.proposedPlan, openings: old.proposedPlan.openings.map((o) => ({ ...o, height: 84 * IN })) } }
    const then = JSON.stringify(['modify', taller.proposedPlan.openings[0]])
    const [task] = tasks(checkProject(taller))
    expect(editTask(checkProject(taller), task.id, { status: 'done' }).taskOverrides?.[task.id]?.doneFor).toBe(then)
  })

  it('a damaged direction is refused', () => {
    for (const bad of [{ hinge: 'middle' }, { side: 0 }]) {
      const existingPlan = { ...project.existingPlan, openings: [{ ...doorOf(project.existingPlan), ...bad }] }
      expect(() => checkProject({ ...project, existingPlan })).toThrow('damaged')
    }
  })

  it('a moved and flipped door leaves a ghost that swings the old way', () => {
    const moved = editPlan(flip(project, 'proposed', 'side'), 'proposed', (p) => moveElement(p, 'd', { x: 20 * IN, y: 0 }))
    const { plan } = changePlan(moved)
    expect(openingWall(plan, doorOf(plan, 'd@was'))?.id).toBe('w') // drawn in its Wall, which stayed put
    expect(doorOf(plan).side).toBe(-1)
    expect(doorOf(plan, 'd@was').side).toBe(1)
  })

  it('prints whole, even swung out of the kitchen', () => {
    // At 1/2" to the foot there is only a foot to spare round the Walls, less than the door's 32".
    const { view, scale } = printLayout(flipDoor(project.existingPlan, 'd', 'side'))
    expect(scale.inchesPerFoot).toBe(0.5)
    expect(view.y).toBe(-32 * IN - FOOT)
  })
})

describe('Door Type', () => {
  const retype = (doc: ProjectDocument, plan: 'existing' | 'proposed', type: DoorType) => editPlan(doc, plan, (p) => setDoorType(p, 'd', type))

  it('a door starts as Swing, and a new type keeps its size and place', () => {
    const was = doorOf(project.existingPlan)
    expect(was.doorType).toBe('swing')
    expect(doorOf(setDoorType(project.existingPlan, 'd', 'saloon'))).toEqual({ ...was, doorType: 'saloon' })
  })

  it('a new one on the Proposed Plan is a Modify, gone when set back', () => {
    const saloon = retype(project, 'proposed', 'saloon')
    expect(changes(saloon).map((c) => c.id)).toEqual(['modify:d'])
    expect(differences(saloon)).toEqual([{ property: 'doorType', before: 'Swing', after: 'Saloon' }])
    expect(changes(retype(saloon, 'proposed', 'swing'))).toEqual([])
  })

  it('a new one on the Existing Plan is a Correction, carried across where the type is untouched', () => {
    expect(changes(retype(project, 'existing', 'double-swing'))).toEqual([])
    const both = retype(flip(project, 'proposed', 'side'), 'existing', 'double-swing')
    expect(differences(both)).toEqual([{ property: 'side', before: 'bottom', after: 'top' }])
    expect(doorOf(retype(retype(project, 'proposed', 'saloon'), 'existing', 'double-swing').proposedPlan!).doorType).toBe('saloon')
  })

  it('remembers its direction while a type has no use for it', () => {
    const flipped = flipDoor(flipDoor(project.existingPlan, 'd', 'hinge'), 'd', 'side')
    expect(doorOf(setDoorType(setDoorType(flipped, 'd', 'saloon'), 'd', 'swing'))).toEqual(doorOf(flipped))
  })

  it('a direction its type does not use makes no Change, and can not be flipped', () => {
    const double = retype(project, 'existing', 'double-swing')
    expect(flipDoor(double.existingPlan, 'd', 'hinge')).toBe(double.existingPlan)
    const hidden = retype(flip(retype(double, 'proposed', 'swing'), 'proposed', 'hinge'), 'proposed', 'double-swing')
    expect(doorOf(hidden.proposedPlan!).hinge).toBe('end')
    expect(changes(hidden)).toEqual([])
    // Nor does it count as an edit: deleted from the Existing Plan, the door goes from both.
    expect(changes(editPlan(hidden, 'existing', (p) => deleteElement(p, 'd')))).toEqual([])
    // Only the type is told of a door whose old type had no such direction.
    expect(differences(retype(hidden, 'proposed', 'swing'))).toEqual([{ property: 'doorType', before: 'Double Swing', after: 'Swing' }])
  })

  it('a direction its type does not use neither stops a join nor flags a done Task', () => {
    const two = drawWall(drawWall(createProject('p', 'k').existingPlan, 'a', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'b', { x: 120 * IN, y: 0 }, { x: 240 * IN, y: 0 })
    const double = { ...createProject('p', 'k'), existingPlan: setDoorType(placeElement(two, 'd', 'door', { x: 180 * IN, y: 0 }), 'd', 'double-swing') }
    const hidden = retype(flip(retype(double, 'proposed', 'swing'), 'proposed', 'hinge'), 'proposed', 'double-swing')
    expect(wallJoins(hidden, 'a')).toEqual([{ end: 'end', otherId: 'b' }])

    const saloon = retype(project, 'proposed', 'saloon')
    const done = editTask(saloon, 'modify:d/Change Door', { status: 'done' })
    expect([...affectedTasks(flip(done, 'existing', 'hinge'))]).toEqual([])
    expect([...affectedTasks(retype(done, 'proposed', 'double-swing'))]).toEqual(['modify:d/Change Door'])
  })

  it('a direction only the Proposed Plan remembers turns with a Wall joined the other way round', () => {
    const facing = drawWall(drawWall(createProject('p', 'k').existingPlan, 'a', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'b', { x: 240 * IN, y: 0 }, { x: 120 * IN, y: 0 })
    const double = { ...createProject('p', 'k'), existingPlan: setDoorType(placeElement(facing, 'd', 'door', { x: 180 * IN, y: 0 }), 'd', 'double-swing') }
    const hidden = retype(flip(retype(double, 'proposed', 'swing'), 'proposed', 'hinge'), 'proposed', 'double-swing')
    const joined = joinWalls(hidden, 'a', 'end')
    expect(changes(joined)).toEqual([])
    expect(doorOf(joined.existingPlan)).toMatchObject({ hinge: 'end', side: -1 })
    expect(doorOf(joined.proposedPlan!)).toMatchObject({ hinge: 'start', side: -1 })
  })

  it('an unknown one is refused, and a door saved without one is Swing', () => {
    const typed = (doorType?: unknown) => ({ ...project, existingPlan: { ...project.existingPlan, openings: [{ ...doorOf(project.existingPlan), doorType }] } })
    for (const bad of ['revolving', 'toString', 3, null]) expect(() => importProject(JSON.stringify(typed(bad)))).toThrow('not a Kitchen Remodel Project')
    expect(checkProject(typed())).toEqual(project)
  })
})

describe('sliding doors', () => {
  const as = (plan: Plan, doorType: DoorType) => setDoorType(plan, 'd', doorType)
  // The door's near edges are 44" from either end of its 120" Wall: room for its 32", both ways.
  const pocket = as(project.existingPlan, 'pocket')

  it('one that slides the other way, or hangs on the other face, is a Modify and nothing to buy', () => {
    const barn = { ...project, existingPlan: as(project.existingPlan, 'barn') }
    const flipped = flip(flip(barn, 'proposed', 'hinge'), 'proposed', 'side')
    expect(changes(flipped).map((c) => c.id)).toEqual(['modify:d'])
    expect(differences(flipped)).toEqual([
      { property: 'slide', before: 'left', after: 'right' },
      { property: 'face', before: 'bottom', after: 'top' },
    ])
    expect(changes(flip(barn, 'existing', 'side'))).toEqual([])
    expect(purchases(flipped)).toEqual([])
    expect(purchases({ ...createProject('p', 'k'), proposedPlan: barn.existingPlan })).toEqual([])
  })

  it('a Pocket door has no side to flip', () => {
    expect(flipDoor(pocket, 'd', 'side')).toBe(pocket)
    expect(doorOf(flipDoor(pocket, 'd', 'hinge')).hinge).toBe('end')
  })

  it('there is room when the Wall beside it is as long as the door is wide, both ways', () => {
    for (const plan of [pocket, flipDoor(pocket, 'd', 'hinge'), as(pocket, 'barn')]) expect(slideBlockedBy(plan, 'd')).toBeUndefined()
    const exact = moveElement(pocket, 'd', { x: -12 * IN, y: 0 }) // 32" from the start
    expect(slideBlockedBy(exact, 'd')).toBeUndefined()
    expect(slideBlockedBy(moveElement(exact, 'd', { x: -IN, y: 0 }), 'd')).toEqual({ by: 'wall', distance: 31 * IN })
  })

  it('it would run past the end of its Wall, until it is flipped, moved or narrowed', () => {
    const near = moveElement(pocket, 'd', { x: -24 * IN, y: 0 })
    expect(slideBlockedBy(near, 'd')).toEqual({ by: 'wall', distance: 20 * IN })
    expect(slideBlockedBy(flipDoor(near, 'd', 'hinge'), 'd')).toBeUndefined()
    expect(slideBlockedBy(setOpeningSize(near, 'd', { width: 24 * IN }), 'd')).toBeUndefined() // 24" from the start
    const far = flipDoor(moveElement(pocket, 'd', { x: 24 * IN, y: 0 }), 'd', 'hinge')
    expect(slideBlockedBy(far, 'd')).toEqual({ by: 'wall', distance: 20 * IN })
    for (const type of ['swing', 'double-swing', 'saloon'] as const) expect(slideBlockedBy(as(near, type), 'd')).toBeUndefined()
  })

  it('it would run across another Opening, whichever is nearer', () => {
    // A 36" window from 2" to 38", 6" from the door.
    const windowed = placeElement(pocket, 'win', 'window', { x: 20 * IN, y: 0 })
    expect(slideBlockedBy(windowed, 'd')).toEqual({ by: 'window', distance: 6 * IN })
    expect(slideBlockedBy(flipDoor(windowed, 'd', 'hinge'), 'd')).toBeUndefined()
    const other = flipDoor(placeElement(pocket, 'o', 'cased-opening', { x: 100 * IN, y: 0 }), 'd', 'hinge')
    expect(slideBlockedBy(other, 'd')).toEqual({ by: 'cased-opening', distance: 6 * IN })
    expect(slideBlockedBy(flipDoor(other, 'd', 'hinge'), 'd')).toBeUndefined()
  })

  it('a Wall across the end of its own leaves it less room', () => {
    const cornered = centeredWall(moveElement(pocket, 'd', { x: -12 * IN, y: 0 }), 'x', { x: 0, y: 0 }, { x: 0, y: 96 * IN })
    expect(slideBlockedBy(cornered, 'd')).toEqual({ by: 'wall', distance: 29.75 * IN }) // half of 4 1/2" less than 32"
  })
})
