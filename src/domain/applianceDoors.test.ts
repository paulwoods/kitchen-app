import { describe, expect, it } from 'vitest'
import { needsAttention } from './attention.ts'
import { changes } from './changes.ts'
import {
  applianceDoors, createProject, deleteElement, drawWall, duplicateElement, editPlan, joinWalls, moveElement, placeElement, proposedPlan, replaceElement, restoreElement, setApplianceDoors, setBoxSize, wallJoins,
  type ApplianceKind, type BoxKind, type Plan, type ProjectDocument,
} from './project.ts'
import { checkProject } from './projectFile.ts'
import { editPurchase } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
const at = { x: 0, y: 0 }
const project = (kind: BoxKind) => editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(p, 'item', kind, at))
const item = (p: Plan, id = 'item') => p.appliances.find((a) => a.id === id)!
const doors = (p: Plan, id?: string) => applianceDoors(item(p, id))
const wide = (p: Plan, inches: number) => setBoxSize(p, 'item', { width: inches * IN })

describe("an Appliance's Doors", () => {
  it('are the usual ones for its kind and width until set, and then stay', () => {
    const fridge = project('fridge').existingPlan
    expect(item(fridge)).not.toHaveProperty('doors')
    expect(doors(fridge)).toBe('pair') // 36" wide
    const narrow = wide(fridge, 28)
    expect(doors(narrow)).toBe('left')
    expect(doors(wide(narrow, 30))).toBe('pair')
    expect(doors(wide(setApplianceDoors(narrow, 'item', 'left'), 30))).toBe('left')
    expect(doors(wide(setApplianceDoors(narrow, 'item', 'right'), 36))).toBe('right')
    expect(doors(setApplianceDoors(setApplianceDoors(fridge, 'item', 'right'), 'item', undefined))).toBe('pair')
    expect(doors(project('microwave').existingPlan)).toBe('left')
  })

  it('are only for a fridge or microwave, and a pair only for a fridge', () => {
    const microwave = project('microwave').existingPlan
    expect(doors(setApplianceDoors(microwave, 'item', 'right'))).toBe('right')
    expect(setApplianceDoors(microwave, 'item', 'pair')).toBe(microwave)
    for (const kind of ['range', 'cooktop', 'wall-oven', 'dishwasher', 'hood'] satisfies ApplianceKind[]) {
      const { existingPlan } = project(kind)
      expect(doors(existingPlan), kind).toBeUndefined()
      expect(setApplianceDoors(existingPlan, 'item', 'left'), kind).toBe(existingPlan)
    }
  })

  it('make no Change or Task, on either plan, and flag nothing done or ordered', () => {
    let doc = editPlan(project('fridge'), 'proposed', (p) => placeElement(p, 'new', 'microwave', { x: 90 * IN, y: 0 }))
    doc = editPurchase(doc, 'add:new', { status: 'ordered' })
    for (const t of tasks(doc)) doc = editTask(doc, t.id, { status: 'done' })
    for (const plan of ['existing', 'proposed'] as const) {
      const after = editPlan(doc, plan, (p) => setApplianceDoors(setApplianceDoors(p, 'new', 'right'), 'item', 'right'))
      expect(changes(after)).toEqual(changes(doc))
      expect(tasks(after)).toEqual(tasks(doc))
      expect(needsAttention(after)).toEqual(needsAttention(doc))
    }
  })

  it('are kept by a duplicate and a replacement, and carry from the Existing Plan where left alone', () => {
    const plan = setApplianceDoors(project('fridge').existingPlan, 'item', 'right')
    expect(doors(duplicateElement(plan, 'item', 'copy'), 'copy')).toBe('right')
    expect(doors(replaceElement(plan, 'item', 'new'), 'new')).toBe('right')
    const correct = (d: ProjectDocument) => doors(proposedPlan(editPlan(d, 'existing', (p) => setApplianceDoors(p, 'item', 'right'))))
    const moved = editPlan(project('fridge'), 'proposed', (p) => moveElement(p, 'item', { x: 160, y: 0 }))
    expect(correct(moved)).toBe('right')
    expect(correct(editPlan(moved, 'proposed', (p) => setApplianceDoors(p, 'item', 'left')))).toBe('left')
  })

  it("don't stop what is on a Wall from being put back on it, or two Walls from being joined", () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(drawWall(p, 'w', at, { x: 100 * IN, y: 0 }), 'w2', { x: 100 * IN, y: 0 }, { x: 200 * IN, y: 0 }), 'item', 'fridge', { x: 150 * IN, y: 18 * IN }))
    const edited = editPlan(doc, 'proposed', (p) => setApplianceDoors(p, 'item', 'right'))
    expect(wallJoins(edited, 'w')).toEqual([{ end: 'end', otherId: 'w2' }])
    expect(doors(proposedPlan(joinWalls(edited, 'w', 'end')))).toBe('right')
    const back = restoreElement(editPlan(doc, 'proposed', (p) => setApplianceDoors(deleteElement(p, 'w2'), 'item', 'right')), 'w2')
    expect(changes(back)).toEqual([])
    expect(item(proposedPlan(back))).toMatchObject({ wall: { wallId: 'w2' }, doors: 'right' })
  })

  it('are checked as a Project is read', () => {
    const file = (kind: ApplianceKind, doors?: unknown) => {
      const doc = project(kind)
      return JSON.parse(JSON.stringify({ ...doc, existingPlan: { ...doc.existingPlan, appliances: [{ ...item(doc.existingPlan), doors }] } }))
    }
    for (const set of ['left', 'right', 'pair']) expect(item(checkProject(file('fridge', set)).existingPlan).doors).toBe(set)
    expect(item(checkProject(file('fridge')).existingPlan)).not.toHaveProperty('doors')
    for (const unknown of ['both', '', null, 1, ['left']]) expect(() => checkProject(file('fridge', unknown)), JSON.stringify(unknown)).toThrow('damaged')
    expect(() => checkProject(file('microwave', 'pair'))).toThrow('damaged')
    expect(() => checkProject(file('range', 'left'))).toThrow('damaged')
  })
})
