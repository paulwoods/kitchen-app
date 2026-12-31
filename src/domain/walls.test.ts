import { describe, expect, it } from 'vitest'
import { INCH as IN } from './length.ts'
import { createProject, drawWall, setWallHeight, wallEnd, type Plan, type Point, type Wall } from './project.ts'
import { corners, measureWall, nearestWallCorner, wallOutlines } from './walls.ts'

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

