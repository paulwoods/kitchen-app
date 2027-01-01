import { describe, expect, it } from 'vitest'
import { cabinetsUnder, countertopCorner, countertopRectangle, createProject, drawCountertop, drawFlooring, drawSpace, setCountertopHeight, setCountertopMaterial, setCeilingHeight, setSpaceName, spaceOf, tooTall, tooTallForWall, setFlooringMaterial, deleteElement, drawWall, moveElement, placeElement, replaceElement, setBoxSize, setOpeningOffset, setOpeningSize, setWallAngle, setWallLoadBearing, setWallHeight, setWallLength, setWallThickness, wallEnd, linkUtilityPoint, setUtilityPoint, utilityPointsOf, servedElements, wallJoins, joinWalls, type WallJoin, type ElementKind, wallPoint, editPlan, proposedPlan, restoreElement, restoreRefusal, sideLengths, setSideLength, sideLengthRefusal, projectOverhang, setOverhang } from './project.ts'
import { centeredWall } from './testWalls.ts'
import { measureWall } from './walls.ts'
import { changes } from './changes.ts'
import type { Plan, ProjectDocument } from './project.ts'

const IN = 16
const EMPTY = createProject('p', 'k').existingPlan
// A Project whose Existing Plan is `plan`, for what needs both plans.
const project = (plan: Plan): ProjectDocument => ({ ...createProject('p', 'k'), existingPlan: plan })

describe('Project', () => {
  it('starts with an empty Existing Plan', () => {
    const p = createProject('p1', 'Smith kitchen')
    expect(p).toMatchObject({ id: 'p1', name: 'Smith kitchen' })
    expect(p.existingPlan.walls).toEqual([])
  })
})

describe('drawing Walls on the Existing Plan', () => {
  it('snaps both ends to the nearest 1/16"', () => {
    const p = drawWall(EMPTY, 'w1', { x: 5.2, y: 3.4 }, { x: 120 * IN + 9, y: 2 })
    const [w] = p.walls
    expect(w.start).toEqual({ x: 5, y: 3 })
    expect(w.length).toBe(120 * IN + 4)
    expect(w.angle).toBe(0)
  })

  it('records the angle in degrees, 90 pointing down the screen', () => {
    const p = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 0, y: 96 * IN })
    const [w] = p.walls
    expect(w.angle).toBe(90)
    expect(w.length).toBe(96 * IN)
  })

  it('gives new Walls a default thickness of 4 1/2"', () => {
    const p = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 48 * IN, y: 0 })
    expect(p.walls[0].thickness).toBe(72)
  })

  it('ignores a Wall whose corners snap to the same point', () => {
    const start = EMPTY
    expect(drawWall(start, 'w1', { x: 1, y: 1 }, { x: 6, y: 2 })).toBe(start)
  })

  it('does not change the original document', () => {
    const start = EMPTY
    drawWall(start, 'w1', { x: 0, y: 0 }, { x: 48 * IN, y: 0 })
    expect(start.walls).toEqual([])
  })
})

describe('typed Wall dimensions are authoritative', () => {
  const drawn = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 119 * IN, y: 3 * IN })

  it('a typed length moves the end corner, keeping start and angle', () => {
    const w = setWallLength(drawn, 'w1', 1992).walls[0]
    expect(w.length).toBe(1992)
    expect(w.start).toEqual({ x: 0, y: 0 })
    expect(w.angle).toBe(drawn.walls[0].angle)
  })

  it('a typed angle swings the Wall around its start corner, keeping length', () => {
    const w = setWallAngle(setWallLength(drawn, 'w1', 120 * IN), 'w1', 0).walls[0]
    expect(w.angle).toBe(0)
    expect(wallEnd(w)).toEqual({ x: 120 * IN, y: 0 })
  })

  it('a typed angle rounds to the nearest 5°, from 0 to 355', () => {
    for (const [typed, kept] of [[182, 180], [183, 185], [22.5, 25], [358, 0], [357, 355], [-2, 0], [-3, 355], [-22.5, 340], [365, 5], [722, 0]]) {
      expect(setWallAngle(drawn, 'w1', typed).walls[0].angle, `${typed}`).toBe(kept)
      const island = placeElement(EMPTY, 'i', 'island', { x: 0, y: 0 })
      expect(setBoxSize(island, 'i', { angle: typed }).cabinets[0].angle, `${typed}`).toBe(kept)
    }
    expect(setWallAngle(drawn, 'w1', NaN)).toBe(drawn)
  })

  it('an odd angle from an older Project file stays while other fields are edited', () => {
    const old = { ...drawn, walls: drawn.walls.map((w) => ({ ...w, angle: 180.3 })) }
    expect(setWallLength(old, 'w1', 50 * IN).walls[0].angle).toBe(180.3)
    const placed = placeElement(EMPTY, 'i', 'island', { x: 0, y: 0 })
    const island = { ...placed, cabinets: placed.cabinets.map((c) => ({ ...c, angle: 42.4 })) }
    expect(setBoxSize(island, 'i', { width: 50 * IN }).cabinets[0]).toMatchObject({ width: 50 * IN, angle: 42.4 })
  })

  it('a typed thickness is stored', () => {
    expect(setWallThickness(drawn, 'w1', 96).walls[0].thickness).toBe(96)
  })

  it('rejects non-positive lengths and thicknesses', () => {
    expect(setWallLength(drawn, 'w1', 0)).toBe(drawn)
    expect(setWallThickness(drawn, 'w1', -1)).toBe(drawn)
    expect(setWallLength(drawn, 'w1', Infinity)).toBe(drawn)
    expect(setWallThickness(drawn, 'w1', NaN)).toBe(drawn)
  })
})

describe('deleting a Plan Element corrects the Existing Plan', () => {
  const two = drawWall(drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 }), 'w2', { x: 96 * IN, y: 0 }, { x: 96 * IN, y: 48 * IN })

  it('removes only that Wall', () => {
    const p = deleteElement(two, 'w1')
    expect(p.walls.map((w) => w.id)).toEqual(['w2'])
    expect(p.walls[0]).toEqual(two.walls[1])
    expect(two.walls).toHaveLength(2)
  })

  it('ignores an unknown id', () => {
    expect(deleteElement(two, 'nope')).toBe(two)
  })

  it('takes a Wall\'s Openings with it, leaving other Walls\' Openings', () => {
    const p = placeElement(placeElement(two, 'o1', 'door', { x: 48 * IN, y: 0 }), 'o2', 'window', { x: 96 * IN, y: 24 * IN })
    expect(deleteElement(p, 'w1').openings.map((o) => o.id)).toEqual(['o2'])
  })

  it('removes an Opening, Cabinet, Appliance or Fixture by id', () => {
    let p = placeElement(two, 'o1', 'door', { x: 48 * IN, y: 0 })
    p = placeElement(p, 'c1', 'island', { x: 48 * IN, y: 48 * IN })
    p = placeElement(p, 'a1', 'fridge', { x: 20 * IN, y: 48 * IN })
    p = placeElement(p, 'f1', 'sink', { x: 70 * IN, y: 48 * IN })
    for (const id of ['o1', 'c1', 'a1', 'f1']) p = deleteElement(p, id)
    const { openings, cabinets, appliances, fixtures, walls } = p
    expect([openings, cabinets, appliances, fixtures]).toEqual([[], [], [], []])
    expect(walls).toHaveLength(2)
  })
})

describe('a drawn Wall snaps onto Walls within its thickness', () => {
  const across = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 })
  const second = (from: { x: number; y: number }, to: { x: number; y: number }) => drawWall(across, 'w2', from, to).walls[1]

  it('a slanted Wall slides along its 5° line to meet another, at whatever length reaches it', () => {
    const w = second({ x: 20 * IN, y: 48 * IN }, { x: 66 * IN, y: 3 * IN }) // drawn at 315.6°
    // To the face at 2 1/4", 45 3/4" x √2, and 2 1/4" more, for both corners of its end to reach it.
    expect(w).toMatchObject({ start: { x: 20 * IN, y: 48 * IN }, length: 1071, angle: 315 })
  })

  it('a long Wall clicked on a slanted Wall meets it, though its 5° line crosses far from the click', () => {
    const slanted = { id: 'w1', start: { x: 2400, y: -1600 }, length: 4800, angle: 45, thickness: 72, loadBearing: false }
    expect(measureWall({ x: 0, y: 0 }, { x: 4160, y: 160 }, [slanted])).toEqual({ start: { x: 0, y: 0 }, length: 3985, angle: 0 })
    expect(measureWall({ x: 0, y: 0 }, { x: 4350, y: 160 }, [slanted])).toMatchObject({ length: 4350 }) // too far past it: not in reach
  })

  it('an end in line with another Wall lands on its end', () => {
    expect(second({ x: 200 * IN, y: 0 }, { x: 98 * IN, y: IN })).toMatchObject({ length: 104 * IN, angle: 180 })
  })

  it('an end never meets a Wall behind its start', () => {
    expect(second({ x: 48 * IN, y: 5 * IN }, { x: 48 * IN, y: 7 * IN })).toMatchObject({ start: { x: 48 * IN, y: 5 * IN }, length: 2 * IN, angle: 90 })
  })

  it('an end further than the Wall is thick from every face is only rounded to 1/16"', () => {
    expect(second({ x: 48 * IN, y: 48 * IN }, { x: 48 * IN + 3, y: 7 * IN + 0.4 }).length).toBe(41 * IN)
  })

  it('two in-line Walls drawn end to end meet exactly and join', () => {
    const p = drawWall(across, 'w2', { x: 97 * IN, y: IN }, { x: 144 * IN, y: 0 })
    expect(p.walls[1].start).toEqual({ x: 96 * IN, y: 0 })
    expect(wallJoins(project(p), 'w1')).toEqual([{ end: 'end', otherId: 'w2' }])
  })

  it('a short Wall drawn on from another\'s end is kept, not snapped back onto its own start', () => {
    expect(second({ x: 96 * IN, y: 0 }, { x: 96 * IN, y: 3 * IN })).toMatchObject({ start: { x: 98.25 * IN, y: 2.25 * IN }, length: 0.75 * IN })
  })

  it('the preview measures the Wall that drawing will create', () => {
    const [from, to] = [{ x: 48 * IN, y: 48 * IN }, { x: 48 * IN, y: 3 * IN }]
    const { start, length, angle } = second(from, to)
    expect(measureWall(from, to, across.walls)).toEqual({ start, length, angle })
  })

  it('a typed length never snaps', () => {
    const p = drawWall(across, 'w2', { x: 48 * IN, y: 48 * IN }, { x: 48 * IN, y: 10 * IN })
    expect(setWallLength(p, 'w2', 46 * IN).walls[1].length).toBe(46 * IN)
  })
})

describe('measuring a Wall before it is drawn', () => {
  it('gives the snapped length and angle the drawn Wall will have', () => {
    const from = { x: 3, y: -2 }
    const to = { x: 36 * IN + 5, y: 48 * IN - 4 }
    expect(measureWall(from, to)).toEqual({ start: { x: 3, y: -2 }, length: 959, angle: 55 }) // 53.1° as clicked
    const [w] = drawWall(EMPTY, 'w1', from, to).walls
    expect(measureWall(from, to)).toEqual({ start: w.start, length: w.length, angle: w.angle })
  })

  it('gives an end in open space a length to 1/16" along a slant', () => {
    expect(measureWall({ x: 0, y: 0 }, { x: 50 * IN, y: 49 * IN + 5 })).toEqual({ start: { x: 0, y: 0 }, length: 1124, angle: 45 })
  })

  it('measures angles clockwise on screen from pointing right', () => {
    expect(measureWall({ x: 0, y: 0 }, { x: 0, y: 10 * IN })?.angle).toBe(90)
    expect(measureWall({ x: 0, y: 0 }, { x: -10 * IN, y: 0 })?.angle).toBe(180)
    expect(measureWall({ x: 0, y: 0 }, { x: 0, y: -10 * IN })?.angle).toBe(270)
  })

  it('has nothing to measure when both ends are at the same place', () => {
    expect(measureWall({ x: 0, y: 0 }, { x: 5, y: 6 })).toBeNull()
  })
})

describe('load-bearing Walls', () => {
  const p = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 })

  it('a new Wall is not load-bearing', () => {
    expect(p.walls[0].loadBearing).toBe(false)
  })

  it('a Wall can be marked load-bearing and back', () => {
    const marked = setWallLoadBearing(p, 'w1', true)
    expect(marked.walls[0].loadBearing).toBe(true)
    expect(setWallLoadBearing(marked, 'w1', false).walls[0].loadBearing).toBe(false)
  })
})

