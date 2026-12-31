import { describe, expect, it } from 'vitest'
import { addPermit, permitSuggestions } from './permits.ts'
import { affectedTasks } from './affected.ts'
import { changes } from './changes.ts'
import { editPlan, createProject, deleteElement, drawSpace, drawWall, duplicateProject, linkUtilityPoint, moveElement, placeElement, renameProject, restoreElement, setCeilingHeight, setUtilityPoint, type Plan, type ProjectDocument } from './project.ts'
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
  const accepted = { ...doc, acceptedClearances: { 'dishwasher-sink:dw,s': 640, 'landing-area:s': [288, 144] as [number, number] } }
  expect(importProject(exportProject(accepted)).project).toEqual(accepted)
  expect(duplicateProject(accepted, 'p2', 'Copy').acceptedClearances).toEqual(accepted.acceptedClearances)
  expect(checkProject(doc)).not.toHaveProperty('acceptedClearances')
  for (const acceptedClearances of [[], { a: '40' }, { a: null }, { a: [288] }, { a: ['288', 144] }]) expect(() => checkProject({ ...doc, acceptedClearances })).toThrow('damaged')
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

describe('a Rating saved before Utility Points had volts and amps', () => {
  // An outlet as it was saved then, on the Existing Plan and, if given, the Proposed Plan.
  const outlet = (rating: string, id = 'o1') => ({ id, kind: 'outlet', position: { x: 160, y: 0 }, height: 704, rating })
  const saved = (rating: string, proposed?: string) => {
    const { proposedPlan: _, ...rest } = doc
    const withOutlet = (r: string) => ({ ...doc.existingPlan, utilityPoints: [outlet(r)] })
    return { ...rest, taskOverrides: {}, existingPlan: withOutlet(rating), ...(proposed !== undefined && { proposedPlan: withOutlet(proposed) }) } as ProjectDocument
  }
  const point = (plan: Plan) => plan.utilityPoints[0]
  const read = (rating: string) => {
    const { volts, amps, oldRating, ...rest } = point(importProject(JSON.stringify(saved(rating))).project.existingPlan)
    expect(rest).toEqual({ id: 'o1', kind: 'outlet', position: { x: 160, y: 0 }, height: 704 }) // no `rating` left
    return [volts, amps, oldRating]
  }

  it.each([
    ['120 V 20 A', 120, 20],
    ['240V/50A', 240, 50],
    ['20 amp, 120 volt', 120, 20],
    ['20 amp,120 volt', 120, 20],
    ['50AMPS 240VOLTS', 240, 50],
    ['240V50A', 240, 50],
    ['120VAC, 15 amperes', 120, 15],
    ['20-amp 120-volt', 120, 20],
    ['120 V - 20 A GFCI', 120, 20],
    ['2-pole 240 V 30 A', 240, 30],
    ['120 V 12.5 A', 120, 12.5],
    ['120V.20A', 120, 20],
    ['120V/20A/60Hz', 120, 20],
    ['120V/60Hz/20A', 120, 20],
    ['240V/30A/2P', 240, 30],
  ])('"%s" is read in full, and its text dropped', (rating, volts, amps) => expect(read(rating)).toEqual([volts, amps, undefined]))

  it.each([
    ['20 amp', undefined, 20],
    ['240 V', 240, undefined],
    ['dedicated', undefined, undefined],
    ['120', undefined, undefined],
    ['0 V 20 A', undefined, 20],
    ['1500 VA', undefined, undefined],
    // More than one figure it could be
    ['120/240 V 50 A', undefined, 50],
    ['110-120V 20A', undefined, 20],
    ['120 V 15/20 A', 120, undefined],
    ['120 V 15 or 20 A', 120, undefined],
    ['120V/240V 30A', undefined, 30],
    ['120V or 240', undefined, undefined],
    ['1,200 V 20 A', undefined, 20],
    ['110V-120 20A', undefined, 20],
    ['120V & 240 20A', undefined, 20],
    ['120V/240 for the range', undefined, undefined],
    ['15A, 20', undefined, undefined],
    // Units ahead of their figures
    ['Volts: 120 Amps: 20', undefined, undefined],
    ['V 120 A 20', undefined, undefined],
    ['A: 20 V: 120', undefined, undefined],
    ['#1 Volts: 120 Amps: 20', undefined, undefined],
    ['Ckt 4 Volts 120 Amps 20', undefined, undefined],
  ])('what can\'t be read of "%s" is left blank, and its text kept', (rating, volts, amps) => expect(read(rating)).toEqual([volts, amps, rating]))

  it('is dropped once both volts and amps are filled in, and not before', () => {
    const { existingPlan } = checkProject(saved('dedicated'))
    const half = setUtilityPoint(existingPlan, 'o1', { volts: 240 })
    expect(point(half)).toMatchObject({ volts: 240, oldRating: 'dedicated' })
    const full = setUtilityPoint(half, 'o1', { amps: 50 })
    expect(point(full).oldRating).toBeUndefined()
    expect(point(setUtilityPoint(full, 'o1', { amps: undefined })).oldRating).toBeUndefined()
  })

  it('goes from the Proposed Plan as a Correction fills in what is blank there, and only then', () => {
    const both = checkProject(saved('dedicated', 'dedicated'))
    const correct = (d: ProjectDocument, settings: object) => editPlan(d, 'existing', (p) => setUtilityPoint(p, 'o1', settings))
    const volts = editPlan(both, 'proposed', (p) => setUtilityPoint(p, 'o1', { volts: 240 }))
    expect(point(correct(volts, { amps: 50 }).proposedPlan!)).toEqual({ ...point(both.existingPlan), oldRating: undefined, volts: 240, amps: 50 })
    const cleared = editPlan(checkProject(saved('20 amp', '20 amp')), 'proposed', (p) => setUtilityPoint(p, 'o1', { amps: undefined }))
    expect(point(correct(cleared, { volts: 120 }).proposedPlan!)).toMatchObject({ volts: 120, oldRating: '20 amp' })
  })

  it('does not keep an outlet detached when what it serves is restored', () => {
    const served = editPlan(checkProject(saved('20 amp')), 'existing', (p) => linkUtilityPoint(p, 'o1', 's1'))
    const gone = editPlan(served, 'proposed', (p) => setUtilityPoint(setUtilityPoint(deleteElement(p, 's1'), 'o1', { volts: 120 }), 'o1', { volts: undefined }))
    expect(point(gone.proposedPlan!).servedIds).toBeUndefined()
    expect(point(restoreElement(gone, 's1').proposedPlan!)).toMatchObject({ servedIds: ['s1'], amps: 20 })
    expect(point(restoreElement(gone, 's1').proposedPlan!).oldRating).toBeUndefined()
  })

  it('makes no Change or Permit suggestion by being converted, or by its text going', () => {
    for (const [was, now] of [['120 V 20 A', '120 V 20 A'], ['240V/50A', '240 V 50 A'], ['dedicated', 'dedicated'], ['dedicated', 'GFCI'], ['20 amp', '20 A']]) {
      const converted = checkProject(saved(was, now))
      expect(changes(converted)).toEqual([])
      expect(permitSuggestions(converted)).toEqual([])
    }
    const blank = (d: ProjectDocument) => editPlan(d, 'proposed', (p) => setUtilityPoint(setUtilityPoint(p, 'o1', { volts: 1, amps: 1 }), 'o1', { volts: undefined, amps: undefined }))
    expect(changes(blank(checkProject(saved('dedicated', 'dedicated'))))).toEqual([])
  })

  it('a converted Project converts no further', () => {
    const once = checkProject(saved('20 amp', '240V/50A'))
    expect(checkProject(JSON.parse(JSON.stringify(once)))).toEqual(once)
  })

  it.each(['240V/50A', '50 amp', 'dedicated'])('work done or ordered for a Change to "%s" stays unflagged, and is flagged by a later edit but not by its text going', (rating) => {
    const old = saved('120 V 20 A', rating)
    const snapshot = JSON.stringify(['modify', outlet(rating)])
    const id = 'modify:o1'
    const done = checkProject({ ...old, taskOverrides: { [`${id}/Change Outlet`]: { name: 'Change Outlet', trade: 'electrician', phase: 'rough-in', status: 'done', doneFor: snapshot } }, purchaseDetails: { [id]: { status: 'ordered', orderedFor: snapshot } } })
    expect(changes(done).map((c) => c.id)).toEqual([id])
    expect(affectedTasks(done).size).toBe(0)
    expect(done.purchaseDetails![id].orderedFor).toBe(done.taskOverrides![`${id}/Change Outlet`]!.doneFor)
    expect(done.purchaseDetails![id].orderedFor).not.toContain('ating')
    const edited = editPlan(done, 'proposed', (p) => setUtilityPoint(p, 'o1', { amps: 60 }))
    expect(affectedTasks(edited).size).toBe(1)
    const { oldRating: _, ...bare } = point(done.proposedPlan!)
    expect(affectedTasks({ ...done, proposedPlan: { ...done.proposedPlan!, utilityPoints: [bare] } }).size).toBe(0)
  })
})

