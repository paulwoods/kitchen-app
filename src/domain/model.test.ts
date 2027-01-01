import { describe, expect, it } from 'vitest'
import { frontRows, placeFromPalette, setFrontLayout, setFrontRow } from './fronts.ts'
import { FOOT, INCH } from './length.ts'
import { lookColor, STANDARD } from './looks.ts'
import { bounds, ceilingNote, fitAway, grainOf, hiddenWalls, itemLine, modelSolids, solidPoints, wallHeights, type Solid } from './model.ts'
import { createProject, drawCountertop, drawFlooring, drawMolding, drawSpace, flipDoor, inside, placeElement, setApplianceDoors, setBoxCode, setBoxFinish, setBoxName, setBoxSize, setCeilingHeight, setDoorType, setOpeningSize, setUtilityPoint, setWallHeight, type BoxKind, type MoldingKind, type Plan, type Point } from './project.ts'
import { centeredWall } from './testWalls.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
const empty = createProject('p', 'k').existingPlan
const rectangle = (x: number, y: number, w: number, h: number) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]
// A 20' by 10' room, its Walls named as on a map, with no Space yet.
const walls = [['north', 0, 0, 240, 0], ['east', 240, 0, 240, 120], ['south', 240, 120, 0, 120], ['west', 0, 120, 0, 0]] as const
const shell = walls.reduce<Plan>((p, [id, x, y, x2, y2]) => centeredWall(p, id, at(x, y), at(x2, y2)), empty)
const room = drawSpace(shell, 'kitchen', rectangle(0, 0, 240, 120), 'Kitchen')
const place = (p: Plan, id: string, kind: Parameters<typeof placeElement>[2], x: number, y: number) => placeElement(p, id, kind, at(x, y))
const of = (p: Plan, id: string) => modelSolids(p).filter((s) => s.id === id)
// The room a Plan Element takes up, in inches: from and to along x, down the page and off the floor.
const takesUp = (solids: Solid[]) => {
  const points = solids.flatMap(solidPoints)
  return (['x', 'y', 'up'] as const).map((k) => [Math.min(...points.map((q) => q[k])), Math.max(...points.map((q) => q[k]))].map((v) => Math.round((v / INCH) * 1000) / 1000))
}

describe('how high Walls are drawn', () => {
  const high = (p: Plan, id: string) => wallHeights(p).heights.get(id)! / INCH
  const both = drawSpace(centeredWall(room, 'middle', at(120, 0), at(120, 120)), 'x', rectangle(300, 0, 20, 20), 'Shed')
  const split = drawSpace(drawSpace({ ...both, spaces: [] }, 'a', rectangle(0, 0, 120, 120), 'Kitchen'), 'b', rectangle(120, 0, 120, 120), 'Dining')

  it('is its own height, or else the Ceiling Height of the Space it borders', () => {
    const p = setWallHeight(setCeilingHeight(room, 'kitchen', 108 * INCH), 'south', 42 * INCH)
    expect(high(p, 'south')).toBe(42)
    expect(high(p, 'north')).toBe(108)
    expect(ceilingNote(p)).toBeUndefined()
  })

  it('is the taller of the two Spaces it stands between', () => {
    const p = setCeilingHeight(setCeilingHeight(split, 'a', 96 * INCH), 'b', 120 * INCH)
    expect([high(p, 'west'), high(p, 'middle'), high(p, 'east')]).toEqual([96, 120, 120])
    expect(high(p, 'north')).toBe(120) // along both
  })

  it('is the tallest on the plan if it borders no Space, or one not measured', () => {
    const p = centeredWall(setCeilingHeight(split, 'a', 100 * INCH), 'far', at(500, 500), at(600, 500))
    expect(high(p, 'far')).toBe(100)
    expect(high(p, 'east')).toBe(100)
    expect(ceilingNote(p)).toBeUndefined()
  })

  it("is 8' with no Ceiling Height measured, or up to the tallest item, and a note says so", () => {
    expect(high(room, 'north')).toBe(96)
    expect(ceilingNote(room)).toBe("Ceiling Height not measured: Walls drawn 8' high")
    const tall = (height: number) => setBoxSize(place(room, 't', 'tall-cabinet', 60, 20), 't', { height: height * INCH })
    expect(high(tall(108), 'north')).toBe(108)
    expect(ceilingNote(tall(108))).toBe("Ceiling Height not measured: Walls drawn 9' high")
    expect(ceilingNote(tall(100))).toBe('Ceiling Height not measured: Walls drawn 100" high')
  })

  it('has no note when nothing had to be guessed', () => {
    expect(ceilingNote(empty)).toBeUndefined()
    expect(ceilingNote(setWallHeight(centeredWall(empty, 'w', at(0, 0), at(50, 0)), 'w', 42 * INCH))).toBeUndefined()
  })
})

describe('Walls and Openings', () => {
  // Whether the Wall `id` is solid at a place `along` it and `up` off the floor, in inches.
  const solidAt = (p: Plan, id: string, along: number, up: number) =>
    of(p, id).some(({ shape: s }) => s.kind === 'box' && s.along[0] < along * INCH && along * INCH < s.along[1] && s.up[0] < up * INCH && up * INCH < s.up[1])

  it('stands a Wall on its line, as thick as it is, its ends meeting the Walls they touch', () => {
    expect(takesUp(of(room, 'north'))).toEqual([[-2.25, 242.25], [-2.25, 2.25], [0, 96]])
  })

  it('fills the Corner between two Walls, as high as the lower', () => {
    const p = setWallHeight(room, 'east', 42 * INCH)
    const filled = modelSolids(p).filter((s) => s.of === 'wall' && s.shape.kind === 'prism').map((s) => takesUp([s]))
    expect(filled).toHaveLength(4)
    expect(filled).toContainEqual([[237.75, 242.25], [-2.25, 2.25], [0, 42]]) // north and east
    expect(filled).toContainEqual([[-2.25, 2.25], [-2.25, 2.25], [0, 96]]) // north and west
  })

  it('cuts an Opening through its Wall at its offset, sill height and size', () => {
    const p = place(place(room, 'win', 'window', 60, 0), 'gap', 'cased-opening', 180, 0) // 36" wide each: 40" to 76" along, and 160" to 196"
    for (const [along, up, solid] of [[39, 60, true], [41, 60, false], [75, 60, false], [77, 60, true], [60, 35, true], [60, 37, false], [60, 83, false], [60, 85, true], [159, 5, true], [161, 5, false], [180, 79, false], [180, 81, true]] as const)
      expect(solidAt(p, 'north', along, up), `${along}" along, ${up}" up`).toBe(solid)
  })

  it('cuts one as high as its Wall right through, and leaves a cased opening empty', () => {
    const p = setOpeningSize(place(room, 'gap', 'cased-opening', 180, 0), 'gap', { height: 200 * INCH })
    expect(solidAt(p, 'north', 180, 95)).toBe(false)
    expect(of(p, 'gap')).toEqual([])
  })

  it('puts glass in a window', () => {
    const win = of(place(room, 'win', 'window', 60, 0), 'win')
    expect(win.some((s) => s.glass)).toBe(true)
    expect(takesUp(win)).toEqual([[42, 78], [-2.25, 2.25], [36, 84]])
    expect(win.every((s) => s.wallId === 'north')).toBe(true) // hidden with it
  })

  it('shuts a door in its Opening, a Barn door on the face it hangs on, with a pair of leaves where its Door Type has two', () => {
    const door = place(room, 'd', 'door', 60, 0) // 44" to 76", centred on where it was placed
    const leaves = (p: Plan) => of(p, 'd').filter((s) => s.part === 'leaf')
    expect(takesUp(leaves(door))).toEqual([[44, 76], [-0.875, 0.875], [0, 80]])
    for (const [type, count] of [['swing', 1], ['double-swing', 2], ['saloon', 2], ['pocket', 1], ['barn', 1]] as const) expect(leaves(setDoorType(door, 'd', type)), type).toHaveLength(count)
    const barn = setDoorType(door, 'd', 'barn')
    expect(takesUp(leaves(barn))[1][0]).toBeGreaterThanOrEqual(2.25)
    expect(takesUp(leaves(flipDoor(barn, 'd', 'side')))[1][1]).toBeLessThanOrEqual(-2.25)
  })
})

