import { describe, expect, it } from 'vitest'
import { addPermit } from './permits.ts'
import { editPlan, createProject, drawSpace, drawWall, duplicateProject, moveElement, placeElement, renameProject, setCeilingHeight } from './project.ts'
import { editTask } from './tasks.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'

const IN = 16
let doc = editPlan(createProject('p1', 'Kitchen'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
doc = editPlan(doc, 'existing', (p) => setCeilingHeight(drawSpace(p, 'k', [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 0, y: 120 * IN }], 'Kitchen'), 'k', 90 * IN))
doc = editPlan(doc, 'proposed', (d) => moveElement(d, 's1', { x: 18 * IN, y: 0 }))
doc = addPermit(editTask(doc, 'relocate:s1/Plumber rough-in', { status: 'done', start: '2027-01-04' }), { id: 'pm', type: 'plumbing', fee: 12500, changeIds: ['relocate:s1'] })
doc = { ...doc, contingency: 10 }

describe('JSON export and import', () => {
  it('export then import yields an equal Project document', () => {
    expect(importProject(exportProject(doc))).toEqual(doc)
  })

  it('an invalid file is rejected with a clear error', () => {
    expect(() => importProject('not json')).toThrow('not a JSON file')
    expect(() => importProject('[1, 2]')).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, name: '' }))).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, existingPlan: { walls: 'none' } }))).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, proposedPlan: { walls: [{ length: 3 }] } }))).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, permits: {} }))).toThrow('not a Kitchen Remodel Project')
  })

  it('a file saved before newer Plan fields existed gets their defaults', () => {
    const old = { id: 'p2', name: 'Old', existingPlan: { walls: [{ id: 'w1', start: { x: 0, y: 0 }, length: 160, angle: 0, thickness: 72 }] } }
    expect(importProject(JSON.stringify(old)).existingPlan).toEqual({ ...createProject('', '').existingPlan, walls: [{ ...old.existingPlan.walls[0], loadBearing: false }] })
  })
})

describe('checking a Project document', () => {
  it('a valid document passes unchanged', () => {
    expect(checkProject(doc)).toEqual(doc)
  })

  it('a damaged document is refused', () => {
    const { name: _, ...unnamed } = doc
    expect(() => checkProject(unnamed)).toThrow('damaged')
    expect(() => checkProject({ ...doc, existingPlan: { ...doc.existingPlan, walls: [{ length: 3 }] } })).toThrow('damaged')
    expect(() => checkProject({ ...doc, contingency: -1 })).toThrow('damaged')
    for (const overhang of [-1, 0.5, '24']) expect(() => checkProject({ ...doc, overhang })).toThrow('damaged')
  })

  it('an Overhang is kept, 0" included, and a Project saved without one still loads', () => {
    expect(checkProject({ ...doc, overhang: 0 })).toEqual({ ...doc, overhang: 0 })
    expect(checkProject(doc)).not.toHaveProperty('overhang')
  })
})

it('keeps the Clearance Warnings accepted, in a file and a duplicate, and refuses damaged ones', () => {
  const accepted = { ...doc, acceptedClearances: { 'dishwasher-sink:dw,s': 640 } }
  expect(importProject(exportProject(accepted))).toEqual(accepted)
  expect(duplicateProject(accepted, 'p2', 'Copy').acceptedClearances).toEqual(accepted.acceptedClearances)
  expect(checkProject(doc)).not.toHaveProperty('acceptedClearances')
  for (const acceptedClearances of [[], { a: '40' }, { a: null }]) expect(() => checkProject({ ...doc, acceptedClearances })).toThrow('damaged')
})

describe('managing Projects', () => {
  it('a duplicate copies the whole Project document under a new id and name', () => {
    expect(duplicateProject(doc, 'p2', 'Kitchen (island)')).toEqual({ ...doc, id: 'p2', name: 'Kitchen (island)' })
  })

  it('a Project is renamed, never to a blank name', () => {
    expect(renameProject(doc, '  Galley  ').name).toBe('Galley')
    expect(renameProject(doc, '  ')).toBe(doc)
  })
})
