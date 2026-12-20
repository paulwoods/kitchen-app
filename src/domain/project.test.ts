import { describe, expect, it } from 'vitest'
import { cabinetsUnder, createProject, drawCountertop, drawFlooring, drawSpace, setCountertopHeight, setCountertopMaterial, setSpaceName, spaceOf, setFlooringMaterial, deleteElement, drawWall, measureWall, moveElement, placeElement, setBoxSize, setOpeningSize, setWallAngle, setWallLoadBearing, setWallLength, setWallThickness, wallEnd, linkUtilityPoint, detachUtilityPoint, setUtilityPoint, utilityPointsOf, servedElements, labelAt, wallJoins, joinWalls, wallPoint, onProposedPlan, correctExistingPlan, proposedPlan } from './project.ts'
import { changes } from './changes.ts'
import type { ProjectDocument } from './project.ts'

const IN = 16

describe('Project', () => {
  it('starts with an empty Existing Plan', () => {
    const p = createProject('p1', 'Smith kitchen')
    expect(p).toMatchObject({ id: 'p1', name: 'Smith kitchen' })
    expect(p.existingPlan.walls).toEqual([])
  })
})

describe('drawing Walls on the Existing Plan', () => {
  it('snaps both corners to the nearest inch', () => {
    const p = drawWall(createProject('p', 'k'), 'w1', { x: 5, y: 3 }, { x: 120 * IN + 9, y: 2 })
    const [w] = p.existingPlan.walls
    expect(w.start).toEqual({ x: 0, y: 0 })
    expect(w.length).toBe(121 * IN)
    expect(w.angle).toBe(0)
    expect(wallEnd(w)).toEqual({ x: 121 * IN, y: 0 })
  })

  it('records the angle in degrees, 90 pointing down the screen', () => {
    const p = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 0, y: 96 * IN })
    const [w] = p.existingPlan.walls
    expect(w.angle).toBe(90)
    expect(w.length).toBe(96 * IN)
  })

  it('gives new Walls a default thickness of 4 1/2"', () => {
    const p = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 48 * IN, y: 0 })
    expect(p.existingPlan.walls[0].thickness).toBe(72)
  })

  it('ignores a Wall whose corners snap to the same point', () => {
    const start = createProject('p', 'k')
    expect(drawWall(start, 'w1', { x: 1, y: 1 }, { x: 6, y: 2 })).toBe(start)
  })

  it('does not change the original document', () => {
    const start = createProject('p', 'k')
    drawWall(start, 'w1', { x: 0, y: 0 }, { x: 48 * IN, y: 0 })
    expect(start.existingPlan.walls).toEqual([])
  })
})

describe('typed Wall dimensions are authoritative', () => {
  const drawn = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 119 * IN, y: 3 * IN })

  it('a typed length moves the end corner, keeping start and angle', () => {
    const w = setWallLength(drawn, 'w1', 1992).existingPlan.walls[0]
    expect(w.length).toBe(1992)
    expect(w.start).toEqual({ x: 0, y: 0 })
    expect(w.angle).toBe(drawn.existingPlan.walls[0].angle)
  })

  it('a typed angle swings the Wall around its start corner, keeping length', () => {
    const w = setWallAngle(setWallLength(drawn, 'w1', 120 * IN), 'w1', 0).existingPlan.walls[0]
    expect(w.angle).toBe(0)
    expect(wallEnd(w)).toEqual({ x: 120 * IN, y: 0 })
  })

  it('a typed thickness is stored', () => {
    expect(setWallThickness(drawn, 'w1', 96).existingPlan.walls[0].thickness).toBe(96)
  })

  it('rejects non-positive lengths and thicknesses', () => {
    expect(setWallLength(drawn, 'w1', 0)).toBe(drawn)
    expect(setWallThickness(drawn, 'w1', -1)).toBe(drawn)
    expect(setWallLength(drawn, 'w1', Infinity)).toBe(drawn)
    expect(setWallThickness(drawn, 'w1', NaN)).toBe(drawn)
  })
})

describe('deleting a Plan Element corrects the Existing Plan', () => {
  const two = drawWall(drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 }), 'w2', { x: 96 * IN, y: 0 }, { x: 96 * IN, y: 48 * IN })

  it('removes only that Wall', () => {
    const p = deleteElement(two, 'w1')
    expect(p.existingPlan.walls.map((w) => w.id)).toEqual(['w2'])
    expect(p.existingPlan.walls[0]).toEqual(two.existingPlan.walls[1])
    expect(two.existingPlan.walls).toHaveLength(2)
  })

  it('ignores an unknown id', () => {
    expect(deleteElement(two, 'nope')).toBe(two)
  })

  it('takes a Wall\'s Openings with it, leaving other Walls\' Openings', () => {
    const p = placeElement(placeElement(two, 'o1', 'door', { x: 48 * IN, y: 0 }), 'o2', 'window', { x: 96 * IN, y: 24 * IN })
    expect(deleteElement(p, 'w1').existingPlan.openings.map((o) => o.id)).toEqual(['o2'])
  })

  it('removes an Opening, Cabinet, Appliance or Fixture by id', () => {
    let p = placeElement(two, 'o1', 'door', { x: 48 * IN, y: 0 })
    p = placeElement(p, 'c1', 'island', { x: 48 * IN, y: 48 * IN })
    p = placeElement(p, 'a1', 'fridge', { x: 20 * IN, y: 48 * IN })
    p = placeElement(p, 'f1', 'sink', { x: 70 * IN, y: 48 * IN })
    for (const id of ['o1', 'c1', 'a1', 'f1']) p = deleteElement(p, id)
    const { openings, cabinets, appliances, fixtures, walls } = p.existingPlan
    expect([openings, cabinets, appliances, fixtures]).toEqual([[], [], [], []])
    expect(walls).toHaveLength(2)
  })
})