describe('which Walls hide', () => {
  const hidden = (p: Plan, x: number, y: number, up = 60) => [...hiddenWalls(p)({ ...at(x, y), up: up * INCH })].sort()

  for (const [name, p] of [['with a Space', room], ['with no Space drawn', shell]] as const)
    it(`hides those between the camera and the room, ${name}, and none from inside it`, () => {
      expect(hidden(p, 120, 400)).toEqual(['south'])
      expect(hidden(p, 120, -400)).toEqual(['north'])
      expect(hidden(p, 500, 400)).toEqual(['east', 'south'])
      expect(hidden(p, 120, 60)).toEqual([])
      expect(hidden(p, 230, 110)).toEqual([])
    })

  it('hides a Wall between two rooms only when it is seen face on', () => {
    const p = centeredWall(room, 'middle', at(120, 0), at(120, 120))
    expect(hidden(p, 130, 400)).toEqual(['south'])
    expect(hidden(p, 500, 60)).toEqual(['east', 'middle'])
    expect(hidden(p, 60, 60)).toEqual([])
  })

  it('hides a Wall between two rooms from over the other one, though not from inside it', () => {
    const p = centeredWall(room, 'middle', at(120, 0), at(120, 120))
    expect(hidden(p, 200, 60, 180)).toEqual(['middle'])
    expect(hidden(p, 200, 60, 95)).toEqual([])
  })

  it('goes by the side the Space is on where a room is L-shaped', () => {
    const corners = [at(0, 0), at(240, 0), at(240, 100), at(100, 100), at(100, 240), at(0, 240)]
    const p = corners.reduce((p, from, i) => centeredWall(p, `w${i}`, from, corners[(i + 1) % 6]), empty)
    // From the notch: the two Walls there, and none of the four beyond the room.
    for (const q of [p, drawSpace(p, 's', corners, 'Kitchen')]) expect(hidden(q, 220, 220)).toEqual(['w2', 'w3'])
  })

  it('keeps a Wall that stands clear of every room', () => {
    const p = centeredWall(room, 'stub', at(-100, 60), at(-10, 60))
    expect(hidden(p, 120, 400)).toEqual(['south'])
    expect(hidden(p, 120, -400)).toEqual(['north'])
  })

  it('hides a lone Wall from behind its Cabinets', () => {
    const p = place(centeredWall(empty, 'w', at(0, 0), at(100, 0)), 'b', 'base-cabinet', 50, 10)
    expect(hidden(p, 50, -300)).toEqual(['w'])
    expect(hidden(p, 50, 300)).toEqual([])
  })
})

describe('Cabinets', () => {
  const one = (kind: BoxKind, width: number) => setBoxSize(place(empty, 'c', kind, 100, 100), 'c', { width: width * INCH })
  const rows = (p: Plan) => frontRows(p, p.cabinets.find((c) => c.id === 'c')!).map((r) => [r.kind, r.height / INCH])

  it('has the usual Front for its kind and width', () => {
    expect(rows(one('base-cabinet', 24))).toEqual([['drawer', 6], ['door', 28.5]])
    expect(rows(one('base-cabinet', 25))).toEqual([['drawer', 6], ['doors', 28.5]])
    expect(rows(one('island', 48))).toEqual([['drawer', 6], ['doors', 28.5]])
    expect(rows(one('wall-cabinet', 24))).toEqual([['door', 30]])
    expect(rows(one('wall-cabinet', 30))).toEqual([['doors', 30]])
    expect(rows(one('tall-cabinet', 24))).toEqual([['door', 30], ['door', 54]])
    expect(rows(setBoxSize(one('tall-cabinet', 24), 'c', { elevation: 4 * INCH }))).toEqual([['door', 34], ['door', 50]])
    expect(rows(setBoxSize(one('tall-cabinet', 24), 'c', { height: 50 * INCH }))).toEqual([['door', 50]])
    expect(rows(setBoxSize(one('base-cabinet', 24), 'c', { height: 6 * INCH }))).toEqual([['drawer', 6]])
    expect(rows(one('base-end-panel', 24))).toEqual([])
    expect(rows(drawMolding(empty, 'c', 'crown-molding', [at(0, 0), at(24, 0)]))).toEqual([])
  })

  it('has a false front under a sink or cooktop, though not beside one', () => {
    for (const kind of ['sink', 'cooktop'] as const) {
      const p = place(one('base-cabinet', 36), 's', kind, 100, 100)
      expect(rows(p)).toEqual([['false', 6], ['doors', 28.5]])
      expect(rows(setBoxSize(p, 'c', { angle: 90 }))[0][0]).toBe('false')
    }
    expect(rows(place(one('base-cabinet', 36), 's', 'sink', 134, 100))[0]).toEqual(['drawer', 6]) // 1/2" over its edge
    expect(rows(place(one('wall-cabinet', 36), 's', 'sink', 100, 100))).toEqual([['doors', 30]])
  })

  it('has a dark hole in a frame for an Oven opening, which an oven placed there covers, and nothing of it opens', () => {
    const layout = setFrontLayout(setBoxSize(one('tall-cabinet', 33), 'c', { height: 93 * INCH }), 'c', 'single-oven')
    const bare = of(layout, 'c')
    expect(new Set(bare.flatMap((s) => s.opens?.id ?? [])).size).toBe(5) // 2 doors and 3 drawers
    const dark = bare.filter((s) => s.part === 'panel')
    const [, left, right, floor, top] = dark.map((s) => takesUp([s]))
    expect([left[0][1], right[0][0], floor[2][1], top[2][0]]).toEqual([85, 115, 35.5, 65]) // the sides of the hole
    const [back] = dark.map((s) => takesUp([s]))
    expect(back[0][0] < 85 && back[0][1] > 115 && back[2][0] < 35.5 && back[2][1] > 65).toBe(true) // behind them all
    const p = placeFromPalette(layout, 'o', 'wall-oven', at(100, 100))
    expect(of(p, 'c')).toEqual(bare)
    expect(takesUp(of(p, 'o').filter((s) => s.part !== 'pull'))).toEqual([[85, 115], [88, 112], [35.5, 65]])
    // No door or drawer is behind or in front of it.
    for (const s of bare.filter((s) => s.opens && s.part !== 'pull')) {
      const [, , [low, high]] = takesUp([s])
      expect(high <= 35.5 || low >= 65).toBe(true)
    }
    const only = setFrontRow(setFrontLayout(one('base-cabinet', 24), 'c', 'doors'), 'c', 0, { kind: 'oven' })
    expect(of(only, 'c').some((s) => s.opens)).toBe(false)
  })

  it('has a toe kick only when it stands on the floor', () => {
    const toe = (p: Plan) => of(p, 'c').filter((s) => s.part === 'toe-kick').length
    for (const kind of ['base-cabinet', 'tall-cabinet', 'island'] as const) expect(toe(one(kind, 24)), kind).toBe(1)
    expect(toe(one('wall-cabinet', 24))).toBe(0)
    expect(toe(setBoxSize(one('base-cabinet', 24), 'c', { elevation: 10 * INCH }))).toBe(0)
  })
})

