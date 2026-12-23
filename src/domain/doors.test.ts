import { describe, expect, it } from 'vitest'
import { changePlan, changes, openingWall } from './changes.ts'
import { commit, redo, startHistory, undo } from './history.ts'
import { FOOT } from './length.ts'
import { printLayout } from './print.ts'
import { createProject, deleteElement, drawWall, duplicateProject, editPlan, flipDoor, joinWalls, moveElement, placeElement, restoreElement, setOpeningSize, setWallAngle, type Door, type Plan, type ProjectDocument } from './project.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'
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
    expect(importProject(exportProject(flipped))).toEqual(flipped)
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
