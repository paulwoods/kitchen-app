import { describe, expect, it } from 'vitest'
import { addPermit, deletePermit } from './permits.ts'
import { needsAttention } from './attention.ts'
import { createProject, deleteElement, drawWall, duplicateProject, editPlan, moveElement, placeElement, setWallLoadBearing, type ProjectDocument } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { addPunchItem, addTask, addWait, deleteTask, editTask, inspectionTaskId, keepTask, mayWaitOn, moveOffer, moveWaiting, phaseOrderWarnings, removeWait, tasks, waitWarnings, waitsOn } from './tasks.ts'

const IN = 16
const wall = (loadBearing: boolean) => editPlan(createProject('p', 'k'), 'existing', (p) => setWallLoadBearing(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'w1', loadBearing))
const drop = (doc: ProjectDocument) => editPlan(doc, 'proposed', (d) => deleteElement(d, 'w1'))
// A load-bearing Wall taken out, and the same with a Permit covering it.
const removed = drop(wall(true))
const permitted = addPermit(removed, { id: 'pm', type: 'building', changeIds: ['remove:w1'] })
const ROUGH = inspectionTaskId('pm', 'rough-in')
const W = (step: string) => `remove:w1/${step}`
const byHand = (doc: ProjectDocument, ...ids: string[]) => ids.reduce((d, id) => addTask(d, id, { name: id, trade: 'owner-builder', phase: 'planning' }), doc)
// Each Task with what it waits on, by name; those that wait on nothing left out.
const said = (doc: ProjectDocument) => Object.fromEntries([...waitsOn(doc)].filter(([, on]) => on.length).map(([id, on]) => [id.replace(/^(remove:w1\/|manual:)/, ''), on.map((t) => t.name)]))
const dates = (doc: ProjectDocument, id: string) => {
  const t = tasks(doc).find((x) => x.id === id)!
  return [t.start, t.end]
}

describe('automatic links', () => {
  const CHAIN = {
    Permit: ['Structural engineer'], 'Remove Wall': ['Permit'], Framing: ['Remove Wall'], Inspection: ['Framing'], 'Close up': ['Inspection'], Finish: ['Close up'],
  }
  it('make each step of a Change wait on the step before it', () => {
    expect(said(removed)).toEqual(CHAIN)
  })

  it("make a Permit's rough-in Inspection wait on the rough-in it covers, and the close-up wait on that Inspection", () => {
    expect(said(permitted)).toEqual({ ...CHAIN, [ROUGH]: ['Framing'], 'Close up': ['Inspection', 'Building rough-in inspection'] })
    expect(said(deletePermit(permitted, 'pm'))).toEqual(CHAIN)
  })

  it('join up across a Task deleted before there were links', () => {
    expect(said({ ...removed, taskOverrides: { [W('Framing')]: null, [W('Inspection')]: null } })['Close up']).toEqual(['Remove Wall'])
  })

  it('are left out where they would complete a loop', () => {
    const doc = editTask(permitted, W('Finish'), { phase: 'rough-in' }) // so the Inspection would wait on Finish, and Finish on it
    expect(said(doc)[ROUGH]).toEqual(['Framing'])
    const unlinked = addWait(removeWait(removed, W('Close up'), W('Inspection')), W('Framing'), W('Close up'))
    const covered = addPermit(unlinked, { id: 'pm', type: 'building', changeIds: ['remove:w1'] })
    expect(said(covered)['Close up']).toEqual(['Building rough-in inspection'])
    expect(said(covered)[ROUGH]).toBeUndefined()
  })
})

