import { describe, expect, it } from 'vitest'
import { INCH as IN } from './length.ts'
import { changes } from './changes.ts'
import { createProject, drawWall, editPlan, joinWalls, moveElement, proposedPlan, setWallHeight, setWallThickness, wallEnd, wallJoins, type Plan, type Point, type Wall } from './project.ts'
import { corners, landWall, measureWall, nearestWallCorner, wallOutlines } from './walls.ts'

const EMPTY = createProject('p', 'k').existingPlan
const at = (x: number, y: number): Point => ({ x: x * IN, y: y * IN })
const wall = (id: string, start: Point, length: number, angle: number, thickness = 4.5): Wall => ({ id, start, length: length * IN, angle, thickness: thickness * IN, loadBearing: false })
const inches = (points: Point[]) => points.map((p) => [p.x, p.y].map((v) => Math.round((v / IN) * 100) / 100 || 0)).sort(([a, b], [c, d]) => a - c || b - d)

// The upright Wall of the issue: 24" long, from its top end at (0, 0) down.
const upright = wall('up', at(0, 0), 24, 90)

describe('Corners', () => {
  it('is a square with an X beside two Walls that meet at 90°, in neither of them', () => {
    // 25" to the right of the square over the upright Wall: they touch only at the inside of the turn.
    const [corner, ...rest] = corners([upright, wall('right', at(2.25, -2.25), 25, 0)])
    expect(rest).toEqual([])
    expect(corner).toMatchObject({ walls: ['up', 'right'], square: true })
    expect(inches(corner.points)).toEqual([[-2.25, -4.5], [-2.25, 0], [2.25, -4.5], [2.25, 0]])
  })

  it('is as wide as each Wall is thick', () => {
    const [corner] = corners([upright, wall('right', at(2.25, -3.25), 25, 0, 6.5)])
    expect(corner.square).toBe(true)
    expect(inches(corner.points)).toEqual([[-2.25, -6.5], [-2.25, 0], [2.25, -6.5], [2.25, 0]])
  })

  it('has a point but no X where the turn is not 90°', () => {
    const [corner] = corners([wall('a', at(-50, 0), 50, 0), { ...wall('b', at(0, 0), 50, 45), start: { x: 25, y: 11 } }]) // turns down to the right: inside corner at (0, 2.25")
    expect(corner.square).toBe(false)
    expect(corner.points).toHaveLength(4)
    const tip = corner.points.filter((p) => p.y < -2 * IN).reduce((p, q) => (q.x > p.x ? q : p))
    // Both outer faces run on to where they meet: 4 1/2" × tan(22.5°) past the end of the first, but for rounding.
    expect(tip.x / IN).toBeCloseTo(1.8, 1)
    expect(tip.y / IN).toBeCloseTo(-2.25, 1)
  })

  it('is cut off straight where the Walls are less than 90° apart', () => {
    const drawn = drawWall({ ...EMPTY, walls: [wall('a', at(-50, 0), 50, 0)] }, 'b', at(0, 0), at(-40, 40)) // back at 45°
    const [corner] = corners(drawn.walls)
    expect(corner.points).toHaveLength(5)
    expect(Math.max(...corner.points.map((p) => p.x)) / IN).toBeLessThan(8) // a point would run 10.9" out
  })

  it('is not where Walls carry straight on, nor where one ends against the side of another', () => {
    expect(corners([wall('a', at(0, 0), 50, 0), wall('b', at(50, 0), 50, 0)])).toEqual([])
    expect(corners([wall('a', at(0, 0), 50, 0), wall('b', at(20, 2.25), 50, 90)])).toEqual([])
    expect(corners([wall('a', at(0, 0), 50, 0), wall('b', at(47.75, 2.25), 50, 90)])).toEqual([]) // flush with its end
  })

  it('is not where another Wall runs through', () => {
    expect(corners([upright, wall('right', at(2.25, -2.25), 25, 0), wall('on', at(0, -40), 40, 90)])).toEqual([])
  })

  it('is as high as the lower Wall', () => {
    const plan: Plan = { ...EMPTY, walls: [upright, wall('right', at(2.25, -2.25), 25, 0)] }
    expect(corners(plan.walls)[0].height).toBeUndefined()
    expect(corners(setWallHeight(plan, 'up', 42 * IN).walls)[0].height).toBe(42 * IN)
  })

  it('stands in the way as its Walls do', () => {
    expect(wallOutlines({ ...EMPTY, walls: [upright, wall('right', at(2.25, -2.25), 25, 0)] })).toHaveLength(3)
  })
})