describe('Openings sit within a Wall', () => {
  // A 10' Wall along the top, 4 1/2" thick.
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })

  it('a door dropped on a Wall is centred on the drop point along it', () => {
    const [o] = placeElement(room, 'o1', 'door', { x: 60 * IN, y: 3 * IN }).openings
    expect(o).toMatchObject({ id: 'o1', kind: 'door', wallId: 'w1', offset: 44 * IN, width: 32 * IN })
  })

  it('lands to the nearest 1/16"', () => {
    expect(placeElement(room, 'o1', 'door', { x: 60 * IN + 5.4, y: 0 }).openings[0].offset).toBe(44 * IN + 5)
    expect(placeElement(room, 'o1', 'door', { x: 60 * IN + 5.6, y: 0 }).openings[0].offset).toBe(44 * IN + 6)
  })

  it('an Opening dropped away from every Wall is not placed', () => {
    expect(placeElement(room, 'o1', 'window', { x: 60 * IN, y: 60 * IN })).toBe(room)
  })

  it('an Opening never runs past the end of its Wall', () => {
    const [o] = placeElement(room, 'o1', 'door', { x: 2 * IN, y: 0 }).openings
    expect(o.offset).toBe(0)
    const [o2] = placeElement(room, 'o2', 'door', { x: 119 * IN, y: 0 }).openings
    expect(o2.offset).toBe(88 * IN)
  })
})

describe('moving an Opening', () => {
  const room = placeElement(
    drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }),
    'o1', 'door', { x: 60 * IN, y: 0 },
  )

  it('slides it along its Wall, ignoring any pull away from the Wall', () => {
    const [o] = moveElement(room, 'o1', { x: 12 * IN, y: 50 * IN }).openings
    expect(o).toMatchObject({ id: 'o1', wallId: 'w1', offset: 56 * IN })
  })

  it('stops at the end of its Wall', () => {
    expect(moveElement(room, 'o1', { x: 200 * IN, y: 0 }).openings[0].offset).toBe(88 * IN)
  })

  it('leaves the Plan as it was when it does not slide', () => {
    expect(moveElement(room, 'o1', { x: 0.3, y: 50 * IN })).toBe(room)
  })

  it('goes by 1/16", on a Wall at any angle', () => {
    expect(moveElement(room, 'o1', { x: 3.4, y: 0 }).openings[0].offset).toBe(44 * IN + 3)
    const slanted = setWallAngle(room, 'w1', 35)
    const along = (by: number) => ({ x: by * Math.cos((35 * Math.PI) / 180), y: by * Math.sin((35 * Math.PI) / 180) })
    expect(moveElement(slanted, 'o1', along(7.3)).openings[0].offset).toBe(44 * IN + 7)
    expect(moveElement(slanted, 'o1', along(-7.3)).openings[0].offset).toBe(44 * IN - 7)
  })
})

describe('typing where an Opening starts along its Wall', () => {
  const room = placeElement(drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o1', 'door', { x: 60 * IN, y: 0 })

  it('takes any 1/16" that keeps it within its Wall, up to either end', () => {
    for (const offset of [0, 10 * IN + 3, 88 * IN]) expect(setOpeningOffset(room, 'o1', offset)).toEqual({ plan: { ...room, openings: [{ ...room.openings[0], offset }] } })
  })

  it('refuses one that would put it past the end, and says where it can start', () => {
    expect(setOpeningOffset(room, 'o1', 88 * IN + 1)).toEqual({ plan: room, refused: 'An Opening must stay within its Wall: this one can start from 0" to 88" along it.' })
    expect(setOpeningOffset(room, 'o1', -1).plan).toBe(room)
    expect(setOpeningOffset(room, 'gone', 0)).toEqual({ plan: room })
  })

  it('does not mind another Opening there, as dragging does not', () => {
    const two = placeElement(room, 'o2', 'window', { x: 100 * IN, y: 0 })
    expect(setOpeningOffset(two, 'o2', 44 * IN).plan.openings[1].offset).toBe(44 * IN)
  })
})

describe('moving a Wall', () => {
  const room = placeElement(
    drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }),
    'o1', 'door', { x: 60 * IN, y: 0 },
  )

  it('shifts it to 1/16", keeping its length, angle and Openings', () => {
    const p = moveElement(room, 'w1', { x: 10 * IN + 3.4, y: 24 * IN - 2.4 })
    expect(p.walls[0]).toMatchObject({ id: 'w1', start: { x: 10 * IN + 3, y: 24 * IN - 2 }, length: 120 * IN, angle: 0 })
    expect(p.openings).toEqual(room.openings)
  })
})

describe('Cabinets snap to Walls', () => {
  // A 10' Wall along the top, 4 1/2" thick; the room is below it.
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const face = 2 * IN + 4 // half the Wall's thickness

  it('a Base Cabinet dropped near a Wall backs onto its face, front facing the room', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN + 5, y: 20 * IN }).cabinets
    expect(c).toMatchObject({ id: 'c1', kind: 'base-cabinet', width: 24 * IN, depth: 24 * IN, angle: 0 })
    expect(c.position).toEqual({ x: 50 * IN, y: face + 12 * IN })
  })

  it('on the far side of the Wall it backs onto the other face, turned round', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: -20 * IN }).cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: -(face + 12 * IN) })
    expect(c.angle).toBe(180)
  })

  it('stops at the face of a thicker Wall meeting it in a corner', () => {
    const corner = centeredWall(room, 'w0', { x: 0, y: 96 * IN }, { x: 0, y: 0 }, 8 * IN)
    const [c] = placeElement(corner, 'c1', 'base-cabinet', { x: 14 * IN, y: 10 * IN }).cabinets
    expect(c.position.x).toBe(4 * IN + 12 * IN)
  })

  it('runs right to the end of a Wall where nothing meets it', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 3 * IN, y: 10 * IN }).cabinets
    expect(c.position.x).toBe(12 * IN)
  })

  it('a Wall Cabinet snaps the same way, hung above the floor', () => {
    const [c] = placeElement(room, 'c1', 'wall-cabinet', { x: 50 * IN, y: 10 * IN }).cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: face + 6 * IN })
    expect(c.elevation).toBe(54 * IN)
  })

  it('a Cabinet dropped away from every Wall stays where it is dropped', () => {
    const [c] = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 80 * IN + 3 }).cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: 80 * IN })
  })

  it('an Island is free-standing even right beside a Wall', () => {
    const [c] = placeElement(room, 'c1', 'island', { x: 50 * IN, y: 20 * IN }).cabinets
    expect(c).toMatchObject({ kind: 'island', position: { x: 50 * IN, y: 20 * IN }, angle: 0 })
  })
})

describe('moving Cabinets, Appliances and Fixtures', () => {
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const flush = 2 * IN + 4 + 12 * IN
  const withCabinet = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN })

  it('a Cabinet slid along its Wall stays flush with it', () => {
    const [c] = moveElement(withCabinet, 'c1', { x: 10 * IN, y: 3 * IN }).cabinets
    expect(c.position).toEqual({ x: 60 * IN, y: flush })
  })

  it('a Cabinet dragged out into the room leaves the Wall', () => {
    const [c] = moveElement(withCabinet, 'c1', { x: 0, y: 60 * IN }).cabinets
    expect(c).toMatchObject({ id: 'c1', position: { x: 50 * IN, y: 74 * IN }, angle: 0 })
  })

  it('a cooktop moves freely, even beside a Wall', () => {
    const p = placeElement(room, 'a1', 'cooktop', { x: 50 * IN, y: 80 * IN })
    const [a] = moveElement(p, 'a1', { x: 5 * IN, y: -70 * IN }).appliances
    expect(a).toMatchObject({ id: 'a1', position: { x: 55 * IN, y: 10 * IN } })
  })
})

describe('typed sizes and heights', () => {
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const face = 2 * IN + 4

  it('a Cabinet keeps its back to the Wall when its depth changes', () => {
    const p = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN })
    const [c] = setBoxSize(p, 'c1', { depth: 12 * IN, height: 30 * IN }).cabinets
    expect(c).toMatchObject({ depth: 12 * IN, height: 30 * IN, position: { x: 50 * IN, y: face + 6 * IN } })
  })

  it('heights off the floor can be zero, sizes cannot', () => {
    const p = placeElement(room, 'a1', 'microwave', { x: 50 * IN, y: 80 * IN })
    expect(setBoxSize(p, 'a1', { elevation: 0 }).appliances[0].elevation).toBe(0)
    expect(setBoxSize(p, 'a1', { elevation: -1 })).toBe(p)
    expect(setBoxSize(p, 'a1', { width: 0 })).toBe(p)
    expect(setBoxSize(p, 'a1', { depth: NaN })).toBe(p)
  })

  it('an Island can be turned to any angle', () => {
    const p = placeElement(room, 'i1', 'island', { x: 60 * IN, y: 80 * IN })
    expect(setBoxSize(p, 'i1', { angle: 450 }).cabinets[0].angle).toBe(90)
  })

  it('a wider Opening grows about its centre and must still fit its Wall', () => {
    const p = placeElement(room, 'o1', 'door', { x: 60 * IN, y: 0 })
    const [o] = setOpeningSize(p, 'o1', { width: 36 * IN, height: 84 * IN }).openings
    expect(o).toMatchObject({ offset: 42 * IN, width: 36 * IN, height: 84 * IN })
    expect(setOpeningSize(p, 'o1', { width: 121 * IN })).toBe(p)
    expect(setOpeningSize(p, 'o1', { sillHeight: 0 }).openings[0].sillHeight).toBe(0)
  })

  it('an Opening at a fraction of an inch keeps its centre to 1/16", and its place when only its height is typed', () => {
    const p = moveElement(placeElement(room, 'o1', 'door', { x: 60 * IN, y: 0 }), 'o1', { x: 5, y: 0 })
    expect(setOpeningSize(p, 'o1', { width: 36 * IN }).openings[0].offset).toBe(42 * IN + 5)
    expect(setOpeningSize(p, 'o1', { width: 32 * IN + 2 }).openings[0].offset).toBe(44 * IN + 4)
    expect(setOpeningSize(p, 'o1', { height: 84 * IN }).openings[0].offset).toBe(44 * IN + 5)
    expect(setOpeningSize(setOpeningOffset(p, 'o1', 88 * IN).plan, 'o1', { width: 36 * IN }).openings[0].offset).toBe(84 * IN) // pushed along
  })
})

describe('Openings stay within a Wall whose length changes', () => {
  const p = placeElement(drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o1', 'door', { x: 100 * IN, y: 0 })

  it('a shorter Wall pulls its Openings back inside', () => {
    expect(setWallLength(p, 'w1', 60 * IN).openings[0]).toMatchObject({ offset: 28 * IN, width: 32 * IN })
    expect(setWallLength(p, 'w1', 20 * IN).openings[0]).toMatchObject({ offset: 0, width: 20 * IN })
  })
})

describe('a Cabinet in a corner', () => {
  // Walls meet at the top-right corner: A along the top, B down the right side.
  const corner = drawWall(drawWall(EMPTY, 'a', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'b', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN })
  const onB = placeElement(corner, 'c1', 'base-cabinet', { x: 110 * IN, y: 14 * IN })

  it('stays on its own Wall when edited or nudged', () => {
    expect(onB.cabinets[0].angle).toBe(90)
    expect(setBoxSize(onB, 'c1', { height: 36 * IN }).cabinets[0]).toMatchObject({ angle: 90, position: onB.cabinets[0].position })
    expect(moveElement(onB, 'c1', { x: 0, y: -IN }).cabinets[0].angle).toBe(90)
  })
})

describe('a Cabinet follows the Wall it is attached to', () => {
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const flush = 2 * IN + 4 + 12 * IN
  const p = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN })

  it('moves with its Wall', () => {
    const [c] = moveElement(p, 'w1', { x: 10 * IN, y: 24 * IN }).cabinets
    expect(c.position).toEqual({ x: 60 * IN, y: 24 * IN + flush })
  })

  it('turns with its Wall, keeping its back to the face', () => {
    const [c] = setWallAngle(p, 'w1', 90).cabinets
    expect(c).toMatchObject({ angle: 90, position: { x: -flush, y: 50 * IN } })
  })

  it('stays against the face when the Wall gets thicker', () => {
    const [c] = setWallThickness(p, 'w1', 6 * IN).cabinets
    expect(c.position).toEqual({ x: 50 * IN, y: 15 * IN })
  })

  it('slides back inside a shortened Wall without changing width, centred if the Wall is too short', () => {
    expect(setWallLength(p, 'w1', 40 * IN).cabinets[0]).toMatchObject({ width: 24 * IN, position: { x: 28 * IN, y: flush } })
    expect(setWallLength(p, 'w1', 20 * IN).cabinets[0]).toMatchObject({ width: 24 * IN, position: { x: 10 * IN, y: flush } })
  })

  it('stays where it is, free-standing, when its Wall is deleted', () => {
    const before = p.cabinets[0]
    const [c] = deleteElement(p, 'w1').cabinets
    expect(c.position).toEqual(before.position)
    expect(c.wall).toBeUndefined()
    // ...and no longer follows anything: a new Wall drawn later doesn't move it
    expect(drawWall(deleteElement(p, 'w1'), 'w2', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }).cabinets[0].position).toEqual(before.position)
  })

  it('comes loose when dragged out of reach of its Wall', () => {
    const [c] = moveElement(p, 'c1', { x: 0, y: 60 * IN }).cabinets
    expect(c.wall).toBeUndefined()
    expect(moveElement(moveElement(p, 'c1', { x: 0, y: 60 * IN }), 'w1', { x: 0, y: 12 * IN }).cabinets[0].position).toEqual(c.position)
  })
})

