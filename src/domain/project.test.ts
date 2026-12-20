import { describe, expect, it } from 'vitest'
import { createProject, deleteWall, drawWall, measureWall, setWallAngle, setWallLength, setWallThickness, wallEnd } from './project.ts'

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

describe('deleting a Wall corrects the Existing Plan', () => {
  const two = drawWall(drawWall(createProject('p', 'k'), 'w1', { x: 0, y: 0 }, { x: 96 * IN, y: 0 }), 'w2', { x: 96 * IN, y: 0 }, { x: 96 * IN, y: 48 * IN })

  it('removes only that Wall', () => {
    const p = deleteWall(two, 'w1')
    expect(p.existingPlan.walls.map((w) => w.id)).toEqual(['w2'])
    expect(p.existingPlan.walls[0]).toEqual(two.existingPlan.walls[1])
    expect(two.existingPlan.walls).toHaveLength(2)
  })

  it('ignores an unknown id', () => {
    expect(deleteWall(two, 'nope')).toBe(two)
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