describe('a Utility Point saved when it could serve only one item', () => {
  const { proposedPlan: _, ...rest } = doc
  // An outlet as it was saved then, `y` along, serving the sink.
  const outlet = (y: number) => ({ id: 'o1', kind: 'outlet', position: { x: 160, y }, height: 704, volts: 120, amps: 20, servedId: 's1' })
  const plan = (y: number) => ({ ...doc.existingPlan, utilityPoints: [outlet(y)] })
  const saved = (y: number, records: object = {}) => ({ ...rest, taskOverrides: {}, existingPlan: plan(0), proposedPlan: plan(y), ...records })

  it('keeps its link on both plans, with no Change, and converts no further', () => {
    const once = checkProject(saved(0))
    for (const p of [once.existingPlan, once.proposedPlan!]) {
      expect(p.utilityPoints[0].servedIds).toEqual(['s1'])
      expect(p.utilityPoints[0]).not.toHaveProperty('servedId')
    }
    expect(changes(once)).toEqual([])
    expect(checkProject(JSON.parse(JSON.stringify(once)))).toEqual(once)
  })

  it('leaves work done or ordered for its Change unflagged', () => {
    const snapshot = JSON.stringify(['relocate', outlet(320)])
    const id = 'relocate:o1'
    const done = checkProject(saved(320, {
      taskOverrides: { [`${id}/Electrician rough-in`]: { name: 'Electrician rough-in', trade: 'electrician', phase: 'rough-in', status: 'done', doneFor: snapshot } },
      purchaseDetails: { [id]: { status: 'ordered', orderedFor: snapshot } },
    }))
    expect(changes(done).map((c) => c.id)).toEqual([id])
    expect(affectedTasks(done).size).toBe(0)
    expect(done.purchaseDetails![id].orderedFor).toBe(done.taskOverrides![`${id}/Electrician rough-in`]!.doneFor)
    expect(affectedTasks(editPlan(done, 'proposed', (p) => moveElement(p, 'o1', { x: 160, y: 0 }))).size).toBe(1)
  })

  it('is refused if its list of links is damaged', () => {
    const damaged = { ...doc, existingPlan: { ...doc.existingPlan, utilityPoints: [{ ...outlet(0), servedIds: 's1' }] } }
    expect(() => checkProject(damaged)).toThrow('damaged')
  })
})