describe('Appliances attach to Walls', () => {
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const face = 2 * IN + 4

  it.each(['range', 'fridge', 'dishwasher', 'wall-oven', 'microwave', 'hood'] as const)('a %s dropped near a Wall seats against its face', (kind) => {
    const [a] = placeElement(room, 'a1', kind, { x: 50 * IN, y: 20 * IN }).appliances
    expect(a).toMatchObject({ angle: 0, position: { x: 50 * IN, y: face + a.depth / 2 }, wall: { wallId: 'w1', side: 1 } })
  })

  it('a cooktop sits in the Countertop, not against a Wall', () => {
    const [a] = placeElement(room, 'a1', 'cooktop', { x: 50 * IN, y: 20 * IN }).appliances
    expect(a).toMatchObject({ position: { x: 50 * IN, y: 20 * IN } })
    expect('wall' in a).toBe(false)
  })

  const p = placeElement(room, 'a1', 'fridge', { x: 50 * IN, y: 20 * IN }) // 36" wide, 30" deep
  const flush = face + 15 * IN

  it('follows its Wall when the Wall is moved, turned, thickened or shortened', () => {
    expect(moveElement(p, 'w1', { x: 10 * IN, y: 24 * IN }).appliances[0].position).toEqual({ x: 60 * IN, y: 24 * IN + flush })
    expect(setWallAngle(p, 'w1', 90).appliances[0]).toMatchObject({ angle: 90, position: { x: -flush, y: 50 * IN } })
    expect(setWallThickness(p, 'w1', 6 * IN).appliances[0].position).toEqual({ x: 50 * IN, y: 3 * IN + 15 * IN })
    expect(setWallLength(p, 'w1', 40 * IN).appliances[0].position).toEqual({ x: 22 * IN, y: flush })
    expect(setWallLength(p, 'w1', 200 * IN).appliances[0].position).toEqual({ x: 50 * IN, y: flush })
  })

  it('stays where it is, free-standing, when its Wall is deleted', () => {
    const [a] = deleteElement(p, 'w1').appliances
    expect(a.position).toEqual(p.appliances[0].position)
    expect(a.wall).toBeUndefined()
  })

  it('keeps its back to the Wall, within its clear span and at its angle, whatever size is typed', () => {
    expect(setBoxSize(p, 'a1', { depth: 24 * IN }).appliances[0]).toMatchObject({ depth: 24 * IN, angle: 0, position: { x: 50 * IN, y: face + 12 * IN } })
    expect(setBoxSize(p, 'a1', { width: 110 * IN }).appliances[0].position).toEqual({ x: 55 * IN, y: flush })
    expect(setBoxSize(p, 'a1', { angle: 45 }).appliances[0].angle).toBe(0)
  })

  it('in a corner, keeps to its own Wall while in reach', () => {
    const corner = drawWall(room, 'w2', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN })
    const onW2 = placeElement(corner, 'd1', 'dishwasher', { x: 110 * IN, y: 14 * IN })
    expect(onW2.appliances[0]).toMatchObject({ angle: 90, wall: { wallId: 'w2' } })
    expect(moveElement(onW2, 'd1', { x: 0, y: -IN }).appliances[0]).toMatchObject({ angle: 90, wall: { wallId: 'w2' } })
  })

  it('takes its linked Utility Points along when its Wall moves', () => {
    const linked = linkUtilityPoint(placeElement(p, 'u1', 'outlet', { x: 50 * IN, y: 4 * IN }), 'u1', 'a1')
    const moved = moveElement(linked, 'w1', { x: 10 * IN, y: 24 * IN }).utilityPoints[0]
    expect(moved.position).toEqual({ x: 60 * IN, y: 28 * IN })
  })
})

describe('Cabinets and Appliances snap end to end', () => {
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const run = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN }) // 38" to 62"
  const xOf = (plan: Plan, id: string) => [...plan.cabinets, ...plan.appliances].find((b) => b.id === id)!.position.x

  it('a Base Cabinet dragged to within 3" of another\'s end on the same Wall ends up touching it', () => {
    const p = placeElement(run, 'c2', 'base-cabinet', { x: 90 * IN, y: 20 * IN })
    expect(xOf(moveElement(p, 'c2', { x: -14 * IN, y: 0 }), 'c2')).toBe(74 * IN) // dragged to 76": 2" gap
  })

  it('a dishwasher dropped within 3" of a Base Cabinet\'s end on the same Wall ends up touching it', () => {
    expect(xOf(placeElement(run, 'd1', 'dishwasher', { x: 23 * IN, y: 20 * IN }), 'd1')).toBe(26 * IN)
  })

  it('two free-standing boxes at the same angle snap end to end with fronts lined up', () => {
    const island = placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN }) // 48" x 36": 26" to 74", front at 98"
    const [, c] = placeElement(island, 'c2', 'base-cabinet', { x: 88 * IN, y: 85 * IN }).cabinets
    expect(c.position).toEqual({ x: 86 * IN, y: 86 * IN })
  })

  it('boxes at different angles do not snap', () => {
    const island = setBoxSize(placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN }), 'i1', { angle: 90 })
    const [, i2] = placeElement(island, 'i2', 'island', { x: 95 * IN, y: 80 * IN }).cabinets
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
    const [s] = placeElement(island, 's1', 'sink', { x: 90 * IN, y: 80 * IN }).fixtures
    expect(s.position.x).toBe(90 * IN)
    const [a] = placeElement(island, 'a1', 'cooktop', { x: 90 * IN, y: 80 * IN }).appliances
    expect(a.position.x).toBe(90 * IN)
    const cooktop = placeElement(room, 'a1', 'cooktop', { x: 50 * IN, y: 80 * IN }) // 30" wide: 35" to 65"
    const [c] = placeElement(cooktop, 'c1', 'island', { x: 91 * IN, y: 80 * IN }).cabinets
    expect(c.position.x).toBe(91 * IN)
  })

  it('typed width, depth or angle changes never snap', () => {
    const p = placeElement(run, 'c2', 'base-cabinet', { x: 80 * IN, y: 20 * IN }) // 68" to 92": 6" gap
    expect(xOf(setBoxSize(p, 'c2', { width: 30 * IN }), 'c2')).toBe(80 * IN) // now a 3" gap
    expect(xOf(setBoxSize(p, 'c2', { depth: 30 * IN }), 'c2')).toBe(80 * IN)
    const islands = placeElement(setBoxSize(placeElement(room, 'i1', 'island', { x: 50 * IN, y: 80 * IN }), 'i1', { angle: 90 }), 'i2', 'island', { x: 76 * IN, y: 80 * IN })
    expect(setBoxSize(islands, 'i1', { angle: 0 }).cabinets[1].position.x).toBe(76 * IN)
  })
})

describe('overlapping drops are pushed out to touch their neighbour', () => {
  const room = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const run = placeElement(room, 'c1', 'base-cabinet', { x: 50 * IN, y: 20 * IN }) // 38" to 62"
  const xOf = (plan: Plan, id: string) => [...plan.cabinets, ...plan.appliances].find((b) => b.id === id)!.position.x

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
    const corner = centeredWall(drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'w2', { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 96 * IN })
    const [o] = placeElement(corner, 'o1', 'door', { x: 119 * IN, y: 0 }).openings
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
  let kitchen = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  for (const [id, x] of [['b1', 12], ['b2', 36], ['b3', 60]] as const) kitchen = placeElement(kitchen, id, 'base-cabinet', { x: x * IN, y: 14 * IN })
  kitchen = placeElement(kitchen, 'u1', 'wall-cabinet', { x: 12 * IN, y: 8 * IN })

  it('is one run spanning every Base Cabinet under it, and no Wall Cabinet', () => {
    const p = drawCountertop(kitchen, 't1', rect(0, 2, 72, 25))
    const [t] = p.countertops
    expect(t).toMatchObject({ id: 't1', height: 36 * IN })
    expect(cabinetsUnder(p, 't1').map((c) => c.id)).toEqual(['b1', 'b2', 'b3'])
  })

  it('can span just some of the Cabinets', () => {
    const p = drawCountertop(kitchen, 't1', rect(0, 2, 48, 25))
    expect(cabinetsUnder(p, 't1').map((c) => c.id)).toEqual(['b1', 'b2'])
  })

  it('spans an Island on its own', () => {
    const p = placeElement(kitchen, 'i1', 'island', { x: 60 * IN, y: 80 * IN })
    expect(cabinetsUnder(drawCountertop(p, 't1', rect(34, 60, 52, 40)), 't1').map((c) => c.id)).toEqual(['i1'])
  })

  it('is not placed where there is no Cabinet under it', () => {
    expect(drawCountertop(kitchen, 't1', rect(0, 60, 48, 25))).toBe(kitchen)
  })

  it('needs an area: fewer than three corners, or corners in a line, are not placed', () => {
    expect(drawCountertop(kitchen, 't1', rect(0, 2, 72, 25).slice(0, 2))).toBe(kitchen)
    expect(drawCountertop(kitchen, 't1', [{ x: 0, y: 0 }, { x: 48 * IN, y: 0 }, { x: 96 * IN, y: 0 }])).toBe(kitchen)
  })
})

