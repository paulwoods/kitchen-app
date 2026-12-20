import { describe, expect, it } from 'vitest'
import { createProject, deleteElement, drawSpace, drawWall, moveElement, setSpaceName, onProposedPlan, placeElement, proposedPlan } from './project.ts'
import { changes, correctExistingPlan } from './changes.ts'

const IN = 16

// An Existing Plan with one Wall and a sink in front of it.
const existing = placeElement(drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 's1', 'sink', { x: 60 * IN, y: 60 * IN })

describe('the Proposed Plan', () => {
  it('starts as a copy of the Existing Plan, keeping every Plan Element id', () => {
    expect(proposedPlan(existing)).toEqual(existing.existingPlan)
  })

  it('is edited without touching the Existing Plan', () => {
    const p = onProposedPlan(existing, (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).fixtures).toEqual([])
    expect(p.existingPlan.fixtures.map((f) => f.id)).toEqual(['s1'])
  })

  it('an edit the domain refuses leaves the document as it was', () => {
    expect(onProposedPlan(existing, (d) => deleteElement(d, 'nope'))).toBe(existing)
  })
})

describe('Changes worked out from the two plans', () => {
  it('there are none until the Proposed Plan differs', () => {
    expect(changes(existing)).toEqual([])
  })

  it('a Plan Element only in the Existing Plan is a Remove', () => {
    const p = onProposedPlan(existing, (d) => deleteElement(d, 's1'))
    expect(changes(p)).toEqual([{ id: 'remove:s1', kind: 'remove', elementId: 's1', elementKind: 'sink' }])
  })

  it('a Plan Element only in the Proposed Plan is an Add', () => {
    const p = onProposedPlan(existing, (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
    expect(changes(p)).toEqual([{ id: 'add:f1', kind: 'add', elementId: 'f1', elementKind: 'fridge' }])
  })

  it('cutting a new Opening into an existing Wall is an Opening Add, not a Wall change', () => {
    const p = onProposedPlan(existing, (d) => placeElement(d, 'o1', 'cased-opening', { x: 60 * IN, y: 0 }))
    expect(changes(p)).toEqual([{ id: 'add:o1', kind: 'add', elementId: 'o1', elementKind: 'cased-opening' }])
  })

  it('the same Plan Element in a new position is a Relocate, not a Remove plus an Add', () => {
    const p = onProposedPlan(existing, (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    expect(changes(p)).toEqual([{ id: 'relocate:s1', kind: 'relocate', elementId: 's1', elementKind: 'sink' }])
  })

  it('a moved Wall is a Relocate', () => {
    const p = onProposedPlan(existing, (d) => moveElement(d, 'w1', { x: 0, y: 12 * IN }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:w1'])
  })
})

describe('the Space of a Change', () => {
  // Kitchen covers the sink; Dining lies beyond it.
  const kitchen = drawSpace(existing, 'k', [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }, { x: 0, y: 120 * IN }], 'Kitchen')
  const spaced = drawSpace(kitchen, 'd', [{ x: 120 * IN, y: 0 }, { x: 240 * IN, y: 0 }, { x: 240 * IN, y: 120 * IN }, { x: 120 * IN, y: 120 * IN }], 'Dining')

  it('a Remove is in the Space the element stood in', () => {
    const p = onProposedPlan(spaced, (d) => deleteElement(d, 's1'))
    expect(changes(p)[0].space).toBe('Kitchen')
  })

  it('an Add or Relocate is in the Space the element now stands in', () => {
    const p = onProposedPlan(spaced, (d) => placeElement(moveElement(d, 's1', { x: 120 * IN, y: 0 }), 'f1', 'fridge', { x: 200 * IN, y: 60 * IN }))
    expect(changes(p).map((c) => [c.id, c.space])).toEqual([['relocate:s1', 'Dining'], ['add:f1', 'Dining']])
  })

  it('follows the Proposed Plan\'s own Spaces, which may be reshaped without a Change', () => {
    expect(changes(onProposedPlan(spaced, (d) => setSpaceName(d, 'k', 'Great room')))).toEqual([])
    const p = onProposedPlan(spaced, (d) => setSpaceName(deleteElement(d, 's1'), 'k', 'Great room'))
    expect(changes(p)[0].space).toBe('Kitchen')
    const q = onProposedPlan(spaced, (d) => setSpaceName(moveElement(d, 's1', { x: 12 * IN, y: 0 }), 'k', 'Great room'))
    expect(changes(q)[0].space).toBe('Great room')
  })
})


describe('correcting the Existing Plan never produces a Change', () => {
  // The Proposed Plan has been edited, so it is stored separately: the sink is moved.
  const forked = onProposedPlan(existing, (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))

  it('a Plan Element added to the Existing Plan is in the Proposed Plan too', () => {
    const p = correctExistingPlan(forked, (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
    expect(proposedPlan(p).appliances.map((a) => a.id)).toEqual(['f1'])
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1'])
  })

  it('a Plan Element deleted from the Existing Plan goes from the Proposed Plan too', () => {
    const p = correctExistingPlan(forked, (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).fixtures).toEqual([])
    expect(changes(p)).toEqual([])
  })

  it('before the Proposed Plan is edited, it simply follows the Existing Plan', () => {
    const p = correctExistingPlan(existing, (d) => deleteElement(d, 's1'))
    expect(p.proposedPlan).toBeUndefined()
    expect(proposedPlan(p).fixtures).toEqual([])
  })
})