describe('a drawn Wall snaps its corners onto Walls within its thickness', () => {
  const across = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 })
  const second = (from: { x: number; y: number }, to: { x: number; y: number }) => drawWall(across, 'w2', from, to).existingPlan.walls[1]

  it('a corner drawn 1" from a Wall\'s end lands on that end', () => {
    expect(second({ x: 97 * IN, y: IN }, { x: 97 * IN, y: 48 * IN }).start).toEqual({ x: 96 * IN, y: 0 })
  })

  it('a Wall drawn square to another and stopping 3" short of its centreline is lengthened to meet it', () => {
    const w = second({ x: 48 * IN, y: 48 * IN }, { x: 48 * IN, y: 3 * IN })
    expect(w).toMatchObject({ start: { x: 48 * IN, y: 48 * IN }, length: 48 * IN, angle: 270 })
  })

  it('a Wall overshooting a crossing Wall\'s centreline by 3" is shortened to it', () => {
    const w = second({ x: 48 * IN, y: 48 * IN }, { x: 48 * IN, y: -3 * IN })
    expect(w).toMatchObject({ length: 48 * IN, angle: 270 })
  })

  it('the start corner snaps onto a centreline the same way', () => {
    expect(second({ x: 48 * IN, y: 2 * IN }, { x: 48 * IN, y: 48 * IN })).toMatchObject({ start: { x: 48 * IN, y: 0 }, length: 48 * IN })
  })

  it('a corner in reach of both an end and a centreline snaps to the end', () => {
    expect(wallEnd(second({ x: 94 * IN, y: 48 * IN }, { x: 94 * IN, y: 2 * IN }))).toEqual({ x: 96 * IN, y: 0 })
  })

  it('a corner further than the Wall is thick from every Wall is only rounded to the inch', () => {
    expect(wallEnd(second({ x: 48 * IN, y: 48 * IN }, { x: 48 * IN + 3, y: 5 * IN }))).toEqual({ x: 48 * IN, y: 5 * IN })
  })

  it('two in-line Walls drawn end to end meet exactly and join', () => {
    const p = drawWall(across, 'w2', { x: 97 * IN, y: IN }, { x: 144 * IN, y: 0 })
    expect(p.existingPlan.walls[1].start).toEqual({ x: 96 * IN, y: 0 })
    expect(wallJoins(p, 'w1')).toEqual([{ end: 'end', otherId: 'w2' }])
  })

  it('a short Wall drawn on from another\'s end is kept, not snapped back onto its own start', () => {
    expect(second({ x: 96 * IN, y: 0 }, { x: 96 * IN, y: 3 * IN })).toMatchObject({ start: { x: 96 * IN, y: 0 }, length: 3 * IN })
  })

  it('the preview measures the Wall that drawing will create', () => {
    const [from, to] = [{ x: 48 * IN, y: 48 * IN }, { x: 48 * IN, y: 3 * IN }]
    const { start, length, angle } = second(from, to)
    expect(measureWall(from, to, across.existingPlan.walls)).toEqual({ start, length, angle })
  })

  it('a typed length never snaps', () => {
    const p = drawWall(across, 'w2', { x: 48 * IN, y: 48 * IN }, { x: 48 * IN, y: 10 * IN })
    expect(setWallLength(p, 'w2', 46 * IN).existingPlan.walls[1].length).toBe(46 * IN)
  })
})

describe('measuring a Wall before it is drawn', () => {
  it('gives the snapped length and angle the drawn Wall will have', () => {
    const from = { x: 3, y: -2 }
    const to = { x: 36 * IN + 5, y: 48 * IN - 4 }
    expect(measureWall(from, to)).toEqual({ start: { x: 0, y: 0 }, length: 60 * IN, angle: expect.closeTo(53.13, 2) })
    const [w] = drawWall(createProject('p', 'k'), 'w1', from, to).existingPlan.walls
    expect(measureWall(from, to)).toEqual({ start: w.start, length: w.length, angle: w.angle })
  })

  it('measures angles clockwise on screen from pointing right', () => {
    expect(measureWall({ x: 0, y: 0 }, { x: 0, y: 10 * IN })?.angle).toBe(90)
    expect(measureWall({ x: 0, y: 0 }, { x: -10 * IN, y: 0 })?.angle).toBe(180)
    expect(measureWall({ x: 0, y: 0 }, { x: 0, y: -10 * IN })?.angle).toBe(270)
  })

  it('has nothing to measure when both corners snap to the same point', () => {
    expect(measureWall({ x: 0, y: 0 }, { x: 5, y: 6 })).toBeNull()
  })
})

describe('load-bearing Walls', () => {
  const p = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 })

  it('a new Wall is not load-bearing', () => {
    expect(p.existingPlan.walls[0].loadBearing).toBe(false)
  })

  it('a Wall can be marked load-bearing and back', () => {
    const marked = setWallLoadBearing(p, 'w1', true)
    expect(marked.existingPlan.walls[0].loadBearing).toBe(true)
    expect(setWallLoadBearing(marked, 'w1', false).existingPlan.walls[0].loadBearing).toBe(false)
  })
})

describe('Openings sit within a Wall', () => {
  // A 10' Wall along the top, 4 1/2" thick.
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })

  it('a door dropped on a Wall is centred on the drop point along it', () => {
    const [o] = placeElement(room, 'o1', 'door', { x: 60 * IN, y: 3 * IN }).existingPlan.openings
    expect(o).toMatchObject({ id: 'o1', kind: 'door', wallId: 'w1', offset: 44 * IN, width: 32 * IN })
  })

  it('an Opening dropped away from every Wall is not placed', () => {
    expect(placeElement(room, 'o1', 'window', { x: 60 * IN, y: 60 * IN })).toBe(room)
  })

  it('an Opening never runs past the end of its Wall', () => {
    const [o] = placeElement(room, 'o1', 'door', { x: 2 * IN, y: 0 }).existingPlan.openings
    expect(o.offset).toBe(0)
    const [o2] = placeElement(room, 'o2', 'door', { x: 119 * IN, y: 0 }).existingPlan.openings
    expect(o2.offset).toBe(88 * IN)
  })
})

describe('moving an Opening', () => {
  const room = placeElement(
    drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }),
    'o1', 'door', { x: 60 * IN, y: 0 },
  )

  it('slides it along its Wall, ignoring any pull away from the Wall', () => {
    const [o] = moveElement(room, 'o1', { x: 12 * IN, y: 50 * IN }).existingPlan.openings
    expect(o).toMatchObject({ id: 'o1', wallId: 'w1', offset: 56 * IN })
  })

  it('stops at the end of its Wall', () => {
    expect(moveElement(room, 'o1', { x: 200 * IN, y: 0 }).existingPlan.openings[0].offset).toBe(88 * IN)
  })
})

describe('moving a Wall', () => {
  const room = placeElement(
    drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }),
    'o1', 'door', { x: 60 * IN, y: 0 },
  )

  it('shifts it by the snapped distance, keeping its length, angle and Openings', () => {
    const p = moveElement(room, 'w1', { x: 10 * IN + 3, y: 24 * IN - 2 })
    expect(p.existingPlan.walls[0]).toMatchObject({ id: 'w1', start: { x: 10 * IN, y: 24 * IN }, length: 120 * IN, angle: 0 })
    expect(p.existingPlan.openings).toEqual(room.existingPlan.openings)
  })
})

describe('Cabinets snap to Walls', () => {
  // A 10' Wall along the top, 4 1/2" thick; the room is below it.
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const face = 2 * IN + 4 // half the Wall's thickness

  it('a Base Cabinet dropped near a Wall backs onto its face, front facing the room', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN + 5, y: 20 * IN }).existingPlan.cabinets
    expect(c).toMatchObject({ id: 'c1', kind: 'base-cabinet', width: 24 * IN, depth: 24 * IN, angle: 0 })
    expect(c.position).toEqual({ x: 50 * IN, y: face + 12 * IN })
  })

  it('on the far side of the Wall it backs onto the other face, turned round', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: -20 * IN }).existingPlan.cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: -(face + 12 * IN) })
    expect(c.angle).toBe(180)
  })

  it('stops at the face of a thicker Wall meeting it in a corner', () => {
    const corner = setWallThickness(drawWall(room, 'w0', { x: 0, y: 96 * IN }, { x: 0, y: 0 }), 'w0', 8 * IN)
    const [c] = placeElement(corner, 'c1', 'base-cabinet', { x: 14 * IN, y: 10 * IN }).existingPlan.cabinets
    expect(c.position.x).toBe(4 * IN + 12 * IN)
  })

  it('runs right to the end of a Wall where nothing meets it', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 3 * IN, y: 10 * IN }).existingPlan.cabinets
    expect(c.position.x).toBe(12 * IN)
  })

  it('a Wall Cabinet snaps the same way, hung above the floor', () => {
    const [c] = placeElement(room, 'c1', 'wall-cabinet', { x: 50 * IN, y: 10 * IN }).existingPlan.cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: face + 6 * IN })
    expect(c.elevation).toBe(54 * IN)
  })

  it('a Cabinet dropped away from every Wall stays where it is dropped', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 80 * IN + 3 }).existingPlan.cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: 80 * IN })
  })

  it('an Island is free-standing even right beside a Wall', () => {
    const [c] = placeElement(room, 'c1', 'island', { x: 50 * IN, y: 20 * IN }).existingPlan.cabinets
    expect(c).toMatchObject({ kind: 'island', position: { x: 50 * IN, y: 20 * IN }, angle: 0 })
  })
})

