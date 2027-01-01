import { describe, expect, it } from 'vitest'
import { editPlan, type Plan, type ProjectDocument, type UtilitySettings, createProject, drawCountertop, deleteElement, drawSpace, drawWall, moveElement, setCeilingHeight, setSpaceName, linkUtilityPoint, placeElement, proposedPlan, setBoxSize, drawFlooring, setFlooringMaterial, setUtilityPoint, setBoxFinish, setBoxName, replaceElement, setWallHeight, setWallLength, setCountertopMaterial, setSideLength, sideLengths, placeBacksplash, restoreElement, setWallAngle } from './project.ts'
import { broughtBack, changes, changePlan, changeSnapshots, drawnPlan, withPreview } from './changes.ts'

const IN = 16

// An Existing Plan with one Wall and a sink in front of it.
const existing = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 's1', 'sink', { x: 60 * IN, y: 60 * IN }))

describe('the Proposed Plan', () => {
  it('starts as a copy of the Existing Plan, keeping every Plan Element id', () => {
    expect(proposedPlan(existing)).toEqual(existing.existingPlan)
  })

  it('is edited without touching the Existing Plan', () => {
    const p = editPlan(existing, 'proposed', (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).fixtures).toEqual([])
    expect(p.existingPlan.fixtures.map((f) => f.id)).toEqual(['s1'])
  })

  it('an edit the domain refuses leaves the document as it was', () => {
    expect(editPlan(existing, 'proposed', (d) => deleteElement(d, 'nope'))).toBe(existing)
  })
})