describe('where things stand', () => {
  const countertop = (points: Point[]): Plan => ({ ...empty, countertops: [{ id: 't', points, height: 36 * INCH }] })
  const noPulls = (solids: Solid[]) => solids.filter((s) => s.part !== 'pull')
  const kinds: BoxKind[] = ['base-cabinet', 'wall-cabinet', 'tall-cabinet', 'island', 'base-end-panel', 'range', 'cooktop', 'wall-oven', 'fridge', 'dishwasher', 'microwave', 'hood', 'sink', 'faucet']

  it.each(kinds)('fills just the room a %s has on the plan, at any size', (kind) => {
    const usual = place(empty, 'b', kind, 100, 100)
    for (const size of [{ width: 20, depth: 10, height: 40, elevation: 7 }, { width: 3, depth: 2, height: 1, elevation: 0 }, { width: 90, depth: 60, height: 8, elevation: 0 }]) {
      const p = setBoxSize(usual, 'b', Object.fromEntries(Object.entries(size).map(([k, v]) => [k, v * INCH])))
      expect(takesUp(noPulls(of(p, 'b')))).toEqual([[100 - size.width / 2, 100 + size.width / 2], [100 - size.depth / 2, 100 + size.depth / 2], [size.elevation, size.elevation + size.height]])
      for (const { shape: s } of of(p, 'b')) if (s.kind === 'box') for (const [from, to] of [s.along, s.across, s.up]) expect(to).toBeGreaterThan(from)
    }
  })

  it('turns with its angle, its front facing the way it does on the plan', () => {
    // Which way the pulls are from the middle: a front faces down the page at 0°, and turns clockwise.
    for (const [angle, x, y] of [[0, 0, 1], [90, -1, 0], [180, 0, -1], [270, 1, 0]] as const) {
      const p = setBoxSize(place(empty, 'c', 'base-cabinet', 0, 0), 'c', { angle, width: 30 * INCH })
      const [[x1, x2], [y1, y2]] = takesUp(of(p, 'c').filter((s) => s.part === 'pull'))
      expect([Math.sign(Math.round((x1 + x2) / 12)), Math.sign(Math.round((y1 + y2) / 12))], `${angle}°`).toEqual([x, y])
    }
  })

  it('hinges a single door on the left, as you stand facing it, so its pull is on the right', () => {
    const p = setBoxSize(place(empty, 'c', 'wall-cabinet', 0, 0), 'c', { width: 18 * INCH })
    expect(takesUp(of(p, 'c').filter((s) => s.part === 'pull'))[0][0]).toBeGreaterThan(4)
  })

  it('hinges it on the right when its Front says so, its pull on the left', () => {
    const p = setFrontRow(setBoxSize(place(empty, 'c', 'wall-cabinet', 0, 0), 'c', { width: 18 * INCH }), 'c', 0, { hinge: 'right' })
    expect(takesUp(of(p, 'c').filter((s) => s.part === 'pull'))[0][1]).toBeLessThan(-4)
  })

  it('draws the Front as set: a pull for each drawer and door, glass to see through, and open shelves with neither', () => {
    const c = setBoxSize(place(empty, 'c', 'base-cabinet', 0, 0), 'c', { width: 30 * INCH })
    const drawn = (p: Plan) => [of(p, 'c').filter((s) => s.part === 'pull').length, of(p, 'c').filter((s) => s.glass).length]
    expect(drawn(setFrontLayout(c, 'c', 'drawers-4'))).toEqual([4, 0])
    expect(drawn(setFrontLayout(c, 'c', 'glass'))).toEqual([2, 2])
    expect(drawn(setFrontLayout(c, 'c', 'shelves'))).toEqual([0, 0])
    // Whether something other than glass is in the way 1/2" in from the front, 5" to the right of its middle and 20" off the floor.
    const filled = (p: Plan) => of(p, 'c').some(({ shape: s, glass }) => !glass && s.kind === 'box' && [[s.along, 5], [s.across, 11.5], [s.up, 20]].every(([span, v]) => (span as number[])[0] <= (v as number) * INCH && (v as number) * INCH <= (span as number[])[1]))
    expect([filled(c), filled(setFrontLayout(c, 'c', 'glass')), filled(setFrontLayout(c, 'c', 'shelves'))]).toEqual([true, false, false])
    for (const layout of ['glass', 'shelves'] as const) expect(takesUp(noPulls(of(setFrontLayout(c, 'c', layout), 'c')))).toEqual(takesUp(noPulls(of(c, 'c'))))
  })

  describe('Roll-out Trays', () => {
    const cabinet = (width: number, kind: BoxKind = 'base-cabinet') => setBoxSize(place(empty, 'c', kind, 0, 0), 'c', { width: width * INCH, depth: 24 * INCH })
    const withTrays = (p: Plan, count: number, row = 1) => setFrontRow(setFrontLayout(p, 'c', 'drawer-doors'), 'c', row, { trays: count })
    // Each tray's pieces, from the bottom up.
    const trays = (p: Plan) => {
      const pieces = of(p, 'c').filter((s) => s.opens?.behind)
      return [...new Set(pieces.map((s) => s.opens!.id))].map((id) => pieces.filter((s) => s.opens!.id === id)).sort((a, b) => takesUp(a)[2][0] - takesUp(b)[2][0])
    }
    const ups = (p: Plan) => trays(p).map((t) => takesUp(t)[2])

    it('are open boxes 3 1/2" high, evenly spaced up the row in place of its shelves', () => {
      for (const count of [1, 2, 3, 4]) {
        const all = ups(withTrays(cabinet(24), count))
        expect(all).toHaveLength(count)
        for (const [from, to] of all) expect(to - from).toBeCloseTo(3.5)
        const gaps = [...all.map(([from], i) => from - (all[i - 1]?.[1] ?? 4.75)), 27.75 - all.at(-1)![1]] // between the floor of the Cabinet and the board under its drawer
        for (const gap of gaps) expect(gap).toBeCloseTo(gaps[0])
      }
      const shelved = (p: Plan) => of(p, 'c').filter((s) => !s.opens).length
      expect(shelved(withTrays(cabinet(24), 0)) - shelved(withTrays(cabinet(24), 2))).toBe(1)
      for (const t of trays(withTrays(cabinet(24), 2))) expect(t).toHaveLength(5) // a bottom and four sides
    })

    it('slide straight out, each on its own, behind every door of their row', () => {
      const doorIds = (p: Plan) => [...new Set(of(p, 'c').filter((s) => s.opens?.kind === 'swing').map((s) => s.opens!.id))]
      for (const [width, doors] of [[24, 1], [36, 2]]) {
        const p = withTrays(cabinet(width), 2)
        expect(doorIds(p)).toHaveLength(doors)
        const [low, high] = trays(p).map((t) => t[0].opens!)
        expect(low.id).not.toBe(high.id)
        for (const t of [low, high]) expect(t).toMatchObject({ kind: 'slide', by: { x: expect.closeTo(0), y: 18 * INCH }, behind: doorIds(p) })
      }
      const tall = setFrontRow(setFrontLayout(cabinet(36, 'tall-cabinet'), 'c', 'upper-lower'), 'c', 1, { trays: 1 })
      expect(trays(tall)[0][0].opens!.behind).toEqual(doorIds(tall).slice(2)) // the lower doors only
    })

    // A door open past square stands a little within its end of the Cabinet, by up to its own thickness.
    it.each([2, 6, 9, 12, 24, 48])('clear the open doors of a Cabinet %s" wide, and its sides', (width) => {
      for (const t of trays(withTrays(cabinet(width), 2))) {
        const [[from, to], [back, front]] = takesUp(t)
        expect(to).toBeGreaterThan(from)
        expect(from).toBeGreaterThanOrEqual(-width / 2 + 0.75)
        expect(to).toBeLessThanOrEqual(width / 2 - 0.75)
        expect(back).toBeGreaterThan(-12)
        expect(front).toBeLessThan(12 - 0.75)
      }
    })

    it('are lower in a row too low for them, and never through one another or the boards round them', () => {
      for (const [height, floor] of [[14, 4.156], [16, 4.75], [20, 4.75]]) {
        const all = ups(withTrays(setBoxSize(cabinet(24), 'c', { height: height * INCH }), 4))
        expect(all).toHaveLength(4)
        for (const [i, [from, to]] of all.entries()) {
          expect(to).toBeGreaterThan(from)
          expect(to - from).toBeLessThan(3.5)
          expect(from).toBeGreaterThan(all[i - 1]?.[1] ?? floor)
        }
        expect(all.at(-1)![1]).toBeLessThan(height - 6 - 0.325) // the board under the drawer
      }
    })

    it('stand clear of the boards under and over a row that barely shows, and are left out where those fill it', () => {
      const showing = (high: number) => ups(setFrontRow(withTrays(cabinet(24), 1), 'c', 0, { height: (30.5 - high) * INCH }))
      for (const high of [1.5, 2, 3]) {
        const [[from, to]] = showing(high)
        expect(from, `${high}"`).toBeGreaterThan(4.75)
        expect(to).toBeGreaterThan(from)
        expect(to, `${high}"`).toBeLessThan(4 + high - 0.375)
      }
      expect(showing(1)).toEqual([])
    })

    it('are left out where they would reach the basin of a sink', () => {
      const p = withTrays(cabinet(36), 4)
      const under = (up: number) => ups(setBoxSize(place(p, 's', 'sink', 0, 0), 's', { elevation: up * INCH }))
      expect(under(28)).toEqual(ups(p))
      expect(under(20)).toEqual(ups(p).filter(([, to]) => to <= 20))
      expect(under(20).length).toBeLessThan(4)
      expect(under(20).length).toBeGreaterThan(0)
    })
  })

  describe('shelves behind doors', () => {
    const cabinet = (height: number, kind: BoxKind = 'wall-cabinet') => setFrontLayout(setBoxSize(place(empty, 'c', kind, 0, 0), 'c', { width: 30 * INCH, depth: 24 * INCH, height: height * INCH, elevation: 0 }), 'c', 'doors')
    const set = (p: Plan, shelves: number | undefined) => setFrontRow(p, 'c', 0, { shelves })
    // The middle of each shelf off the floor, in inches: a level board between the top and bottom of the Cabinet, which stops short of its doors.
    const shelves = (p: Plan) => {
      const all = of(p, 'c').filter((s) => !s.opens && s.part !== 'toe-kick').map((s) => takesUp([s]))
      const [bottom, top] = [Math.min(...all.map(([, , up]) => up[0])), Math.max(...all.map(([, , up]) => up[1]))]
      return all.filter(([x, , [from, to]]) => to - from < 1 && x[1] - x[0] > 20 && from > bottom && to < top - 1).map(([, , [from, to]]) => (from + to) / 2).sort((a, b) => a - b)
    }
    const near = (values: number[]) => values.map((v) => expect.closeTo(v, 1))

    it('are as many as set, evenly spaced up the row, or else one or two', () => {
      expect(shelves(cabinet(24))).toEqual(near([12]))
      expect(shelves(cabinet(36))).toEqual(near([12, 24]))
      expect(modelSolids(set(set(cabinet(36), 3), undefined))).toEqual(modelSolids(cabinet(36)))
      expect(shelves(set(cabinet(36), 0))).toEqual([])
      expect(shelves(set(cabinet(36), 1))).toEqual(near([18]))
      expect(shelves(set(cabinet(36), 3))).toEqual(near([9, 18, 27]))
      expect(shelves(set(cabinet(36), 8))).toEqual(near([4, 8, 12, 16, 20, 24, 28, 32]))
    })

    it('are only as many as leave 4" from one to the next in a low row', () => {
      expect(shelves(set(cabinet(20), 8))).toEqual(near([4, 8, 12, 16]))
      expect(shelves(set(cabinet(19), 8))).toEqual(near([4.75, 9.5, 14.25]))
      expect(shelves(set(cabinet(7), 8))).toEqual([])
    })

    it('are left out where they would reach the basin of a sink', () => {
      const base = set(cabinet(34, 'base-cabinet'), 4) // 4" to 34" off the floor
      expect(shelves(base)).toEqual(near([10, 16, 22, 28]))
      expect(shelves(setBoxSize(place(base, 's', 'sink', 0, 0), 's', { elevation: 20 * INCH }))).toEqual(near([10, 16]))
    })
  })

  it('lays a Countertop with its top at its height, open over a sink, whether inside it or out past its edge', () => {
    const top = countertop(rectangle(0, 0, 100, 25))
    const covers = (p: Plan, x: number, y: number) => of(p, 't').some(({ shape: s }) => s.kind === 'prism' && inside(s.points, at(x, y)))
    expect(takesUp(of(top, 't'))).toEqual([[0, 100], [0, 25], [34.5, 36]])
    expect(covers(top, 50.3, 12.1)).toBe(true)
    for (const y of [12, 18]) { // 33" by 22": inside the edges, and 4" past the front one
      const p = place(top, 's', 'sink', 50, y)
      expect(covers(p, 50.3, y + 0.1)).toBe(false)
      for (const [x, y] of [[30.3, 12.1], [70.3, 12.1], [50.3, 0.5]]) expect(covers(p, x, y)).toBe(true)
    }
    expect(covers(place(top, 's', 'cooktop', 50, 12), 50.3, 12.1)).toBe(true)
  })

  it('lays the floor of a Space, and its Flooring over it', () => {
    const p = drawFlooring(room, 'f', rectangle(0, 0, 120, 120), 'Walnut')
    const floors = modelSolids(p).filter((s) => s.of === 'floor')
    expect(floors.map((s) => [s.id, s.color])).toEqual([['kitchen', STANDARD.floor], ['f', lookColor('walnut', '')]])
  })

  it('says what each item is made of, and leaves its glass, knobs and toe kick plain', () => {
    const c = setBoxFinish(place(empty, 'c', 'base-cabinet', 0, 0), 'c', 'White oak')
    expect(new Set(of(c, 'c').filter((s) => !s.part).map((s) => s.material))).toEqual(new Set(['wood']))
    for (const s of of(c, 'c').filter((s) => s.part === 'pull' || s.part === 'toe-kick' || s.glass)) expect(s.material).toBeUndefined()
    expect(of(place(empty, 'c', 'fridge', 0, 0), 'c')[0].material).toBe('metal')
    expect(of(place(empty, 'c', 'faucet', 0, 0), 'c')[0].material).toBe('metal')
    expect(of(countertop(rectangle(0, 0, 50, 25)), 't')[0].material).toBe('quartz')
    expect(of(drawFlooring(empty, 'f', rectangle(0, 0, 60, 60), 'Walnut'), 'f')[0].material).toBe('planks')
    for (const s of modelSolids(room)) expect(s.material).toBeUndefined()
  })

  it('runs grain up a tall door and along a wide drawer front', () => {
    const c = setFrontRow(setBoxSize(place(empty, 'c', 'base-cabinet', 0, 0), 'c', { width: 24 * INCH, depth: 24 * INCH, height: 36 * INCH, elevation: 0 }), 'c', 0, { kind: 'drawer', height: 6 * INCH })
    const grains = (id: string) => of(c, 'c').filter((s) => s.opens?.id === id && s.shape.kind === 'box').map((s) => s.shape.kind === 'box' && grainOf(s.shape))
    expect(grains('c/0')[0]).toBe('along') // the drawer's front
    expect(grains('c/1').slice(0, 2)).toEqual(['up', 'up']) // the sides of a door
  })

  it('lays boards along the longest edge of a Countertop or Flooring, the same in every piece round a sink', () => {
    const angles = (p: Plan, id: string) => new Set(of(p, id).map((s) => s.shape.kind === 'prism' && s.shape.angle))
    expect(angles(countertop(rectangle(0, 0, 50, 25)), 't')).toEqual(new Set([0]))
    const upright = place(countertop(rectangle(0, 0, 25, 80)), 'sink', 'sink', 12.5, 40)
    expect(of(upright, 't').length).toBeGreaterThan(1)
    expect(angles(upright, 't')).toEqual(new Set([90]))
    expect(angles(drawFlooring(empty, 'f', rectangle(0, 0, 60, 90), 'Oak'), 'f')).toEqual(new Set([90]))
  })

  it('takes its color from its Finish, and the standard one without', () => {
    const colors = (p: Plan) => of(p, 'c').map((s) => s.color)
    const c = place(empty, 'c', 'base-cabinet', 0, 0)
    expect(colors(c)).toContain(STANDARD.cabinet)
    expect(colors(setBoxFinish(c, 'c', 'Painted navy blue'))).toContain(lookColor('navy', ''))
    expect(colors(setBoxFinish(c, 'c', 'Painted navy blue'))).not.toContain(STANDARD.cabinet)
    expect(colors(place(empty, 'c', 'fridge', 0, 0))).toContain(STANDARD.appliance)
    expect(of(countertop(rectangle(0, 0, 50, 25)), 't')[0].color).toBe(STANDARD.countertop)
  })

  it('has nothing to draw for an empty plan', () => {
    expect(modelSolids(empty)).toEqual([])
  })
})