describe('Measurements in a Project document', () => {
  const doc = createProject('p', 'Kitchen')
  const on = { id: 'w', of: 'w' }
  const measurement = (from: unknown, rest: object = {}) => ({ ...doc, measurements: [{ id: 'm', page: 'proposed', from, to: { at: { x: 0, y: 16 } }, ...rest }] }) as ProjectDocument

  it('survive an export and import, with the pages that hide them', () => {
    for (const from of [{ at: { x: 1, y: 2 } }, { on, corner: 0 }, { on: { id: 'w@was' }, edge: 2, off: 'middle' }, { on, edge: 2, off: 48, far: true }, { crossing: [{ on, edge: 1 }, { on, edge: 0 }] }]) {
      const saved = { ...measurement(from), measurementsHidden: ['existing'] } as ProjectDocument
      expect(importProject(exportProject(saved)).project).toEqual(saved)
    }
    expect(checkProject(doc)).not.toHaveProperty('measurements') // saved before there were any
    const moved = measurement({ on, corner: 0 }, { offset: -160 })
    expect(importProject(exportProject(moved)).project).toEqual(moved)
  })

  it('are refused if damaged', () => {
    const damaged = [undefined, {}, { at: { x: 'a', y: 0 } }, { on, corner: -1 }, { on: {}, corner: 0 }, { on, edge: 0, off: 'end' }, { on, edge: 0 }, { crossing: [{ on, edge: 1 }] }]
    for (const from of damaged) expect(() => checkProject(measurement(from)), JSON.stringify(from)).toThrow('damaged')
    expect(() => checkProject(measurement({ at: { x: 0, y: 0 } }, { page: 'elevations' }))).toThrow('damaged')
    for (const offset of ['16', null, Infinity]) expect(() => checkProject(measurement({ at: { x: 0, y: 0 } }, { offset }))).toThrow('damaged')
    expect(() => checkProject({ ...doc, measurementsHidden: 'existing' })).toThrow('damaged')
  })
})

describe('moved lengths in a Project document', () => {
  const doc = createProject('p', 'Kitchen')
  const moved = (m: object) => ({ ...doc, movedLengths: [{ page: 'proposed', on: { id: 'w', of: 'w' }, side: -1, off: 160, ...m }] }) as ProjectDocument

  it('survive an export and import', () => {
    for (const m of [{}, { on: { id: 'w@was' } }, { side: 1, off: -48 }]) expect(importProject(exportProject(moved(m))).project).toEqual(moved(m))
    expect(checkProject(doc)).not.toHaveProperty('movedLengths') // saved before there were any
  })

  it('are refused if damaged', () => {
    for (const m of [{ page: 'elevations' }, { on: {} }, { on: undefined }, { side: 0 }, { off: '16' }, { off: null }, { off: Infinity }]) expect(() => checkProject(moved(m)), JSON.stringify(m)).toThrow('damaged')
    expect(() => checkProject({ ...doc, movedLengths: {} })).toThrow('damaged')
  })
})