describe('Changes worked out from the two plans', () => {
  it('there are none until the Proposed Plan differs', () => {
    expect(changes(existing)).toEqual([])
  })

  it('a Plan Element only in the Existing Plan is a Remove', () => {
    const p = editPlan(existing, 'proposed', (d) => deleteElement(d, 's1'))
    expect(changes(p)).toEqual([{ id: 'remove:s1', kind: 'remove', elementId: 's1', elementKind: 'sink' }])
  })

  it('a Plan Element only in the Proposed Plan is an Add', () => {
    const p = editPlan(existing, 'proposed', (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
    expect(changes(p)).toEqual([{ id: 'add:f1', kind: 'add', elementId: 'f1', elementKind: 'fridge' }])
  })

  it('cutting a new Opening into an existing Wall is an Opening Add, not a Wall change', () => {
    const p = editPlan(existing, 'proposed', (d) => placeElement(d, 'o1', 'cased-opening', { x: 60 * IN, y: 0 }))
    expect(changes(p)).toEqual([{ id: 'add:o1', kind: 'add', elementId: 'o1', elementKind: 'cased-opening' }])
  })

  it('the same Plan Element in a new position is a Relocate, not a Remove plus an Add', () => {
    const p = editPlan(existing, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    expect(changes(p)).toEqual([{ id: 'relocate:s1', kind: 'relocate', elementId: 's1', elementKind: 'sink' }])
  })

  it('a moved Wall is a Relocate', () => {
    const p = editPlan(existing, 'proposed', (d) => moveElement(d, 'w1', { x: 0, y: 12 * IN }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:w1'])
  })
})

describe('the Space of a Change', () => {
  // Kitchen covers the sink; Dining lies beyond it.
  const kitchen = editPlan(existing, 'existing', (p) => drawSpace(p, 'k', [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }, { x: 0, y: 120 * IN }], 'Kitchen'))
  const spaced = editPlan(kitchen, 'existing', (p) => drawSpace(p, 'd', [{ x: 120 * IN, y: 0 }, { x: 240 * IN, y: 0 }, { x: 240 * IN, y: 120 * IN }, { x: 120 * IN, y: 120 * IN }], 'Dining'))

  it('a Remove is in the Space the element stood in', () => {
    const p = editPlan(spaced, 'proposed', (d) => deleteElement(d, 's1'))
    expect(changes(p)[0].space).toBe('Kitchen')
  })

  it('an Add or Relocate is in the Space the element now stands in', () => {
    const p = editPlan(spaced, 'proposed', (d) => placeElement(moveElement(d, 's1', { x: 120 * IN, y: 0 }), 'f1', 'fridge', { x: 200 * IN, y: 60 * IN }))
    expect(changes(p).map((c) => [c.id, c.space])).toEqual([['relocate:s1', 'Dining'], ['add:f1', 'Dining']])
  })

  it('follows the Proposed Plan\'s own Spaces, which may be reshaped without a Change', () => {
    expect(changes(editPlan(spaced, 'proposed', (d) => setSpaceName(d, 'k', 'Great room')))).toEqual([])
    const p = editPlan(spaced, 'proposed', (d) => setSpaceName(deleteElement(d, 's1'), 'k', 'Great room'))
    expect(changes(p)[0].space).toBe('Kitchen')
    const q = editPlan(spaced, 'proposed', (d) => setSpaceName(moveElement(d, 's1', { x: 12 * IN, y: 0 }), 'k', 'Great room'))
    expect(changes(q)[0].space).toBe('Great room')
  })
})


describe('correcting the Existing Plan never produces a Change', () => {
  // The Proposed Plan has been edited, so it is stored separately: the sink is moved.
  const forked = editPlan(existing, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))

  it('a Plan Element added to the Existing Plan is in the Proposed Plan too', () => {
    const p = editPlan(forked, 'existing', (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
    expect(proposedPlan(p).appliances.map((a) => a.id)).toEqual(['f1'])
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1'])
  })

  it('a Plan Element deleted from the Existing Plan goes from the Proposed Plan too, if untouched there', () => {
    const p = editPlan(forked, 'existing', (d) => deleteElement(d, 'w1'))
    expect(proposedPlan(p).walls).toEqual([])
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1'])
  })

  it('before the Proposed Plan is edited, it simply follows the Existing Plan', () => {
    const p = editPlan(existing, 'existing', (d) => deleteElement(d, 's1'))
    expect(p.proposedPlan).toBeUndefined()
    expect(proposedPlan(p).fixtures).toEqual([])
  })
})

describe('moving or resizing in the Existing Plan: untouched follows, edited stays', () => {
  // The Proposed Plan has been edited (a fridge added), so it is stored apart; the Wall and sink are untouched in it.
  const forked = editPlan(existing, 'proposed', (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
  const ids = (p: ProjectDocument) => changes(p).map((c) => c.id)

  it('an untouched Plan Element takes the correction, so no Change appears', () => {
    const p = editPlan(forked, 'existing', (d) => moveElement(d, 's1', { x: -2 * IN, y: 0 }))
    expect(proposedPlan(p).fixtures[0].position).toEqual(p.existingPlan.fixtures[0].position)
    expect(ids(p)).toEqual(['add:f1'])
  })

  it('a Plan Element moved in the Proposed Plan stays where it was put', () => {
    const moved = editPlan(forked, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    const p = editPlan(moved, 'existing', (d) => moveElement(d, 's1', { x: -2 * IN, y: 0 }))
    expect(proposedPlan(p).fixtures[0].position).toEqual(proposedPlan(moved).fixtures[0].position)
    expect(ids(p)).toEqual(['relocate:s1', 'add:f1'])
  })

  it('goes field by field: a moved sink still takes a corrected width', () => {
    const moved = editPlan(forked, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    const p = editPlan(moved, 'existing', (d) => setBoxSize(d, 's1', { width: 30 * IN }))
    expect(proposedPlan(p).fixtures[0]).toMatchObject({ width: 30 * IN, position: proposedPlan(moved).fixtures[0].position })
  })

  it('a corrected Wall carries its Cabinets, each keeping its own place along the Wall', () => {
    const withCabinet = editPlan(forked, 'existing', (d) => placeElement(d, 'c1', 'base-cabinet', { x: 30 * IN, y: 12 * IN }))
    const slid = editPlan(withCabinet, 'proposed', (d) => moveElement(d, 'c1', { x: 24 * IN, y: 0 }))
    const p = editPlan(slid, 'existing', (d) => moveElement(d, 'w1', { x: 0, y: 6 * IN }))
    const [before, after] = [proposedPlan(slid).cabinets[0], proposedPlan(p).cabinets[0]]
    expect(after.wall).toEqual(before.wall)
    expect(after.position).toEqual({ x: before.position.x, y: before.position.y + 6 * IN })
    expect(ids(p)).toEqual(['relocate:c1', 'add:f1'])
  })

  it('a Plan Element edited in the Proposed Plan stays there when deleted from the Existing Plan, as an Add', () => {
    const moved = editPlan(forked, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    const p = editPlan(moved, 'existing', (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).fixtures).toEqual(proposedPlan(moved).fixtures)
    expect(ids(p)).toEqual(['add:f1', 'add:s1'])
  })

  it('a deleted Wall takes its Openings from the Proposed Plan too, edited or not', () => {
    const door = editPlan(forked, 'existing', (d) => placeElement(d, 'o1', 'door', { x: 60 * IN, y: 0 }))
    const slid = editPlan(door, 'proposed', (d) => moveElement(d, 'o1', { x: 12 * IN, y: 0 }))
    const p = editPlan(slid, 'existing', (d) => deleteElement(d, 'w1'))
    expect(proposedPlan(p).walls).toEqual([])
    expect(proposedPlan(p).openings).toEqual([])
  })

  it('a Utility Point whose Served Element is gone from the Proposed Plan is detached there', () => {
    const drain = editPlan(forked, 'existing', (d) => linkUtilityPoint(placeElement(d, 'u1', 'drain', { x: 60 * IN, y: 70 * IN }), 'u1', 's1'))
    const p = editPlan(drain, 'existing', (d) => deleteElement(d, 's1'))
    expect(proposedPlan(p).utilityPoints[0].servedIds).toBeUndefined()
  })

  it('Spaces follow the same rule: a new one is added, an untouched one renamed, an edited one kept', () => {
    const square = [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }, { x: 0, y: 120 * IN }]
    const drawn = editPlan(forked, 'existing', (d) => drawSpace(d, 'k', square, 'Kitchn'))
    expect(proposedPlan(drawn).spaces.map((x) => x.name)).toEqual(['Kitchn'])
    expect(proposedPlan(editPlan(drawn, 'existing', (d) => setSpaceName(d, 'k', 'Kitchen'))).spaces[0].name).toBe('Kitchen')
    const merged = editPlan(drawn, 'proposed', (d) => setSpaceName(d, 'k', 'Great room'))
    expect(proposedPlan(editPlan(merged, 'existing', (d) => setSpaceName(d, 'k', 'Kitchen'))).spaces[0].name).toBe('Great room')
  })
})


describe('Modify: the same Plan Element with different properties', () => {
  it('lists each property that differs', () => {
    const p = editPlan(existing, 'proposed', (d) => setBoxSize(d, 's1', { width: 36 * IN, height: 10 * IN }))
    expect(changes(p)).toEqual([{
      id: 'modify:s1', kind: 'modify', elementId: 's1', elementKind: 'sink',
      differences: [{ property: 'width', before: 33 * IN, after: 36 * IN }, { property: 'height', before: 9 * IN, after: 10 * IN }],
    }])
  })

  it('refacing a Cabinet is a Modify of its finish', () => {
    const oak = editPlan(existing, 'existing', (p) => placeElement(p, 'c1', 'island', { x: 60 * IN, y: 100 * IN }))
    const base = editPlan(oak, 'existing', (p) => setBoxFinish(p, 'c1', '  oak '))
    expect(base.existingPlan.cabinets[0].finish).toBe('oak')
    const p = editPlan(base, 'proposed', (d) => setBoxFinish(d, 'c1', 'painted white'))
    expect(changes(p)[0].differences).toEqual([{ property: 'finish', before: 'oak', after: 'painted white' }])
    expect(proposedPlan(editPlan(base, 'proposed', (d) => setBoxFinish(d, 'c1', ' '))).cabinets[0].finish).toBeUndefined()
  })

  it('a kept item moved and resized has both a Relocate and a Modify', () => {
    const p = editPlan(existing, 'proposed', (d) => setBoxSize(moveElement(d, 's1', { x: 24 * IN, y: 0 }), 's1', { width: 36 * IN }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1', 'modify:s1'])
  })

  it('a deeper Cabinet against a Wall keeps its back there: a Modify, not a Relocate', () => {
    const withCabinet = editPlan(existing, 'existing', (p) => placeElement(p, 'c1', 'base-cabinet', { x: 30 * IN, y: 12 * IN }))
    const p = editPlan(withCabinet, 'proposed', (d) => setBoxSize(d, 'c1', { depth: 30 * IN }))
    expect(changes(p).map((c) => c.id)).toEqual(['modify:c1'])
  })

  it('so is a deeper Appliance against a Wall', () => {
    const withFridge = editPlan(existing, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 90 * IN, y: 12 * IN }))
    const p = editPlan(withFridge, 'proposed', (d) => setBoxSize(d, 'f1', { depth: 24 * IN }))
    expect(changes(p).map((c) => c.id)).toEqual(['modify:f1'])
  })

  it('an upgraded circuit and a new Flooring material are Modifies', () => {
    const square = [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }]
    const base = editPlan(existing, 'existing', (p) => drawFlooring(placeElement(p, 'u1', 'outlet', { x: 10 * IN, y: 10 * IN }), 'fl', square, 'Vinyl'))
    const p = editPlan(base, 'proposed', (d) => setFlooringMaterial(setUtilityPoint(d, 'u1', { volts: 240, amps: 30 }), 'fl', 'Oak'))
    expect(changes(p).map((c) => [c.id, c.differences])).toEqual([
      ['modify:fl', [{ property: 'material', before: 'Vinyl', after: 'Oak' }]],
      ['modify:u1', [{ property: 'circuit', before: '120 V 20 A', after: '240 V 30 A' }]],
    ])
  })

  it('a circuit reads as only the part that is known', () => {
    const base = editPlan(existing, 'existing', (p) => placeElement(p, 'u1', 'outlet', { x: 10 * IN, y: 10 * IN }))
    const after = (settings: UtilitySettings) => changes(editPlan(base, 'proposed', (d) => setUtilityPoint(d, 'u1', settings)))[0].differences![0].after
    expect(after({ volts: undefined })).toBe('20 A')
    expect(after({ amps: undefined })).toBe('120 V')
    expect(after({ volts: undefined, amps: undefined })).toBeUndefined()
  })
})

describe('a new countertop surface on a kept Countertop', () => {
  const counter = editPlan(existing, 'existing', (p) => setCountertopMaterial(
    drawCountertop(placeElement(p, 'c1', 'base-cabinet', { x: 30 * IN, y: 12 * IN }), 't1', [{ x: 18 * IN, y: 0 }, { x: 42 * IN, y: 0 }, { x: 42 * IN, y: 26 * IN }, { x: 18 * IN, y: 26 * IN }]),
    't1',
    'Laminate',
  ))

  it('is a Modify of its material', () => {
    const p = editPlan(counter, 'proposed', (d) => setCountertopMaterial(d, 't1', 'Quartz'))
    expect(changes(p).map((c) => [c.id, c.differences])).toEqual([['modify:t1', [{ property: 'material', before: 'Laminate', after: 'Quartz' }]]])
  })

  it('resized, it is a Modify of the Side typed, with no Relocate or arrow; 1/16" of rounding elsewhere is no difference', () => {
    // 24" x 26": Side 1 along the top to 32"; rounding the swung corner leaves Side 3 at 24 1/16".
    const p = editPlan(counter, 'proposed', (d) => setSideLength(d, 't1', 0, 32 * IN))
    expect(sideLengths(proposedPlan(p).countertops[0].points)[2]).toBe(24 * IN + 1)
    expect(changes(p).map((c) => [c.id, c.differences])).toEqual([['modify:t1', [{ property: 'Side 1', before: 24 * IN, after: 32 * IN }]]])
    expect(changePlan(p).arrows).toEqual([])
  })

  it('moved with its shape unchanged, it is a Relocate with an arrow and no Modify', () => {
    const p = editPlan(counter, 'proposed', (d) => moveElement(d, 't1', { x: 6 * IN, y: 0 }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:t1'])
    expect(changePlan(p).arrows.map((a) => a.id)).toEqual(['t1'])
  })

  const drag = (x: number, y = 0) => (d: Plan) => moveElement(d, 't1', { x: x * IN, y: y * IN })
  const type = (side: number, length: number) => (d: Plan) => setSideLength(d, 't1', side - 1, length * IN)
  const edited = (doc: ProjectDocument, which: 'existing' | 'proposed', ...edits: ((d: Plan) => Plan)[]) => edits.reduce((d, e) => editPlan(d, which, e), doc)
  const found = (doc: ProjectDocument) => changes(doc).map((c) => [c.id, c.differences?.map((d) => d.property)])

  it.each([
    { how: 'moved then resized', edits: [drag(6, 6), type(1, 28)] },
    { how: 'resized then moved', edits: [type(1, 28), drag(6, 6)] },
  ])('$how, it is a Relocate with an arrow and a Modify of the Side typed', ({ edits }) => {
    const p = edited(counter, 'proposed', ...edits)
    expect(found(p)).toEqual([['relocate:t1', undefined], ['modify:t1', ['Side 1']]])
    expect(changePlan(p).arrows.map((a) => a.id)).toEqual(['t1'])
    expect(changePlan(p).plan.countertops.map((t) => t.id)).toEqual(['t1', 't1@was'])
  })

  it('with opposite Sides typed, so that every corner is displaced, it is a Modify only', () => {
    expect(found(edited(counter, 'proposed', type(1, 28), type(3, 28)))).toEqual([['modify:t1', ['Side 1', 'Side 3']]])
  })

  it('resized, moved and moved back, it is a Modify only', () => {
    expect(found(edited(counter, 'proposed', drag(6, 6), type(1, 28), drag(-6, -6)))).toEqual([['modify:t1', ['Side 1']]])
  })

  it('moved after its Sides were typed in the Existing Plan, it is a Relocate only, every Side its length', () => {
    const p = edited(edited(counter, 'existing', type(1, 28)), 'proposed', drag(6.3, 5.8))
    expect(found(p)).toEqual([['relocate:t1', undefined]])
    expect(sideLengths(proposedPlan(p).countertops[0].points)).toEqual(sideLengths(p.existingPlan.countertops[0].points))
  })

  // as a project saved before drags were recorded has it
  const beforeDrags = (p: ProjectDocument) => ({ ...p, proposedPlan: { ...p.proposedPlan!, countertops: p.proposedPlan!.countertops.map((t) => ({ ...t, movedBy: undefined })) } })
  const corners = (doc: ProjectDocument) => proposedPlan(doc).countertops[0].points
  const sides = (doc: ProjectDocument) => sideLengths(corners(doc)).map((l) => l / IN)

  it('moved in the Proposed Plan, it takes a corrected Side and stays where it was put: a Relocate only', () => {
    const p = edited(edited(counter, 'proposed', drag(6, 6)), 'existing', type(2, 30))
    expect(found(p)).toEqual([['relocate:t1', undefined]])
    expect(sides(p)).toEqual([24, 30, 24, 26])
    expect(corners(p)[0]).toEqual({ x: 24 * IN, y: 6 * IN })
  })

  it('resized in the Proposed Plan, it follows a corrected position and keeps its shape: a Modify only', () => {
    const p = edited(edited(counter, 'proposed', type(1, 28)), 'existing', drag(6))
    expect(found(p)).toEqual([['modify:t1', ['Side 1']]])
    expect(sides(p)).toEqual([28, 26, 24, 26])
    expect(corners(p)[0]).toEqual({ x: 24 * IN, y: 0 })
  })

  it.each([
    { how: 'moved, then moved in the Existing Plan', edits: [drag(6, 6)], correction: drag(3) },
    { how: 'moved and resized, then moved in the Existing Plan', edits: [drag(6, 6), type(1, 28)], correction: drag(3) },
    { how: 'moved and resized, then a Side corrected', edits: [drag(6, 6), type(1, 28)], correction: type(2, 30) },
  ])('$how, it stays as the Proposed Plan has it', ({ edits, correction }) => {
    const p = edited(counter, 'proposed', ...edits)
    expect(proposedPlan(edited(p, 'existing', correction)).countertops).toEqual(proposedPlan(p).countertops)
  })

  it('moved before drags were recorded, it still takes a corrected Side and stays where it was put', () => {
    const p = edited(counter, 'proposed', drag(6, 6))
    const old = beforeDrags(p)
    const q = edited(old, 'existing', type(2, 30))
    expect(found(q)).toEqual([['relocate:t1', undefined]])
    expect(sides(q)).toEqual([24, 30, 24, 26])
    expect(corners(q)[0]).toEqual({ x: 24 * IN, y: 6 * IN })
  })

  it('replaced and its replacement moved, the replacement takes a corrected Side of the original', () => {
    const p = edited(counter, 'proposed', (d) => replaceElement(d, 't1', 't2'), (d) => moveElement(d, 't2', { x: 6 * IN, y: 6 * IN }))
    const q = edited(p, 'existing', type(2, 30))
    expect(proposedPlan(q).countertops[0]).toMatchObject({ id: 't2', replaces: 't1' })
    expect(sides(q)).toEqual([24, 30, 24, 26])
    expect(corners(q)[0]).toEqual({ x: 24 * IN, y: 6 * IN })
  })

  it('dragged on and back, or its other fields corrected in the Existing Plan, it is what work was done for', () => {
    const bare = editPlan(counter, 'existing', (d) => setCountertopMaterial(d, 't1', '')) // so its material is set after its first drag
    const p = edited(bare, 'proposed', drag(3), (d) => setCountertopMaterial(d, 't1', 'Quartz'))
    const done = changeSnapshots(p)
    expect([...done.keys()]).toEqual(['relocate:t1', 'modify:t1'])
    expect(changeSnapshots(edited(p, 'proposed', drag(1), drag(-1)))).toEqual(done)
    expect(changeSnapshots(edited(p, 'existing', (d) => setCountertopMaterial(d, 't1', 'Granite')))).toEqual(done)
  })

  it('moved and resized before drags were recorded, it stays a Modify only', () => {
    const p = edited(counter, 'proposed', drag(6), type(1, 28))
    const old = beforeDrags(p)
    expect(found(old)).toEqual([['modify:t1', ['Side 1']]])
  })

  it('corrected in the Existing Plan, it is no Change', () => {
    const p = editPlan(counter, 'proposed', (d) => moveElement(d, 's1', { x: 12 * IN, y: 0 }))
    expect(changes(editPlan(p, 'existing', (d) => setCountertopMaterial(d, 't1', 'Granite'))).map((c) => c.id)).toEqual(['relocate:s1'])
  })
})

describe('an Opening that a shortened Wall refits is its own Change (ADR-0001)', () => {
  // A 32" door centred 100" along a 120" Wall.
  const door = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o1', 'door', { x: 100 * IN, y: 0 }))
  const shortened = (doc: ProjectDocument, length: number) => editPlan(doc, 'proposed', (d) => setWallLength(d, 'w1', length))

  it('slid back inside the Wall, it is a Relocate and no Modify', () => {
    expect(changes(shortened(door, 60 * IN)).map((c) => c.id)).toEqual(['modify:w1', 'relocate:o1'])
  })

  it('narrowed to a Wall shorter than it, it is a Modify of its width too', () => {
    const cs = changes(shortened(door, 20 * IN))
    expect(cs.map((c) => c.id)).toEqual(['modify:w1', 'relocate:o1', 'modify:o1'])
    expect(cs.find((c) => c.id === 'modify:o1')?.differences).toEqual([{ property: 'width', before: 32 * IN, after: 20 * IN }])
  })

  it('still fitting where it stands, it has no Change', () => {
    const near = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o1', 'door', { x: 20 * IN, y: 0 }))
    expect(changes(shortened(near, 60 * IN)).map((c) => c.id)).toEqual(['modify:w1'])
  })
})

describe('Utility Points following their Served Element', () => {
  // A place to put a Utility Point that serves the sink.
  const serving = (doc: ProjectDocument, id: string, kind: 'drain' | 'water-supply', x: number) =>
    editPlan(doc, 'existing', (p) => linkUtilityPoint(placeElement(p, id, kind, { x, y: 70 * IN }), id, 's1'))
  // The sink, served by its drain and two supplies, each linked to it.
  const served = serving(serving(serving(existing, 'drain', 'drain', 60 * IN), 'hot', 'water-supply', 64 * IN), 'cold', 'water-supply', 68 * IN)

  it('moving the sink 4 ft left relocates its drain and its supplies too', () => {
    const p = editPlan(served, 'proposed', (d) => moveElement(d, 's1', { x: -48 * IN, y: 0 }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1', 'relocate:drain', 'relocate:hot', 'relocate:cold'])
    expect(proposedPlan(p).utilityPoints.map((u) => u.position)).toEqual([
      { x: 12 * IN, y: 70 * IN },
      { x: 16 * IN, y: 70 * IN },
      { x: 20 * IN, y: 70 * IN },
    ])
  })

  it('turning the sink turns its drain and its supplies with it', () => {
    const p = editPlan(served, 'proposed', (d) => setBoxSize(d, 's1', { angle: 90 }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1', 'relocate:drain', 'relocate:hot', 'relocate:cold'])
    // Each was below the sink's centre; a quarter turn clockwise (screen y grows down) takes that to its left.
    expect(proposedPlan(p).utilityPoints.map((u) => u.position)).toEqual([
      { x: 50 * IN, y: 60 * IN },
      { x: 50 * IN, y: 64 * IN },
      { x: 50 * IN, y: 68 * IN },
    ])
  })

  it('a Utility Point detached in the Proposed Plan stays where it is when the sink moves', () => {
    const p = editPlan(editPlan(served, 'proposed', (d) => linkUtilityPoint(d, 'hot', 's1', false)), 'proposed', (d) => moveElement(d, 's1', { x: -48 * IN, y: 0 }))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:s1', 'relocate:drain', 'relocate:cold'])
    expect(proposedPlan(p).utilityPoints.find((u) => u.id === 'hot')).toMatchObject({ position: { x: 64 * IN, y: 70 * IN } })
  })
})

describe('linking a Utility Point', () => {
  const plan = (p: Plan) => placeElement(placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }), 'u1', 'water-supply', { x: 60 * IN, y: 70 * IN })
  const doc = editPlan(editPlan(existing, 'existing', (p) => linkUtilityPoint(plan(p), 'u1', 's1')), 'proposed', (p) => moveElement(p, 'f1', { x: 12 * IN, y: 0 }))
  const links = (d: ProjectDocument) => proposedPlan(d).utilityPoints[0].servedIds

  it('to another item is never a Change', () => {
    const p = editPlan(doc, 'proposed', (d) => linkUtilityPoint(d, 'u1', 'f1'))
    expect(links(p)).toEqual(['s1', 'f1'])
    expect(changes(p)).toEqual(changes(doc))
  })

  it('on the Existing Plan carries into the Proposed Plan where its links are untouched', () => {
    const correct = (d: ProjectDocument) => editPlan(d, 'existing', (p) => linkUtilityPoint(p, 'u1', 'f1'))
    expect(links(correct(doc))).toEqual(['s1', 'f1'])
    expect(links(correct(editPlan(doc, 'proposed', (d) => linkUtilityPoint(d, 'u1', 's1', false))))).toBeUndefined()
    expect(links(editPlan(correct(doc), 'existing', (p) => deleteElement(p, 's1')))).toEqual(['f1'])
  })
})

describe('Replace: a new Plan Element in place of an existing one', () => {
  const fridge = editPlan(existing, 'existing', (p) => linkUtilityPoint(placeElement(placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }), 'u1', 'outlet', { x: 100 * IN, y: 80 * IN }), 'u1', 'f1'))
  const swapped = editPlan(fridge, 'proposed', (d) => replaceElement(d, 'f1', 'f2'))

  it('is one Replace, not a Remove plus an Add', () => {
    expect(changes(swapped)).toEqual([{ id: 'replace:f1', kind: 'replace', elementId: 'f2', elementKind: 'fridge', replaces: 'f1' }])
  })

  it('the new one starts where the old one stood, and takes over its Utility Points', () => {
    const [f2] = proposedPlan(swapped).appliances
    expect(f2).toMatchObject({ id: 'f2', replaces: 'f1', position: fridge.existingPlan.appliances[0].position })
    expect(proposedPlan(swapped).utilityPoints[0].servedIds).toEqual(['f2'])
  })

  it('stands alone: moving or resizing the replacement is no Relocate or Modify', () => {
    const p = editPlan(swapped, 'proposed', (d) => setBoxFinish(moveElement(d, 'f2', { x: 12 * IN, y: 0 }), 'f2', 'stainless'))
    expect(changes(p).map((c) => c.id)).toEqual(['relocate:u1', 'replace:f1']) // its outlet follows it, as its own Relocate
  })

  it('corrected in the Existing Plan, the original takes its replacement and the Utility Points with it', () => {
    const p = editPlan(swapped, 'existing', (d) => moveElement(d, 'f1', { x: -6 * IN, y: 0 }))
    const [f1, f2] = [p.existingPlan.appliances[0], proposedPlan(p).appliances[0]]
    expect(f2).toMatchObject({ id: 'f2', replaces: 'f1', position: f1.position })
    expect(proposedPlan(p).utilityPoints[0]).toMatchObject({ position: p.existingPlan.utilityPoints[0].position, servedIds: ['f2'] })
    expect(changes(p).map((c) => c.id)).toEqual(['replace:f1'])
  })

  it('a field edited on the replacement keeps what the Owner-Builder chose', () => {
    const wider = editPlan(swapped, 'proposed', (d) => setBoxSize(d, 'f2', { width: 42 * IN }))
    const p = editPlan(wider, 'existing', (d) => setBoxSize(moveElement(d, 'f1', { x: -6 * IN, y: 0 }), 'f1', { width: 33 * IN }))
    expect(proposedPlan(p).appliances[0]).toMatchObject({ width: 42 * IN, position: p.existingPlan.appliances[0].position })
  })

  it('the replacement stays, as an Add, when its original is deleted from the Existing Plan', () => {
    const p = editPlan(swapped, 'existing', (d) => deleteElement(d, 'f1'))
    expect(proposedPlan(p).appliances.map((a) => a.id)).toEqual(['f2'])
    expect(changes(p).map((c) => c.id)).toEqual(['add:f2'])
  })

  it('replacing the replacement still replaces the original, under the same Change id', () => {
    const p = editPlan(swapped, 'proposed', (d) => replaceElement(d, 'f2', 'f3'))
    expect(changes(p).map((c) => [c.id, c.elementId, c.replaces])).toEqual([['replace:f1', 'f3', 'f1']])
  })

  it('replacing an added item is still just an Add', () => {
    const p = editPlan(existing, 'proposed', (d) => replaceElement(placeElement(d, 'd1', 'dishwasher', { x: 30 * IN, y: 60 * IN }), 'd1', 'd2'))
    expect(changes(p).map((c) => c.id)).toEqual(['add:d2'])
  })

  it('a Wall cannot be replaced, only removed or modified', () => {
    expect(editPlan(existing, 'proposed', (d) => replaceElement(d, 'w1', 'w2'))).toBe(existing)
  })
})

describe('the Change Plan', () => {
  it('draws a removed Plan Element as a ghost where it stood', () => {
    const { plan, marks, arrows } = changePlan(editPlan(existing, 'proposed', (d) => deleteElement(d, 's1')))
    expect(plan.fixtures.map((f) => f.id)).toEqual(['s1'])
    expect(marks.get('s1')).toBe('remove ghost')
    expect(arrows).toEqual([])
  })

  it('marks an added Plan Element', () => {
    const { marks } = changePlan(editPlan(existing, 'proposed', (d) => placeElement(d, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN })))
    expect(marks.get('f1')).toBe('add')
    expect(marks.has('s1')).toBe(false)
  })

  it('draws a relocated Plan Element as a ghost where it stood, with an arrow to where it is now', () => {
    const { plan, marks, arrows } = changePlan(editPlan(existing, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 })))
    expect(plan.fixtures.map((f) => f.id)).toEqual(['s1', 's1@was'])
    expect(marks.get('s1@was')).toBe('relocate ghost')
    expect(marks.get('s1')).toBe('relocate')
    expect(arrows).toEqual([{ id: 's1', from: { x: 60 * IN, y: 60 * IN }, to: { x: 84 * IN, y: 60 * IN } }])
  })

  it('draws an arrow from the middle of a relocated Countertop, whatever Cabinets lie under it', () => {
    const run = [
      { x: 0, y: 0 },
      { x: 80 * IN, y: 0 },
      { x: 80 * IN, y: 40 * IN },
      { x: 0, y: 40 * IN },
    ]
    let d = editPlan(existing, 'existing', (p) => placeElement(p, 'c1', 'base-cabinet', { x: 20 * IN, y: 20 * IN }))
    d = editPlan(d, 'existing', (p) => drawCountertop(p, 't1', run))
    const { marks, arrows } = changePlan(editPlan(d, 'proposed', (x) => moveElement(x, 't1', { x: 24 * IN, y: 0 })))
    expect(marks.get('t1')).toBe('relocate')
    expect(arrows).toEqual([{ id: 't1', from: { x: 40 * IN, y: 20 * IN }, to: { x: 64 * IN, y: 20 * IN } }])
  })

  it('draws the Plan Element a replacement stands in for as a ghost, and the replacement bold', () => {
    const { plan, marks, arrows } = changePlan(
      editPlan(editPlan(existing, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN })), 'proposed', (d) => replaceElement(d, 'f1', 'f2')),
    )
    expect(plan.appliances.map((a) => a.id)).toEqual(['f2', 'f1'])
    expect(marks.get('f1')).toBe('replace ghost')
    expect(marks.get('f2')).toBe('replace')
    expect(arrows).toEqual([])
  })

  it('marks a modified Plan Element where it is, in place', () => {
    const { plan, marks, arrows } = changePlan(editPlan(existing, 'proposed', (d) => setBoxSize(d, 's1', { width: 36 * IN })))
    expect(plan.fixtures.map((f) => f.id)).toEqual(['s1'])
    expect(marks.get('s1')).toBe('modify')
    expect(arrows).toEqual([])
  })

  it('draws nothing special while the plans match', () => {
    const { plan, marks, arrows } = changePlan(existing)
    expect(plan).toEqual(existing.existingPlan)
    expect([...marks]).toEqual([])
    expect(arrows).toEqual([])
  })
})

describe('a box\'s own name', () => {
  it('is trimmed, and a blank one clears it', () => {
    const named = editPlan(existing, 'existing', (p) => setBoxName(p, 's1', '  Prep sink '))
    expect(named.existingPlan.fixtures[0].name).toBe('Prep sink')
    expect(editPlan(named, 'existing', (p) => setBoxName(p, 's1', '  ')).existingPlan.fixtures[0].name).toBeUndefined()
  })

  it('renaming makes no Change, and does not alter a Change\'s snapshot', () => {
    expect(changes(editPlan(existing, 'proposed', (d) => setBoxName(d, 's1', 'Prep sink')))).toEqual([])
    const moved = editPlan(existing, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 }))
    expect(changeSnapshots(editPlan(moved, 'proposed', (d) => setBoxName(d, 's1', 'Prep sink')))).toEqual(changeSnapshots(moved))
  })

  it('a Change carries its Plan Element\'s name: a Remove its Existing Plan name, others their Proposed Plan name', () => {
    const named = editPlan(existing, 'existing', (p) => setBoxName(p, 's1', 'Prep sink'))
    expect(changes(editPlan(named, 'proposed', (d) => deleteElement(d, 's1')))[0].name).toBe('Prep sink')
    const p = editPlan(named, 'proposed', (d) => setBoxName(moveElement(d, 's1', { x: 24 * IN, y: 0 }), 's1', 'Bar sink'))
    expect(changes(p)[0]).toMatchObject({ kind: 'relocate', name: 'Bar sink' })
    expect(changes(editPlan(existing, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 })))[0].name).toBeUndefined()
  })

  it('a replacement keeps the name', () => {
    const p = editPlan(editPlan(existing, 'existing', (p) => setBoxName(p, 's1', 'Prep sink')), 'proposed', (d) => replaceElement(d, 's1', 's2'))
    expect(proposedPlan(p).fixtures[0]).toMatchObject({ id: 's2', name: 'Prep sink' })
    expect(changes(p)[0]).toMatchObject({ kind: 'replace', name: 'Prep sink' })
  })
})

it('a different Wall height is a Modify, even to or from the ceiling, until it is set back', () => {
  const at = (doc: ProjectDocument, which: 'existing' | 'proposed', inches?: number) => editPlan(doc, which, (p) => setWallHeight(p, 'w', inches && inches * IN))
  const full = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }))
  const low = at(full, 'existing', 42)
  const differs = (doc: ProjectDocument) => changes(doc).map((c) => [c.kind, c.differences])
  expect(differs(at(full, 'proposed', 42))).toEqual([['modify', [{ property: 'height', before: undefined, after: 42 * IN }]]])
  expect(differs(at(low, 'proposed'))).toEqual([['modify', [{ property: 'height', before: 42 * IN, after: undefined }]]])
  expect(differs(at(low, 'proposed', 48))).toEqual([['modify', [{ property: 'height', before: 42 * IN, after: 48 * IN }]]])
  expect(changes(at(at(full, 'proposed', 42), 'proposed'))).toEqual([])
  expect(changes(at(at(low, 'proposed'), 'proposed', 42))).toEqual([])
})