describe('snapping a Countertop corner to a cabinet', () => {
  // A 24" x 24" Base Cabinet, clear of any Wall: its corners are 48" and 72" along each axis.
  const base = placeElement(EMPTY, 'b1', 'base-cabinet', { x: 60 * IN, y: 60 * IN })
  const at = (x: number, y: number) => ({ x: x * IN, y: y * IN })
  const corner = (plan: Plan, x: number, y: number) => countertopCorner(plan, at(x, y)).point

  it('lands one Overhang, 1½", past both edges of an exposed corner', () => {
    expect(corner(base, 48, 48)).toEqual(at(46.5, 46.5))
    expect(corner(base, 72, 72)).toEqual(at(73.5, 73.5))
  })

  it('reaches 3" from the corner or from where it overhangs, whichever is nearer; further off, it rounds to the nearest inch', () => {
    expect(corner(base, 50.9, 48)).toEqual(at(46.5, 46.5)) // 2.9" from the corner, 4.6" from where it overhangs
    expect(corner(base, 51.1, 48)).toEqual(at(51, 48))
    expect(corner(base, 44.4, 44.4)).toEqual(at(46.5, 46.5)) // 5.1" from the corner, 2.97" from where it overhangs
    expect(corner(base, 44.3, 44.3)).toEqual(at(44, 44))
  })

  it('takes the nearest of several in reach', () => {
    const p = placeElement(base, 'b2', 'base-cabinet', { x: 88 * IN, y: 60 * IN }) // its near corners 4" on, at 76"
    expect(corner(p, 73.5, 48)).toEqual(at(73.5, 46.5))
    expect(corner(p, 74.5, 48)).toEqual(at(74.5, 46.5))
  })

  it.each(['island', 'dishwasher'] as const)('snaps to an %s, which overhangs on all four sides in open floor', (kind) => {
    const p = placeElement(EMPTY, 'x', kind, at(60, 60))
    const b = [...p.cabinets, ...p.appliances][0]
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const c = { x: b.position.x + (i * b.width) / 2, y: b.position.y + (j * b.depth) / 2 }
      expect(countertopCorner(p, c).point).toEqual({ x: c.x + i * 1.5 * IN, y: c.y + j * 1.5 * IN })
    }
  })

  it.each(['wall-cabinet', 'tall-cabinet', 'range', 'fridge', 'cooktop', 'sink'] as const)('does not snap to a %s', (kind) => {
    const p = placeElement(EMPTY, 'x', kind, at(60, 60))
    const b = [...p.cabinets, ...p.appliances, ...p.fixtures][0]
    const near = { x: b.position.x + b.width / 2 + 2 * IN, y: b.position.y + b.depth / 2 + 2 * IN }
    expect(countertopCorner(p, near).point).toEqual({ x: Math.round(near.x / IN) * IN, y: Math.round(near.y / IN) * IN })
  })

  it('keeps a snapped corner that is off the inch, in the saved Countertop too', () => {
    const p = setBoxSize(base, 'b1', { width: 23.5 * IN }) // corners at 48 1/4" and 71 3/4"
    const c = corner(p, 47, 47)
    expect(c).toEqual(at(46.75, 46.5))
    const drawn = drawCountertop(p, 't1', [c, at(80, 48), at(80, 80), at(48, 80)])
    expect(drawn.countertops[0].points[0]).toEqual(at(46.75, 46.5))
  })

  // `base` with a box of `kind`, sized `w` x `d`, its top left corner at x, y; raised off the floor if its kind is.
  const beside = (kind: ElementKind, x: number, y: number, w = 24, d = 24) => {
    const p = setBoxSize(placeElement(base, 'o', kind, at(200, 200)), 'o', { width: w * IN, depth: d * IN })
    const put = <B extends { id: string }>(b: B) => (b.id === 'o' ? { ...b, position: at(x + w / 2, y + d / 2) } : b)
    return { ...p, cabinets: p.cabinets.map(put), appliances: p.appliances.map(put), fixtures: p.fixtures.map(put) }
  }

  it.each([
    { gap: 0, x: 72 },
    { gap: 1, x: 72 },
    { gap: 2, x: 73.5 },
  ])('with a range $gap" from its end, the end lands at $x"', ({ gap, x }) => {
    const p = beside('range', 72 + gap, 48)
    expect(corner(p, 72, 72)).toEqual(at(x, 73.5))
    expect(corner(p, 48, 72)).toEqual(at(46.5, 73.5)) // the other end is exposed
  })

  it.each(['base-cabinet', 'tall-cabinet', 'island', 'range', 'dishwasher', 'fridge', 'wall-oven'] as const)('is flush where a %s stands', (kind) => {
    expect(corner(beside(kind, 72, 48), 72, 72)).toEqual(at(72, 73.5))
  })

  it.each(['wall-cabinet', 'hood', 'microwave', 'cooktop', 'sink', 'faucet'] as const)('overhangs regardless of a %s, above the counter or set into it', (kind) => {
    expect(corner(beside(kind, 72, 48), 72, 72)).toEqual(at(73.5, 73.5))
  })

  it('something against part of an edge makes it flush only at the corner it is next to', () => {
    const low = beside('range', 72, 64, 24, 8) // the lowest 8" of the 24" end
    expect(corner(low, 72, 72)).toEqual(at(72, 73.5))
    expect(corner(low, 72, 48)).toEqual(at(73.5, 46.5))
    const most = beside('range', 72, 54, 24, 18) // the lowest 18"
    expect(corner(most, 72, 72)).toEqual(at(72, 73.5))
    expect(corner(most, 72, 48)).toEqual(at(73.5, 46.5))
  })

  it('cabinets back to back are flush where they meet, and side by side share one front', () => {
    const back = beside('base-cabinet', 48, 24) // above `base`, along its whole top
    expect(corner(back, 48, 48)).toEqual(at(46.5, 48))
    const run = beside('base-cabinet', 72, 48)
    expect(corner(run, 72, 72)).toEqual(at(72, 73.5))
    expect(corner(run, 96, 72)).toEqual(at(97.5, 73.5))
  })

  it('where two cabinets share a corner and only one is blocked, goes by the one the pointer is at', () => {
    // `base`, another to its right, and a Tall Cabinet 1" in front of that one only.
    const run = beside('base-cabinet', 72, 48)
    const tall = { ...beside('tall-cabinet', 72, 73).cabinets.find((c) => c.id === 'o')!, id: 't' }
    const p = { ...run, cabinets: [...run.cabinets, tall] }
    expect(corner(p, 73, 71)).toEqual(at(72, 72)) // in the blocked one
    expect(corner(p, 73, 73.5)).toEqual(at(72, 72)) // in front of it
    expect(corner(p, 71, 73.5)).toEqual(at(72, 73.5)) // in front of the other
  })

  it('a Countertop already drawn keeps its shape when something is put against its Overhang', () => {
    const drawn = drawCountertop(base, 't1', countertopRectangle(base, at(48, 48), at(72, 72)))
    const p = placeElement(drawn, 'r', 'range', at(89, 60))
    expect(p.countertops).toEqual(drawn.countertops)
  })

  it('something off the corner, clear of both edges, makes both flush', () => {
    expect(corner(beside('range', 73, 73), 72, 72)).toEqual(at(72, 72))
    expect(corner(beside('range', 74, 74), 72, 72)).toEqual(at(73.5, 73.5))
  })

  it('a Wall across the end makes the end flush', () => {
    const p = drawWall(base, 'w1', at(75, 0), at(75, 120)) // its face is 3/4" from the cabinet's end
    expect(corner(p, 72, 72)).toEqual(at(72, 73.5))
  })

  it('works the same at an angle', () => {
    // Everything turned 30° about the middle of `base`: the end by the range is flush, the front overhangs.
    const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)]
    const turn = (q: { x: number; y: number }) => {
      const [dx, dy] = [q.x - 60 * IN, q.y - 60 * IN]
      return { x: Math.round(60 * IN + dx * cos - dy * sin), y: Math.round(60 * IN + dx * sin + dy * cos) }
    }
    const p = beside('range', 72, 48)
    const turned = { ...p, cabinets: p.cabinets.map((b) => ({ ...b, position: turn(b.position), angle: 30 })), appliances: p.appliances.map((b) => ({ ...b, position: turn(b.position), angle: 30 })) }
    for (const [from, want] of [[at(72, 72), at(72, 73.5)], [at(48, 48), at(46.5, 46.5)]]) {
      const got = countertopCorner(turned, turn(from)).point
      expect(Math.hypot(got.x - turn(want).x, got.y - turn(want).y)).toBeLessThanOrEqual(1.5)
    }
  })

  it('a Base Cabinet on a Wall is flush at the back and overhangs at the front and an exposed end', () => {
    // The Wall's face is at y 2 1/4"; the cabinet's back is on it, its ends at x 48" and 72".
    const p = placeElement(drawWall(EMPTY, 'w1', at(0, 0), at(120, 0)), 'b1', 'base-cabinet', at(60, 14))
    const { y } = p.cabinets[0].position
    const [back, front] = [y / IN - 12, y / IN + 12]
    expect(corner(p, 48, back)).toEqual(at(46.5, back))
    expect(corner(p, 72, front)).toEqual(at(73.5, front + 1.5))
  })
})

describe('snapping to the inside corner of an L', () => {
  const at = (x: number, y: number) => ({ x: x * IN, y: y * IN })
  // Base Cabinets 24" deep, placed as given: `angle` 0 faces down the screen, 270 to the right.
  const boxes = (...bs: [x: number, y: number, angle: number, width?: number][]): Plan => {
    const [b] = placeElement(EMPTY, 'b', 'base-cabinet', at(0, 0)).cabinets
    return { ...EMPTY, cabinets: bs.map(([x, y, angle, width = 24], i) => ({ ...b, id: `b${i}`, position: at(x, y), angle, width: width * IN })) }
  }
  const corner = (plan: Plan, x: number, y: number) => countertopCorner(plan, at(x, y)).point
  // One run along the top, its front at y 24", and one down the left, its front at x 24": the fronts meet at 24", 24".
  const L = boxes([12, 12, 0], [36, 12, 0], [60, 12, 0], [12, 36, 270], [12, 60, 270])

  it('lands one Overhang out from both fronts, even where a cabinet corner is nearer', () => {
    expect(corner(L, 24, 24)).toEqual(at(25.5, 25.5)) // on the cabinets' own corner
    expect(corner(L, 25.5, 25.5)).toEqual(at(25.5, 25.5))
    expect(corner(L, 22, 23)).toEqual(at(25.5, 25.5))
    expect(countertopCorner(L, at(24, 24)).angle).toBeDefined() // counts as snapped, so the preview marks it
  })

  it('reaches 3", then rounds to the nearest inch', () => {
    expect(corner(L, 28.4, 25.5)).toEqual(at(25.5, 25.5))
    expect(corner(L, 28.6, 25.5)).toEqual(at(29, 26))
  })

  it('leaves the other corners of the runs as they were', () => {
    expect(corner(L, 72, 24)).toEqual(at(73.5, 25.5))
    expect(corner(L, 24, 72)).toEqual(at(25.5, 73.5))
  })

  it('is there whether one run fills the corner or both stop at it', () => {
    expect(corner(boxes([48, 12, 0, 48], [12, 48, 270, 48]), 24, 24)).toEqual(at(25.5, 25.5)) // the corner itself empty
    expect(corner(boxes([36, 12, 0, 72], [12, 36, 270]), 24, 24)).toEqual(at(25.5, 25.5)) // one wide cabinet through it
  })

  it('is there where a run stops up to 3" short, as for a filler, and no further', () => {
    expect(corner(boxes([36, 12, 0, 72], [12, 39, 270]), 24, 26)).toEqual(at(25.5, 25.5))
    expect(corner(boxes([36, 12, 0, 72], [12, 40, 270]), 25.5, 25.5)).not.toEqual(at(25.5, 25.5))
  })

  it('goes by a dishwasher as by a cabinet, but not by a range', () => {
    const plan = boxes([36, 12, 0, 72])
    const beside = (kind: 'dishwasher' | 'range') => {
      const [a] = placeElement(EMPTY, 'a', kind, at(0, 0)).appliances
      return { ...plan, appliances: [{ ...a, position: at(12, 36), angle: 270, width: 24 * IN, depth: 24 * IN }] }
    }
    expect(corner(beside('dishwasher'), 24, 24)).toEqual(at(25.5, 25.5))
    expect(corner(beside('range'), 25.5, 25.5)).toEqual(at(26, 26))
  })

  it('is not there where the runs do not meet at an inside corner', () => {
    expect(corner(boxes([84, 12, 0], [12, 84, 270]), 25.5, 25.5)).toEqual(at(26, 26)) // both far from where the fronts would cross
    expect(corner(boxes([12, 12, 0], [-12, 12, 270]), 0, 24)).not.toEqual(at(1.5, 25.5)) // one stands behind the other's front
    expect(corner(boxes([36, 12, 0, 72], [12, 36, 90]), 25.5, 25.5)).not.toEqual(at(25.5, 25.5)) // backs onto the floor there
  })

  it('is not there between runs that are not at right angles', () => {
    expect(corner(boxes([36, 12, 0, 72], [12, 36, 280]), 25.5, 25.5)).not.toEqual(at(25.5, 25.5))
  })

  it('is not there where something stands in the way', () => {
    const [r] = placeElement(EMPTY, 'r', 'range', at(0, 0)).appliances
    const plan = { ...L, appliances: [{ ...r, position: at(39, 39), width: 28 * IN, depth: 28 * IN }] } // its corner at 25", 25"
    expect(corner(plan, 25, 24)).not.toEqual(at(25.5, 25.5))
  })

  it.each([30, 90, 143, 180, 270])('works with the whole L turned %i°', (by) => {
    const [cos, sin] = [Math.cos((by * Math.PI) / 180), Math.sin((by * Math.PI) / 180)]
    const turn = ({ x, y }: { x: number; y: number }) => ({ x: Math.round(x * cos - y * sin), y: Math.round(x * sin + y * cos) })
    const turned = { ...L, cabinets: L.cabinets.map((c) => ({ ...c, position: turn(c.position), angle: (c.angle + by) % 360 })) }
    const [got, want] = [countertopCorner(turned, turn(at(24, 24))).point, turn(at(25.5, 25.5))]
    expect(Math.hypot(got.x - want.x, got.y - want.y)).toBeLessThanOrEqual(1.5)
  })

  it('an L clicked around the runs has straight inside Sides, one Overhang from each front', () => {
    const clicks = [[0, 0], [72, 0], [72, 24], [24, 24], [24, 72], [0, 72]]
    const t = drawCountertop(L, 't1', clicks.map(([x, y]) => corner(L, x, y)))
    const [, , c, inner, e] = t.countertops[0].points
    expect([c, inner, e]).toEqual([at(73.5, 25.5), at(25.5, 25.5), at(25.5, 73.5)])
    expect(cabinetsUnder(t, 't1')).toHaveLength(5)
  })
})