describe('moving Cabinets, Appliances and Fixtures', () => {
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const flush = 2 * IN + 4 + 12 * IN
  const withCabinet = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN })

  it('a Cabinet slid along its Wall stays flush with it', () => {
    const [c] = moveElement(withCabinet, 'c1', { x: 10 * IN, y: 3 * IN }).existingPlan.cabinets
    expect(c.position).toEqual({ x: 60 * IN, y: flush })
  })

  it('a Cabinet dragged out into the room leaves the Wall', () => {
    const [c] = moveElement(withCabinet, 'c1', { x: 0, y: 60 * IN }).existingPlan.cabinets
    expect(c).toMatchObject({ id: 'c1', position: { x: 50 * IN, y: 74 * IN }, angle: 0 })
  })

  it('a cooktop moves freely, even beside a Wall', () => {
    const p = placeElement(room, 'a1', 'cooktop', { x: 50 * IN, y: 80 * IN })
    const [a] = moveElement(p, 'a1', { x: 5 * IN, y: -70 * IN }).existingPlan.appliances
    expect(a).toMatchObject({ id: 'a1', position: { x: 55 * IN, y: 10 * IN } })
  })
})

describe('typed sizes and heights', () => {
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const face = 2 * IN + 4

  it('a Cabinet keeps its back to the Wall when its depth changes', () => {
    const p = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN })
    const [c] = setBoxSize(p, 'c1', { depth: 12 * IN, height: 30 * IN }).existingPlan.cabinets
    expect(c).toMatchObject({ depth: 12 * IN, height: 30 * IN, position: { x: 50 * IN, y: face + 6 * IN } })
  })

  it('heights off the floor can be zero, sizes cannot', () => {
    const p = placeElement(room, 'a1', 'microwave', { x: 50 * IN, y: 80 * IN })
    expect(setBoxSize(p, 'a1', { elevation: 0 }).existingPlan.appliances[0].elevation).toBe(0)
    expect(setBoxSize(p, 'a1', { elevation: -1 })).toBe(p)
    expect(setBoxSize(p, 'a1', { width: 0 })).toBe(p)
    expect(setBoxSize(p, 'a1', { depth: NaN })).toBe(p)
  })

  it('an Island can be turned to any angle', () => {
    const p = placeElement(room, 'i1', 'island', { x: 60 * IN, y: 80 * IN })
    expect(setBoxSize(p, 'i1', { angle: 450 }).existingPlan.cabinets[0].angle).toBe(90)
  })

  it('a wider Opening grows about its centre and must still fit its Wall', () => {
    const p = placeElement(room, 'o1', 'door', { x: 60 * IN, y: 0 })
    const [o] = setOpeningSize(p, 'o1', { width: 36 * IN, height: 84 * IN }).existingPlan.openings
    expect(o).toMatchObject({ offset: 42 * IN, width: 36 * IN, height: 84 * IN })
    expect(setOpeningSize(p, 'o1', { width: 121 * IN })).toBe(p)
    expect(setOpeningSize(p, 'o1', { sillHeight: 0 }).existingPlan.openings[0].sillHeight).toBe(0)
  })
})

describe('Openings stay within a Wall whose length changes', () => {
  const p = placeElement(drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o1', 'door', { x: 100 * IN, y: 0 })

  it('a shorter Wall pulls its Openings back inside', () => {
    expect(setWallLength(p, 'w1', 60 * IN).existingPlan.openings[0]).toMatchObject({ offset: 28 * IN, width: 32 * IN })
    expect(setWallLength(p, 'w1', 20 * IN).existingPlan.openings[0]).toMatchObject({ offset: 0, width: 20 * IN })
  })
})

describe('a Cabinet in a corner', () => {
  // Walls meet at the top-right corner: A along the top, B down the right side.
  const corner = drawWall(drawWall(createProject('p', 'k'), 'a', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'b', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN })
  const onB = placeElement(corner, 'c1', 'base-cabinet', { x: 110 * IN, y: 14 * IN })

  it('stays on its own Wall when edited or nudged', () => {
    expect(onB.existingPlan.cabinets[0].angle).toBe(90)
    expect(setBoxSize(onB, 'c1', { height: 36 * IN }).existingPlan.cabinets[0]).toMatchObject({ angle: 90, position: onB.existingPlan.cabinets[0].position })
    expect(moveElement(onB, 'c1', { x: 0, y: -IN }).existingPlan.cabinets[0].angle).toBe(90)
  })
})

describe('a Cabinet follows the Wall it is attached to', () => {
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const flush = 2 * IN + 4 + 12 * IN
  const p = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN })

  it('moves with its Wall', () => {
    const [c] = moveElement(p, 'w1', { x: 10 * IN, y: 24 * IN }).existingPlan.cabinets
    expect(c.position).toEqual({ x: 60 * IN, y: 24 * IN + flush })
  })

  it('turns with its Wall, keeping its back to the face', () => {
    const [c] = setWallAngle(p, 'w1', 90).existingPlan.cabinets
    expect(c).toMatchObject({ angle: 90, position: { x: -flush, y: 50 * IN } })
  })

  it('stays against the face when the Wall gets thicker', () => {
    const [c] = setWallThickness(p, 'w1', 6 * IN).existingPlan.cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: 15 * IN })
  })

  it('slides back inside a shortened Wall without changing width, centred if the Wall is too short', () => {
    expect(setWallLength(p, 'w1', 40 * IN).existingPlan.cabinets[0]).toMatchObject({ width: 24 * IN, position: { x: 28 * IN, y: flush } })
    expect(setWallLength(p, 'w1', 20 * IN).existingPlan.cabinets[0]).toMatchObject({ width: 24 * IN, position: { x: 10 * IN, y: flush } })
  })

  it('stays where it is, free-standing, when its Wall is deleted', () => {
    const before = p.existingPlan.cabinets[0]
    const [c] = deleteElement(p, 'w1').existingPlan.cabinets
    expect(c.position).toEqual(before.position)
    expect(c.wall).toBeUndefined()
    // ...and no longer follows anything: a new Wall drawn later doesn't move it
    expect(drawWall(deleteElement(p, 'w1'), 'w2', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }).existingPlan.cabinets[0].position).toEqual(before.position)
  })

  it('comes loose when dragged out of reach of its Wall', () => {
    const [c] = moveElement(p, 'c1', { x: 0, y: 60 * IN }).existingPlan.cabinets
    expect(c.wall).toBeUndefined()
    expect(moveElement(moveElement(p, 'c1', { x: 0, y: 60 * IN }), 'w1', { x: 0, y: 12 * IN }).existingPlan.cabinets[0].position).toEqual(c.position)
  })
})