describe('drawing a Wall', () => {
  const walls = [upright]
  const plan: Plan = { ...EMPTY, walls }

  it('runs from click to click in open space, to 1/16"', () => {
    expect(measureWall({ x: 3, y: 5 }, { x: 390.4, y: 9 }, [])).toMatchObject({ start: { x: 3, y: 5 }, length: 387, angle: 0 })
    expect(measureWall(at(0, 0), at(0.2, 0), [])).toBeNull()
  })

  it.each([
    ['right', at(30, 0), { start: at(2.25, -2.25), angle: 0 }],
    ['left', at(-30, 0), { start: at(-2.25, -2.25), angle: 180 }],
    ['straight on', at(0, -30), { start: at(0, 0), angle: 270 }],
  ])('%s from an end lands beside its square, or end to end, whichever of its corners is clicked', (_, to, expected) => {
    for (const from of [at(-2.25, 0), at(2.25, 0), at(0, 0)]) expect(measureWall(from, to, walls)).toMatchObject(expected)
    const drawn = drawWall(plan, 'new', at(2.25, 0), to)
    expect(drawn.walls[0]).toEqual(upright)
    expect(corners(drawn.walls)).toHaveLength(expected.angle === 270 ? 0 : 1)
  })

  it('forms a Corner at a turn of another angle', () => {
    for (const to of [at(30, -30), at(30, 30), at(-30, -10)]) expect(corners(drawWall(plan, 'new', at(0, 0), to).walls)).toHaveLength(1)
  })

  it('goes on from an end at any turn: straight on, beside a Corner, or not at all back over it', () => {
    for (let angle = 0; angle < 360; angle += 5) for (const turn of [0, 5, -40, 90, 135]) {
      const w = { ...upright, angle }
      const to = wallEnd({ ...w, start: wallEnd(w), length: 40 * IN, angle: angle + turn })
      const drawn = drawWall({ ...EMPTY, walls: [w] }, 'new', wallEnd(w), to).walls
      expect(corners(drawn), `${angle}° then ${turn}°`).toHaveLength(turn ? 1 : 0)
      expect(drawn[1].angle).toBe((angle + turn + 360) % 360)
    }
  })

  it('is square to the Wall it goes on from, short as it is, aimed from the middle of either', () => {
    const w = { ...upright, start: { x: 0, y: 0 }, length: 100 * IN, angle: 0 }
    for (const x of [100 * IN, 102.25 * IN]) {
      const drawn = drawWall({ ...EMPTY, walls: [w] }, 'new', { x: 100 * IN, y: 0 }, { x, y: 20 * IN }).walls[1]
      expect(drawn).toMatchObject({ start: { x: 102.25 * IN, y: 2.25 * IN }, angle: 90 })
    }
  })

  it('starts on the face it is drawn away from, partway along', () => {
    expect(measureWall(at(1, 12), at(40, 12), walls)).toMatchObject({ start: at(2.25, 12), length: 37.75 * IN, angle: 0 })
    expect(measureWall(at(1, 12), at(-40, 12), walls)).toMatchObject({ start: at(-2.25, 12), angle: 180 })
  })

  it('stops at the face of a Wall partway along it', () => {
    expect(measureWall(at(40, 12), at(1, 12), walls)).toMatchObject({ start: at(40, 12), length: 37.75 * IN, angle: 180 })
    expect(measureWall(at(40, 12), at(6, 12), walls)).toMatchObject({ length: 37.75 * IN }) // short of it, in reach
    expect(measureWall(at(40, 12), at(8, 12), walls)).toMatchObject({ length: 32 * IN }) // out of reach
  })

  it('finishes at an end only if its line runs there', () => {
    expect(measureWall(at(40, -2.25), at(1, -1), walls)).toMatchObject({ length: 37.75 * IN, angle: 180 })
    expect(measureWall(at(0, -40), at(0, -2), walls)).toMatchObject({ length: 40 * IN, angle: 90 }) // straight on
    const past = measureWall(at(40, -4), at(1, -4), walls)! // 1 3/4" too high: it keeps its angle and makes no Corner
    expect(past.angle).toBe(180)
    expect(corners([...walls, { ...upright, id: 'n', ...past }])).toEqual([])
  })

  it('lines up with an end across the room, unless a Wall is in reach', () => {
    const top = wall('top', at(0, 0), 120, 0)
    expect(measureWall(at(120, 100), at(3, 100), [top])).toMatchObject({ length: 120 * IN, angle: 180, guide: { from: at(0, 100), to: at(0, 0) } })
    expect(measureWall(at(120, 100), at(6, 100), [top])).toMatchObject({ length: 114 * IN })
    const near = measureWall(at(120, 100), at(3, 100), [top, wall('side', at(5, 80), 60, 90)])! // its face is at 7 1/4"
    expect(near).toMatchObject({ length: 112.75 * IN })
    expect(near.guide).toBeUndefined()
  })

  it('closes a room drawn roughly, in one go', () => {
    let room = EMPTY
    let from = at(0, 0)
    for (const [id, to] of [['n', at(120, 1)], ['e', at(123, 96)], ['s', at(2, 98)], ['w', at(1, 3)]] as const) {
      room = drawWall(room, id, from, to)
      from = wallEnd(room.walls.at(-1)!)
    }
    expect(room.walls.map((w) => w.angle)).toEqual([0, 90, 180, 270])
    expect(corners(room.walls)).toHaveLength(4)
    expect(corners(room.walls).every((c) => c.square)).toBe(true)
    expect(room.walls[0].length).toBe(room.walls[2].length)
    expect(room.walls[1].length).toBe(room.walls[3].length)
  })

  it('shows which corner of a Wall is in reach', () => {
    expect(nearestWallCorner(walls, at(3, -1))).toEqual(at(2.25, 0))
    expect(nearestWallCorner(walls, at(9, -1))).toBeUndefined()
  })
})