describe('Utility Points', () => {
  const measured = setCeilingHeight(room, 'kitchen', 108 * INCH)
  const high = (p: Plan, height: number) => setUtilityPoint(p, 'u', { height: height * INCH })

  it('leaves out water, drain and gas', () => {
    for (const kind of ['water-supply', 'drain', 'gas'] as const) expect(of(place(room, 'u', kind, 60, 3), 'u'), kind).toEqual([])
  })

  it('puts an outlet or switch on the nearest Wall, at its height, and hides it with that Wall', () => {
    for (const [kind, up] of [['outlet', 44], ['switch', 48]] as const) {
      const plate = of(place(room, 'u', kind, 60, 8), 'u')
      expect(takesUp(plate), kind).toEqual([[58.625, 61.375], [2.25, 2.5], [up - 2.25, up + 2.25]])
      expect(plate.every((s) => s.wallId === 'north'), kind).toBe(true)
    }
    expect(takesUp(of(place(room, 'u', 'outlet', 232, 60), 'u'))[0]).toEqual([237.5, 237.75])
  })

  it('faces it into the room even when its point is on the far side of the Wall', () => {
    for (const p of [room, shell]) for (const y of [-3, -1, 0, 1]) expect(takesUp(of(place(p, 'u', 'outlet', 60, y), 'u'))[1], `${y}"`).toEqual([2.25, 2.5])
    expect(takesUp(of(place(room, 'u', 'outlet', 60, -30), 'u'))[1]).toEqual([-2.5, -2.25]) // but one well outside is on the outside
  })

  it('puts it on the side its point is on where a Wall has a room on both', () => {
    const p = centeredWall(room, 'middle', at(120, 0), at(120, 120))
    expect(takesUp(of(place(p, 'u', 'outlet', 123, 60), 'u'))[0]).toEqual([122.25, 122.5])
    expect(takesUp(of(place(p, 'u', 'outlet', 117, 60), 'u'))[0]).toEqual([117.5, 117.75])
  })

  it('keeps it out of the Wall round the corner', () => {
    expect(takesUp(of(place(room, 'u', 'outlet', 1, 1), 'u')).slice(0, 2).some(([from]) => from >= 2.25)).toBe(true)
    const [x, y] = takesUp(of(place(room, 'u', 'outlet', 1, 1), 'u'))
    expect(Math.min(x[0], y[0])).toBeGreaterThanOrEqual(2.25)
  })

  it('puts it on the back of an Island nearer than any Wall, but on no back against a Wall or another Cabinet', () => {
    const island = place(room, 'i', 'island', 120, 60) // 48" by 36", its back at 42" down the page
    const plate = of(place(island, 'u', 'outlet', 120, 45), 'u')
    expect(takesUp(plate).slice(0, 2)).toEqual([[118.625, 121.375], [41.75, 42]])
    expect(plate.some((s) => s.wallId)).toBe(false)
    const against = place(room, 'b', 'base-cabinet', 60, 14)
    expect(of(place(against, 'u', 'outlet', 60, 5), 'u')[0].wallId).toBe('north')
    const pair = setBoxSize(place(setBoxSize(place(empty, 'a', 'base-cabinet', 0, 0), 'a', { angle: 180 }), 'b', 'base-cabinet', 0, 24), 'b', { angle: 0 }) // back to back at y = 12"
    const lone = place(centeredWall(pair, 'w', at(-100, 60), at(100, 60)), 'u', 'outlet', 0, 13)
    expect(of(lone, 'u')[0].wallId).toBe('w')
  })

  it('moves it along clear of an Opening at its height, and of a Wall that meets its own part way', () => {
    const x = (p: Plan) => takesUp(of(p, 'u'))[0]
    const door = place(room, 'd', 'door', 60, 0) // 44" to 76"
    expect(x(place(door, 'u', 'switch', 77, 3))).toEqual([76, 78.75])
    expect(x(place(door, 'u', 'switch', 58, 3))).toEqual([41.25, 44])
    const win = place(room, 'win', 'window', 60, 0) // 42" to 78", from 36" up
    expect(x(place(win, 'u', 'outlet', 77, 3))).toEqual([78, 80.75])
    expect(x(high(place(win, 'u', 'outlet', 60, 3), 18))).toEqual([58.625, 61.375]) // under it
    expect(x(place(centeredWall(room, 'middle', at(120, 0), at(120, 120)), 'u', 'outlet', 117, 2))).toEqual([115, 117.75])
  })

  it('stands it on an End Panel over the back of an Island', () => {
    const island = place(room, 'i', 'island', 120, 60)
    const panelled: Plan = { ...island, cabinets: [...island.cabinets, { ...island.cabinets[0], id: 'e', kind: 'base-end-panel', angle: 90, width: 12, depth: 48 * INCH, position: { x: 120 * INCH, y: 42 * INCH - 6 } }] }
    expect(takesUp(of(place(panelled, 'u', 'outlet', 120, 45), 'u'))[1]).toEqual([41, 41.25])
  })

  it('keeps it under the ceiling and off the floor', () => {
    expect(takesUp(of(high(place(measured, 'u', 'outlet', 60, 3), 130), 'u'))[2]).toEqual([103.5, 108])
    expect(takesUp(of(high(place(measured, 'u', 'hvac-register', 60, 3), 107), 'u'))[2]).toEqual([104, 108])
    expect(takesUp(of(high(place(measured, 'u', 'outlet', 60, 3), 0), 'u'))[2]).toEqual([0, 4.5])
  })

  it('stands where its point is with nothing to be on', () => {
    expect(takesUp(of(place(empty, 'u', 'outlet', 0, 0), 'u'))[2]).toEqual([41.75, 46.25])
  })

  it('hangs a light at its height, or from the ceiling if that is no higher', () => {
    const top = (p: Plan) => takesUp(of(p, 'u'))[2][1]
    const light = place(measured, 'u', 'light', 60, 60)
    expect(top(light)).toBe(96)
    expect(top(high(light, 108))).toBe(108)
    expect(top(high(light, 130))).toBe(108)
    expect(top(high(place(room, 'u', 'light', 60, 60), 130))).toBe(96) // where the Walls are drawn to
    expect(takesUp(of(light, 'u')).slice(0, 2)).toEqual([[56, 64], [56, 64]])
    expect(of(light, 'u').some((s) => s.lit)).toBe(true)
    expect(of(light, 'u').every((s) => s.of === 'light' && !s.wallId)).toBe(true)
  })

  it('lays an HVAC register in the floor or ceiling, or on the nearest Wall between them', () => {
    const register = place(measured, 'u', 'hvac-register', 60, 20)
    expect(takesUp(of(register, 'u'))).toEqual([[55, 65], [18, 22], [0, 0.25]])
    expect(takesUp(of(high(register, 108), 'u'))).toEqual([[55, 65], [18, 22], [107.75, 108]])
    expect(takesUp(of(high(register, 12), 'u'))).toEqual([[55, 65], [2.25, 2.5], [10, 14]])
    expect(of(high(register, 12), 'u')[0].wallId).toBe('north')
    expect(of(register, 'u')[0].wallId).toBeUndefined()
    expect(takesUp(of(place(measured, 'u', 'hvac-register', 60, 1), 'u'))[1]).toEqual([2.25, 6.25]) // clear of the Wall
    for (const [x, y] of [[238, 60], [270, 40]]) expect(takesUp(of(place(measured, 'u', 'hvac-register', x, y), 'u'))[0][1], `${x}"`).toBe(x === 238 ? 237.75 : 272)
    for (const x of [3, 6]) {
      const [across, down] = takesUp(of(place(measured, 'u', 'hvac-register', x, 3), 'u')) // in the corner, clear of both Walls
      expect(Math.min(across[0], down[0]), `${x}"`).toBeGreaterThanOrEqual(2.25)
    }
    const past = place(centeredWall(empty, 'w', at(0, 0), at(50, 0)), 'u', 'hvac-register', 70, 20)
    expect(takesUp(of(past, 'u'))[0]).toEqual([65, 75])
  })

  it('puts an exhaust vent on the nearest Wall, or in the ceiling, round where a register is slotted', () => {
    const vent = place(measured, 'u', 'exhaust-vent', 60, 3)
    expect(takesUp(of(vent, 'u'))).toEqual([[56, 64], [2.25, 2.5], [86, 94]])
    expect(of(vent, 'u').every((s) => s.wallId === 'north')).toBe(true)
    const above = of(high(place(measured, 'u', 'exhaust-vent', 60, 20), 108), 'u')
    expect(takesUp(above)).toEqual([[56, 64], [16, 24], [107.75, 108]])
    expect(above.some((s) => s.wallId)).toBe(false)
    const overIsland = high(place(place(measured, 'i', 'island', 120, 60), 'u', 'exhaust-vent', 120, 45), 60)
    expect(of(overIsland, 'u')[0].wallId).toBe('north') // never the Island's back, though that is nearer
    for (const solids of [of(vent, 'u'), above]) expect(solids.map((s) => s.shape.kind)).toEqual(['box', 'loft'])
  })
})