describe('Appliances attach to Walls', () => {
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const face = 2 * IN + 4

  it.each(['range', 'fridge', 'dishwasher', 'wall-oven', 'microwave', 'hood'] as const)('a %s dropped near a Wall seats against its face', (kind) => {
    const [a] = placeElement(room, 'a1', kind, { x: 50 * IN, y: 20 * IN }).existingPlan.appliances
    expect(a).toMatchObject({ angle: 0, position: { x: 50 * IN, y: face + a.depth / 2 }, wall: { wallId: 'w1', side: 1 } })
  })

  it('a cooktop sits in the Countertop, not against a Wall', () => {
    const [a] = placeElement(room, 'a1', 'cooktop', { x: 50 * IN, y: 20 * IN }).existingPlan.appliances
    expect(a).toMatchObject({ position: { x: 50 * IN, y: 20 * IN } })
    expect('wall' in a).toBe(false)
  })

  const p = placeElement(room, 'a1', 'fridge', { x: 50 * IN, y: 20 * IN }) // 36" wide, 30" deep
  const flush = face + 15 * IN

  it('follows its Wall when the Wall is moved, turned, thickened or shortened', () => {
    expect(moveElement(p, 'w1', { x: 10 * IN, y: 24 * IN }).existingPlan.appliances[0].position).toEqual({ x: 60 * IN, y: 24 * IN + flush })
    expect(setWallAngle(p, 'w1', 90).existingPlan.appliances[0]).toMatchObject({ angle: 90, position: { x: -flush, y: 50 * IN } })
    expect(setWallThickness(p, 'w1', 6 * IN).existingPlan.appliances[0].position).toEqual({ x: 50 * IN, y: 3 * IN + 15 * IN })
    expect(setWallLength(p, 'w1', 40 * IN).existingPlan.appliances[0].position).toEqual({ x: 22 * IN, y: flush })
    expect(setWallLength(p, 'w1', 200 * IN).existingPlan.appliances[0].position).toEqual({ x: 50 * IN, y: flush })
  })

  it('stays where it is, free-standing, when its Wall is deleted', () => {
    const [a] = deleteElement(p, 'w1').existingPlan.appliances
    expect(a.position).toEqual(p.existingPlan.appliances[0].position)
    expect(a.wall).toBeUndefined()
  })

  it('keeps its back to the Wall, within its clear span and at its angle, whatever size is typed', () => {
    expect(setBoxSize(p, 'a1', { depth: 24 * IN }).existingPlan.appliances[0]).toMatchObject({ depth: 24 * IN, angle: 0, position: { x: 50 * IN, y: face + 12 * IN } })
    expect(setBoxSize(p, 'a1', { width: 110 * IN }).existingPlan.appliances[0].position).toEqual({ x: 55 * IN, y: flush })
    expect(setBoxSize(p, 'a1', { angle: 45 }).existingPlan.appliances[0].angle).toBe(0)
  })

  it('in a corner, keeps to its own Wall while in reach', () => {
    const corner = drawWall(room, 'w2', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN })
    const onW2 = placeElement(corner, 'd1', 'dishwasher', { x: 110 * IN, y: 14 * IN })
    expect(onW2.existingPlan.appliances[0]).toMatchObject({ angle: 90, wall: { wallId: 'w2' } })
    expect(moveElement(onW2, 'd1', { x: 0, y: -IN }).existingPlan.appliances[0]).toMatchObject({ angle: 90, wall: { wallId: 'w2' } })
  })

  it('takes its linked Utility Points along when its Wall moves', () => {
    const linked = linkUtilityPoint(placeElement(p, 'u1', 'outlet', { x: 50 * IN, y: 4 * IN }), 'u1', 'a1')
    const moved = moveElement(linked, 'w1', { x: 10 * IN, y: 24 * IN }).existingPlan.utilityPoints[0]
    expect(moved.position).toEqual({ x: 60 * IN, y: 28 * IN })
  })
})

describe('Cabinets and Appliances snap end to end', () => {
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const run = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN }) // 38" to 62"
  const xOf = (doc: ProjectDocument, id: string) => [...doc.existingPlan.cabinets, ...doc.existingPlan.appliances].find((b) => b.id === id)!.position.x

  it('a Base Cabinet dragged to within 3" of another\'s end on the same Wall ends up touching it', () => {
    const p = placeElement(run, 'c2', 'base-cabinet', { x: 90 * IN, y: 20 * IN })
    expect(xOf(moveElement(p, 'c2', { x: -14 * IN, y: 0 }), 'c2')).toBe(74 * IN) // dragged to 76": 2" gap
  })

  it('a dishwasher dropped within 3" of a Base Cabinet\'s end on the same Wall ends up touching it', () => {
    expect(xOf(placeElement(run, 'd1', 'dishwasher', { x: 23 * IN, y: 20 * IN }), 'd1')).toBe(26 * IN)
  })

  it('two free-standing boxes at the same angle snap end to end with fronts lined up', () => {
    const island = placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN }) // 48" x 36": 26" to 74", front at 98"
    const [, c] = placeElement(island, 'c2', 'base-cabinet', { x: 88 * IN, y: 85 * IN }).existingPlan.cabinets
    expect(c.position).toEqual({ x: 86 * IN, y: 86 * IN })
  })

  it('boxes at different angles do not snap', () => {
    const island = setBoxSize(placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN }), 'i1', { angle: 90 })
    const [, i2] = placeElement(island, 'i2', 'island', { x: 95 * IN, y: 80 * IN }).existingPlan.cabinets
    expect(i2.position.x).toBe(95 * IN)
  })

  it('a gap of more than 3" is left alone', () => {
    expect(xOf(placeElement(run, 'c2', 'base-cabinet', { x: 78 * IN, y: 20 * IN }), 'c2')).toBe(78 * IN)
  })

  it('a hood over a range is not moved, and a Wall Cabinet does not snap to a Base Cabinet', () => {
    const range = placeElement(room, 'r1', 'range', { x: 50 * IN, y: 20 * IN })
    expect(xOf(placeElement(range, 'h1', 'hood', { x: 52 * IN, y: 20 * IN }), 'h1')).toBe(52 * IN)
    expect(xOf(placeElement(run, 'c2', 'wall-cabinet', { x: 78 * IN, y: 20 * IN }), 'c2')).toBe(78 * IN)
  })

  it('sinks, faucets and cooktops neither snap nor are snapped to', () => {
    const island = placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN })
    const [s] = placeElement(island, 's1', 'sink', { x: 90 * IN, y: 80 * IN }).existingPlan.fixtures
    expect(s.position.x).toBe(90 * IN)
    const [a] = placeElement(island, 'a1', 'cooktop', { x: 90 * IN, y: 80 * IN }).existingPlan.appliances
    expect(a.position.x).toBe(90 * IN)
    const cooktop = placeElement(room, 'a1', 'cooktop', { x: 50 * IN, y: 80 * IN }) // 30" wide: 35" to 65"
    const [c] = placeElement(cooktop, 'c1', 'island', { x: 91 * IN, y: 80 * IN }).existingPlan.cabinets
    expect(c.position.x).toBe(91 * IN)
  })

  it('typed width, depth or angle changes never snap', () => {
    const p = placeElement(run, 'c2', 'base-cabinet', { x: 80 * IN, y: 20 * IN }) // 68" to 92": 6" gap
    expect(xOf(setBoxSize(p, 'c2', { width: 30 * IN }), 'c2')).toBe(80 * IN) // now a 3" gap
    expect(xOf(setBoxSize(p, 'c2', { depth: 30 * IN }), 'c2')).toBe(80 * IN)
    const islands = placeElement(setBoxSize(placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN }), 'i1', { angle: 90 }), 'i2', 'island', { x: 76 * IN, y: 80 * IN })
    expect(setBoxSize(islands, 'i1', { angle: 0 }).existingPlan.cabinets[1].position.x).toBe(76 * IN)
  })
})

