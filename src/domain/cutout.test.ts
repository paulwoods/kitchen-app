import { describe, expect, it } from 'vitest'
import { cutoutText } from '../wording.ts'
import { needsAttention } from './attention.ts'
import { changes } from './changes.ts'
import {
  createProject, deleteElement, drawWall, duplicateElement, editPlan, joinWalls, moveElement, placeElement, proposedPlan, replaceElement, restoreElement, servedElements, setCutout, setHookups, wallJoins,
  type ApplianceKind, type FixtureKind, type Plan, type ProjectDocument,
} from './project.ts'
import { checkProject } from './projectFile.ts'
import { editPurchase, purchases } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
const at = { x: 0, y: 0 }
const CUTOUT = { width: 28.5 * IN, height: 4 * IN, depth: 20.5 * IN }
const OTHER = { width: 27 * IN }
const HOOKUPS = { volts: 240, amps: 40 }
const project = (kind: ApplianceKind | FixtureKind) => editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(p, 'item', kind, at))
const item = (p: Plan, id = 'item') => servedElements(p).find((b) => b.id === id)!
const given = (kind: ApplianceKind | FixtureKind, cutout = CUTOUT) => setCutout(project(kind).existingPlan, 'item', cutout)

describe('a cutout', () => {
  it.each(['cooktop', 'wall-oven', 'microwave', 'dishwasher', 'fridge', 'sink'] as const)('is for a %s, and leaves its size alone', (kind) => {
    const was = item(project(kind).existingPlan)
    expect(was.cutout).toBeUndefined()
    expect(item(given(kind))).toEqual({ ...was, cutout: CUTOUT })
  })

  it.each(['range', 'hood', 'faucet', 'base-cabinet'] as const)('is not for a %s', (kind) => {
    const plan = placeElement(createProject('p', 'k').existingPlan, 'item', kind, at)
    expect(setCutout(plan, 'item', CUTOUT)).toBe(plan)
  })

  it('has each length given or cleared on its own, and only positive ones', () => {
    const plan = given('cooktop')
    expect(item(setCutout(plan, 'item', { ...CUTOUT, height: undefined })).cutout).toEqual({ width: 28.5 * IN, depth: 20.5 * IN })
    expect(item(setCutout(plan, 'item', { width: undefined })).cutout).toBeUndefined()
    for (const bad of [0, -1, NaN, Infinity]) expect(setCutout(plan, 'item', { width: bad })).toBe(plan)
  })

  it('makes no Change, and flags no done Task or ordered Purchase', () => {
    let doc = editPlan(project('sink'), 'proposed', (p) => placeElement(p, 'new', 'cooktop', { x: 90 * IN, y: 0 }))
    doc = editPurchase(doc, 'add:new', { status: 'ordered' })
    for (const t of tasks(doc)) doc = editTask(doc, t.id, { status: 'done' })
    const after = editPlan(doc, 'proposed', (p) => setCutout(setCutout(p, 'new', CUTOUT), 'item', CUTOUT))
    expect(changes(after)).toEqual(changes(doc))
    expect(needsAttention(after)).toEqual(needsAttention(doc))
  })

  it('is cleared by a replacement, which keeps the Hookups, while a duplicate keeps both', () => {
    const plan = setHookups(given('cooktop'), 'item', HOOKUPS)
    const replacement = item(replaceElement(plan, 'item', 'new'), 'new')
    expect(replacement.hookups).toEqual(HOOKUPS)
    expect(replacement).not.toHaveProperty('cutout')
    expect(item(duplicateElement(plan, 'item', 'copy'), 'copy')).toMatchObject({ cutout: CUTOUT, hookups: HOOKUPS })
  })

  it('carries from the Existing Plan into the Proposed Plan where it was left alone there, but never to a replacement', () => {
    const correct = (d: ProjectDocument) => proposedPlan(editPlan(d, 'existing', (p) => setCutout(p, 'item', CUTOUT)))
    const moved = editPlan(project('cooktop'), 'proposed', (p) => moveElement(p, 'item', { x: 160, y: 0 }))
    expect(item(correct(moved)).cutout).toEqual(CUTOUT)
    expect(item(correct(editPlan(moved, 'proposed', (p) => setCutout(p, 'item', OTHER)))).cutout).toEqual(OTHER)
    const replaced = editPlan(project('cooktop'), 'proposed', (p) => replaceElement(p, 'item', 'new'))
    expect(item(correct(replaced), 'new').cutout).toBeUndefined()
    expect(item(correct(editPlan(replaced, 'proposed', (p) => setCutout(p, 'new', OTHER))), 'new').cutout).toEqual(OTHER)
  })

  // Postgres keeps a saved Project's fields in an order of its own, shorter names first.
  it('carries once saved and typed again', () => {
    const saved = (p: Plan) => ({ ...p, appliances: p.appliances.map((a) => ({ ...a, cutout: { depth: CUTOUT.depth, width: CUTOUT.width, height: CUTOUT.height } })) })
    const plan = saved(given('cooktop'))
    const retyped = editPlan({ ...project('cooktop'), existingPlan: plan, proposedPlan: plan }, 'proposed', (p) => setCutout(setCutout(p, 'item', OTHER), 'item', CUTOUT))
    expect(item(proposedPlan(editPlan(retyped, 'existing', (p) => setCutout(p, 'item', OTHER)))).cutout).toEqual(OTHER)
    expect(proposedPlan(editPlan(retyped, 'existing', (p) => deleteElement(p, 'item'))).appliances).toEqual([])
  })

  it("doesn't stop what is on a Wall from being put back on it, or two Walls from being joined", () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(drawWall(p, 'w', at, { x: 100 * IN, y: 0 }), 'w2', { x: 100 * IN, y: 0 }, { x: 200 * IN, y: 0 }), 'item', 'dishwasher', { x: 150 * IN, y: 15 * IN }))
    const edited = editPlan(doc, 'proposed', (p) => setCutout(p, 'item', CUTOUT))
    expect(wallJoins(edited, 'w')).toEqual([{ end: 'end', otherId: 'w2' }])
    expect(item(proposedPlan(joinWalls(edited, 'w', 'end'))).cutout).toEqual(CUTOUT)
    const back = restoreElement(editPlan(doc, 'proposed', (p) => setCutout(deleteElement(p, 'w2'), 'item', CUTOUT)), 'w2')
    expect(changes(back)).toEqual([])
    expect(item(proposedPlan(back))).toMatchObject({ wall: { wallId: 'w2' }, cutout: CUTOUT })
  })

  it('is on the Purchase of its item, and no other', () => {
    const doc = editPlan(createProject('p', 'k'), 'proposed', (p) => placeElement(setCutout(placeElement(p, 'a', 'cooktop', at), 'a', CUTOUT), 'b', 'sink', { x: 900, y: 0 }))
    expect(purchases(doc).map((p) => [p.id, p.cutout])).toEqual([['add:a', CUTOUT], ['add:b', undefined]])
  })

  it('is told by only the lengths given', () => {
    expect(cutoutText(CUTOUT)).toBe('28\u00a01/2"\u00a0wide, 4"\u00a0high, 20\u00a01/2"\u00a0deep')
    expect(cutoutText({ depth: 21 * IN })).toBe('21"\u00a0deep')
    expect(cutoutText()).toBe('')
  })

  it('is checked as a Project is read', () => {
    const file = (kind: string, cutout: unknown) => {
      const doc = project('cooktop')
      return { ...doc, existingPlan: { ...doc.existingPlan, appliances: [{ ...doc.existingPlan.appliances[0], kind, cutout }] } }
    }
    expect(item(checkProject(file('cooktop', OTHER)).existingPlan).cutout).toEqual(OTHER)
    for (const cutout of [[], 'x', null, { width: '28' }, { width: 0 }, { height: -16 }, { depth: null }]) expect(() => checkProject(file('cooktop', cutout)), JSON.stringify(cutout)).toThrow('damaged')
    expect(() => checkProject(file('range', OTHER))).toThrow('damaged')
  })
})