describe('Moldings', () => {
  // The fronts of a row 60" wide, with nothing by them, and round its left side: the room is below them on the page.
  const front = [at(-30, 0), at(30, 0)]
  const round = [at(-30, -12), ...front]
  const spans = (kind: MoldingKind, points: Point[], closed = false) => takesUp(of(drawMolding(empty, 'm', kind, points, closed), 'm'))

  it('follows the whole path, a riser over the Cabinets and a crown out from them', () => {
    expect(spans('riser-molding', front)).toEqual([[-30, 30], [-0.75, 0], [84, 87]])
    expect(spans('crown-molding', front)).toEqual([[-30, 30], [0, 3], [84, 87]])
    expect(spans('riser-molding', round)).toEqual([[-30, 30], [-12, 0], [84, 87]])
    expect(spans('crown-molding', round)).toEqual([[-33, 30], [-12, 3], [84, 87]])
  })

  it('has a crown lean out into the room from the Cabinets up, mitered round the corner', () => {
    const points = of(drawMolding(empty, 'm', 'crown-molding', round), 'm').flatMap(solidPoints)
    const reach = (up: number) => points.filter((q) => Math.abs(q.up - up * INCH) < 0.01)
    const [out, left] = [84, 87].map((up) => [Math.max(...reach(up).map((q) => q.y)) / INCH, Math.min(...reach(up).map((q) => q.x)) / INCH])
    expect([out, left]).toEqual([[0.5, -30.5], [3, -33]])
    expect(reach(87)).toContainEqual({ ...at(-33, 3), up: 87 * INCH })
  })

  it('goes all the way round a closed loop', () => {
    const [solid] = of(drawMolding(empty, 'm', 'crown-molding', rectangle(0, 0, 40, 20), true), 'm')
    const { outlines } = solid.shape as Extract<Solid['shape'], { kind: 'loft' }>
    expect(outlines).toHaveLength(5)
    expect(outlines[4]).toEqual(outlines[0])
  })

  it('says how long one is, with miters', () => {
    expect(itemLine(drawMolding(empty, 'm', 'crown-molding', round), 'm')).toBe('Crown molding: 78" long, 3" deep, 3" high')
  })
})