describe("the Owner-Builder's own links", () => {
  it('are added and removed, and a removed automatic one stays removed', () => {
    const added = addWait(byHand(removed, 'a'), W('Framing'), 'manual:a')
    expect(said(added).Framing).toEqual(['Remove Wall', 'a'])
    expect(said(removeWait(added, W('Framing'), 'manual:a')).Framing).toEqual(['Remove Wall'])
    const cut = removeWait(removed, W('Framing'), W('Remove Wall'))
    expect(said(cut).Framing).toBeUndefined()
    expect(said(importProject(exportProject(duplicateProject(cut, 'q', 'copy'))).project).Framing).toBeUndefined()
    expect(said(addWait(cut, W('Framing'), W('Remove Wall'))).Framing).toEqual(['Remove Wall'])
  })

  it('never make a loop, directly or through others, nor link a Task to itself, a missing one or a Punch Item', () => {
    let doc = addPunchItem(byHand(createProject('p', 'k'), 'a', 'b', 'c'), 'fix', { name: 'fix', trade: 'painter' })
    doc = addWait(addWait(doc, 'manual:b', 'manual:a'), 'manual:c', 'manual:b')
    for (const [id, on] of [['a', 'b'], ['a', 'c'], ['a', 'a'], ['a', 'gone'], ['a', 'fix'], ['fix', 'a'], ['b', 'a']]) expect(addWait(doc, `manual:${id}`, `manual:${on}`), `${id} on ${on}`).toBe(doc)
    expect(mayWaitOn(doc, 'manual:a')).toEqual([])
    expect(mayWaitOn(doc, 'manual:c').map((t) => t.name)).toEqual(['a'])
  })

  it('in a loop in a file are cut where the loop closes', () => {
    const doc = byHand(createProject('p', 'k'), 'a', 'b')
    const waits = (id: string) => ({ ...doc.taskOverrides![`manual:${id}`]!, waits: { [`manual:${id === 'a' ? 'b' : 'a'}`]: true } })
    expect(said({ ...doc, taskOverrides: { 'manual:a': waits('a'), 'manual:b': waits('b') } })).toEqual({ a: ['b'] })
  })

  it('must be a list of yes or no in a file', () => {
    const doc = byHand(createProject('p', 'k'), 'a')
    for (const waits of [['manual:b'], { 'manual:b': 'yes' }, null]) {
      const bad = { ...doc, taskOverrides: { 'manual:a': { ...doc.taskOverrides!['manual:a'], waits } } } as unknown as ProjectDocument
      expect(() => importProject(exportProject(bad)), JSON.stringify(waits)).toThrow()
    }
  })
})

describe('deleting a Task', () => {
  it('makes those that waited on it wait on what it waited on', () => {
    expect(said(deleteTask(removed, W('Framing'))).Inspection).toEqual(['Remove Wall'])
    let doc = addWait(addWait(byHand(removed, 'a', 'b', 'c'), 'manual:b', 'manual:a'), 'manual:b', W('Finish'))
    doc = deleteTask(addWait(doc, 'manual:c', 'manual:b'), 'manual:b')
    expect(said(doc).c).toEqual(['Finish', 'a'])
  })

  it('stores nothing of the others while the links are automatic, so they still go with their Change', () => {
    expect(deleteTask(permitted, W('Framing')).taskOverrides).toEqual({ [W('Framing')]: null })
  })

  it('brings back no link that was removed', () => {
    const cut = removeWait(removed, W('Inspection'), W('Framing'))
    expect(said(deleteTask(cut, W('Framing'))).Inspection).toBeUndefined()
    expect(said(deleteTask(removeWait(removed, W('Framing'), W('Remove Wall')), W('Framing'))).Inspection).toBeUndefined()
  })
})