describe('overlapping drops are pushed out to touch their neighbour', () => {
  const room = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const run = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN }) // 38" to 62"
  const xOf = (doc: ProjectDocument, id: string) => [...doc.existingPlan.cabinets, ...doc.existingPlan.appliances].find((b) => b.id === id)!.position.x

  it('a dishwasher dropped half over a Base Cabinet ends up touching its nearer end', () => {
    expect(xOf(placeElement(run, 'd1', 'dishwasher', { x: 60 * IN, y: 20 * IN }), 'd1')).toBe(74 * IN)
    expect(xOf(placeElement(run, 'd1', 'dishwasher', { x: 40 * IN, y: 20 * IN }), 'd1')).toBe(26 * IN)
  })

  it('a dragged box is pushed out too', () => {
    const p = placeElement(run, 'd1', 'dishwasher', { x: 90 * IN, y: 20 * IN })
    expect(xOf(moveElement(p, 'd1', { x: -30 * IN, y: 0 }), 'd1')).toBe(74 * IN)
  })

  it('stays where it was dropped if the nearer end is blocked by another box', () => {
    const pair = placeElement(run, 'c2', 'base-cabinet', { x: 74 * IN, y: 20 * IN }) // 62" to 86"
    expect(xOf(placeElement(pair, 'd1', 'dishwasher', { x: 58 * IN, y: 20 * IN }), 'd1')).toBe(58 * IN)
  })

  it('stays where it was dropped if pushing out would go past the Wall\'s clear span', () => {
    const fridgeAtEnd = placeElement(room, 'f1', 'fridge', { x: 20 * IN, y: 20 * IN }) // 2" to 38": 2" from the Wall's end
    expect(xOf(placeElement(fridgeAtEnd, 'd1', 'dishwasher', { x: 16 * IN, y: 20 * IN }), 'd1')).toBe(16 * IN) // nearer end would put it at -10"
  })

  it('a hood over a range is not pushed out', () => {
    const range = placeElement(room, 'r1', 'range', { x: 50 * IN, y: 20 * IN })
    expect(xOf(placeElement(range, 'h1', 'hood', { x: 45 * IN, y: 20 * IN }), 'h1')).toBe(45 * IN)
  })
})

describe('an Opening stops at a corner', () => {
  it('cannot run into the Wall meeting its own', () => {
    const corner = drawWall(drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'w2', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 96 * IN })
    const [o] = placeElement(corner, 'o1', 'door', { x: 119 * IN, y: 0 }).existingPlan.openings
    expect(o.offset).toBe(88 * IN - (2 * IN + 4))
  })

  it('is pulled clear when a Wall is drawn to meet its end', () => {
    const p = placeElement(drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o1', 'door', { x: 119 * IN, y: 0 })
    const [o] = drawWall(p, 'w2', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 96 * IN }).existingPlan.openings
    expect(o.offset).toBe(88 * IN - (2 * IN + 4))
  })
})

// A rectangle from (x, y), w wide and h deep, in inches.
const rect = (x: number, y: number, w: number, h: number) => [
  { x: x * IN, y: y * IN },
  { x: (x + w) * IN, y: y * IN },
  { x: (x + w) * IN, y: (y + h) * IN },
  { x: x * IN, y: (y + h) * IN },
]

describe('Countertops', () => {
  // Three Base Cabinets in a row against a 10' Wall, and a Wall Cabinet above the first.
  let kitchen = drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  for (const [id, x] of [['b1', 12], ['b2', 36], ['b3', 60]] as const) kitchen = placeElement(kitchen, id, 'base-cabinet', { x: x * IN, y: 14 * IN })
  kitchen = placeElement(kitchen, 'u1', 'wall-cabinet', { x: 12 * IN, y: 8 * IN })

  it('is one run spanning every Base Cabinet under it, and no Wall Cabinet', () => {
    const p = drawCountertop(kitchen, 't1', rect(0, 2, 72, 25))
    const [t] = p.existingPlan.countertops
    expect(t).toMatchObject({ id: 't1', height: 36 * IN })
    expect(cabinetsUnder(p.existingPlan, 't1').map((c) => c.id)).toEqual(['b1', 'b2', 'b3'])
  })

  it('can span just some of the Cabinets', () => {
    const p = drawCountertop(kitchen, 't1', rect(0, 2, 48, 25))
    expect(cabinetsUnder(p.existingPlan, 't1').map((c) => c.id)).toEqual(['b1', 'b2'])
  })

  it('spans an Island on its own', () => {
    const p = placeElement(kitchen, 'i1', 'island', { x: 60 * IN, y: 80 * IN })
    expect(cabinetsUnder(drawCountertop(p, 't1', rect(34, 60, 52, 40)).existingPlan, 't1').map((c) => c.id)).toEqual(['i1'])
  })

  it('is not placed where there is no Cabinet under it', () => {
    expect(drawCountertop(kitchen, 't1', rect(0, 60, 48, 25))).toBe(kitchen)
  })

  it('needs an area: fewer than three corners, or corners in a line, are not placed', () => {
    expect(drawCountertop(kitchen, 't1', rect(0, 2, 72, 25).slice(0, 2))).toBe(kitchen)
    expect(drawCountertop(kitchen, 't1', [{ x: 0, y: 0 }, { x: 48 * IN, y: 0 }, { x: 96 * IN, y: 0 }])).toBe(kitchen)
  })
})

describe('Flooring', () => {
  const p = drawFlooring(createProject('p', 'k'), 'f1', rect(0, 0, 120, 96), 'Oak strip')

  it('is an area with a material', () => {
    expect(p.existingPlan.flooring).toEqual([{ id: 'f1', points: rect(0, 0, 120, 96), material: 'Oak strip' }])
  })

  it('can change material, but never to a blank', () => {
    expect(setFlooringMaterial(p, 'f1', '  Porcelain tile ').existingPlan.flooring[0].material).toBe('Porcelain tile')
    expect(setFlooringMaterial(p, 'f1', '   ')).toBe(p)
  })

  it('needs an area and a material', () => {
    const empty = createProject('p', 'k')
    expect(drawFlooring(empty, 'f1', rect(0, 0, 120, 96).slice(0, 2), 'Oak')).toBe(empty)
    expect(drawFlooring(empty, 'f1', rect(0, 0, 120, 96), ' ')).toBe(empty)
  })
})