describe('Appliances and Fixtures', () => {
  const kinds = ['range', 'cooktop', 'wall-oven', 'fridge', 'dishwasher', 'microwave', 'hood', 'sink', 'faucet'] as const

  it.each(kinds)('takes the color of a %s from its Finish', (kind) => {
    const p = place(empty, 'b', kind, 0, 0)
    expect(of(p, 'b').map((s) => s.color)).toContain(STANDARD.appliance)
    const colors = of(setBoxFinish(p, 'b', 'Brass'), 'b').map((s) => s.color)
    expect(colors).toContain(lookColor('brass', ''))
    expect(colors).not.toContain(STANDARD.appliance)
  })

  it('has details that stand out on a black one', () => {
    const details = (p: Plan) => of(p, 'b').filter((s) => s.part === 'panel').map((s) => s.color)
    const range = place(empty, 'b', 'range', 0, 0)
    expect(details(range).length).toBeGreaterThan(0)
    expect(details(setBoxFinish(range, 'b', 'Black'))).not.toEqual(details(range))
  })

  it('looks different for each kind, all at one size', () => {
    const looks = kinds.map((kind) => JSON.stringify(of(setBoxSize(place(empty, 'b', kind, 0, 0), 'b', { width: 480, depth: 384, height: 480, elevation: 0 }), 'b').map(({ shape, color }) => [shape, color])))
    expect(new Set(looks).size).toBe(kinds.length)
  })

  it('tapers a hood from its canopy to its chimney, and brings a faucet up and over to its spout', () => {
    // How far a piece reaches at a height, in inches: along x and down the page.
    const hood = of(setBoxSize(place(empty, 'b', 'hood', 0, 0), 'b', { elevation: 0 }), 'b')
    const width = (points: { x: number }[]) => (Math.max(...points.map((q) => q.x)) - Math.min(...points.map((q) => q.x))) / INCH
    expect(width(hood.flatMap(solidPoints).filter((q) => q.up === 0))).toBeCloseTo(30)
    expect(width(hood.flatMap(solidPoints).filter((q) => q.up === 18 * INCH))).toBeLessThan(15)
    const faucet = of(setBoxSize(place(empty, 'b', 'faucet', 0, 0), 'b', { depth: 8 * INCH, elevation: 0 }), 'b').flatMap(solidPoints)
    const over = faucet.filter((q) => q.up > 4 * INCH && q.up < 9 * INCH)
    expect(over.some((q) => q.y > 2 * INCH)).toBe(true) // the spout, hanging clear of the base
    expect(faucet.some((q) => q.y > 2 * INCH && q.up > 1.5 * INCH && q.up < 4 * INCH)).toBe(false)
  })
})