describe('keeping an Orphaned Task', () => {
  // Put back the Wall: the Change goes, and of its Tasks those the Owner-Builder edited stay, Orphaned.
  const orphans = (doc: ProjectDocument, ...steps: string[]) => ({ ...steps.reduce((d, s) => editTask(d, W(s), { status: 'blocked' }), doc), proposedPlan: wall(true).existingPlan })

  it('finds them still waiting on each other as their Change had them, and leaves them so', () => {
    const gone = orphans(removed, 'Finish', 'Framing', 'Inspection')
    expect(tasks(gone).every((t) => t.orphaned)).toBe(true)
    const LINKS = { Inspection: ['Framing'], Finish: ['Inspection'] } // Close up, never edited, went with the Change
    expect(said(gone)).toEqual(LINKS)
    expect(said(keepTask(keepTask(keepTask(gone, W('Framing')), W('Inspection')), W('Finish')))).toEqual({ [W('Inspection')]: ['Framing'], [W('Finish')]: ['Inspection'] })
  })

  it('finds a link the Owner-Builder removed still removed, even one to a Task gone since', () => {
    expect(said(orphans(removeWait(removed, W('Finish'), W('Close up')), 'Framing', 'Finish'))).toEqual({})
  })

  it('keeps its links in both directions, under its new id', () => {
    let doc = byHand(permitted, 'a', 'b')
    doc = addWait(addWait(doc, W('Framing'), 'manual:a'), 'manual:b', W('Framing'))
    doc = editPlan(doc, 'proposed', () => doc.existingPlan)
    expect(said(doc)).toMatchObject({ Framing: ['a'], b: ['Framing'], [ROUGH]: ['Framing'] })
    const kept = keepTask(doc, W('Framing'))
    expect(waitsOn(kept).get(`manual:${W('Framing')}`)?.map((t) => t.name)).toEqual(['a'])
    expect(waitsOn(kept).get('manual:b')?.map((t) => t.id)).toEqual([`manual:${W('Framing')}`])
    expect(waitsOn(kept).get(ROUGH)?.map((t) => t.id)).toEqual([`manual:${W('Framing')}`])
    // The Change made again makes a new Task, which those that waited on the kept one don't wait on.
    expect(waitsOn(drop(kept)).get('manual:b')?.map((t) => t.id)).toEqual([`manual:${W('Framing')}`])
  })
})

describe('the warning', () => {
  const on = (doc: ProjectDocument, step: string, start?: string, end?: string) => editTask(doc, W(step), { start, end })
  const warned = (doc: ProjectDocument) => [...waitWarnings(doc)].map(([id, all]) => `${id} < ${all.map((t) => t.name)}`)

  it('is for a Task that starts before one it waits on ends, or starts if that has no end', () => {
    const doc = on(removed, 'Remove Wall', '2027-03-01', '2027-03-05')
    expect(warned(on(doc, 'Framing', '2027-03-04'))).toEqual([`${W('Framing')} < Remove Wall`])
    expect(needsAttention(on(doc, 'Framing', '2027-03-04')).filter((p) => p.why === 'early').map((p) => p.id)).toEqual([W('Framing')])
    expect(warned(on(doc, 'Framing', '2027-03-05'))).toEqual([])
    expect(warned(on(on(removed, 'Remove Wall', '2027-03-01'), 'Framing', '2027-02-28'))).toEqual([`${W('Framing')} < Remove Wall`])
    expect(warned(on(removed, 'Framing', '2027-02-28'))).toEqual([])
  })

  it('takes the place of the Phase-order warning for the same two Tasks only', () => {
    let doc = on(on(removed, 'Remove Wall', '2027-03-10'), 'Framing', '2027-03-08')
    expect([...phaseOrderWarnings(doc)]).toEqual([])
    doc = on(doc, 'Permit', '2027-03-09')
    expect([...phaseOrderWarnings(doc)].map(([id, t]) => [id, t.name])).toEqual([[W('Framing'), 'Permit']])
  })
})