describe('a Countertop dragged from corner to corner', () => {
  const base = placeElement(EMPTY, 'b1', 'base-cabinet', { x: 60 * IN, y: 60 * IN })
  const at = (x: number, y: number) => ({ x: x * IN, y: y * IN })

  it('is square to the screen in open plan', () => {
    expect(countertopRectangle(base, at(10, 10), at(30.2, 25))).toEqual([at(10, 10), at(30, 10), at(30, 25), at(10, 25)])
  })

  it('has both dragged corners snapped, and the other two follow without snapping themselves', () => {
    expect(countertopRectangle(base, at(47, 47), at(73, 73))).toEqual([at(46.5, 46.5), at(73.5, 46.5), at(73.5, 73.5), at(46.5, 73.5)])
    // The release is in open plan, but the corner above it is by the cabinet's: it stays above.
    expect(countertopRectangle(base, at(47, 47), at(74, 80))).toEqual([at(46.5, 46.5), at(74, 46.5), at(74, 80), at(46.5, 80)])
  })

  // The cabinet turned 30°, or attached to a Wall that runs at 30°: its sides run along 30° and 120°.
  const rad = Math.PI / 6
  const turned = { ...base, cabinets: base.cabinets.map((c) => ({ ...c, angle: 30 })) }
  const [u, v] = [{ x: Math.cos(rad), y: Math.sin(rad) }, { x: -Math.sin(rad), y: Math.cos(rad) }]
  const on = (along: number, across: number) => at(60 + along * u.x + across * v.x, 60 + along * u.y + across * v.y)
  const expectNear = (got: { x: number; y: number }[], want: { x: number; y: number }[], within: number) => {
    expect(got).toHaveLength(want.length)
    want.forEach((w, i) => expect(Math.hypot(got[i].x - w.x, got[i].y - w.y), `corner ${i + 1}`).toBeLessThanOrEqual(within))
  }

  it('started from a cabinet at an angle, fits it', () => {
    const r = countertopRectangle(turned, on(-13, -13), on(13, 13))
    expectNear(r, [on(-13.5, -13.5), on(13.5, -13.5), on(13.5, 13.5), on(-13.5, 13.5)], 1.5)
    expect(cabinetsUnder(drawCountertop(turned, 't1', r), 't1')).toHaveLength(1)
  })

  it('started from a cabinet at an angle and released in open plan, still lies along it', () => {
    const r = countertopRectangle(turned, on(-12, -12), on(60, 14))
    expectNear(r, [on(-13.5, -13.5), on(60, -13.5), on(60, 14), on(-13.5, 14)], IN) // the release rounds to the inch
  })

  it('started in open plan, is square to the screen even if released on a cabinet at an angle', () => {
    const [a, b, c, d] = countertopRectangle(turned, at(20, 20), on(12, 12))
    expect([b, d]).toEqual([{ x: c.x, y: a.y }, { x: a.x, y: c.y }])
  })

  it.each([['first'], ['last']])('where two cabinets share a corner, lies along the one pressed on (listed %s)', (order) => {
    // `turned` and a square cabinet up and to the left of it, whose corner is on `turned`'s first.
    const c = on(-12, -12)
    const square = { ...base.cabinets[0], id: 'b0', position: { x: Math.round(c.x) - 12 * IN, y: Math.round(c.y) - 12 * IN } }
    const p = { ...turned, cabinets: order === 'first' ? [...turned.cabinets, square] : [square, ...turned.cabinets] }
    expectNear(countertopRectangle(p, on(-11, -11), on(12, 12)), [on(-12, -13.5), on(13.5, -13.5), on(13.5, 13.5), on(-12, 13.5)], 1.5) // flush where the other stands
    const [a, b] = countertopRectangle(p, { x: c.x - IN, y: c.y - IN }, on(12, 12))
    expect(b.y).toBe(a.y)
  })

  it('along a run on an angled Wall, fits the run', () => {
    let p = drawWall(EMPTY, 'w1', at(0, 0), at(96, 72))
    p = placeElement(p, 'r1', 'base-cabinet', at(24, 32))
    p = placeElement(p, 'r2', 'base-cabinet', at(43.2, 46.4)) // 24" further along
    const [r1, r2] = p.cabinets
    expect([r1.wall?.wallId, r2.wall?.wallId]).toEqual(['w1', 'w1'])
    const [cos, sin] = [Math.cos((r1.angle * Math.PI) / 180), Math.sin((r1.angle * Math.PI) / 180)]
    const cornerOf = (b: typeof r1, i: number, j: number) => ({ x: b.position.x + 12 * IN * (i * cos - j * sin), y: b.position.y + 12 * IN * (i * sin + j * cos) })
    // From the run's outer corner at one end to the opposite one at the other, whichever way the cabinets face.
    const way = Math.sign((r2.position.x - r1.position.x) * cos + (r2.position.y - r1.position.y) * sin)
    const [from, to] = [cornerOf(r1, -way, -1), cornerOf(r2, way, 1)]
    const t = drawCountertop(p, 't1', countertopRectangle(p, from, to))
    expect(cabinetsUnder(t, 't1').map((c) => c.id)).toEqual(['r1', 'r2'])
    const sides = sideLengths(t.countertops[0].points).map((l) => l / IN).sort((x, y) => x - y)
    ;[25.5, 25.5, 51, 51].forEach((w, i) => expect(Math.abs(sides[i] - w)).toBeLessThanOrEqual(1 / 8))
  })

  it('moved near a cabinet corner, does not snap to it', () => {
    const p = moveElement(drawCountertop(base, 't1', countertopRectangle(base, at(40, 40), at(80, 80))), 't1', at(7, 7))
    expect(p.countertops[0].points[0]).toEqual(at(47, 47)) // the cabinet's corner is at 48", 48"
  })

  it('over a dishwasher alone is not drawn', () => {
    const p = placeElement(EMPTY, 'd1', 'dishwasher', at(60, 60))
    expect(drawCountertop(p, 't1', countertopRectangle(p, at(48, 48), at(72, 72)))).toBe(p)
  })
})

describe("a Project's Overhang", () => {
  const at = (x: number, y: number) => ({ x: x * IN, y: y * IN })
  const base = placeElement(EMPTY, 'b1', 'base-cabinet', at(60, 60)) // its corners at 48" and 72"
  // `base` with a range the same size, `gap` off its right-hand end.
  const beside = (gap: number): Plan => {
    const [r] = placeElement(EMPTY, 'r', 'range', at(0, 0)).appliances
    return { ...base, appliances: [{ ...r, position: { x: 84 * IN + gap, y: 60 * IN }, width: 24 * IN, depth: 24 * IN }] }
  }

  it('is 1½" until it is set, then what it was set to, 0" included', () => {
    expect(projectOverhang(project(base))).toBe(1.5 * IN)
    expect(projectOverhang(setOverhang(project(base), 3 * IN))).toBe(3 * IN)
    expect(projectOverhang(setOverhang(project(base), 0))).toBe(0)
  })

  it('refuses a negative length, or one that is not whole sixteenths', () => {
    const doc = project(base)
    for (const bad of [-1, 0.5, NaN, Infinity]) expect(setOverhang(doc, bad)).toBe(doc)
  })

  it('set, changes neither plan: no Countertop, no Change, and the Proposed Plan is not started', () => {
    const doc = project(drawCountertop(base, 't1', countertopRectangle(base, at(48, 48), at(72, 72))))
    const next = setOverhang(doc, 3 * IN)
    expect(next).toEqual({ ...doc, overhang: 3 * IN })
    expect(next.proposedPlan).toBeUndefined()
    expect(changes(next)).toEqual([])
  })

  it('is how far a snapped corner lands past the cabinet; 0" is flush', () => {
    expect(countertopRectangle(base, at(48, 48), at(72, 72), 3 * IN)).toEqual([at(45, 45), at(75, 45), at(75, 75), at(45, 75)])
    expect(countertopRectangle(base, at(48, 48), at(72, 72), 0)).toEqual([at(48, 48), at(72, 48), at(72, 72), at(48, 72)])
  })

  it.each([
    { gap: 2 * IN, overhang: 1.5 * IN, x: 73.5 },
    { gap: 2 * IN, overhang: 3 * IN, x: 72 },
    { gap: 1 * IN, overhang: 1.5 * IN, x: 72 },
    { gap: 1 * IN, overhang: 0.5 * IN, x: 72.5 },
    { gap: 0, overhang: 1, x: 72 }, // however small, it does not lie over what it touches
    { gap: 0, overhang: 3, x: 72 },
  ])('of $overhang, with a range $gap from the end (sixteenths), lands the end at $x"', ({ gap, overhang, x }) => {
    expect(countertopCorner(beside(gap), at(72, 72), overhang).point).toEqual({ x: x * IN, y: 72 * IN + overhang })
  })

  it('is how far out from both fronts an inside corner is', () => {
    // A 72" run along the top, its front at y 24", through the corner; one down the left, its front at x 24".
    const [b] = base.cabinets
    const L = { ...EMPTY, cabinets: [{ ...b, position: at(36, 12), width: 72 * IN }, { ...b, id: 'b2', position: at(12, 36), angle: 270 }] }
    for (const overhang of [0, 1, 2, 3 * IN]) expect(countertopCorner(L, at(24, 24), overhang).point).toEqual({ x: 24 * IN + overhang, y: 24 * IN + overhang })
    const [r] = placeElement(EMPTY, 'r', 'range', at(0, 0)).appliances
    const blocked = { ...L, appliances: [{ ...r, position: at(38, 38), width: 24 * IN, depth: 24 * IN }] } // its corner at 26", 26"
    expect(countertopCorner(blocked, at(24, 24), 1.5 * IN).point).toEqual(at(25.5, 25.5))
    expect(countertopCorner(blocked, at(24, 24), 3 * IN).point).not.toEqual(at(27, 27))
  })
})

describe('typing a Countertop Side length', () => {
  // A 72" x 25" run over three Base Cabinets: Side 1 runs along the top from its first corner.
  let kitchen = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  for (const [id, x] of [['b1', 12], ['b2', 36], ['b3', 60]] as const) kitchen = placeElement(kitchen, id, 'base-cabinet', { x: x * IN, y: 14 * IN })
  const p = drawCountertop(kitchen, 't1', rect(0, 2, 72, 25))

  it('lists each Side\'s length from the first corner, the last closing back to it', () => {
    expect(sideLengths(p.countertops[0].points)).toEqual([72 * IN, 25 * IN, 72 * IN, 25 * IN])
  })

  // Each Side within 1/16" of `want` (in inches): the swung corner is rounded to a whole 1/16".
  const expectSides = (plan: Plan, id: string, want: number[]) => {
    const got = sideLengths(plan.countertops.find((t) => t.id === id)!.points)
    want.forEach((w, i) => expect(Math.abs(got[i] - w * IN), `Side ${i + 1}: ${got[i] / IN}" for ${w}"`).toBeLessThanOrEqual(1))
  }

  it('changes no other Side\'s length: the far corner slides along the Side, the next one swings, the rest stay put', () => {
    const longer = setSideLength(p, 't1', 0, 90 * IN)
    expectSides(longer, 't1', [90, 25, 72, 25])
    const [a, b, , d] = longer.countertops[0].points
    expect([a, b, d]).toEqual([{ x: 0, y: 2 * IN }, { x: 90 * IN, y: 2 * IN }, { x: 0, y: 27 * IN }])
    expectSides(setSideLength(p, 't1', 1, 30 * IN), 't1', [72, 30, 72, 25])
  })

  it('edits the closing Side, last corner back to first, the same way', () => {
    // Side 4 runs up the left; its far corner is the first, which slides up 5", and the second swings.
    const q = setSideLength(p, 't1', 3, 30 * IN)
    expectSides(q, 't1', [72, 25, 72, 30])
    const [a, , c, d] = q.countertops[0].points
    expect([a, c, d]).toEqual([{ x: 0, y: -3 * IN }, { x: 72 * IN, y: 27 * IN }, { x: 0, y: 27 * IN }])
  })

  it('is refused, with the limit, when the next two Sides can\'t reach', () => {
    // Sides 2 and 3 (25" and 72") span at most 97" and at least 47" from the bottom-left corner, 25" below the first.
    expect(sideLengthRefusal(p, 't1', 0, 100 * IN)).toBe('Side 1 can be at most 93 11/16" while the other Sides keep their lengths.')
    expect(sideLengthRefusal(p, 't1', 0, 30 * IN)).toBe('Side 1 must be at least 39 13/16" while the other Sides keep their lengths.')
    expect(setSideLength(p, 't1', 0, 100 * IN)).toBe(p)
  })

  it('is refused when the Countertop would cover no Base Cabinet or Island', () => {
    // A 12" run over b3 alone: Side 2 shortened to 5" swings the bottom up off b3's centre.
    const narrow = drawCountertop(kitchen, 't3', rect(54, 2, 12, 25))
    expect(sideLengthRefusal(narrow, 't3', 1, 5 * IN)).toBe('A Countertop must cover a Base Cabinet, Base end panel or Island.')
    expect(setSideLength(narrow, 't3', 1, 5 * IN)).toBe(narrow)
  })

  it('is refused when the outline would cross itself or fold flat', () => {
    // An L: lengthening the inside run (Side 3) to 80" carries the leg out past the L's back, so the outline crosses itself.
    const L = [{ x: 0, y: 2 * IN }, { x: 72 * IN, y: 2 * IN }, { x: 72 * IN, y: 27 * IN }, { x: 24 * IN, y: 27 * IN }, { x: 24 * IN, y: 60 * IN }, { x: 0, y: 60 * IN }]
    const l = drawCountertop(kitchen, 't2', L)
    const crossing = 'That length would make the Countertop\'s outline cross itself.'
    expect(sideLengthRefusal(l, 't2', 2, 80 * IN)).toBe(crossing)
    expect(setSideLength(l, 't2', 2, 80 * IN)).toBe(l)
    // The back (Side 6) cut to 10" drops the first corner low, and the top run swung from it crosses the leg.
    expect(sideLengthRefusal(l, 't2', 5, 10 * IN)).toBe(crossing)
    expect(sideLengthRefusal(l, 't2', 2, 30 * IN)).toBeUndefined()
  })
})