describe('Spaces', () => {
  // A Kitchen and, through the Wall at x = 120", a Dining room beyond it; a Pantry drawn inside the Kitchen's corner.
  let p = drawSpace(createProject('p', 'k'), 'kitchen', rect(0, 0, 120, 96), 'Kitchen')
  p = drawSpace(p, 'dining', rect(120, 0, 144, 96), 'Dining')
  p = drawSpace(p, 'pantry', rect(0, 60, 36, 36), 'Pantry')
  p = drawWall(p, 'w-top', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  p = drawWall(p, 'w-far', { x: 200 * IN, y: 96 * IN }, { x: 240 * IN, y: 96 * IN })
  p = placeElement(p, 'b1', 'base-cabinet', { x: 60 * IN, y: 14 * IN })
  p = placeElement(p, 'o1', 'door', { x: 60 * IN, y: 0 })
  p = placeElement(p, 'table', 'island', { x: 190 * IN, y: 48 * IN })
  p = placeElement(p, 'shelf', 'tall-cabinet', { x: 18 * IN, y: 80 * IN })
  p = placeElement(p, 'away', 'fridge', { x: 400 * IN, y: 400 * IN })
  p = drawCountertop(p, 't1', rect(40, 2, 40, 25))
  p = drawFlooring(p, 'f1', rect(130, 10, 60, 60), 'Oak')
  const spaceName = (id: string) => spaceOf(p.existingPlan, id)?.name

  it('are named areas', () => {
    expect(p.existingPlan.spaces.map((s) => s.name)).toEqual(['Kitchen', 'Dining', 'Pantry'])
  })

  it('every Plan Element knows the Space it is in, beyond the kitchen too', () => {
    expect(spaceName('b1')).toBe('Kitchen')
    expect(spaceName('o1')).toBe('Kitchen')
    expect(spaceName('w-top')).toBe('Kitchen')
    expect(spaceName('t1')).toBe('Kitchen')
    expect(spaceName('table')).toBe('Dining')
    expect(spaceName('f1')).toBe('Dining')
    expect(spaceName('w-far')).toBe('Dining')
  })

  it('a Space drawn inside another wins for what it holds', () => {
    expect(spaceName('shelf')).toBe('Pantry')
  })

  it('an element outside every Space is in none', () => {
    expect(spaceOf(p.existingPlan, 'away')).toBeUndefined()
  })

  it('can be renamed, but never to a blank, and need an area and a name', () => {
    expect(setSpaceName(p, 'dining', 'Breakfast nook').existingPlan.spaces[1].name).toBe('Breakfast nook')
    expect(setSpaceName(p, 'dining', '')).toBe(p)
    expect(drawSpace(p, 'x', rect(0, 0, 10, 10), ' ')).toBe(p)
    expect(drawSpace(p, 'x', rect(0, 0, 10, 10).slice(2), 'Hall')).toBe(p)
  })
})

describe('selecting, moving, editing and deleting areas', () => {
  let p = placeElement(createProject('p', 'k'), 'i1', 'island', { x: 60 * IN, y: 60 * IN })
  p = drawCountertop(p, 't1', rect(34, 40, 52, 40))
  p = drawFlooring(p, 'f1', rect(0, 0, 120, 96), 'Oak')
  p = drawSpace(p, 's1', rect(0, 0, 120, 96), 'Kitchen')

  it('moves every corner by the snapped distance', () => {
    for (const id of ['t1', 'f1', 's1']) {
      const moved = moveElement(p, id, { x: 12 * IN + 3, y: -6 * IN })
      const after = [...moved.existingPlan.countertops, ...moved.existingPlan.flooring, ...moved.existingPlan.spaces].find((a) => a.id === id)!
      const before = [...p.existingPlan.countertops, ...p.existingPlan.flooring, ...p.existingPlan.spaces].find((a) => a.id === id)!
      expect(after.points).toEqual(before.points.map((q) => ({ x: q.x + 12 * IN, y: q.y - 6 * IN })))
    }
  })

  it('a Countertop\'s height can be typed; it must be above the floor', () => {
    expect(setCountertopHeight(p, 't1', 42 * IN).existingPlan.countertops[0].height).toBe(42 * IN)
    expect(setCountertopHeight(p, 't1', 0)).toBe(p)
  })

  it('a Countertop\'s material is optional: typed text is trimmed, a blank one clears it', () => {
    const quartz = setCountertopMaterial(p, 't1', '  Quartz ')
    expect(p.existingPlan.countertops[0].material).toBeUndefined()
    expect(quartz.existingPlan.countertops[0].material).toBe('Quartz')
    expect(setCountertopMaterial(quartz, 't1', '  ').existingPlan.countertops[0]).not.toHaveProperty('material')
    expect(setCountertopMaterial(p, 'nope', 'Quartz').existingPlan).toEqual(p.existingPlan)
  })

  it('deletes each by id', () => {
    const q = deleteElement(deleteElement(deleteElement(p, 't1'), 'f1'), 's1').existingPlan
    expect([q.countertops, q.flooring, q.spaces]).toEqual([[], [], []])
    expect(q.cabinets).toHaveLength(1)
  })
})

describe('the Space of an L-shaped Countertop', () => {
  it('comes from the Cabinets it spans, not from the middle of the L, which may lie elsewhere', () => {
    // An L of counter along the top and left of the Kitchen; a small Hall sits in the L's inside corner.
    let p = drawSpace(createProject('p', 'k'), 'kitchen', rect(0, 0, 120, 120), 'Kitchen')
    p = drawSpace(p, 'hall', rect(24, 24, 30, 30), 'Hall')
    p = placeElement(p, 'b1', 'island', { x: 60 * IN, y: 12 * IN })
    p = placeElement(p, 'b2', 'island', { x: 12 * IN, y: 60 * IN })
    const L = [{ x: 0, y: 0 }, { x: 96 * IN, y: 0 }, { x: 96 * IN, y: 24 * IN }, { x: 24 * IN, y: 24 * IN }, { x: 24 * IN, y: 96 * IN }, { x: 0, y: 96 * IN }]
    p = drawCountertop(p, 't1', L)
    expect(spaceOf(p.existingPlan, 't1')?.name).toBe('Kitchen')
  })
})

describe('Utility Points', () => {
  let p = placeElement(createProject('p', 'k'), 's1', 'sink', { x: 60 * IN, y: 12 * IN })
  p = placeElement(p, 'r1', 'range', { x: 120 * IN, y: 12 * IN })
  p = placeElement(p, 'c1', 'base-cabinet', { x: 0, y: 60 * IN })
  p = placeElement(p, 'd1', 'drain', { x: 60 * IN + 3, y: 20 * IN })
  const withDrain = p
  const point = (doc: typeof p, id = 'd1') => doc.existingPlan.utilityPoints.find((u) => u.id === id)!

  it('are placed anywhere, snapped to the inch, unlinked, with their kind\'s starting height', () => {
    expect(point(withDrain)).toMatchObject({ id: 'd1', kind: 'drain', position: { x: 60 * IN, y: 20 * IN }, height: 18 * IN })
    expect(point(withDrain).servedId).toBeUndefined()
  })

  it('electrical points carry a rating; others do not', () => {
    const q = placeElement(withDrain, 'o1', 'outlet', { x: 0, y: 0 })
    expect(point(q, 'o1').rating).toBe('120 V 20 A')
    expect(point(q).rating).toBeUndefined()
  })

  it('link to one Served Element and detach again', () => {
    const linked = linkUtilityPoint(withDrain, 'd1', 's1')
    expect(point(linked).servedId).toBe('s1')
    expect(utilityPointsOf(linked.existingPlan, 's1').map((u) => u.id)).toEqual(['d1'])
    const relinked = linkUtilityPoint(linked, 'd1', 'r1')
    expect(point(relinked).servedId).toBe('r1')
    expect(utilityPointsOf(relinked.existingPlan, 's1')).toEqual([])
    const detached = detachUtilityPoint(relinked, 'd1')
    expect(point(detached).servedId).toBeUndefined()
    expect(utilityPointsOf(detached.existingPlan, 'r1')).toEqual([])
  })

  it('serve only Appliances and Fixtures', () => {
    expect(linkUtilityPoint(withDrain, 'd1', 'c1')).toBe(withDrain)
    expect(linkUtilityPoint(withDrain, 'd1', 'nope')).toBe(withDrain)
    expect(linkUtilityPoint(withDrain, 'nope', 's1')).toBe(withDrain)
  })

  it('are detached when their Served Element is deleted', () => {
    const p = deleteElement(linkUtilityPoint(withDrain, 'd1', 's1'), 's1')
    expect(point(p).servedId).toBeUndefined()
  })

  it('can be moved and deleted', () => {
    expect(point(moveElement(withDrain, 'd1', { x: 10 * IN, y: 0 })).position).toEqual({ x: 70 * IN, y: 20 * IN })
    expect(deleteElement(withDrain, 'd1').existingPlan.utilityPoints).toEqual([])
  })

  it('take a typed height and rating', () => {
    const q = placeElement(withDrain, 'o1', 'outlet', { x: 0, y: 0 })
    expect(point(setUtilityPoint(q, 'o1', { height: 42 * IN, rating: ' 240 V 50 A ' }), 'o1')).toMatchObject({ height: 42 * IN, rating: '240 V 50 A' })
    expect(setUtilityPoint(q, 'o1', { height: -1 })).toBe(q)
    expect(setUtilityPoint(q, 'o1', { rating: '  ' })).toBe(q)
    expect(setUtilityPoint(q, 'd1', { rating: '120 V' })).toBe(q) // a drain has no rating
  })

  it('move with their Served Element; detached points stay put', () => {
    let q = placeElement(withDrain, 'w1', 'water-supply', { x: 66 * IN, y: 20 * IN })
    q = moveElement(linkUtilityPoint(q, 'd1', 's1'), 's1', { x: -48 * IN, y: 0 })
    expect(point(q).position).toEqual({ x: 12 * IN, y: 20 * IN })
    expect(point(q, 'w1').position).toEqual({ x: 66 * IN, y: 20 * IN })
  })

  it('Served Elements are the Appliances and Fixtures', () => {
    expect(servedElements(withDrain.existingPlan).map((b) => b.id)).toEqual(['r1', 's1'])
  })

  it('are in the Space they sit in', () => {
    const q = drawSpace(withDrain, 'k', rect(0, 0, 200, 200), 'Kitchen')
    expect(spaceOf(q.existingPlan, 'd1')?.name).toBe('Kitchen')
  })
})

describe('a box\'s label sits just inside its front edge', () => {
  const room = createProject('p', 'k')
  const at = (kind: Parameters<typeof placeElement>[2], angle: number) =>
    setBoxSize(placeElement(room, 'b1', kind, { x: 50 * IN, y: 50 * IN }), 'b1', { angle }).existingPlan

  it('5" in from the front, whichever way the box faces', () => {
    expect(labelAt(at('island', 0).cabinets[0])).toMatchObject({ x: 50 * IN, y: 63 * IN }) // 36" deep: front at 68"
    expect(labelAt(at('island', 90).cabinets[0])).toMatchObject({ x: 37 * IN, y: 50 * IN }) // front faces left
  })

  it('turns with the box, the foot of the text toward its front, but never upside down', () => {
    const turn = (angle: number) => labelAt(at('island', angle).cabinets[0]).angle
    expect([0, 45, 90, 270, 315].map(turn)).toEqual([0, 45, 90, 270, 315])
    expect([135, 180, 225].map(turn)).toEqual([315, 0, 45]) // facing up the screen: turned round to read from below
  })

  it('leaves a Faucet\'s label flat', () => {
    expect(labelAt(at('faucet', 90).fixtures[0]).angle).toBe(0)
  })

  it('stays centred on a box too shallow to hold it', () => {
    expect(labelAt(at('faucet', 0).fixtures[0])).toMatchObject({ x: 50 * IN, y: 50 * IN })
  })
})

describe('joining two in-line Walls on the Existing Plan', () => {
  // A 144" Wall down the screen, then a 33" Wall carrying straight on from its end.
  const pair = drawWall(drawWall(createProject('p', 'k'), 'a', { x: 0, y: 0 }, { x: 0, y: 144 * IN }), 'b', { x: 0, y: 144 * IN }, { x: 0, y: 177 * IN })

  it('offers a join at each end where an in-line Wall touches it', () => {
    expect(wallJoins(pair, 'a')).toEqual([{ end: 'end', otherId: 'b' }])
    expect(wallJoins(pair, 'b')).toEqual([{ end: 'start', otherId: 'a' }])
  })

  it('counts a Wall drawn the other way', () => {
    const reversed = drawWall(drawWall(createProject('p', 'k'), 'a', { x: 0, y: 0 }, { x: 0, y: 144 * IN }), 'b', { x: 0, y: 177 * IN }, { x: 0, y: 144 * IN })
    expect(wallJoins(reversed, 'a')).toEqual([{ end: 'end', otherId: 'b' }])
    expect(wallJoins(reversed, 'b')).toEqual([{ end: 'end', otherId: 'a' }])
  })

  it('closes a gap between their ends no wider than the Wall is thick, as under a Wall crossing there', () => {
    // 144" and 33" Walls drawn short of the 4 1/2" Wall across them: 3" between their ends
    let d = drawWall(createProject('p', 'k'), 'a', { x: 0, y: 23 * IN }, { x: 0, y: 167 * IN })
    d = drawWall(d, 'b', { x: 0, y: 170 * IN }, { x: 0, y: 203 * IN })
    d = drawWall(d, 'x', { x: -240 * IN, y: 169 * IN }, { x: 0, y: 169 * IN })
    expect(wallJoins(d, 'a')).toEqual([{ end: 'end', otherId: 'b' }])
    expect(wallJoins(d, 'b')).toEqual([{ end: 'start', otherId: 'a' }])
    expect(joinWalls(d, 'b', 'start').existingPlan.walls.find((w) => w.id === 'a')).toMatchObject({ start: { x: 0, y: 23 * IN }, length: 180 * IN })
  })

  it('offers nothing for a corner, a gap wider than the Wall is thick, a Wall doubling back over this one, or one off the line', () => {
    const base = drawWall(createProject('p', 'k'), 'a', { x: 0, y: 0 }, { x: 0, y: 144 * IN })
    const corner = drawWall(base, 'b', { x: 0, y: 144 * IN }, { x: 33 * IN, y: 144 * IN })
    const gap = drawWall(base, 'b', { x: 0, y: 149 * IN }, { x: 0, y: 177 * IN })
    const back = drawWall(base, 'b', { x: 0, y: 144 * IN }, { x: 0, y: 100 * IN })
    // within 1/2° but its far end a whole inch off the line
    const skew = drawWall(base, 'b', { x: 0, y: 144 * IN }, { x: IN, y: 288 * IN })
    for (const doc of [corner, gap, back, skew]) expect(wallJoins(doc, 'a')).toEqual([])
  })

  it('joins into one Wall: the one joined at its end keeps its id and start, with the combined length', () => {
    for (const from of ['a', 'b']) {
      const [w, ...rest] = joinWalls(pair, from, from === 'a' ? 'end' : 'start').existingPlan.walls
      expect(rest).toEqual([])
      expect(w).toMatchObject({ id: 'a', start: { x: 0, y: 0 }, angle: 90, length: 177 * IN })
    }
  })

  it('keeps the far end of a Wall drawn the other way', () => {
    const facing = drawWall(drawWall(createProject('p', 'k'), 'a', { x: 0, y: 144 * IN }, { x: 0, y: 0 }), 'b', { x: 0, y: 144 * IN }, { x: 0, y: 177 * IN })
    const [w, ...rest] = joinWalls(facing, 'a', 'start').existingPlan.walls
    expect(rest).toEqual([])
    expect(w).toMatchObject({ id: 'a', start: { x: 0, y: 177 * IN }, angle: 270, length: 177 * IN })
  })

  it('ignores an end with nothing to join', () => {
    expect(joinWalls(pair, 'a', 'start')).toBe(pair)
  })

  it('moves the absorbed Wall\'s Openings and attached boxes onto the kept Wall, where they already stood', () => {
    const facing = drawWall(drawWall(createProject('p', 'k'), 'a', { x: 0, y: 144 * IN }, { x: 0, y: 0 }), 'b', { x: 0, y: 144 * IN }, { x: 0, y: 177 * IN })
    for (const [doc, end] of [[pair, 'end'], [facing, 'start']] as const) {
      let d = placeElement(doc, 'd1', 'door', { x: 0, y: 160 * IN })
      d = placeElement(d, 'c1', 'base-cabinet', { x: 20 * IN, y: 160 * IN })
      d = placeElement(d, 'c2', 'base-cabinet', { x: 20 * IN, y: 60 * IN })
      const centre = (p: ProjectDocument) => {
        const o = p.existingPlan.openings[0]
        const c = wallPoint(p.existingPlan.walls.find((w) => w.id === o.wallId)!, o.offset + o.width / 2)
        return { x: Math.round(c.x) || 0, y: Math.round(c.y) || 0 }
      }
      const joined = joinWalls(d, 'a', end)
      expect(joined.existingPlan.openings[0]).toMatchObject({ wallId: 'a', width: d.existingPlan.openings[0].width })
      expect(centre(joined)).toEqual(centre(d))
      expect(joined.existingPlan.cabinets.map((c) => c.wall?.wallId)).toEqual(['a', 'a'])
      expect(joined.existingPlan.cabinets.map((c) => [c.position, c.angle])).toEqual(d.existingPlan.cabinets.map((c) => [c.position, c.angle]))
    }
  })

  it('refuses, saying why, when thickness or load-bearing differ', () => {
    const thick = setWallThickness(pair, 'b', 6 * IN)
    expect(wallJoins(thick, 'a')).toEqual([{ end: 'end', otherId: 'b', refused: 'Thickness differs: 4 1/2" vs 6"' }])
    expect(joinWalls(thick, 'a', 'end')).toBe(thick)
    const bearing = setWallLoadBearing(pair, 'a', true)
    expect(wallJoins(bearing, 'b')).toEqual([{ end: 'start', otherId: 'a', refused: 'Only one of these Walls is load-bearing' }])
  })

  it('refuses when the Proposed Plan has changed either Wall or anything on the absorbed one', () => {
    const furnished = placeElement(placeElement(pair, 'c1', 'base-cabinet', { x: 20 * IN, y: 160 * IN }), 'c2', 'base-cabinet', { x: 20 * IN, y: 60 * IN })
    const said = 'The Proposed Plan has changed the 33" Wall or something on it'
    for (const edit of [
      (d: ProjectDocument) => setWallThickness(d, 'b', 6 * IN),
      (d: ProjectDocument) => deleteElement(d, 'b'),
      (d: ProjectDocument) => moveElement(d, 'c1', { x: 0, y: 4 * IN }),
      (d: ProjectDocument) => placeElement(d, 'd1', 'door', { x: 0, y: 160 * IN }),
    ]) {
      const edited = onProposedPlan(furnished, edit)
      expect(wallJoins(edited, 'a')).toEqual([{ end: 'end', otherId: 'b', refused: said }])
    }
    const keptWall = onProposedPlan(furnished, (d) => setWallLength(d, 'a', 140 * IN))
    expect(wallJoins(keptWall, 'a')[0].refused).toBe('The Proposed Plan has changed the 144" Wall or something on it')
  })

  it('still joins when the Proposed Plan changed only what the join leaves in place', () => {
    const furnished = placeElement(drawWall(pair, 'x', { x: 0, y: 144 * IN }, { x: 96 * IN, y: 144 * IN }), 'c2', 'base-cabinet', { x: 20 * IN, y: 60 * IN })
    const edited = onProposedPlan(furnished, (d) => moveElement(deleteElement(d, 'x'), 'c2', { x: 0, y: 4 * IN }))
    expect(wallJoins(edited, 'a')).toEqual([{ end: 'end', otherId: 'b' }])
  })

  it('is a correction: no Change, and an untouched Proposed Plan is joined too', () => {
    // The Wall across the end of the pair comes out in the Proposed Plan, leaving the pair in line.
    let d = drawWall(pair, 'x', { x: 0, y: 144 * IN }, { x: 96 * IN, y: 144 * IN })
    d = onProposedPlan(placeElement(d, 'c1', 'base-cabinet', { x: 20 * IN, y: 170 * IN }), (p) => deleteElement(p, 'x'))
    expect(d.existingPlan.cabinets[0].wall?.wallId).toBe('b')
    const before = changes(d)
    const joined = correctExistingPlan(d, (p) => joinWalls(p, 'a', 'end'))
    expect(changes(joined)).toEqual(before)
    expect(proposedPlan(joined).walls.map((w) => [w.id, w.length])).toEqual([['a', 177 * IN]])
    expect(proposedPlan(joined).cabinets[0].wall?.wallId).toBe('a')
  })

  it('lets a box sit across where the two Walls met', () => {
    const joined = joinWalls(pair, 'a', 'end')
    const [c] = placeElement(joined, 'c1', 'base-cabinet', { x: 20 * IN, y: 144 * IN }).existingPlan.cabinets
    expect(c.position.y).toBe(144 * IN)
    const [split] = placeElement(pair, 'c1', 'base-cabinet', { x: 20 * IN, y: 144 * IN }).existingPlan.cabinets
    expect(split.position.y).not.toBe(144 * IN) // before the join it is pushed to one side
  })
})