describe("changing a Task's dates", () => {
  const A = 'manual:a'
  const set = (doc: ProjectDocument, id: string, start?: string, end?: string, status?: 'done' | 'in progress') => editTask(doc, id, { start, end, ...(status && { status }) })
  const offered = (doc: ProjectDocument, change: { start?: string; end?: string }) => moveOffer(doc, editTask(doc, A, change), A)

  it('moves its end with its start, but not its start with its end', () => {
    const doc = set(byHand(createProject('p', 'k'), 'a'), A, '2027-03-01', '2027-03-04')
    expect(dates(editTask(doc, A, { start: '2027-03-06' }), A)).toEqual(['2027-03-06', '2027-03-09'])
    expect(dates(editTask(doc, A, { end: '2027-03-08' }), A)).toEqual(['2027-03-01', '2027-03-08'])
    expect(dates(editTask(doc, A, { start: undefined }), A)).toEqual([undefined, '2027-03-04'])
    expect(dates(editTask(set(doc, A, undefined, '2027-03-04'), A, { start: '2027-03-06' }), A)).toEqual(['2027-03-06', '2027-03-04'])
    expect(dates(editTask(doc, A, { start: '9999-12-31' }), A)).toEqual(['9999-12-31', '2027-03-04']) // no such end to move to
  })

  // a <- b <- c <- d and a <- d, by two paths; b is done and c has no dates.
  let doc = byHand(createProject('p', 'k'), 'a', 'b', 'c', 'd', 'e', 'other')
  for (const [id, on] of ['ba', 'cb', 'dc', 'da', 'ea']) doc = addWait(doc, `manual:${id}`, `manual:${on}`)
  doc = set(set(doc, A, '2027-03-01', '2027-03-04'), 'manual:b', '2027-03-05', '2027-03-06', 'done')
  doc = set(set(set(doc, 'manual:d', '2027-03-28', '2027-03-30'), 'manual:e', '2027-04-01'), 'manual:other', '2027-04-01')

  it('offers to move every Task that waits on it, directly or not, by as many days', () => {
    expect(offered(doc, { start: '2027-03-06' })).toEqual({ days: 5, count: 2 })
    expect(offered(doc, { end: '2027-03-02' })).toEqual({ days: -2, count: 2 })
    const moved = moveWaiting(doc, A, 5)
    expect(['b', 'c', 'd', 'e', 'other'].map((id) => dates(moved, `manual:${id}`))).toEqual([
      ['2027-03-05', '2027-03-06'], [undefined, undefined], ['2027-04-02', '2027-04-04'], ['2027-04-06', undefined], ['2027-04-01', undefined],
    ])
    expect(dates(moveWaiting(doc, A, -2), 'manual:d')).toEqual(['2027-03-26', '2027-03-28'])
  })

  it('makes no offer for a date set first or cleared, nor when nothing can move', () => {
    expect(offered(doc, { end: undefined })).toBeUndefined()
    expect(offered(doc, { start: undefined })).toBeUndefined()
    const started = set(doc, A, '2027-03-01')
    expect(offered(started, { end: '2027-03-08' })).toBeUndefined()
    expect(offered(started, { start: '2027-03-02' })).toEqual({ days: 1, count: 2 }) // its start counts while it has no end
    expect(offered(set(set(doc, 'manual:d'), 'manual:e', '2027-04-01', undefined, 'in progress'), { start: '2027-03-06' })).toBeUndefined()
  })

  it('leaves alone a Task whose date would run past the calendar', () => {
    const late = set(doc, 'manual:d', '9999-12-28', '9999-12-30')
    expect(offered(late, { start: '2027-03-06' })).toEqual({ days: 5, count: 1 })
    expect(dates(moveWaiting(late, A, 5), 'manual:d')).toEqual(['9999-12-28', '9999-12-30'])
  })
})

it('a relocated sink with no Permit links its own steps only', () => {
  const sink = editPlan(wall(false), 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
  const doc = drop(editPlan(sink, 'proposed', (d) => moveElement(d, 's1', { x: 18 * IN, y: 0 })))
  expect([...waitsOn(doc)].flatMap(([id, on]) => on.map((t) => `${id} < ${t.id}`))).toEqual([
    'remove:w1/Close up < remove:w1/Remove Wall', 'remove:w1/Finish < remove:w1/Close up',
    'relocate:s1/Inspection < relocate:s1/Plumber rough-in', 'relocate:s1/Plumber finish < relocate:s1/Inspection',
  ])
})
