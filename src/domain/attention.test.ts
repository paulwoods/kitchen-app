import { describe, expect, it } from 'vitest'
import { needsAttention } from './attention.ts'
import { acceptClearance } from './clearance.ts'
import { addPermit, decidePermit, recordInspection } from './permits.ts'
import { createProject, deleteElement, drawWall, editPlan, moveElement, placeElement } from './project.ts'
import { editPurchase } from './purchases.ts'
import { acceptQuote, addQuote, addSubcontractor } from './subcontractors.ts'
import { deleteTask, editTask, inspectionTaskId, keepTask } from './tasks.ts'

const IN = 16
// The Existing Plan: two Walls. The Proposed Plan removes one and adds a fridge, accepted with no counter near it.
let start = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }))
start = editPlan(start, 'existing', (p) => drawWall(p, 'w2', { x: 0, y: 160 * IN }, { x: 160 * IN, y: 160 * IN }))
start = editPlan(start, 'proposed', (p) => placeElement(deleteElement(p, 'w2'), 'f1', 'fridge', { x: 40 * IN, y: 40 * IN }))
start = acceptClearance(decidePermit(start, 'remove:w2', 'dismissed'), 'landing-area:f1', true)
const INSTALL = 'add:f1/Install Fridge'
const [REMOVE, CLOSE_UP] = ['remove:w2/Remove Wall', 'remove:w2/Close up']
const moveFridge = (doc: typeof start) => editPlan(doc, 'proposed', (p) => moveElement(p, 'f1', { x: 24 * IN, y: 0 }))
const dropFridge = (doc: typeof start) => editPlan(doc, 'proposed', (p) => deleteElement(p, 'f1'))
const permitted = addPermit(start, { id: 'pm', type: 'building', changeIds: ['remove:w2'] })
const [serious, minor] = [true, false]

describe('what needs attention', () => {
  it('is nothing in a Project with nothing wrong', () => {
    expect(needsAttention(start)).toEqual([])
  })

  it('is, seriously, a done Task, accepted Quote and ordered Purchase whose Change has since changed or gone', () => {
    let doc = addSubcontractor(start, { id: 'acme', name: 'Acme', contact: '', trades: ['appliance installer'] })
    doc = acceptQuote(addQuote(doc, { id: 'q1', subcontractorId: 'acme', price: 100, taskIds: [INSTALL] }), 'q1')
    doc = editPurchase(editTask(doc, INSTALL, { status: 'done' }), 'add:f1', { status: 'ordered' })
    expect(needsAttention(doc)).toEqual([])
    const flagged = [
      { serious, on: 'task', id: INSTALL, why: 'affected' },
      { serious, on: 'quote', id: 'q1', why: 'affected' },
      { serious, on: 'purchase', id: 'add:f1', why: 'affected' },
    ]
    expect(needsAttention(moveFridge(doc))).toEqual(flagged)
    expect(needsAttention(dropFridge(doc))).toEqual([...flagged, { serious: minor, on: 'task', id: INSTALL, why: 'orphaned' }])
  })

  it('is, seriously, a failed Inspection, even once its Task is deleted, and not one pending or passed', () => {
    const rough = inspectionTaskId('pm', 'rough-in')
    const result = (r: 'pending' | 'passed' | 'failed') => recordInspection(permitted, 'pm', 'rough-in', { result: r })
    expect(needsAttention(result('pending'))).toEqual([])
    expect(needsAttention(result('passed'))).toEqual([])
    expect(needsAttention(result('failed'))).toEqual([{ serious, on: 'task', id: rough, why: 'failed' }])
    expect(needsAttention(deleteTask(result('failed'), rough))).toEqual([{ serious, on: 'task', id: rough, why: 'failed' }])
  })

  it('is, less seriously, a Task scheduled out of Phase order, before its delivery or before its rough-in Inspection has passed', () => {
    const early = (id: string) => [{ serious: minor, on: 'task', id, why: 'early' }]
    expect(needsAttention(editTask(editTask(start, REMOVE, { start: '2027-03-10' }), CLOSE_UP, { start: '2027-03-01' }))).toEqual(early(CLOSE_UP))
    expect(needsAttention(editTask(editPurchase(start, 'add:f1', { expected: '2027-03-10' }), INSTALL, { start: '2027-03-01' }))).toEqual(early(INSTALL))
    expect(needsAttention(editTask(permitted, CLOSE_UP, { start: '2027-03-01' }))).toEqual(early(CLOSE_UP))
  })

  it('lists a Task that is too early for two reasons once', () => {
    const doc = editTask(editTask(permitted, REMOVE, { start: '2027-03-10' }), CLOSE_UP, { start: '2027-03-01' })
    expect(needsAttention(doc)).toHaveLength(1)
  })

  it('is, less seriously, an Orphaned Task until it is kept, a Blocked Task and a Permit suggestion not decided on', () => {
    const orphaned = dropFridge(editTask(start, INSTALL, { start: '2027-03-01' }))
    expect(needsAttention(orphaned)).toEqual([{ serious: minor, on: 'task', id: INSTALL, why: 'orphaned' }])
    expect(needsAttention(keepTask(orphaned, INSTALL))).toEqual([])
    expect(needsAttention(editTask(start, REMOVE, { status: 'blocked' }))).toEqual([{ serious: minor, on: 'task', id: REMOVE, why: 'blocked' }])
    expect(needsAttention(decidePermit(start, 'remove:w2', undefined))).toEqual([{ serious: minor, on: 'suggestion', id: 'remove:w2', why: 'undecided' }])
  })

  it('is, less seriously, a Clearance Warning on the Proposed Plan', () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(placeElement(p, 'dw', 'dishwasher', { x: 0, y: 0 }), 's', 'sink', { x: 100 * IN, y: 0 }))
    expect(needsAttention(doc)).toEqual(['dishwasher-sink:dw,s', 'landing-area:s'].map((id) => ({ serious: minor, on: 'plan', id, why: 'clearance' })))
  })

  it('puts the serious ones first', () => {
    const doc = moveFridge(editTask(editTask(start, REMOVE, { status: 'blocked' }), INSTALL, { status: 'done' }))
    expect(needsAttention(doc).map((p) => p.serious)).toEqual([true, false])
  })
})