it('a drawn Wall ends level with the end of one square to it, so that the next runs straight onto that', () => {
  const up = wall('up', at(120, -10), 60, 90) // ends at (120, 50)
  const across = measureWall(at(0, 100), at(118, 100), [up])!
  expect(across).toEqual({ start: at(0, 100), length: 117.75 * IN, angle: 0, guide: { from: at(120, 100), to: at(120, 50) } })
  const drawn = { ...wall('across', across.start, 117.75, 0) }
  expect(measureWall(wallEnd(drawn), at(120, 52), [up, drawn])).toEqual({ start: at(120, 97.75), length: 47.75 * IN, angle: 270 })
})

describe('dragging a Wall', () => {
  // 100" along the top, and one to drag that is 60" long and runs down.
  const top = wall('top', at(0, 0), 100, 0)
  const down = wall('down', at(150, 40), 60, 90)
  const drag = (to: Point, others = [top], w = down) => landWall(others, w, to)

  it('jumps to the end of another within 4 1/2" of fitting it, and makes their Corner', () => {
    const { start, guide } = drag(at(104, 5))
    expect(start).toEqual(at(102.25, 2.25))
    expect(guide).toBeUndefined()
    expect(corners([top, { ...down, start }])).toHaveLength(1)
    expect(drag(at(107, 8)).start).toEqual(at(107, 8)) // 7" off
  })

  it('fits by either of its ends, however thick it is', () => {
    const thick = { ...down, thickness: 6.5 * IN }
    const { start } = drag(at(104, -61), [top], thick) // its lower end by the top Wall's right end
    expect(start).toEqual(at(103.25, -62.25))
    expect(corners([top, { ...thick, start }])[0].square).toBe(true)
  })

  it('goes on straight from another', () => {
    expect(drag(at(102, 1), [top], { ...top, id: 'on' }).start).toEqual(at(100, 0))
  })

  it('stops at a face, where it was dragged to along it', () => {
    expect(drag({ x: 50 * IN + 3, y: 4 * IN }).start).toEqual({ x: 50 * IN + 3, y: 2.25 * IN })
    expect(drag({ x: 50 * IN + 3, y: -64 * IN }).start).toEqual({ x: 50 * IN + 3, y: -62.25 * IN }) // from the other side
  })

  it('snaps to a face by how far off it is, whatever its slant', () => {
    const slanted = wall('s', at(50, 5), 60, 45)
    const { start } = drag(at(50, 5), [top], slanted) // its nearest corner is 1 1/8" from the face
    expect(start).not.toEqual(at(50, 5))
    const [y1, y2] = [-1, 1].map((side) => start.y + side * 36 * Math.cos(Math.PI / 4))
    expect(Math.max(y1, y2) / IN).toBeCloseTo(2.25, 0)
  })

  it('stops at the near face of one that another is against on the far side', () => {
    const x = wall('x', at(0, -50), 100, 90)
    const left = wall('left', at(-62.25, 0), 60, 0)
    expect(landWall([x, left], wall('new', at(40, 30), 60, 0), at(3, 0.5)).start).toEqual(at(2.25, 0.5))
    const cross = { ...EMPTY, walls: [x, left] }
    expect(measureWall(at(60, 0), at(2.25, 0), cross.walls)).toEqual({ start: at(60, 0), length: 57.75 * IN, angle: 180 })
    expect(measureWall(at(2.25, 0), at(60, 0), cross.walls)).toMatchObject({ start: at(2.25, 0), angle: 0 })
  })

  it('goes level with an end of a parallel one, and tells which', () => {
    const { start, guide } = drag(at(30, 43), [wall('across', at(-80, 40), 90, 90)])
    expect(start).toEqual(at(30, 40))
    expect(guide).toEqual({ from: at(30, 40), to: at(-80, 40) })
  })

  it('lands on 1/16" elsewhere, and moves no other', () => {
    const plan = { ...EMPTY, walls: [top, down] }
    const moved = moveElement(plan, 'down', { x: 3.3, y: 5.6 }).walls
    expect(moved).toEqual([top, { ...down, start: { x: down.start.x + 3, y: down.start.y + 6 } }])
  })
})