describe('Flooring', () => {
  const p = drawFlooring(EMPTY, 'f1', rect(0, 0, 120, 96), 'Oak strip')

  it('is an area with a material', () => {
    expect(p.flooring).toEqual([{ id: 'f1', points: rect(0, 0, 120, 96), material: 'Oak strip' }])
  })

  it('can change material, but never to a blank', () => {
    expect(setFlooringMaterial(p, 'f1', '  Porcelain tile ').flooring[0].material).toBe('Porcelain tile')
    expect(setFlooringMaterial(p, 'f1', '   ')).toBe(p)
  })

  it('needs an area and a material', () => {
    const empty = EMPTY
    expect(drawFlooring(empty, 'f1', rect(0, 0, 120, 96).slice(0, 2), 'Oak')).toBe(empty)
    expect(drawFlooring(empty, 'f1', rect(0, 0, 120, 96), ' ')).toBe(empty)
  })
})

describe('Spaces', () => {
  // A Kitchen and, through the Wall at x = 120", a Dining room beyond it; a Pantry drawn inside the Kitchen's corner.
  let p = drawSpace(EMPTY, 'kitchen', rect(0, 0, 120, 96), 'Kitchen')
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
  const spaceName = (id: string) => spaceOf(p, id)?.name

  it('are named areas', () => {
    expect(p.spaces.map((s) => s.name)).toEqual(['Kitchen', 'Dining', 'Pantry'])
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
    expect(spaceOf(p, 'away')).toBeUndefined()
  })

  it('can be renamed, but never to a blank, and need an area and a name', () => {
    expect(setSpaceName(p, 'dining', 'Breakfast nook').spaces[1].name).toBe('Breakfast nook')
    expect(setSpaceName(p, 'dining', '')).toBe(p)
    expect(drawSpace(p, 'x', rect(0, 0, 10, 10), ' ')).toBe(p)
    expect(drawSpace(p, 'x', rect(0, 0, 10, 10).slice(2), 'Hall')).toBe(p)
  })
})

describe('selecting, moving, editing and deleting areas', () => {
  let p = placeElement(EMPTY, 'i1', 'island', { x: 60 * IN, y: 60 * IN })
  p = drawCountertop(p, 't1', rect(34, 40, 52, 40))
  p = drawFlooring(p, 'f1', rect(0, 0, 120, 96), 'Oak')
  p = drawSpace(p, 's1', rect(0, 0, 120, 96), 'Kitchen')

  it('moves every corner by the snapped distance', () => {
    for (const id of ['t1', 'f1', 's1']) {
      const moved = moveElement(p, id, { x: 12 * IN + 3, y: -6 * IN })
      const after = [...moved.countertops, ...moved.flooring, ...moved.spaces].find((a) => a.id === id)!
      const before = [...p.countertops, ...p.flooring, ...p.spaces].find((a) => a.id === id)!
      expect(after.points).toEqual(before.points.map((q) => ({ x: q.x + 12 * IN, y: q.y - 6 * IN })))
    }
  })

  it('a Countertop\'s height can be typed; it must be above the floor', () => {
    expect(setCountertopHeight(p, 't1', 42 * IN).countertops[0].height).toBe(42 * IN)
    expect(setCountertopHeight(p, 't1', 0)).toBe(p)
  })

  it('a Countertop\'s material is optional: typed text is trimmed, a blank one clears it', () => {
    const quartz = setCountertopMaterial(p, 't1', '  Quartz ')
    expect(p.countertops[0].material).toBeUndefined()
    expect(quartz.countertops[0].material).toBe('Quartz')
    expect(setCountertopMaterial(quartz, 't1', '  ').countertops[0].material).toBeUndefined()
    expect(setCountertopMaterial(p, 'nope', 'Quartz')).toEqual(p)
  })

  it('deletes each by id', () => {
    const q = deleteElement(deleteElement(deleteElement(p, 't1'), 'f1'), 's1')
    expect([q.countertops, q.flooring, q.spaces]).toEqual([[], [], []])
    expect(q.cabinets).toHaveLength(1)
  })
})

describe('the Space of an L-shaped Countertop', () => {
  it('comes from the Cabinets it spans, not from the middle of the L, which may lie elsewhere', () => {
    // An L of counter along the top and left of the Kitchen; a small Hall sits in the L's inside corner.
    let p = drawSpace(EMPTY, 'kitchen', rect(0, 0, 120, 120), 'Kitchen')
    p = drawSpace(p, 'hall', rect(24, 24, 30, 30), 'Hall')
    p = placeElement(p, 'b1', 'island', { x: 60 * IN, y: 12 * IN })
    p = placeElement(p, 'b2', 'island', { x: 12 * IN, y: 60 * IN })
    const L = [{ x: 0, y: 0 }, { x: 96 * IN, y: 0 }, { x: 96 * IN, y: 24 * IN }, { x: 24 * IN, y: 24 * IN }, { x: 24 * IN, y: 96 * IN }, { x: 0, y: 96 * IN }]
    p = drawCountertop(p, 't1', L)
    expect(spaceOf(p, 't1')?.name).toBe('Kitchen')
  })
})

describe('Utility Points', () => {
  let p = placeElement(EMPTY, 's1', 'sink', { x: 60 * IN, y: 12 * IN })
  p = placeElement(p, 'r1', 'range', { x: 120 * IN, y: 12 * IN })
  p = placeElement(p, 'c1', 'base-cabinet', { x: 0, y: 60 * IN })
  p = placeElement(p, 'd1', 'drain', { x: 60 * IN + 3, y: 20 * IN })
  const withDrain = p
  const point = (doc: typeof p, id = 'd1') => doc.utilityPoints.find((u) => u.id === id)!

  it('are placed anywhere, snapped to the inch, unlinked, with their kind\'s starting height', () => {
    expect(point(withDrain)).toMatchObject({ id: 'd1', kind: 'drain', position: { x: 60 * IN, y: 20 * IN }, height: 18 * IN })
    expect(point(withDrain).servedIds).toBeUndefined()
  })

  it('electrical points start with volts and amps; others have none', () => {
    const q = (['outlet', 'switch', 'light'] as const).reduce((plan, kind) => placeElement(plan, kind, kind, { x: 0, y: 0 }), withDrain)
    expect(point(q, 'outlet')).toMatchObject({ volts: 120, amps: 20 })
    expect(point(q, 'switch')).toMatchObject({ volts: 120, amps: 15 })
    expect(point(q, 'light')).toMatchObject({ volts: 120, amps: 15 })
    expect(point(q)).not.toHaveProperty('volts')
    expect(point(q)).not.toHaveProperty('amps')
  })

  it('link to any number of Served Elements, in the order they were linked, and detach again', () => {
    const linked = linkUtilityPoint(withDrain, 'd1', 's1')
    expect(point(linked).servedIds).toEqual(['s1'])
    expect(linkUtilityPoint(linked, 'd1', 's1')).toBe(linked)
    const both = linkUtilityPoint(linked, 'd1', 'r1')
    expect(point(both).servedIds).toEqual(['s1', 'r1'])
    for (const id of ['s1', 'r1']) expect(utilityPointsOf(both, id).map((u) => u.id)).toEqual(['d1'])
    const one = linkUtilityPoint(both, 'd1', 's1', false)
    expect(point(one).servedIds).toEqual(['r1'])
    expect(utilityPointsOf(one, 's1')).toEqual([])
    expect(point(linkUtilityPoint(one, 'd1', 'r1', false)).servedIds).toBeUndefined()
  })

  it('serve only Appliances and Fixtures', () => {
    expect(linkUtilityPoint(withDrain, 'd1', 'c1')).toBe(withDrain)
    expect(linkUtilityPoint(withDrain, 'd1', 'nope')).toBe(withDrain)
    expect(linkUtilityPoint(withDrain, 'nope', 's1')).toBe(withDrain)
  })

  it('are detached when their Served Element is deleted', () => {
    const p = deleteElement(linkUtilityPoint(withDrain, 'd1', 's1'), 's1')
    expect(point(p).servedIds).toBeUndefined()
  })

  it('can be moved and deleted', () => {
    expect(point(moveElement(withDrain, 'd1', { x: 10 * IN, y: 0 })).position).toEqual({ x: 70 * IN, y: 20 * IN })
    expect(deleteElement(withDrain, 'd1').utilityPoints).toEqual([])
  })

  it('take a typed height, volts and amps, each on its own', () => {
    const q = placeElement(withDrain, 'o1', 'outlet', { x: 0, y: 0 })
    expect(point(setUtilityPoint(q, 'o1', { height: 42 * IN }), 'o1')).toMatchObject({ height: 42 * IN, volts: 120, amps: 20 })
    expect(point(setUtilityPoint(q, 'o1', { volts: 240 }), 'o1')).toMatchObject({ height: 44 * IN, volts: 240, amps: 20 })
    const cleared = setUtilityPoint(q, 'o1', { volts: undefined })
    expect(point(cleared, 'o1').volts).toBeUndefined()
    expect(point(cleared, 'o1').amps).toBe(20)
    expect(point(setUtilityPoint(cleared, 'o1', { amps: undefined }), 'o1').amps).toBeUndefined()
    expect(setUtilityPoint(q, 'o1', { height: -1 })).toBe(q)
    for (const bad of [0, -120, NaN, Infinity]) {
      expect(setUtilityPoint(q, 'o1', { volts: bad })).toBe(q)
      expect(setUtilityPoint(q, 'o1', { amps: bad })).toBe(q)
    }
    expect(setUtilityPoint(q, 'd1', { volts: 120 })).toBe(q) // a drain has no circuit
  })

  it('move with their Served Element; detached points stay put', () => {
    let q = placeElement(withDrain, 'w1', 'water-supply', { x: 66 * IN, y: 20 * IN })
    q = moveElement(linkUtilityPoint(q, 'd1', 's1'), 's1', { x: -48 * IN, y: 0 })
    expect(point(q).position).toEqual({ x: 12 * IN, y: 20 * IN })
    expect(point(q, 'w1').position).toEqual({ x: 66 * IN, y: 20 * IN })
  })

  it('move only with the first item linked, or the next one once it is unlinked or deleted', () => {
    const shared = linkUtilityPoint(linkUtilityPoint(withDrain, 'd1', 's1'), 'd1', 'r1')
    const by = { x: 24 * IN, y: 0 }
    const [there, moved] = [{ x: 60 * IN, y: 20 * IN }, { x: 84 * IN, y: 20 * IN }]
    expect(point(moveElement(shared, 's1', by)).position).toEqual(moved)
    expect(point(moveElement(shared, 'r1', by)).position).toEqual(there)
    for (const without of [linkUtilityPoint(shared, 'd1', 's1', false), deleteElement(shared, 's1')]) {
      expect(point(without)).toMatchObject({ servedIds: ['r1'], position: there })
      expect(point(moveElement(without, 'r1', by)).position).toEqual(moved)
    }
    expect(point(moveElement(deleteElement(shared, 'r1'), 's1', by)).position).toEqual(moved)
  })

  it('stay linked to all they serve, in the same order, when one is replaced', () => {
    const swapped = replaceElement(linkUtilityPoint(linkUtilityPoint(withDrain, 'd1', 's1'), 'd1', 'r1'), 's1', 's2')
    expect(point(swapped).servedIds).toEqual(['s2', 'r1'])
    expect(point(moveElement(swapped, 's2', { x: 24 * IN, y: 0 })).position).toEqual({ x: 84 * IN, y: 20 * IN })
    expect(point(moveElement(swapped, 'r1', { x: 24 * IN, y: 0 })).position).toEqual({ x: 60 * IN, y: 20 * IN })
  })

  it('Served Elements are the Appliances and Fixtures', () => {
    expect(servedElements(withDrain).map((b) => b.id)).toEqual(['r1', 's1'])
  })

  it('are in the Space they sit in', () => {
    const q = drawSpace(withDrain, 'k', rect(0, 0, 200, 200), 'Kitchen')
    expect(spaceOf(q, 'd1')?.name).toBe('Kitchen')
  })
})

