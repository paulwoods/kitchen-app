import { describe, expect, it } from 'vitest'
import { addPermit } from './permits.ts'
import { editPlan, createProject, drawSpace, drawWall, duplicateProject, moveElement, placeElement, renameProject, setCeilingHeight } from './project.ts'
import { addPunchItem, addTask, editTask } from './tasks.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'

const IN = 16
let doc = editPlan(createProject('p1', 'Kitchen'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
doc = editPlan(doc, 'existing', (p) => setCeilingHeight(drawSpace(p, 'k', [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 0, y: 120 * IN }], 'Kitchen'), 'k', 90 * IN))
doc = editPlan(doc, 'proposed', (d) => moveElement(d, 's1', { x: 18 * IN, y: 0 }))
doc = addPermit(editTask(doc, 'relocate:s1/Plumber rough-in', { status: 'done', start: '2027-01-04' }), { id: 'pm', type: 'plumbing', fee: 12500, changeIds: ['relocate:s1'] })
doc = { ...doc, contingency: 10 }

describe('JSON export and import', () => {
  it('export then import yields an equal Project document', () => {
    expect(importProject(exportProject(doc)).project).toEqual(doc)
  })

  it('an invalid file is rejected with a clear error', () => {
    expect(() => importProject('not json')).toThrow('not a JSON file')
    expect(() => importProject('[1, 2]')).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, name: '' }))).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, existingPlan: { walls: 'none' } }))).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, proposedPlan: { walls: [{ length: 3 }] } }))).toThrow('not a Kitchen Remodel Project')
    expect(() => importProject(JSON.stringify({ ...doc, permits: {} }))).toThrow('not a Kitchen Remodel Project')
  })

  const receipt = { record: 'permit:pm', name: 'receipt.pdf', type: 'application/pdf', added: '2027-01-04T10:20:30.456Z', size: 8, bytes: 'JVBERi0xLjQ=' }

  it('a Project with Attachments comes back with them beside it, never in it', () => {
    const wall = { ...receipt, record: 'task:manual:1', name: 'wall.jpg', type: 'image/jpeg' }
    expect(importProject(exportProject(doc, [receipt, wall]))).toEqual({ project: doc, attachments: [receipt, wall], damaged: [] })
  })

  it('a file without Attachments is the Project document alone, and has none to add', () => {
    expect(JSON.parse(exportProject(doc))).toEqual(doc)
    expect(importProject(exportProject(doc))).toEqual({ project: doc, attachments: [], damaged: [] })
  })

  it('a damaged Attachment is named, and the Project and the others still come in', () => {
    const file = (attachments: unknown) => JSON.stringify({ project: doc, attachments })
    const bad = [{ ...receipt, bytes: undefined }, { ...receipt, added: 'some day' }, { ...receipt, record: '' }, { ...receipt, name: 7 }, { ...receipt, name: ' ' }, null]
    expect(importProject(file([...bad, receipt]))).toEqual({ project: doc, attachments: [receipt], damaged: ['receipt.pdf', 'receipt.pdf', 'receipt.pdf', 'one with no name', 'one with no name', 'one with no name'] })
    expect(importProject(file('gone'))).toEqual({ project: doc, attachments: [], damaged: ['one with no name'] })
    expect(() => importProject(JSON.stringify({ project: { ...doc, name: '' }, attachments: [receipt] }))).toThrow('not a Kitchen Remodel Project')
  })

  it('a file saved before newer Plan fields existed gets their defaults', () => {
    const old = { id: 'p2', name: 'Old', existingPlan: { walls: [{ id: 'w1', start: { x: 0, y: 0 }, length: 160, angle: 0, thickness: 72 }] } }
    expect(importProject(JSON.stringify(old)).project.existingPlan).toEqual({ ...createProject('', '').existingPlan, walls: [{ ...old.existingPlan.walls[0], loadBearing: false }] })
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
  expect(importProject(exportProject(accepted)).project).toEqual(accepted)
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

it('keeps Punch Items, in a file and a duplicate, and refuses damaged ones', () => {
  const id = 'manual:a'
  const punched = addPunchItem(doc, 'a', { name: 'Door rubs', trade: 'framer', subcontractorId: 'ann', end: '2027-02-01', about: ['s1', 'k'] })
  expect(importProject(exportProject(punched)).project).toEqual(punched)
  expect(duplicateProject(punched, 'p2', 'Copy').taskOverrides).toEqual(punched.taskOverrides)
  const saved = punched.taskOverrides![id]!
  for (const wrong of [{ about: 's1' }, { about: [7] }, { punch: 'yes' }, { phase: 'demo' }, { status: 'blocked' }, { start: '2027-01-01' }, { end: 7 }])
    expect(() => checkProject({ ...punched, taskOverrides: { [id]: { ...saved, ...wrong } } }), JSON.stringify(wrong)).toThrow('damaged')
  expect(() => checkProject({ ...punched, taskOverrides: { 'relocate:s1/Plumber finish': saved } })).toThrow('damaged') // never from a Change
  const deleted = addTask({ ...doc, taskOverrides: { 'relocate:s1/Inspection': null } }, 'b', { name: 'Paint', trade: 'painter', phase: 'demo', status: 'blocked', start: '2027-01-01' })
  expect(checkProject(deleted)).toEqual(deleted)
})