describe('changing the Thickness of a Wall', () => {
  const room: Plan = { ...EMPTY, walls: [wall('top', at(0, 0), 100, 0), wall('right', at(102.25, 2.25), 60, 90)] }
  const inside = (p: Plan) => p.walls[0].start.y + p.walls[0].thickness / 2

  it.each([6.5, 12, 3])('moves only the face no Wall touches, at a Corner: %s"', (thick) => {
    const p = setWallThickness(room, 'top', thick * IN)
    expect(inside(p)).toBe(2.25 * IN)
    expect(p.walls[0]).toMatchObject({ length: 100 * IN, thickness: thick * IN })
    expect(p.walls[1]).toBe(room.walls[1])
    expect(corners(p.walls)).toMatchObject([{ square: true }])
  })

  it('does so for a Wall that butts against it', () => {
    const plan = { ...EMPTY, walls: [room.walls[0], wall('stem', at(50, -2.25), 40, 270)] }
    const [w] = setWallThickness(plan, 'top', 6.5 * IN).walls
    expect(w.start.y - w.thickness / 2).toBe(-2.25 * IN)
  })

  it('grows both ways with no Wall touching it, or some on both sides', () => {
    expect(setWallThickness({ ...EMPTY, walls: [room.walls[0]] }, 'top', 6.5 * IN).walls[0].start).toEqual(at(0, 0))
    const both = { ...room, walls: [...room.walls, wall('stem', at(50, -2.25), 40, 270)] }
    expect(setWallThickness(both, 'top', 6.5 * IN).walls[0].start).toEqual(at(0, 0))
  })

  it('keeps the face within 1/16" at odd sizes, however often it changes, and the Corner', () => {
    let p = room
    for (let i = 0; i < 10; i++) {
      p = setWallThickness(p, 'top', 73)
      expect(Math.abs(inside(p) - 36)).toBeLessThanOrEqual(1)
      expect(corners(p.walls)).toHaveLength(1)
      p = setWallThickness(p, 'top', 72)
    }
    expect(p).toEqual(room)
  })

  it.each([45, 135, 225, 315])('keeps a slanted Corner through many changes, at %s°', (angle) => {
    let p = drawWall({ ...EMPTY, walls: [wall('a', at(0, 0), 100, 0)] }, 'b', at(100, 0), wallEnd({ ...wall('', at(100, 0), 80, angle) }))
    expect(corners(p.walls)).toHaveLength(1)
    for (const thick of [6.5, 5.5, 4.5, 7.3125, 3, 12, 4.5, 6.5, 5.5, 4.5]) {
      p = setWallThickness(p, 'b', thick * IN)
      expect(corners(p.walls), `${thick}"`).toHaveLength(1)
    }
  })

  it('follows a Correction to where the Wall stands on the Proposed Plan, still only a Modify', () => {
    const doc = editPlan({ ...createProject('p', 'k'), existingPlan: room }, 'proposed', (p) => setWallThickness(p, 'top', 6.5 * IN))
    const moved = editPlan(doc, 'existing', (p) => moveElement(p, 'top', at(0, -20)))
    expect(proposedPlan(moved).walls[0].start).toEqual(at(0, -21))
    expect(changes(moved).map((c) => c.kind)).toEqual(['modify'])
  })

  it('is a Modify on the Proposed Plan, and also a Relocate only if it was dragged', () => {
    const doc = { ...createProject('p', 'k'), existingPlan: room }
    const thick = editPlan(doc, 'proposed', (p) => setWallThickness(p, 'top', 6.5 * IN))
    expect(changes(thick).map((c) => c.kind)).toEqual(['modify'])
    const dragged = editPlan(thick, 'proposed', (p) => moveElement(p, 'top', at(0, -20)))
    expect(changes(dragged).map((c) => c.kind)).toEqual(['relocate', 'modify'])
  })

  it('carries as a Correction into an untouched Wall on the Proposed Plan, and leaves one made thicker there', () => {
    const doc = editPlan({ ...createProject('p', 'k'), existingPlan: room }, 'proposed', (p) => setWallHeight(p, 'right', 42 * IN))
    const corrected = editPlan(doc, 'existing', (p) => setWallThickness(p, 'top', 6.5 * IN))
    expect(proposedPlan(corrected).walls[0]).toEqual(corrected.existingPlan.walls[0])
    const thicker = editPlan(doc, 'proposed', (p) => setWallThickness(p, 'top', 8 * IN))
    const after = editPlan(thicker, 'existing', (p) => setWallThickness(p, 'top', 6.5 * IN))
    expect(proposedPlan(after).walls[0]).toEqual(proposedPlan(thicker).walls[0])
    expect(changes(after).map((c) => c.kind)).toEqual(['modify', 'modify'])
  })
})

it('two Walls in line join through a thicker one that both stop at', () => {
  const walls = [wall('a', at(0, 0), 60, 0), wall('x', at(63.25, -40), 80, 90, 6.5), wall('b', at(66.5, 0), 40, 0)]
  const doc = { ...createProject('p', 'k'), existingPlan: { ...EMPTY, walls } }
  expect(wallJoins(doc, 'a')).toEqual([{ end: 'end', otherId: 'b' }])
  expect(joinWalls(doc, 'a', 'end').existingPlan.walls[0]).toMatchObject({ id: 'a', length: 106.5 * IN })
  expect(wallJoins({ ...doc, existingPlan: { ...EMPTY, walls: [walls[0], walls[2]] } }, 'a')).toEqual([])
})