describe('what opens', () => {
  const box = (kind: BoxKind, size: Parameters<typeof setBoxSize>[2] = {}) => setBoxSize(place(empty, 'b', kind, 0, 0), 'b', size)
  // The pieces of each door and drawer of a Plan Element, in the order they are drawn.
  const leaves = (p: Plan, id = 'b') => {
    const pieces = of(p, id).filter((s) => s.opens)
    return [...new Set(pieces.map((s) => s.opens!.id))].map((door) => pieces.filter((s) => s.opens!.id === door))
  }
  // Where pieces are once open, as `takesUp`.
  const open = (solids: Solid[]) => {
    const turned = (x: number, y: number, degrees: number) => {
      const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)]
      return [x * cos - y * sin, x * sin + y * cos]
    }
    const points = solids.flatMap((s) => solidPoints(s).map((q) => {
      const m = s.opens!
      if (m.kind === 'slide') return { x: q.x + m.by.x, y: q.y + m.by.y, up: q.up }
      if (m.kind === 'swing') {
        const [x, y] = turned(q.x - m.at.x, q.y - m.at.y, m.by)
        return { x: m.at.x + x, y: m.at.y + y, up: q.up }
      }
      const out = turned(0, 1, m.angle) // the way it drops
      const [o, u] = [(q.x - m.at.x) * out[0] + (q.y - m.at.y) * out[1], q.up - m.at.up]
      const [up, o2] = turned(u, o, m.by)
      return { x: q.x + (o2 - o) * out[0], y: q.y + (o2 - o) * out[1], up: m.at.up + up }
    }))
    return (['x', 'y', 'up'] as const).map((k) => [Math.min(...points.map((q) => q[k])) / INCH, Math.max(...points.map((q) => q[k])) / INCH])
  }
  const noPulls = (solids: Solid[]) => solids.filter((s) => s.part !== 'pull')

  it('swings a single door on the side its Front says, out from the Cabinet', () => {
    const c = box('wall-cabinet', { width: 18 * INCH }) // 9" each side of the middle, its front 6" down the page
    for (const [hinge, side] of [[undefined, -1], ['right', 1]] as const) {
      const doors = leaves(setFrontRow(c, 'b', 0, { hinge }))
      expect(doors).toHaveLength(1)
      const [x, y] = open(noPulls(doors[0]))
      const hung = side < 0 ? x[1] : x[0]
      expect(Math.abs(hung - side * 9)).toBeLessThan(1) // nothing of it is still in front of the Cabinet
      expect(y[0]).toBeGreaterThan(5.9)
      expect(y[1]).toBeGreaterThan(22)
    }
  })

  it('opens each of a pair of doors from its own side, wherever the Cabinet faces', () => {
    const [left, right] = leaves(box('wall-cabinet', { width: 36 * INCH, angle: 180 })) // its left is on the right of the page
    expect(open(noPulls(left))[0][0]).toBeGreaterThan(17)
    expect(open(noPulls(right))[0][1]).toBeLessThan(-17)
    for (const door of [left, right]) expect(open(noPulls(door))[1][1]).toBeLessThan(-5.9)
  })

  it('slides each drawer out with its box, and leaves false fronts and open shelves shut', () => {
    const c = box('base-cabinet')
    const drawers = leaves(setFrontLayout(c, 'b', 'drawers-3'))
    expect(drawers).toHaveLength(3)
    for (const drawer of drawers) {
      const [shut, out] = [takesUp(drawer), open(drawer)]
      expect(shut[1][0]).toBeLessThan(-8) // its box reaches the back
      expect(out[1][0] - shut[1][0]).toBeGreaterThan(12)
      expect(out[1][0]).toBeLessThan(12) // and stays in the Cabinet
      expect(out[2][0]).toBeCloseTo(shut[2][0], 2)
    }
    expect(leaves(setFrontLayout(c, 'b', 'shelves'))).toEqual([])
    expect(leaves(setFrontLayout(c, 'b', 'false-doors'))).toHaveLength(1)
  })

  it('has a shelf behind a door, and two behind a high one', () => {
    // Level boards across the inside, clear of its floor, top and the drawer over it.
    const shelves = (p: Plan, from: number, to: number) => of(p, 'b').filter(({ opens, shape: s }) => !opens && s.kind === 'box' && s.along[1] - s.along[0] > 12 * INCH && s.up[1] - s.up[0] <= INCH && s.up[0] > (from + 1) * INCH && s.up[1] < (to - 1) * INCH).length
    expect(shelves(box('base-cabinet'), 4, 28.5)).toBe(1)
    expect(shelves(box('wall-cabinet'), 54, 84)).toBe(2)
  })

  it('keeps shelves and drawer boxes out of a sink, but not out of a Cabinet over one', () => {
    const under = place(setFrontLayout(box('base-cabinet', { width: 36 * INCH }), 'b', 'drawers-3'), 's', 'sink', 0, 0) // its basin is from 27" up
    const inBasin = of(under, 'b').filter(({ shape: s }) => s.kind === 'box' && s.up[1] > 27 * INCH && s.across[0] < 0 && s.across[1] > 0 && s.along[0] < 0 && s.along[1] > 0)
    expect(inBasin).toEqual([])
    expect(leaves(under)).toHaveLength(3)
    const over = box('wall-cabinet')
    expect(of(place(over, 's', 'sink', 0, 0), 'b')).toEqual(of(over, 'b'))
  })

  it('opens the doors of a range, wall oven and dishwasher downward, onto racks', () => {
    for (const kind of ['range', 'wall-oven', 'dishwasher'] as const) {
      const p = box(kind, { angle: 90 }) // facing the left of the page
      const doors = leaves(p)
      expect(doors, kind).toHaveLength(1)
      const [shut, [x, , up]] = [takesUp(noPulls(doors[0])), open(noPulls(doors[0]))]
      expect(x[0], kind).toBeLessThan(shut[0][0] - 15)
      expect(up[1] - up[0], kind).toBeLessThan(1.01)
      expect(up[0], kind).toBeCloseTo(shut[2][0], 0)
      expect(of(p, 'b').filter((s) => s.part === 'rack').length, kind).toBeGreaterThan(4)
    }
  })

  it('opens the doors of a fridge and a microwave, and nothing of the other Appliances and Fixtures', () => {
    expect(leaves(box('fridge', { width: 29 * INCH })).map((l) => l[0].opens!.kind)).toEqual(['swing', 'slide'])
    const french = leaves(box('fridge', { width: 30 * INCH }))
    expect(french.map((l) => l[0].opens!.kind)).toEqual(['swing', 'swing', 'slide'])
    expect(open(noPulls(french[0]))[0][1]).toBeLessThan(-14)
    expect(open(noPulls(french[1]))[0][0]).toBeGreaterThan(14)
    const [door] = leaves(box('microwave'))
    expect(open(noPulls(door))[0][1]).toBeLessThan(-14) // hung on the left, away from its controls
    const [other] = leaves(setApplianceDoors(box('microwave'), 'b', 'right'))
    expect(open(noPulls(other))[0][0]).toBeGreaterThan(14)
    const [right, drawer, ...rest] = leaves(setApplianceDoors(box('fridge'), 'b', 'right'))
    expect([drawer[0].opens!.kind, rest]).toEqual(['slide', []])
    expect(open(noPulls(right))[0][0]).toBeGreaterThan(17)
    expect(takesUp(right.filter((s) => s.part === 'pull'))[0][1]).toBeLessThan(0) // by the side it opens at
    expect(leaves(setApplianceDoors(box('fridge', { width: 28 * INCH }), 'b', 'pair'))).toHaveLength(3)
    for (const kind of ['cooktop', 'hood', 'sink', 'faucet', 'base-end-panel'] as const) expect(leaves(box(kind)), kind).toEqual([])
    expect(leaves(drawMolding(empty, 'b', 'crown-molding', [at(0, 0), at(24, 0)]))).toEqual([])
  })

  it('opens each Door Type the way it is drawn on the plan', () => {
    const door = place(room, 'd', 'door', 60, 0) // 44" to 76" along the north Wall, which runs right: its + side is down the page
    const at = (p: Plan) => leaves(p, 'd').map((l) => open(l.filter((s) => s.part === 'leaf')).slice(0, 2).map((span) => span.map((v) => Math.round(v))))
    const flip = (p: Plan, way: 'hinge' | 'side') => flipDoor(p, 'd', way)
    expect(at(door)).toEqual([[[44, 46], [1, 33]]])
    expect(at(flip(door, 'side'))).toEqual([[[44, 46], [-33, -1]]])
    expect(at(flip(door, 'hinge'))).toEqual([[[74, 76], [1, 33]]])
    const both = setDoorType(door, 'd', 'double-swing')
    expect(at(both)).toEqual([[[44, 46], [1, 17]], [[74, 76], [1, 17]]])
    expect(at(flip(both, 'side'))).toEqual([[[44, 46], [-17, -1]], [[74, 76], [-17, -1]]])
    expect(at(setDoorType(flip(door, 'side'), 'd', 'saloon'))).toEqual(at(both)) // its side means nothing to it
    const barn = setDoorType(door, 'd', 'barn')
    expect(at(barn)[0][0]).toEqual([12, 44])
    expect(at(flip(barn, 'hinge'))[0][0]).toEqual([76, 108])
    // Into its Wall, but for the edge with its knob, to close it by.
    expect(at(setDoorType(door, 'd', 'pocket'))[0][0]).toEqual([17, 49])
    expect(at(flip(setDoorType(door, 'd', 'pocket'), 'hinge'))[0][0]).toEqual([71, 103])
  })
})

