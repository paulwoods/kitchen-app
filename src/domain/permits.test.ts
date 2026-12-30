import { describe, expect, it } from 'vitest'
import { editPlan, createProject, deleteElement, drawWall, moveElement, placeElement, setUtilityPoint } from './project.ts'
import { addPermit, decidePermit, deletePermit, gateWarnings, permitSuggestions, recordInspection, type Permit } from './permits.ts'
import { inspectionTaskId, editTask, tasks } from './tasks.ts'

const IN = 16
// The Existing Plan: one Wall, an outlet, a drain, a gas point, a register and a fridge.
let existing = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'o1', 'outlet', { x: 20 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'd1', 'drain', { x: 60 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'g1', 'gas', { x: 80 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'h1', 'hvac-register', { x: 100 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 100 * IN }))
const suggested = (doc: typeof existing) => permitSuggestions(doc).map((s) => `${s.changeId}: ${s.type}${s.decision ? ` (${s.decision})` : ''}`)

describe('Permit suggestions', () => {
  it('Wall removal, Utility Point Add or Relocate and a circuit Modify each suggest a Permit type', () => {
    const doc = editPlan(existing, 'proposed', (d) => {
      let x = deleteElement(d, 'w1')
      x = setUtilityPoint(x, 'o1', { volts: 240, amps: 30 })
      x = moveElement(x, 'd1', { x: 16 * IN, y: 0 })
      x = moveElement(x, 'g1', { x: 16 * IN, y: 0 })
      x = moveElement(x, 'h1', { x: 16 * IN, y: 0 })
      return placeElement(x, 'o2', 'outlet', { x: 40 * IN, y: 90 * IN })
    })
    expect(suggested(doc)).toEqual([
      'remove:w1: building',
      'modify:o1: electrical',
      'relocate:d1: plumbing',
      'relocate:g1: plumbing',
      'relocate:h1: mechanical',
      'add:o2: electrical',
    ])
  })

  it('an exhaust vent added or moved suggests a Mechanical one', () => {
    const vented = editPlan(existing, 'existing', (p) => placeElement(p, 'v1', 'exhaust-vent', { x: 20 * IN, y: 0 }))
    const doc = editPlan(vented, 'proposed', (d) => placeElement(moveElement(d, 'v1', { x: 16 * IN, y: 0 }), 'v2', 'exhaust-vent', { x: 60 * IN, y: 0 }))
    expect(suggested(doc)).toEqual(['relocate:v1: mechanical', 'add:v2: mechanical'])
  })

  it('volts or amps alone suggests an Electrical one, blank included', () => {
    for (const settings of [{ volts: 240 }, { amps: 30 }, { amps: undefined }]) expect(suggested(editPlan(existing, 'proposed', (d) => setUtilityPoint(d, 'o1', settings)))).toEqual(['modify:o1: electrical'])
  })

  it('other Changes suggest none', () => {
    const doc = editPlan(existing, 'proposed', (d) => {
      let x = deleteElement(d, 'f1')
      x = deleteElement(x, 'o1')
      x = setUtilityPoint(x, 'd1', { height: 2 * IN })
      return drawWall(x, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN })
    })
    expect(suggested(doc)).toEqual([])
  })

  it('remember whether the Owner-Builder confirmed or dismissed each, by Change', () => {
    let doc = editPlan(existing, 'proposed', (d) => moveElement(deleteElement(d, 'w1'), 'd1', { x: 16 * IN, y: 0 }))
    doc = decidePermit(decidePermit(doc, 'remove:w1', 'confirmed'), 'relocate:d1', 'dismissed')
    expect(suggested(doc)).toEqual(['remove:w1: building (confirmed)', 'relocate:d1: plumbing (dismissed)'])
    expect(decidePermit(doc, 'remove:f1', 'confirmed')).toBe(doc)
  })
})

describe('Permits and their Inspections', () => {
  const removed = editPlan(existing, 'proposed', (d) => deleteElement(d, 'w1'))
  const permit: Permit = { id: 'pm', type: 'building', number: 'B-1', fee: 25000, changeIds: ['remove:w1'] }
  const withPermit = addPermit(removed, permit)

  it('each Permit comes with rough-in, framing and final Inspection Tasks, pending until a result is recorded', () => {
    const inspections = tasks(withPermit).filter((t) => t.permitId === 'pm')
    expect(inspections.map((t) => `${t.name} (${t.trade}, ${t.phase}, ${t.inspection?.result})`)).toEqual([
      'Building rough-in inspection (building authority, inspection, pending)',
      'Building framing inspection (building authority, inspection, pending)',
      'Building final inspection (building authority, inspection, pending)',
    ])
    const failed = recordInspection(withPermit, 'pm', 'rough-in', { result: 'failed', notes: 'Header undersized' })
    expect(tasks(failed).find((t) => t.id === inspectionTaskId('pm', 'rough-in'))?.inspection).toEqual({ kind: 'rough-in', result: 'failed', notes: 'Header undersized' })
  })

  it('an Inspection Task keeps its schedule, and a deleted Permit takes its Inspections with it', () => {
    const scheduled = editTask(withPermit, inspectionTaskId('pm', 'final'), { start: '2027-03-01' })
    expect(tasks(scheduled).find((t) => t.id === inspectionTaskId('pm', 'final'))?.start).toBe('2027-03-01')
    const gone = deletePermit(scheduled, 'pm')
    expect(tasks(gone).filter((t) => t.permitId === 'pm' || t.orphaned)).toEqual([])
    expect(gone.permits).toEqual([])
  })
})

describe('the Inspection gate', () => {
  const closeUp = 'remove:w1/Close up'
  let doc = addPermit(editPlan(existing, 'proposed', (d) => deleteElement(d, 'w1')), { id: 'pm', type: 'building', changeIds: ['remove:w1'] })
  doc = editTask(doc, closeUp, { start: '2027-03-10' })
  const rough = inspectionTaskId('pm', 'rough-in')

  it('warns when a covered close-up Task is scheduled before the rough-in Inspection has passed', () => {
    expect(gateWarnings(doc).get(closeUp)?.id).toBe('pm') // the Inspection is not scheduled at all
    expect(gateWarnings(editTask(doc, rough, { start: '2027-03-10' })).has(closeUp)).toBe(true) // not before the next day
    expect(gateWarnings(editTask(doc, rough, { start: '2027-03-01' })).has(closeUp)).toBe(false) // in time to pass
    expect(gateWarnings(recordInspection(editTask(doc, rough, { start: '2027-03-01' }), 'pm', 'rough-in', { result: 'failed' })).has(closeUp)).toBe(true)
    expect(gateWarnings(recordInspection(doc, 'pm', 'rough-in', { result: 'passed' })).has(closeUp)).toBe(false)
  })

  it('stays silent for a close-up Task no Permit covers, or one not yet scheduled', () => {
    expect(gateWarnings({ ...doc, permits: [{ id: 'pm', type: 'building', changeIds: [] }] }).size).toBe(0)
    expect(gateWarnings(editTask(doc, closeUp, { start: undefined })).size).toBe(0)
  })
})
