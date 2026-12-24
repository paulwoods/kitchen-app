import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedQuotes, affectedTasks } from './affected.ts'
import { editPlan, createProject, deleteElement, drawSpace, drawWall, linkUtilityPoint, moveElement, placeElement, setBoxCode, setBoxFinish, setBoxName, setCeilingHeight, setSpaceName } from './project.ts'
import { editPurchase, purchases } from './purchases.ts'
import { acceptQuote, addQuote, addSubcontractor } from './subcontractors.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
// The Existing Plan: a dishwasher with its water supply. The Proposed Plan moves it 30" along and puts a base
// cabinet where it stood. The plumber has roughed in the supply under an accepted Quote, and the cabinet is ordered.
let existing = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'dw', 'dishwasher', { x: 40 * IN, y: 20 * IN }))
existing = editPlan(existing, 'existing', (p) => linkUtilityPoint(placeElement(p, 'ws', 'water-supply', { x: 40 * IN, y: 10 * IN }), 'ws', 'dw'))
let started = editPlan(existing, 'proposed', (d) => placeElement(moveElement(d, 'dw', { x: 30 * IN, y: 0 }), 'c1', 'base-cabinet', { x: 40 * IN, y: 20 * IN }))
const ROUGH_IN = 'relocate:ws/Plumber rough-in'
started = addSubcontractor(started, { id: 'acme', name: 'Acme', contact: '', trades: ['plumber'] })
started = acceptQuote(addQuote(started, { id: 'q1', subcontractorId: 'acme', price: 90000, taskIds: [ROUGH_IN, 'relocate:ws/Plumber finish'] }), 'q1')
started = editTask(started, ROUGH_IN, { status: 'done' })
started = editPurchase(started, 'add:c1', { status: 'ordered', item: 'B30' })
const flags = (doc: typeof started) => ({ tasks: [...affectedTasks(doc)], quotes: [...affectedQuotes(doc)], purchases: [...affectedPurchases(doc)] })
const none = { tasks: [], quotes: [], purchases: [] }

describe('flags when a mid-Project edit affects work', () => {
  it('nothing is flagged while the Changes stand as they were when the work was done', () => {
    expect(flags(started)).toEqual(none)
    expect(flags(editPlan(started, 'proposed', (d) => placeElement(d, 'o1', 'outlet', { x: 100 * IN, y: 60 * IN })))).toEqual(none)
  })

  it('moving the dishwasher after rough-in is done flags the rough-in Task, its Quote, and the ordered cabinet', () => {
    const moved = editPlan(started, 'proposed', (d) => moveElement(moveElement(d, 'dw', { x: 30 * IN, y: 0 }), 'c1', { x: 24 * IN, y: 0 }))
    expect(flags(moved)).toEqual({ tasks: [ROUGH_IN], quotes: ['q1'], purchases: ['add:c1'] })
  })

  it('work whose Change disappeared is flagged, and the ordered Purchase stays listed', () => {
    const undone = editPlan(started, 'proposed', (d) => deleteElement(moveElement(d, 'dw', { x: -30 * IN, y: 0 }), 'c1'))
    expect(flags(undone)).toEqual({ tasks: [ROUGH_IN], quotes: ['q1'], purchases: ['add:c1'] })
    expect(purchases(undone)).toEqual([expect.objectContaining({ changeId: 'add:c1', item: 'B30', status: 'ordered', orphaned: true })])
  })

  it('a Task not done, a Purchase not yet ordered and an unaccepted Quote are not flagged', () => {
    let doc = editPurchase(editTask(started, ROUGH_IN, { status: 'in progress' }), 'add:c1', { status: 'needed' })
    doc = editPlan(doc, 'proposed', (d) => setBoxFinish(moveElement(d, 'dw', { x: 30 * IN, y: 0 }), 'c1', 'walnut'))
    expect(flags(doc)).toEqual(none)
    expect(purchases(editPlan(doc, 'proposed', (d) => deleteElement(d, 'c1')))).toEqual([])
  })

  it('a new Change from the edit generates Tasks and Purchases as usual, and the flagged work is left as it was', () => {
    const doc = editPlan(started, 'proposed', (d) => placeElement(moveElement(d, 'dw', { x: 30 * IN, y: 0 }), 'f1', 'fridge', { x: 130 * IN, y: 60 * IN }))
    expect(purchases(doc).map((p) => p.changeId)).toEqual(['add:c1', 'add:f1'])
    expect(tasks(doc).find((t) => t.id === 'add:f1/Install Fridge')).toBeDefined()
    expect(tasks(doc).find((t) => t.id === ROUGH_IN)?.status).toBe('done')
    expect(doc.quotes).toEqual(started.quotes)
  })
})