describe('a changed Ceiling Height', () => {
  const corners = (x: number) => [{ x, y: 0 }, { x: x + 120 * IN, y: 0 }, { x: x + 120 * IN, y: 120 * IN }, { x, y: 120 * IN }]
  const spaces = editPlan(createProject('p', 'k'), 'existing', (p) => drawSpace(drawSpace(p, 'k', corners(0), 'Kitchen'), 'd', corners(120 * IN), 'Dining'))
  const height = (doc: ProjectDocument, which: 'existing' | 'proposed', inches?: number) => editPlan(doc, which, (p) => setCeilingHeight(p, 'k', inches && inches * IN))
  const raised = height(height(spaces, 'existing', 90), 'proposed', 96)

  it('is a Modify in its own Space, with the height before and after', () => {
    expect(changes(raised)).toEqual([
      { id: 'modify:k', kind: 'modify', elementId: 'k', elementKind: 'ceiling', space: 'Kitchen', differences: [{ property: 'ceilingHeight', before: 90 * IN, after: 96 * IN }] },
    ])
  })

  it('is no Change once set back, or while either plan gives none', () => {
    expect(changes(height(raised, 'proposed', 90))).toEqual([])
    expect(changes(height(raised, 'proposed'))).toEqual([])
    expect(changes(height(spaces, 'proposed', 96))).toEqual([])
  })

  it('renaming, reshaping, moving, adding, deleting and merging Spaces still make no Change', () => {
    const measured = height(spaces, 'existing', 90)
    const edited = [
      editPlan(measured, 'proposed', (p) => setSpaceName(p, 'k', 'Galley')),
      editPlan(measured, 'proposed', (p) => moveElement(p, 'k', { x: 24 * IN, y: 0 })),
      editPlan(measured, 'proposed', (p) => setCeilingHeight(drawSpace(p, 'n', corners(240 * IN), 'Pantry'), 'n', 80 * IN)),
      editPlan(measured, 'proposed', (p) => deleteElement(p, 'k')),
      // Merged: Dining is gone and the Kitchen reaches over it.
      editPlan(measured, 'proposed', (p) => ({ ...p, spaces: p.spaces.filter((s) => s.id === 'k').map((s) => ({ ...s, points: [...corners(0).slice(0, 1), ...corners(120 * IN).slice(1, 3), ...corners(0).slice(3)] })) })),
    ]
    expect(edited.map(changes)).toEqual([[], [], [], [], []])
  })

  it('the Change Plan marks the Space as a Modify, at its new height', () => {
    const { plan, marks } = changePlan(raised)
    expect(marks.get('k')).toBe('modify')
    expect(plan.spaces.map((s) => [s.id, s.ceilingHeight])).toEqual([['k', 96 * IN], ['d', undefined]])
  })
})