describe('joining two in-line Walls on the Existing Plan', () => {
  // A 144" Wall down the screen, then a 33" Wall carrying straight on from its end.
  const pair = drawWall(drawWall(EMPTY, 'a', { x: 0, y: 0 }, { x: 0, y: 144 * IN }), 'b', { x: 0, y: 144 * IN }, { x: 0, y: 177 * IN })
  // The Existing Plan after joining `id` with the in-line Wall at its `end`.
  const joined = (plan: Plan, id: string, end: WallJoin['end']) => joinWalls(project(plan), id, end).existingPlan

  it('offers a join at each end where an in-line Wall touches it', () => {
    expect(wallJoins(project(pair), 'a')).toEqual([{ end: 'end', otherId: 'b' }])
    expect(wallJoins(project(pair), 'b')).toEqual([{ end: 'start', otherId: 'a' }])
  })

  it('counts a Wall drawn the other way', () => {
    const reversed = drawWall(drawWall(EMPTY, 'a', { x: 0, y: 0 }, { x: 0, y: 144 * IN }), 'b', { x: 0, y: 177 * IN }, { x: 0, y: 144 * IN })
    expect(wallJoins(project(reversed), 'a')).toEqual([{ end: 'end', otherId: 'b' }])
    expect(wallJoins(project(reversed), 'b')).toEqual([{ end: 'end', otherId: 'a' }])
  })

  it('closes a gap between their ends no wider than the Wall is thick, as under a Wall crossing there', () => {
    // 144" and 33" Walls drawn short of the 4 1/2" Wall across them: 3" between their ends
    let d = drawWall(EMPTY, 'a', { x: 0, y: 23 * IN }, { x: 0, y: 167 * IN })
    d = drawWall(d, 'b', { x: 0, y: 170 * IN }, { x: 0, y: 203 * IN })
    d = drawWall(d, 'x', { x: -240 * IN, y: 169 * IN }, { x: 0, y: 169 * IN })
    expect(wallJoins(project(d), 'a')).toEqual([{ end: 'end', otherId: 'b' }])
    expect(wallJoins(project(d), 'b')).toEqual([{ end: 'start', otherId: 'a' }])
    expect(joined(d, 'b', 'start').walls.find((w) => w.id === 'a')).toMatchObject({ start: { x: 0, y: 23 * IN }, length: 180 * IN })
  })

  it('offers nothing for a corner, a gap wider than the Wall is thick, a Wall doubling back over this one, or one off the line', () => {
    const base = drawWall(EMPTY, 'a', { x: 0, y: 0 }, { x: 0, y: 144 * IN })
    const corner = drawWall(base, 'b', { x: 0, y: 144 * IN }, { x: 33 * IN, y: 144 * IN })
    const gap = drawWall(base, 'b', { x: 0, y: 149 * IN }, { x: 0, y: 177 * IN })
    const back = drawWall(base, 'b', { x: 0, y: 144 * IN }, { x: 0, y: 100 * IN })
    // within 1/2° but its far end a whole inch off the line
    const straight = drawWall(base, 'b', { x: 0, y: 144 * IN }, { x: 0, y: 288 * IN })
    const skew = { ...straight, walls: straight.walls.map((w) => (w.id === 'b' ? { ...w, angle: 89.6 } : w)) }
    for (const doc of [corner, gap, back, skew]) expect(wallJoins(project(doc), 'a')).toEqual([])
  })

  it('joins into one Wall: the one joined at its end keeps its id and start, with the combined length', () => {
    for (const from of ['a', 'b']) {
      const [w, ...rest] = joined(pair, from, from === 'a' ? 'end' : 'start').walls
      expect(rest).toEqual([])
      expect(w).toMatchObject({ id: 'a', start: { x: 0, y: 0 }, angle: 90, length: 177 * IN })
    }
  })

  it('keeps the far end of a Wall drawn the other way', () => {
    const facing = drawWall(drawWall(EMPTY, 'a', { x: 0, y: 144 * IN }, { x: 0, y: 0 }), 'b', { x: 0, y: 144 * IN }, { x: 0, y: 177 * IN })
    const [w, ...rest] = joined(facing, 'a', 'start').walls
    expect(rest).toEqual([])
    expect(w).toMatchObject({ id: 'a', start: { x: 0, y: 177 * IN }, angle: 270, length: 177 * IN })
  })

  it('ignores an end with nothing to join', () => {
    expect(joined(pair, 'a', 'start')).toBe(pair)
  })

  it('moves the absorbed Wall\'s Openings and attached boxes onto the kept Wall, where they already stood', () => {
    const facing = drawWall(drawWall(EMPTY, 'a', { x: 0, y: 144 * IN }, { x: 0, y: 0 }), 'b', { x: 0, y: 144 * IN }, { x: 0, y: 177 * IN })
    for (const [doc, end] of [[pair, 'end'], [facing, 'start']] as const) {
      let d = placeElement(doc, 'd1', 'door', { x: 0, y: 160 * IN })
      d = placeElement(d, 'c1', 'base-cabinet', { x: 20 * IN, y: 160 * IN })
      d = placeElement(d, 'c2', 'base-cabinet', { x: 20 * IN, y: 60 * IN })
      const centre = (p: Plan) => {
        const o = p.openings[0]
        const c = wallPoint(p.walls.find((w) => w.id === o.wallId)!, o.offset + o.width / 2)
        return { x: Math.round(c.x) || 0, y: Math.round(c.y) || 0 }
      }
      const after = joined(d, 'a', end)
      expect(after.openings[0]).toMatchObject({ wallId: 'a', width: d.openings[0].width })
      expect(centre(after)).toEqual(centre(d))
      expect(after.cabinets.map((c) => c.wall?.wallId)).toEqual(['a', 'a'])
      expect(after.cabinets.map((c) => [c.position, c.angle])).toEqual(d.cabinets.map((c) => [c.position, c.angle]))
    }
  })

  it('refuses, saying why, when thickness or load-bearing differ', () => {
    const thick = setWallThickness(pair, 'b', 6 * IN)
    expect(wallJoins(project(thick), 'a')).toEqual([{ end: 'end', otherId: 'b', refused: 'Thickness differs: 4 1/2" vs 6"' }])
    expect(joined(thick, 'a', 'end')).toBe(thick)
    const bearing = setWallLoadBearing(pair, 'a', true)
    expect(wallJoins(project(bearing), 'b')).toEqual([{ end: 'start', otherId: 'a', refused: 'Only one of these Walls is load-bearing' }])
  })

  it('refuses, saying why, when heights differ, and joins two of the same height', () => {
    const low = setWallHeight(pair, 'a', 42 * IN)
    expect(wallJoins(project(low), 'a')).toEqual([{ end: 'end', otherId: 'b', refused: 'Height differs: 42" vs to the ceiling' }])
    expect(joined(low, 'a', 'end')).toBe(low)
    const both = joined(setWallHeight(low, 'b', 42 * IN), 'a', 'end')
    expect(both.walls.map((w) => w.height)).toEqual([42 * IN])
  })

  it('refuses when the Proposed Plan has changed either Wall or anything on the absorbed one', () => {
    const furnished = placeElement(placeElement(pair, 'c1', 'base-cabinet', { x: 20 * IN, y: 160 * IN }), 'c2', 'base-cabinet', { x: 20 * IN, y: 60 * IN })
    const said = 'The Proposed Plan has changed the 33" Wall or something on it'
    for (const edit of [
      (d: Plan) => setWallThickness(d, 'b', 6 * IN),
      (d: Plan) => deleteElement(d, 'b'),
      (d: Plan) => moveElement(d, 'c1', { x: 0, y: 4 * IN }),
      (d: Plan) => placeElement(d, 'd1', 'door', { x: 0, y: 160 * IN }),
    ]) {
      const edited = editPlan(project(furnished), 'proposed', edit)
      expect(wallJoins(edited, 'a')).toEqual([{ end: 'end', otherId: 'b', refused: said }])
    }
    const keptWall = editPlan(project(furnished), 'proposed', (d) => setWallLength(d, 'a', 140 * IN))
    expect(wallJoins(keptWall, 'a')[0].refused).toBe('The Proposed Plan has changed the 144" Wall or something on it')
  })

  it('still joins when the Proposed Plan changed only what the join leaves in place', () => {
    const furnished = placeElement(drawWall(pair, 'x', { x: 0, y: 144 * IN }, { x: 96 * IN, y: 144 * IN }), 'c2', 'base-cabinet', { x: 20 * IN, y: 60 * IN })
    const edited = editPlan(project(furnished), 'proposed', (d) => moveElement(deleteElement(d, 'x'), 'c2', { x: 0, y: 4 * IN }))
    expect(wallJoins(edited, 'a')).toEqual([{ end: 'end', otherId: 'b' }])
  })

  it('is a correction: no Change, and an untouched Proposed Plan is joined too', () => {
    // The Wall across the end of the pair comes out in the Proposed Plan, leaving the pair in line.
    const existing = placeElement(drawWall(pair, 'x', { x: 0, y: 144 * IN }, { x: 96 * IN, y: 144 * IN }), 'c1', 'base-cabinet', { x: 20 * IN, y: 170 * IN })
    const d = editPlan(project(existing), 'proposed', (p) => deleteElement(p, 'x'))
    expect(d.existingPlan.cabinets[0].wall?.wallId).toBe('b')
    const before = changes(d)
    const after = joinWalls(d, 'a', 'end')
    expect(changes(after)).toEqual(before)
    expect(proposedPlan(after).walls.map((w) => [w.id, w.length])).toEqual([['a', 177 * IN]])
    expect(proposedPlan(after).cabinets[0].wall?.wallId).toBe('a')
  })

  it('lets a box sit across where the two Walls met', () => {
    const [c] = placeElement(joined(pair, 'a', 'end'), 'c1', 'base-cabinet', { x: 20 * IN, y: 144 * IN }).cabinets
    expect(c.position.y).toBe(144 * IN)
    const [split] = placeElement(pair, 'c1', 'base-cabinet', { x: 20 * IN, y: 144 * IN }).cabinets
    expect(split.position.y).not.toBe(144 * IN) // before the join it is pushed to one side
  })
})

