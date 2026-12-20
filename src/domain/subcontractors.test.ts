import { describe, expect, it } from 'vitest'
import { editPlan, createProject, drawWall, moveElement, placeElement } from './project.ts'
import { deleteTask, editTask, keepTask, tasks } from './tasks.ts'
import { acceptQuote, addQuote, addSubcontractor, quoteMismatches, quotes, whyNotAccept, withdrawQuote } from './subcontractors.ts'

const IN = 16
// A sink moved 18" along its Wall: plumber rough-in, Inspection and plumber finish Tasks.
const base = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
const moved = editPlan(base, 'proposed', (d) => moveElement(d, 's1', { x: 18 * IN, y: 0 }))
const [ROUGH, INSPECTION, FINISH] = ['relocate:s1/Plumber rough-in', 'relocate:s1/Inspection', 'relocate:s1/Plumber finish']

// Two plumbers quote: Acme for all three Tasks, Bolt for the plumbing only, and Bolt again for the Inspection alone.
const withSubs = addSubcontractor(addSubcontractor(moved, { id: 'acme', name: 'Acme Plumbing', contact: '555-0100', trades: ['plumber'] }), { id: 'bolt', name: 'Bolt', contact: '', trades: ['plumber'] })
const quoted = [
  { id: 'q1', subcontractorId: 'acme', price: 240000, taskIds: [ROUGH, INSPECTION, FINISH] },
  { id: 'q2', subcontractorId: 'bolt', price: 180000, taskIds: [ROUGH, FINISH] },
  { id: 'q3', subcontractorId: 'bolt', price: 15000, taskIds: [INSPECTION] },
].reduce(addQuote, withSubs)
const accepted = (doc: typeof quoted) => quotes(doc).filter((q) => q.accepted).map((q) => q.id)

describe('at most one accepted Quote per Task', () => {
  it('a Quote with no accepted rival is accepted', () => {
    expect(whyNotAccept(quoted, 'q1')).toBeUndefined()
    expect(accepted(acceptQuote(quoted, 'q1'))).toEqual(['q1'])
  })

  it('a Quote sharing a Task with an accepted Quote is refused, with the reason', () => {
    const doc = acceptQuote(quoted, 'q1')
    expect(acceptQuote(doc, 'q2')).toBe(doc)
    expect(whyNotAccept(doc, 'q2')).toBe("Acme Plumbing's accepted Quote already covers Plumber rough-in and Plumber finish.")
  })

  it('a Task that no longer exists stands in the way of no Quote', () => {
    const doc = deleteTask(acceptQuote(quoted, 'q1'), INSPECTION)
    expect(whyNotAccept(doc, 'q3')).toBeUndefined()
  })

  it('an Orphaned Task kept in its own right stays covered by its accepted Quote', () => {
    const doc = acceptQuote(quoted, 'q3')
    const back = editPlan(doc, 'proposed', (d) => moveElement(d, 's1', { x: -18 * IN, y: 0 })) // the Relocate is gone
    const kept = keepTask(back, INSPECTION)
    const rival = addQuote(kept, { id: 'q9', subcontractorId: 'acme', price: 1, taskIds: [`manual:${INSPECTION}`] })
    expect(whyNotAccept(rival, 'q9')).toBe('Bolt\'s accepted Quote already covers Inspection.')
  })

  it('Quotes covering different Tasks can both be accepted', () => {
    expect(accepted(acceptQuote(acceptQuote(quoted, 'q2'), 'q3'))).toEqual(['q2', 'q3'])
  })
})

describe('assigning Subcontractors to Tasks', () => {
  const assigned = (doc: typeof quoted) => Object.fromEntries(tasks(doc).map((t) => [t.id, t.subcontractorId]))

  it('accepting a Quote assigns its Subcontractor to its Tasks, and the assignment outlasts later edits', () => {
    const doc = acceptQuote(quoted, 'q2')
    expect(assigned(doc)).toEqual({ [ROUGH]: 'bolt', [INSPECTION]: undefined, [FINISH]: 'bolt' })
    const later = editPlan(doc, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }))
    expect(assigned(later)[ROUGH]).toBe('bolt')
  })

  it('a refused Quote assigns no one', () => {
    expect(assigned(acceptQuote(acceptQuote(quoted, 'q1'), 'q3'))[INSPECTION]).toBe('acme')
  })

  it('a Subcontractor can be assigned to a Task by hand', () => {
    expect(assigned(editTask(quoted, INSPECTION, { subcontractorId: 'bolt' }))[INSPECTION]).toBe('bolt')
  })
})

describe('withdrawing an accepted Quote', () => {
  it('frees its Tasks for a rival Quote, and leaves who is assigned alone', () => {
    const doc = withdrawQuote(acceptQuote(quoted, 'q1'), 'q1')
    expect(accepted(doc)).toEqual([])
    expect(tasks(doc).find((t) => t.id === ROUGH)?.subcontractorId).toBe('acme')
    expect(accepted(acceptQuote(doc, 'q2'))).toEqual(['q2'])
  })
})

describe('a Task assigned away from its accepted Quote', () => {
  it('is flagged with the Quote, until the two agree again', () => {
    const doc = editTask(acceptQuote(quoted, 'q2'), ROUGH, { subcontractorId: 'acme' })
    expect([...quoteMismatches(doc)].map(([id, q]) => [id, q.id])).toEqual([[ROUGH, 'q2']])
    expect(quoteMismatches(editTask(doc, ROUGH, { subcontractorId: 'bolt' })).size).toBe(0)
  })
})