it('tells the name and size of whatever is clicked', () => {
  let p = drawFlooring(place(place(room, 'd', 'door', 60, 0), 'c', 'base-cabinet', 100, 60), 'f', rectangle(0, 0, 120, 100), 'Walnut')
  p = setWallHeight(drawCountertop(p, 't', rectangle(60, 45, 100, 30)), 'south', 42 * INCH)
  const lines = (...ids: string[]) => ids.map((id) => itemLine(p, id))
  expect(lines('c', 'd', 'north', 'south')).toEqual(['Base: 24" wide, 24" deep, 34 1/2" high', 'Door: 32" wide, 80" high', 'Wall: 235 1/2" long, to the ceiling', 'Wall: 235 1/2" long, 42" high'])
  expect(lines('t', 'f', 'kitchen')).toEqual(['Countertop: 100" by 30", 36" high', 'Walnut: 120" by 100"', 'Kitchen: 240" by 120"'])
  p = setBoxCode(p, 'c', 'B24')
  expect(itemLine(p, 'c')).toMatch(/^B24: /)
  expect(itemLine(setBoxName(p, 'c', 'Plates'), 'c')).toMatch(/^Plates: /)
  expect(itemLine(place(p, 'u', 'light', 60, 60), 'u')).toBe('Light: 96" off the floor')
  expect(itemLine(p, 'gone')).toBeUndefined()
})

it('fits the whole model in view: its corners are inside the edges, and one is near them', () => {
  const solids = modelSolids(place(room, 'f', 'fridge', 200, 60))
  for (const aspect of [0.5, 1, 2]) for (const [facing, down] of [[0, 35], [120, 0], [45, 90]]) {
    const { target, points } = bounds(solids)
    const away = fitAway(points, target, { facing, down, aspect, fov: 45 })
    expect(away).toBeGreaterThan(10 * FOOT)
    // Seen from the camera by its own axes, worked out apart from fitAway.
    const [f, d] = [(facing * Math.PI) / 180, (down * Math.PI) / 180]
    const look = [Math.sin(f) * Math.cos(d), -Math.cos(f) * Math.cos(d), -Math.sin(d)]
    const right = [Math.cos(f), Math.sin(f), 0]
    const above = [Math.sin(f) * Math.sin(d), -Math.cos(f) * Math.sin(d), Math.cos(d)]
    const dot = (a: number[], b: number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0)
    const edge = Math.max(...points.map((q) => {
      const v = [q.x - target.x, q.y - target.y, q.up - target.up]
      const deep = away + dot(v, look)
      return Math.max(Math.abs(dot(v, right)) / deep / aspect, Math.abs(dot(v, above)) / deep) / Math.tan(Math.PI / 8)
    }))
    expect(edge).toBeLessThan(1)
    expect(edge).toBeGreaterThan(0.85)
  }
})

describe('a Backsplash in the 3D Model', () => {
  const splash = (material?: string, side: 1 | -1 = 1): Plan =>
    ({ ...room, backsplashes: [{ id: 'b', wallId: 'north', side, offset: 30 * INCH, width: 120 * INCH, elevation: 36 * INCH, height: 18 * INCH, material }] })
  // Whether it is there at a place `along` its Wall and `up` off the floor, in inches.
  const isAt = (p: Plan, along: number, up: number) => of(p, 'b').some((s) => {
    const [x, , high] = takesUp([s])
    return x[0] < along && along < x[1] && high[0] < up && up < high[1]
  })

  it('is a thin panel on its own side of its Wall, hidden with it, and thinner than an outlet over it', () => {
    expect(takesUp(of(splash(), 'b'))).toEqual([[32.25, 152.25], [2.25, 2.375], [36, 54]])
    expect(takesUp(of(splash(undefined, -1), 'b'))[1]).toEqual([-2.375, -2.25])
    expect(of(splash(), 'b').every((s) => s.wallId === 'north')).toBe(true)
    const [, plate] = takesUp(of(place(splash(), 'o', 'outlet', 60, 4), 'o'))
    expect(plate[1]).toBeGreaterThan(2.375)
  })

  it('has the Openings it meets cut out', () => {
    const p = setOpeningSize(place(splash(), 'win', 'window', 60, 0), 'win', { sillHeight: 42 * INCH, height: 8 * INCH }) // 42" to 78" along
    for (const [along, up, there] of [[41, 45, true], [43, 45, false], [77, 45, false], [79, 45, true], [60, 40, true], [60, 52, true]] as const)
      expect(isAt(p, along, up), `${along}" along, ${up}" up`).toBe(there)
    const through = setOpeningSize(p, 'win', { sillHeight: 30 * INCH, height: 50 * INCH })
    expect([isAt(through, 60, 37), isAt(through, 60, 53), isAt(through, 100, 45)]).toEqual([false, false, true])
  })

  it("has its material's color as a Countertop's does, or a standard one", () => {
    const color = (material?: string) => of(splash(material), 'b')[0].color
    expect(color('Black granite')).toBe(lookColor('Black granite', ''))
    expect([color(), color('Zellige')]).toEqual([STANDARD.backsplash, STANDARD.backsplash])
  })

  it('is described when clicked, and is below the top of a Wall whose height is a guess', () => {
    expect(itemLine(splash('Zellige'), 'b')).toBe('Backsplash, Zellige: 120" wide, 18" high, 36" off the floor')
    expect(itemLine(splash(), 'b')).toBe('Backsplash: 120" wide, 18" high, 36" off the floor')
    const tall = splash()
    expect(wallHeights({ ...tall, backsplashes: [{ ...tall.backsplashes[0], height: 72 * INCH }] }).heights.get('north')).toBe(108 * INCH)
  })
})
