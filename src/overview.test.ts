import { describe, expect, it } from 'vitest'
import { addPermit, decidePermit, recordInspection } from './domain/permits.ts'
import { createProject, deleteElement, drawWall, editPlan, moveElement, placeElement } from './domain/project.ts'
import { editPurchase } from './domain/purchases.ts'
import { acceptQuote, addQuote, addSubcontractor } from './domain/subcontractors.ts'
import { deleteTask, editTask, inspectionTaskId } from './domain/tasks.ts'
import { attentionLines, summary } from './overview.ts'

const IN = 16
// The Proposed Plan removes a Wall and adds a fridge.
let start = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }))
start = editPlan(start, 'proposed', (p) => placeElement(deleteElement(p, 'w'), 'f', 'fridge', { x: 40 * IN, y: 40 * IN }))
const decided = decidePermit(start, 'remove:w', 'dismissed')
const [INSTALL, REMOVE, CLOSE_UP] = ['add:f/Install Fridge', 'remove:w/Remove Wall', 'remove:w/Close up']
const permitted = addPermit(decided, { id: 'pm', type: 'building', number: 'B-17', changeIds: ['remove:w'] })

describe('each line of Needs attention', () => {
  it('is none for a Project with nothing wrong', () => {
    expect(attentionLines(decided)).toEqual([])
  })

  it('says what an edit made wrong as its own screen does, and links there', () => {
    let doc = addSubcontractor(decided, { id: 'acme', name: 'Acme', contact: '', trades: ['appliance installer'] })
    doc = acceptQuote(addQuote(doc, { id: 'q', subcontractorId: 'acme', price: 10000, taskIds: [INSTALL] }), 'q')
    doc = editPurchase(editTask(doc, INSTALL, { status: 'done' }), 'add:f', { status: 'ordered' })
    const moved = editPlan(doc, 'proposed', (p) => moveElement(p, 'f', { x: 24 * IN, y: 0 }))
    expect(attentionLines(moved)).toEqual([
      { serious: true, name: 'Install Fridge', text: 'Done, but its Change has changed since: this work may be wrong now.', screen: 'tasks', search: '?attention=yes' },
      { serious: true, name: 'Quote: Acme, $100.00', text: 'Covers done work the Proposed Plan has since changed: renegotiate?', screen: 'subcontractors', search: '' },
      { serious: true, name: 'Fridge', text: 'Its Change has changed since it was ordered: cancel or return it?', screen: 'purchases', search: '?attention=yes' },
    ])
    const gone = editPlan(doc, 'proposed', (p) => deleteElement(p, 'f'))
    expect(attentionLines(gone).filter((l) => l.screen === 'tasks').map((l) => l.text)).toEqual([
      'Done, but its Change has gone since: this work may be wrong now.', 'Orphaned: its Change is gone.',
    ])
  })

  it('sends a failed Inspection to its Permit, where its result is recorded, even once its Task is deleted', () => {
    const failed = recordInspection(permitted, 'pm', 'rough-in', { result: 'failed', notes: 'No GFCI' })
    const line = { serious: true, name: 'Building Permit B-17, Rough-in', text: 'Failed: No GFCI', screen: 'permits', search: '?type=building' }
    expect(attentionLines(failed)).toEqual([line])
    expect(attentionLines(deleteTask(failed, inspectionTaskId('pm', 'rough-in')))).toEqual([line])
  })

  it('gives every reason a Task is too early, on one line', () => {
    const doc = editTask(editTask(permitted, REMOVE, { start: '2027-03-10' }), CLOSE_UP, { start: '2027-03-01' })
    expect(attentionLines(doc)).toEqual([{
      serious: false, name: 'Close up', screen: 'tasks', search: '?attention=yes',
      text: 'Starts before Remove Wall (Demo). Starts before the rough-in inspection of its Building Permit has passed.',
    }])
  })

  it('names a Blocked Task and an undecided suggestion, after anything serious', () => {
    expect(attentionLines(recordInspection(editTask(addPermit(start, { id: 'pm', type: 'plumbing', changeIds: [] }), REMOVE, { status: 'blocked' }), 'pm', 'final', { result: 'failed' }))).toEqual([
      { serious: true, name: 'Plumbing Permit, Final', text: 'Failed', screen: 'permits', search: '?type=plumbing' },
      { serious: false, name: 'Remove Wall', text: 'Blocked', screen: 'tasks', search: '?status=blocked' },
      { serious: false, name: 'Remove Wall', text: 'Building Permit suggested: Undecided', screen: 'permits', search: '?type=building' },
    ])
  })
})

it('counts the Tasks and Purchases by status, and the Inspections by result, one with a deleted Task among them', () => {
  let doc = editTask(editTask(permitted, REMOVE, { status: 'done' }), CLOSE_UP, { status: 'in progress' })
  doc = editPurchase(recordInspection(doc, 'pm', 'framing', { result: 'passed' }), 'add:f', { status: 'ordered' })
  doc = deleteTask(doc, inspectionTaskId('pm', 'framing'))
  // Remove Wall, Close up, Finish, Install Fridge and the two Inspections left
  expect(summary(doc)).toEqual({
    tasks: { 'not started': 4, 'in progress': 1, blocked: 0, done: 1 },
    purchases: { needed: 0, ordered: 1, delivered: 0, returned: 0 },
    inspections: { pending: 2, passed: 1, failed: 0 },
  })
})