it('a done ceiling Task is flagged once the Ceiling Height is altered or set back, not when its Space is renamed or moved', () => {
  const set = (doc: typeof started, which: 'existing' | 'proposed', inches: number) => editPlan(doc, which, (p) => setCeilingHeight(p, 'k', inches * IN))
  const kitchen = editPlan(createProject('p', 'k'), 'existing', (p) => drawSpace(p, 'k', [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 0, y: 120 * IN }], 'Kitchen'))
  const DONE = 'modify:k/Change ceiling'
  const done = editTask(set(set(kitchen, 'existing', 90), 'proposed', 96), DONE, { status: 'done' })
  expect([...affectedTasks(done)]).toEqual([])
  expect([...affectedTasks(editPlan(done, 'proposed', (p) => moveElement(setSpaceName(p, 'k', 'Galley'), 'k', { x: 24 * IN, y: 0 })))]).toEqual([])
  expect([...affectedTasks(set(done, 'proposed', 98))]).toEqual([DONE])
  expect([...affectedTasks(set(done, 'proposed', 90))]).toEqual([DONE])
})

it('nothing is flagged because the server gave the fields back in another order', () => {
  const reversed = (v: unknown): unknown =>
    Array.isArray(v) ? v.map(reversed) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reversed(x)])) : v
  expect(flags(reversed(started) as typeof started)).toEqual(none)
})

describe('a Cabinet Code changed after the Cabinet was ordered and installed', () => {
  const INSTALL = 'add:c1/Install Base'
  const code = (doc: typeof started, text: string) => editPlan(doc, 'proposed', (d) => setBoxCode(d, 'c1', text))
  // The Cabinet ordered and installed, the installer's Quote accepted, with this code at the time.
  const installed = (text: string) => {
    let doc = editPurchase(started, 'add:c1', { status: 'needed' })
    doc = editPurchase(code(doc, text), 'add:c1', { status: 'ordered' })
    doc = acceptQuote(addQuote(doc, { id: 'q2', subcontractorId: 'acme', price: 50000, taskIds: [INSTALL] }), 'q2')
    return editTask(doc, INSTALL, { status: 'done' })
  }
  const flagged = { tasks: [INSTALL], quotes: ['q2'], purchases: ['add:c1'] }

  it('flags them all when it becomes another code or is cleared, until it is put back', () => {
    const b24 = installed('B24')
    expect(flags(b24)).toEqual(none)
    expect(flags(code(b24, 'DB24'))).toEqual(flagged)
    expect(flags(code(b24, ''))).toEqual(flagged)
    expect(flags(code(code(b24, 'DB24'), 'B24'))).toEqual(none)
  })

  // Also what was recorded before there were Cabinet Codes: a blank one is not in the snapshot.
  it('flags nothing when it was blank at the time and is filled in later', () => {
    expect(flags(code(installed(''), 'B24'))).toEqual(none)
  })

  it('still flags any other edit made along with filling it in, but not a new name', () => {
    const filled = code(installed(''), 'B24')
    expect(flags(editPlan(filled, 'proposed', (d) => setBoxFinish(d, 'c1', 'walnut')))).toEqual(flagged)
    expect(flags(editPlan(filled, 'proposed', (d) => setBoxName(d, 'c1', 'Pantry left')))).toEqual(none)
  })
})