describe('what pointing at a Remove shows', () => {
  // A Wall with a door and a Backsplash, and a Cabinet against it.
  const at = (x: number, y = 0) => ({ x: x * IN, y: y * IN })
  const furnished = editPlan(existing, 'existing', (p) =>
    placeElement(placeBacksplash(placeElement(p, 'd1', 'door', at(20)), 'b1', at(80, 3)), 'c1', 'base-cabinet', at(80, 12)))
  const without = (...ids: string[]) => editPlan(furnished, 'proposed', (p) => ids.reduce(deleteElement, p))
  const preview = (doc: ProjectDocument, id: string) => withPreview(drawnPlan(doc, 'proposed'), broughtBack(doc, id))
  const has = (doc: ProjectDocument, id: string) => [...broughtBack(doc, id).ids].sort()

  it('is the item alone, as a ghost beside what the Proposed Plan has', () => {
    const { plan, marks, arrows } = preview(editPlan(without('s1', 'c1'), 'proposed', (p) => placeElement(p, 'f1', 'fridge', at(100, 60))), 's1')
    expect(plan.fixtures.map((f) => f.id)).toEqual(['s1'])
    expect(plan.cabinets).toEqual([])
    expect([...marks]).toEqual([['s1', 'remove ghost']])
    expect(arrows).toEqual([])
  })

  it('takes in the Openings and Backsplashes that come back with a Wall', () => {
    expect(has(without('w1'), 'w1')).toEqual(['b1', 'd1', 'w1'])
    expect(preview(without('w1'), 'w1').plan.walls.map((w) => w.id)).toEqual(['w1'])
  })

  it('is only an Opening or Backsplash whose Wall is removed too, placed by that Wall but without it', () => {
    for (const id of ['d1', 'b1']) {
      const { plan, preview: shown } = preview(without('w1'), id)
      expect(has(without('w1'), id)).toEqual([id])
      expect(plan.walls).toEqual([])
      expect([...plan.openings, ...plan.backsplashes].map((e) => e.id)).toEqual([id])
      expect(shown!.hung.map((w) => w.id)).toEqual(['w1'])
    }
  })

  it('is where Restore puts it, even against a Wall that was turned since', () => {
    for (const id of ['c1', 'd1', 'b1']) {
      const doc = editPlan(without(id), 'proposed', (p) => setWallAngle(p, 'w1', 90))
      const find = (plan: Plan) => [...plan.cabinets, ...plan.openings, ...plan.backsplashes].find((e) => e.id === id)
      expect(find(proposedPlan(doc))).toBeUndefined()
      expect(find(preview(doc, id).plan)).toEqual(find(proposedPlan(restoreElement(doc, id))))
    }
    expect(preview(editPlan(without('c1'), 'proposed', (p) => setWallAngle(p, 'w1', 90)), 'c1').plan.cabinets[0].angle).not.toBe(furnished.existingPlan.cabinets[0].angle)
  })

  it('shows a Backsplash that another one keeps from being restored', () => {
    const doc = editPlan(without('b1'), 'proposed', (p) => placeBacksplash(p, 'b2', at(80, 3)))
    expect(restoreElement(doc, 'b1')).toBe(doc)
    expect(preview(doc, 'b1').plan.backsplashes.map((b) => b.id)).toEqual(['b2', 'b1'])
  })
})
