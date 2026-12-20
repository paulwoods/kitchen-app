import { describe, expect, it } from 'vitest'
import { type ProjectDocument, correctExistingPlan, createProject, deleteElement, drawSpace, drawWall, moveElement, setSpaceName, onProposedPlan, linkUtilityPoint, placeElement, proposedPlan, setBoxSize } from './project.ts'
import { changes } from './changes.ts'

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

  it('a Plan Element deleted from the Existing Plan goes from the Proposed Plan too, if untouched there', () => {
    const p = correctExistingPlan(forked, (d) => deleteElement(d, 'w1'))
    expect(proposedPlan(p).walls).toEqual([])
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1'])
  })

  it('before the Proposed Plan is edited, it simply follows the Existing Plan', () => {
    const p = correctExistingPlan(existing, (d) => deleteElement(d, 's1'))
    expect(p.proposedPlan).toBeUndefined()
    expect(proposedPlan(p).fixtures).toEqual([])
  })
})

describe('moving or resizing in the Existing Plan: untouched follows, edited stays', () => {
  // The Proposed Plan has been edited (a fridge added), so it is stored apart; the Wall and sink are untouched in it.
  const forked = onProposedPlan(existing, (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
  const ids = (p: ProjectDocument) => changes(p).map((c) => c.id)

  it('an untouched Plan Element takes the correction, so no Change appears', () => {
    const p = correctExistingPlan(forked, (d) => moveElement(d, 's1', { x: -2 * IN, y: 0 }))
    expect(proposedPlan(p).fixtures[0].position).toEqual(p.existingPlan.fixtures[0].position)
    expect(ids(p)).toEqual(['add:f1'])
  })

  it('a Plan Element moved in the Proposed Plan stays where it was put', () => {
    const moved = onProposedPlan(forked, (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    const p = correctExistingPlan(moved, (d) => moveElement(d, 's1', { x: -2 * IN, y: 0 }))
    expect(proposedPlan(p).fixtures[0].position).toEqual(proposedPlan(moved).fixtures[0].position)
    expect(ids(p)).toEqual(['relocate:s1', 'add:f1'])
  })

  it('goes field by field: a moved sink still takes a corrected width', () => {
    const moved = onProposedPlan(forked, (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    const p = correctExistingPlan(moved, (d) => setBoxSize(d, 's1', { width: 30 * IN }))
    expect(proposedPlan(p).fixtures[0]).toMatchObject({ width: 30 * IN, position: proposedPlan(moved).fixtures[0].position })
  })

  it('a corrected Wall carries its Cabinets, each keeping its own place along the Wall', () => {
    const withCabinet = correctExistingPlan(forked, (d) => placeElement(d, 'c1', 'base-cabinet', { x: 30 * IN, y: 12 * IN }))
    const slid = onProposedPlan(withCabinet, (d) => moveElement(d, 'c1', { x: 24 * IN, y: 0 }))
    const p = correctExistingPlan(slid, (d) => moveElement(d, 'w1', { x: 0, y: 6 * IN }))
    const [before, after] = [proposedPlan(slid).cabinets[0], proposedPlan(p).cabinets[0]]
    expect(after.wall).toEqual(before.wall)
    expect(after.position).toEqual({ x: before.position.x, y: before.position.y + 6 * IN })
    expect(ids(p)).toEqual(['relocate:c1', 'add:f1'])
  })

  it('a Plan Element edited in the Proposed Plan stays there when deleted from the Existing Plan, as an Add', () => {
    const moved = onProposedPlan(forked, (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    const p = correctExistingPlan(moved, (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).fixtures).toEqual(proposedPlan(moved).fixtures)
    expect(ids(p)).toEqual(['add:f1', 'add:s1'])
  })

  it('a deleted Wall takes its Openings from the Proposed Plan too, edited or not', () => {
    const door = correctExistingPlan(forked, (d) => placeElement(d, 'o1', 'door', { x: 60 * IN, y: 0 }))
    const slid = onProposedPlan(door, (d) => moveElement(d, 'o1', { x: 12 * IN, y: 0 }))
    const p = correctExistingPlan(slid, (d) => deleteElement(d, 'w1'))
    expect(proposedPlan(p).walls).toEqual([])
    expect(proposedPlan(p).openings).toEqual([])
  })

  it('a Utility Point whose Served Element is gone from the Proposed Plan is detached there', () => {
    const drain = correctExistingPlan(forked, (d) => linkUtilityPoint(placeElement(d, 'u1', 'drain', { x: 60 * IN, y: 70 * IN }), 'u1', 's1'))
    const p = correctExistingPlan(drain, (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).utilityPoints[0].servedId).toBeUndefined()
  })

  it('Spaces follow the same rule: a new one is added, an untouched one renamed, an edited one kept', () => {
    const square = [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }, { x: 0, y: 120 * IN }]
    const drawn = correctExistingPlan(forked, (d) => drawSpace(d, 'k', square, 'Kitchn'))
    expect(proposedPlan(drawn).spaces.map((x) => x.name)).toEqual(['Kitchn'])
    expect(proposedPlan(correctExistingPlan(drawn, (d) => setSpaceName(d, 'k', 'Kitchen'))).spaces[0].name).toBe('Kitchen')
    const merged = onProposedPlan(drawn, (d) => setSpaceName(d, 'k', 'Great room'))
    expect(proposedPlan(correctExistingPlan(merged, (d) => setSpaceName(d, 'k', 'Kitchen'))).spaces[0].name).toBe('Great room')
  })
})