describe('restoring a Plan Element removed from the Proposed Plan', () => {
  // A Wall with a door in it, a Base Cabinet and a fridge against it, and an outlet serving the fridge.
  let plan = drawWall(EMPTY, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 })
  plan = placeElement(plan, 'd1', 'door', { x: 70 * IN, y: 0 })
  plan = placeElement(plan, 'c1', 'base-cabinet', { x: 20 * IN, y: 12 * IN })
  plan = placeElement(plan, 'f1', 'fridge', { x: 130 * IN, y: 20 * IN })
  plan = linkUtilityPoint(placeElement(plan, 'u1', 'outlet', { x: 130 * IN, y: 50 * IN }), 'u1', 'f1')
  const existing = project(plan)
  const removed = (id: string) => editPlan(existing, 'proposed', (p) => deleteElement(p, id))

  it('brings it back as it stands on the Existing Plan, cancelling its Remove', () => {
    const d = removed('c1')
    expect(changes(d).map((c) => c.id)).toEqual(['remove:c1'])
    const back = restoreElement(d, 'c1')
    expect(proposedPlan(back).cabinets).toEqual(plan.cabinets)
    expect(changes(back)).toEqual([])
  })

  it('brings a Wall back with its Openings, and re-attaches what stood against it', () => {
    const d = removed('w1')
    expect(proposedPlan(d).cabinets[0].wall).toBeUndefined()
    const back = restoreElement(d, 'w1')
    expect(proposedPlan(back).openings).toEqual(plan.openings)
    expect(proposedPlan(back).cabinets).toEqual(plan.cabinets)
    expect(proposedPlan(back).appliances).toEqual(plan.appliances)
    expect(changes(back)).toEqual([])
  })

  it('leaves alone what the Owner-Builder has moved since', () => {
    const d = editPlan(removed('w1'), 'proposed', (p) => moveElement(p, 'c1', { x: 0, y: 24 * IN }))
    const moved = proposedPlan(d).cabinets[0]
    expect(proposedPlan(restoreElement(d, 'w1')).cabinets[0]).toEqual(moved)
  })

  it('relinks the Utility Points a Served Element left detached, unless they have been moved', () => {
    const d = removed('f1')
    expect(proposedPlan(d).utilityPoints[0].servedIds).toBeUndefined()
    const back = restoreElement(d, 'f1')
    expect(proposedPlan(back).utilityPoints).toEqual(plan.utilityPoints)
    expect(changes(back)).toEqual([])
    const nudged = editPlan(d, 'proposed', (p) => moveElement(p, 'u1', { x: 6 * IN, y: 0 }))
    expect(proposedPlan(restoreElement(nudged, 'f1')).utilityPoints[0].servedIds).toBeUndefined()
  })

  describe('links a shared Utility Point again', () => {
    // A drain linked to a sink, then a dishwasher.
    let shared = placeElement(placeElement(EMPTY, 's', 'sink', { x: 60 * IN, y: 12 * IN }), 'dw', 'dishwasher', { x: 90 * IN, y: 12 * IN })
    shared = placeElement(placeElement(shared, 'ice', 'fridge', { x: 150 * IN, y: 12 * IN }), 'd', 'drain', { x: 60 * IN, y: 20 * IN })
    shared = linkUtilityPoint(linkUtilityPoint(shared, 'd', 's'), 'd', 'dw')
    const edit = (d: ProjectDocument, ...cmds: ((p: Plan) => Plan)[]) => cmds.reduce((doc, cmd) => editPlan(doc, 'proposed', cmd), d)
    const without = (...ids: string[]) => edit(project(shared), ...ids.map((id) => (p: Plan) => deleteElement(p, id)))
    const links = (d: ProjectDocument) => proposedPlan(d).utilityPoints[0].servedIds

    it('in the order they were, whatever order the items come back in', () => {
      expect(links(restoreElement(without('s'), 's'))).toEqual(['s', 'dw'])
      expect(links(restoreElement(without('dw'), 'dw'))).toEqual(['s', 'dw'])
      const gone = without('s', 'dw')
      expect(links(gone)).toBeUndefined()
      expect(links(restoreElement(gone, 's'))).toEqual(['s'])
      expect(changes(restoreElement(restoreElement(gone, 's'), 'dw'))).toEqual([])
      expect(links(restoreElement(restoreElement(gone, 's'), 'dw'))).toEqual(['s', 'dw'])
      expect(links(restoreElement(restoreElement(gone, 'dw'), 's'))).toEqual(['s', 'dw'])
    })

    it('beside one linked on the Proposed Plan alone, or the replacement of one', () => {
      const added = edit(project(shared), (p) => linkUtilityPoint(p, 'd', 'ice'))
      expect(links(restoreElement(edit(added, (p) => deleteElement(p, 's')), 's'))).toEqual(['s', 'dw', 'ice'])
      expect(links(restoreElement(edit(added, (p) => deleteElement(p, 'dw')), 'dw'))).toEqual(['s', 'dw', 'ice'])
      const swapped = edit(project(shared), (p) => replaceElement(p, 's', 's2'), (p) => deleteElement(p, 'dw'))
      expect(links(restoreElement(swapped, 'dw'))).toEqual(['s2', 'dw'])
    })

    it('wherever it has gone since with the other, and leaves it there', () => {
      const moved = (id: string, gone: string) => edit(project(shared), (p) => deleteElement(p, gone), (p) => moveElement(p, id, { x: 24 * IN, y: 0 }))
      expect(links(restoreElement(moved('s', 'dw'), 'dw'))).toEqual(['s', 'dw'])
      const back = restoreElement(moved('dw', 's'), 's')
      expect(links(back)).toEqual(['s', 'dw'])
      expect(proposedPlan(back).utilityPoints[0].position).toEqual({ x: 84 * IN, y: 20 * IN })
    })

    it('when it is itself restored, to whichever items are there', () => {
      const back = restoreElement(without('d', 's'), 'd')
      expect(links(back)).toEqual(['dw'])
      expect(links(restoreElement(back, 's'))).toEqual(['s', 'dw'])
      const swapped = edit(project(shared), (p) => replaceElement(p, 's', 's2'), (p) => deleteElement(p, 'd'))
      expect(links(restoreElement(swapped, 'd'))).toEqual(['s2', 'dw'])
    })
  })

  it('restores an Opening only once its Wall is back', () => {
    const d = removed('w1')
    expect(restoreRefusal(d, 'd1')).toBe('Restore its Wall first')
    expect(restoreElement(d, 'd1')).toBe(d)
    const door = removed('d1')
    expect(restoreRefusal(door, 'd1')).toBeUndefined()
    expect(changes(restoreElement(door, 'd1'))).toEqual([])
  })

  it('refuses what was not removed: an element still there, one only ever on the Proposed Plan, or one replaced', () => {
    const added = editPlan(existing, 'proposed', (p) => deleteElement(placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }), 's1'))
    const replaced = editPlan(existing, 'proposed', (p) => replaceElement(p, 'f1', 'f2'))
    for (const [d, id] of [[existing, 'c1'], [added, 's1'], [replaced, 'f1']] as const) {
      expect(restoreRefusal(d, id)).toBe('Only a Plan Element removed from the Proposed Plan can be restored')
      expect(restoreElement(d, id)).toBe(d)
    }
  })
})

describe('the height of a Wall', () => {
  const walled = drawWall(createProject('p', 'k').existingPlan, 'w', { x: 0, y: 0 }, { x: 120 * IN, y: 0 })
  const height = (plan: Plan) => plan.walls[0].height

  it('is absent until set, as the Wall runs to the ceiling, and again once cleared', () => {
    expect(height(walled)).toBeUndefined()
    const low = setWallHeight(walled, 'w', 42 * IN)
    expect(height(low)).toBe(42 * IN)
    expect(setWallHeight(low, 'w', undefined)).toEqual(walled)
  })

  it('must be positive', () => {
    expect(setWallHeight(walled, 'w', 0)).toBe(walled)
    expect(setWallHeight(walled, 'w', -16)).toBe(walled)
  })

  it('corrected or cleared on the Existing Plan, follows into the Proposed Plan unless changed there', () => {
    const correct = (doc: ProjectDocument, h?: number) => editPlan(doc, 'existing', (p) => setWallHeight(p, 'w', h))
    const apart = editPlan({ ...createProject('p', 'k'), existingPlan: walled }, 'proposed', (p) => setWallThickness(p, 'w', 6 * IN))
    const low = correct(apart, 42 * IN)
    expect(proposedPlan(low).walls[0]).toMatchObject({ height: 42 * IN, thickness: 6 * IN })
    expect(height(proposedPlan(correct(low)))).toBeUndefined()
    const lower = editPlan(low, 'proposed', (p) => setWallHeight(p, 'w', 36 * IN))
    expect(height(proposedPlan(correct(lower)))).toBe(36 * IN)
    const full = editPlan(low, 'proposed', (p) => setWallHeight(p, 'w', undefined))
    expect(height(proposedPlan(correct(full, 48 * IN)))).toBeUndefined()
  })
})

describe('too tall for its Wall', () => {
  // A door whose top is at 80" and a Wall Cabinet whose top is at 84", both on Wall `w`.
  const walled = drawWall(createProject('p', 'k').existingPlan, 'w', { x: 0, y: 0 }, { x: 240 * IN, y: 0 })
  const hung = placeElement(setOpeningSize(placeElement(walled, 'o', 'door', { x: 40 * IN, y: 0 }), 'o', { height: 80 * IN }), 'c', 'wall-cabinet', { x: 120 * IN, y: 6 * IN })
  const plan = setBoxSize(hung, 'c', { height: 30 * IN, elevation: 54 * IN })
  const under = (height: number, p = plan) => setWallHeight(p, 'w', height * IN)

  it('an Opening or attached Wall Cabinet whose top is above its Wall is, by its top and that Wall', () => {
    expect(tooTallForWall(under(42), 'o')).toEqual({ top: 80 * IN, wallHeight: 42 * IN })
    expect(tooTallForWall(under(42), 'c')).toEqual({ top: 84 * IN, wallHeight: 42 * IN })
  })

  it('one exactly as high as its Wall is not, nor one whose Wall runs to the ceiling', () => {
    expect(tooTallForWall(under(80), 'o')).toBeUndefined()
    expect(tooTallForWall(under(84), 'c')).toBeUndefined()
    expect(['o', 'c'].map((id) => tooTallForWall(plan, id))).toEqual([undefined, undefined])
  })

  it('nor is what stands on the floor, an Appliance, or a Wall Cabinet on no Wall', () => {
    const kinds = ['base-cabinet', 'tall-cabinet', 'fridge', 'hood'] as const
    const more = kinds.reduce<Plan>((p, k, i) => placeElement(p, k, k, { x: (150 + i * 24) * IN, y: 12 * IN }), plan)
    expect([...more.cabinets, ...more.appliances].map((b) => b.wall?.wallId)).toEqual(['w', 'w', 'w', 'w', 'w'])
    const away = placeElement(more, 'away', 'wall-cabinet', { x: 120 * IN, y: 200 * IN })
    expect(away.cabinets.find((c) => c.id === 'away')!.wall).toBeUndefined()
    expect([...kinds, 'away', 'w'].map((id) => tooTallForWall(under(1, away), id))).toEqual(Array(6).fill(undefined))
  })
})

describe('Ceiling Height', () => {
  const square = (x: number) => [{ x, y: 0 }, { x: x + 120 * IN, y: 0 }, { x: x + 120 * IN, y: 120 * IN }, { x, y: 120 * IN }]
  const kitchen = drawSpace(EMPTY, 'k', square(0), 'Kitchen')
  const ceiling = (plan: Plan) => plan.spaces[0].ceilingHeight

  it('is unknown until set, and can be cleared again', () => {
    expect(ceiling(kitchen)).toBeUndefined()
    const set = setCeilingHeight(kitchen, 'k', 90 * IN)
    expect(ceiling(set)).toBe(90 * IN)
    expect(setCeilingHeight(set, 'k', undefined)).toEqual(kitchen)
  })

  it('refuses a zero or negative height', () => {
    expect(setCeilingHeight(kitchen, 'k', 0)).toBe(kitchen)
    expect(setCeilingHeight(kitchen, 'k', -16)).toBe(kitchen)
  })

  it('a Correction carries into the Proposed Plan only where that height is untouched', () => {
    const correct = (doc: ProjectDocument, height?: number) => editPlan(doc, 'existing', (p) => setCeilingHeight(p, 'k', height))
    // The Proposed Plan is stored apart by a rename, which leaves the height untouched.
    const renamed = editPlan(project(kitchen), 'proposed', (p) => setSpaceName(p, 'k', 'Kitchen-diner'))
    const measured = correct(renamed, 90 * IN)
    expect(proposedPlan(measured).spaces[0]).toMatchObject({ name: 'Kitchen-diner', ceilingHeight: 90 * IN })
    expect(ceiling(proposedPlan(correct(measured)))).toBeUndefined()
    const raised = editPlan(measured, 'proposed', (p) => setCeilingHeight(p, 'k', 96 * IN))
    expect(ceiling(proposedPlan(correct(raised, 91 * IN)))).toBe(96 * IN)
  })

  describe('too tall', () => {
    const at = { x: 60 * IN, y: 60 * IN }
    const under = (height: number, plan: Plan) => setCeilingHeight(plan, 'k', height * IN)
    // A tall Cabinet whose top is at 96": 84" high, 12" off the floor.
    const tall = setBoxSize(placeElement(kitchen, 'c', 'tall-cabinet', at), 'c', { height: 84 * IN, elevation: 12 * IN })

    it('an item whose top is above the ceiling of its Space is, by its top and that ceiling', () => {
      expect(tooTall(under(90, tall), 'c')).toEqual({ top: 96 * IN, space: 'Kitchen', ceiling: 90 * IN })
    })

    it('one exactly as high as the ceiling is not', () => {
      expect(tooTall(under(96, tall), 'c')).toBeUndefined()
    })

    it('nor is one outside every Space, or in a Space with no Ceiling Height', () => {
      expect(tooTall(tall, 'c')).toBeUndefined()
      expect(tooTall(under(90, moveElement(tall, 'c', { x: 200 * IN, y: 0 })), 'c')).toBeUndefined()
    })

    it('covers Appliances, Fixtures, Openings by sill plus height, and Utility Points by height off floor', () => {
      let plan = placeElement(drawWall(kitchen, 'w', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'o', 'window', { x: 60 * IN, y: 0 })
      plan = setOpeningSize(plan, 'o', { sillHeight: 40 * IN, height: 51 * IN })
      plan = setUtilityPoint(placeElement(plan, 'u', 'light', at), 'u', { height: 92 * IN })
      plan = setBoxSize(placeElement(plan, 'a', 'hood', at), 'a', { height: 30 * IN, elevation: 63 * IN })
      plan = under(90, setBoxSize(placeElement(plan, 's', 'sink', at), 's', { height: 10 * IN, elevation: 84 * IN }))
      expect(['o', 'u', 'a', 's'].map((id) => tooTall(plan, id)?.top)).toEqual([91 * IN, 92 * IN, 93 * IN, 94 * IN])
    })

    it('Countertops and Walls are never checked', () => {
      const plan = drawCountertop(placeElement(drawWall(kitchen, 'w', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'b', 'base-cabinet', at), 't', square(0))
      expect(['w', 't'].map((id) => tooTall(under(1, plan), id))).toEqual([undefined, undefined])
      expect(plan.countertops).toHaveLength(1)
    })
  })
})
