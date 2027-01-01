import { describe, expect, it } from 'vitest'
import { elevationDrawing, elevations, elevationsOf, hasSomethingOn, type Elevation } from './elevations.ts'
import { placeFromPalette, setFrontLayout, setFrontRow } from './fronts.ts'
import { FOOT, INCH } from './length.ts'
import { createProject, drawMolding, drawSpace, placeElement, setBoxCode, setBoxName, setBoxSize, setCeilingHeight, setWallHeight, setWallThickness, type Plan } from './project.ts'
import { centeredWall } from './testWalls.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
const empty = createProject('p', 'k').existingPlan
const rectangle = (x: number, y: number, w: number, h: number) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]
const wall = (p: Plan, id: string, x: number, y: number, x2: number, y2: number) => centeredWall(p, id, at(x, y), at(x2, y2))
// A 12' by 10' room of 4 1/2" Walls, named as on a map, with no Space yet. North and south are drawn opposite ways.
const shell = ([['north', 0, 0, 144, 0], ['east', 144, 0, 144, 120], ['south', 144, 120, 0, 120], ['west', 0, 120, 0, 0]] as const).reduce<Plan>((p, [id, x, y, x2, y2]) => wall(p, id, x, y, x2, y2), empty)
const room = drawSpace(shell, 'k', rectangle(0, 0, 144, 120), 'Kitchen')
const split = wall(room, 'middle', 60, 0, 60, 60) // a partition from the north Wall, half way across the room
const place = (p: Plan, id: string, kind: Parameters<typeof placeElement>[2], x: number, y: number) => placeElement(p, id, kind, at(x, y))
const width = (e: Elevation) => (e.to - e.from) / INCH
const widths = (p: Plan, id: string) => elevationsOf(p, id).map(width)
const names = (p: Plan) => elevations(p).map((e) => e.name)
const named = (p: Plan, name: string) => elevations(p).find((e) => e.name === name)!
const drawn = (p: Plan, name: string) => elevationDrawing(p, named(p, name))
// Where each thing drawn is, in inches: from the left end, to, bottom and top.
const places = (all: { id: string; left: number; right: number; bottom: number; top: number }[]) => Object.fromEntries(all.map((i) => [i.id, [i.left, i.right, i.bottom, i.top].map((v) => v / INCH)]))

describe('where an Elevation starts and ends', () => {
  it("is at the faces of the Walls that come out on its side: 11' 7 1/2\" of a 12' Wall between two of 4 1/2\"", () => {
    expect(widths(room, 'north')).toEqual([139.5])
    expect(widths(room, 'west')).toEqual([115.5])
    expect(widths(setWallThickness(room, 'east', 8 * INCH), 'north')).toEqual([139.5]) // thicker away from the room
  })

  it("is the Wall's free end where none does", () => {
    expect(widths(split, 'middle')).toEqual([57.75, 57.75])
  })

  it('is not moved by a Wall that comes out on the other side only', () => {
    const outside = wall(room, 'shed', 60, 0, 60, -60)
    expect(widths(outside, 'north')).toEqual([139.5])
  })

  it('is the outside corner where a Wall turns away from its side', () => {
    const around = drawSpace(room, 'yard', rectangle(-100, -100, 400, 400), 'Yard')
    expect(elevationsOf(around, 'north').map((e) => [e.space, width(e)])).toEqual([['Kitchen', 139.5], ['Yard', 148.5]])
  })

  it('is the end of the Wall where another carries on in line with it, even an inch off', () => {
    const on = drawSpace([['a', 0, 0, 100, 0], ['b', 100, 1, 200, 1]].reduce<Plan>((p, w) => wall(p, ...(w as [string, number, number, number, number])), empty), 'k', rectangle(0, 0, 200, 100), 'Kitchen')
    expect(widths(on, 'a').map(Math.round)).toEqual([100])
  })

  it('is at the face of a Wall that meets it at a slant', () => {
    const bay = drawSpace(wall(wall(empty, 'n', 0, 0, 100, 0), 'slant', 100, 0, 200, 100), 'k', [at(0, 0), at(100, 0), at(200, 100), at(0, 100)], 'Bay')
    // The two faces cross 2 1/4" × tan 22.5° short of the corner.
    expect(widths(bay, 'n')[0]).toBeCloseTo(99.07, 1)
  })
})

describe('a Wall that meets another partway along', () => {
  it('splits the side it is on into two Elevations, and leaves the other side as one', () => {
    const both = drawSpace(split, 'yard', rectangle(0, -100, 144, 100), 'Yard')
    const of = (space: string) => elevationsOf(both, 'north').filter((e) => e.space === space).map(width)
    expect(of('Kitchen')).toEqual([55.5, 79.5]) // 60 less two halves of 4 1/2", and 84 less the same
    expect(of('Yard')).toEqual([148.5])
  })

  it('splits it from the face it stops at too, a little short of the Wall', () => {
    const butted = drawSpace(wall(shell, 'middle', 60, 3, 60, 60), 'k', rectangle(0, 0, 144, 120), 'Kitchen')
    expect(widths(butted, 'north')).toEqual([55.5, 79.5])
  })
})

describe('the names of Elevations', () => {
  it('go clockwise from the top of the Space', () => {
    expect(elevations(room).map((e) => [e.name, e.wallId])).toEqual([['Kitchen A', 'north'], ['Kitchen B', 'east'], ['Kitchen C', 'south'], ['Kitchen D', 'west']])
  })

  it('go round a partition as you would walk round it', () => {
    expect(elevations(split).map((e) => [e.name, e.wallId, width(e)])).toEqual([
      ['Kitchen A', 'north', 55.5], ['Kitchen B', 'middle', 57.75], ['Kitchen C', 'middle', 57.75], ['Kitchen D', 'north', 79.5], ['Kitchen E', 'east', 115.5], ['Kitchen F', 'south', 139.5], ['Kitchen G', 'west', 115.5],
    ])
  })

  it('go clockwise however the Space and its Walls were drawn', () => {
    const backward = drawSpace(shell, 'k', rectangle(0, 0, 144, 120).reverse(), 'Kitchen')
    expect(elevations(backward).map((e) => e.wallId)).toEqual(['north', 'east', 'south', 'west'])
  })

  it('start again in each Space, and a side that faces none has no Elevation', () => {
    const two = drawSpace(drawSpace(wall(shell, 'middle', 60, 0, 60, 120), 'l', rectangle(0, 0, 60, 120), 'Pantry'), 'r', rectangle(60, 0, 84, 120), 'Kitchen')
    expect(names(two)).toEqual(['Pantry A', 'Pantry B', 'Pantry C', 'Pantry D', 'Kitchen A', 'Kitchen B', 'Kitchen C', 'Kitchen D'])
    expect(elevations(two).filter((e) => e.wallId === 'middle').map((e) => e.name)).toEqual(['Pantry B', 'Kitchen D'])
    expect(elevationsOf({ ...two, spaces: two.spaces.slice(0, 1) }, 'east')).toEqual([])
  })

  it('are "Elevation A" on, on the sides facing the room, with no Spaces drawn', () => {
    expect(elevations(shell).map((e) => [e.name, e.wallId, width(e)])).toEqual([['Elevation A', 'north', 139.5], ['Elevation B', 'east', 115.5], ['Elevation C', 'south', 139.5], ['Elevation D', 'west', 115.5]])
  })

  it('go on past Z', () => {
    const wide = Array.from({ length: 27 }, (_, i) => i + 1).reduce((p, i) => wall(p, `p${i}`, i * 30, 0, i * 30, 10), wall(empty, 'long', 0, 0, 840, 0))
    const all = names(drawSpace(wide, 'k', rectangle(0, 0, 840, 100), 'Kitchen'))
    expect([all[25], all[26], all[27]]).toEqual(['Kitchen Z', 'Kitchen AA', 'Kitchen AB'])
  })

  it('pass over a side under 12" wide, unless something is on it', () => {
    const nook = wall(room, 'stub', 12, 0, 12, 30) // 7 1/2" clear beside the west Wall
    expect(widths(nook, 'north')).toEqual([127.5])
    const base = setBoxSize(place(nook, 'c', 'base-cabinet', 80, 10), 'c', { width: 6 * INCH })
    const tucked: Plan = { ...base, cabinets: base.cabinets.map((c) => ({ ...c, position: at(6, 14.25), wall: { ...c.wall!, along: 6 * INCH } })) }
    expect(base.cabinets[0].wall?.wallId).toBe('north')
    expect(widths(tucked, 'north')).toEqual([7.5, 127.5])
  })

  it('are none on a plan with no Walls', () => {
    expect(elevations(empty)).toEqual([])
  })
})

it('keeps the id of an Elevation when other Walls change', () => {
  expect(elevations(split).filter((e) => e.wallId === 'south').map((e) => e.id)).toEqual(elevations(room).filter((e) => e.wallId === 'south').map((e) => e.id))
  const ids = elevations(split).map((e) => e.id)
  expect(new Set(ids).size).toBe(ids.length)
})

describe('a Backsplash on an Elevation', () => {
  const splash = (p: Plan, id: string, wallId: string, start: number, width: number, side: 1 | -1 = 1, more = {}): Plan =>
    ({ ...p, backsplashes: [...p.backsplashes, { id, wallId, side, offset: start * INCH, width: width * INCH, elevation: 36 * INCH, height: 18 * INCH, ...more }] })
  const yard = drawSpace(room, 'yard', rectangle(0, -100, 144, 100), 'Yard')

  it("is at its true place, width and height off the floor, and not on the Wall's other side", () => {
    const p = splash(yard, 'b', 'north', 12, 120, 1, { material: 'Zellige' })
    const { backsplashes } = drawn(p, 'Kitchen A')
    expect(places(backsplashes)).toEqual({ b: [12, 132, 36, 54] })
    expect(backsplashes[0].material).toBe('Zellige')
    const outside = elevationsOf(p, 'north').find((e) => e.space === 'Yard')!
    expect(elevationDrawing(p, outside).backsplashes).toEqual([])
    expect(elevations(p).filter((e) => hasSomethingOn(p, e)).map((e) => e.name)).toEqual(['Kitchen A']) // alone, it is something on that side
  })

  it('is mirrored on the side it is on', () => {
    const p = splash(yard, 'b', 'north', 12, 30, -1)
    const outside = elevationsOf(p, 'north').find((e) => e.space === 'Yard')!
    const { width, backsplashes } = elevationDrawing(p, outside)
    expect(backsplashes[0].right).toBe(outside.to - 12 * INCH)
    expect(backsplashes[0].right).toBeLessThan(width)
    expect(drawn(p, 'Kitchen A').backsplashes).toEqual([])
  })

  it('is cut at a Wall that comes out across it, with a part on each Elevation', () => {
    const p = splash(split, 'b', 'north', 40, 50)
    expect(elevationsOf(p, 'north').map((e) => places(elevationDrawing(p, e).backsplashes).b)).toEqual([[40, 55.5, 36, 54], [0, 30, 36, 54]])
  })
})

describe('what an Elevation shows', () => {
  // On the north Wall, whose left end you see is at 2 1/4".
  const fitted = place(place(place(room, 'base', 'base-cabinet', 30, 14), 'upper', 'wall-cabinet', 30, 8), 'win', 'window', 100, 0)

  it('has the Cabinets and Openings at their true place, width and height off the floor', () => {
    const { width, height, cabinets, openings } = drawn(fitted, 'Kitchen A')
    expect([width / INCH, height / FOOT]).toEqual([139.5, 8])
    expect(places(cabinets)).toEqual({ base: [16, 40, 0, 34.5], upper: [13, 43, 54, 84] })
    const window = fitted.openings[0]
    expect(places(openings)).toEqual({ win: [window.offset / INCH, (window.offset + window.width) / INCH, window.sillHeight / INCH, (window.sillHeight + window.height) / INCH] })
  })

  it("is mirrored on the Wall's other side", () => {
    const door = place(split, 'door', 'door', 60, 24)
    const [one, other] = elevationsOf(door, 'middle').map((e) => elevationDrawing(door, e))
    const { width } = one
    expect(one.openings).toHaveLength(1)
    expect(other.openings.map((o) => [width - o.right, width - o.left])).toEqual(one.openings.map((o) => [o.left, o.right]))
    expect(one.openings[0].left).not.toBe(other.openings[0].left)
  })

  it('has a Cabinet from the left as you face it, on a Wall drawn either way', () => {
    // Facing south, the west end is on the right: 24" of Cabinet, placed to the inch from the start of its Wall.
    const p = setBoxSize(place(room, 'c', 'base-cabinet', 18, 106), 'c', { width: 24 * INCH })
    const { left, right } = drawn(p, 'Kitchen C').cabinets[0]
    expect([left / INCH, right / INCH]).toEqual([112, 136])
    expect(drawn(p, 'Kitchen A').cabinets).toEqual([])
  })

  it('leaves out Islands and what stands free, with what is over them', () => {
    const free = { ...fitted, cabinets: fitted.cabinets.map(({ wall: _, ...c }) => c) }
    expect(drawn(free, 'Kitchen A').cabinets).toEqual([])
    const others = place(place(place(place(room, 'i', 'island', 70, 60), 'sink', 'sink', 70, 60), 'fridge', 'fridge', 100, 60), 'top', 'cooktop', 30, 14)
    expect(drawn(others, 'Kitchen A')).toMatchObject({ cabinets: [], appliances: [], inCounter: [] })
  })

  it('has the Appliances and End Panels attached to its side, apart from its Cabinets', () => {
    const p = place(place(place(room, 'fridge', 'fridge', 100, 17), 'panel', 'refrigerator-end-panel', 80, 14), 'hood', 'hood', 40, 12)
    const { cabinets, endPanels, appliances } = drawn(p, 'Kitchen A')
    expect(cabinets).toEqual([])
    expect(places(appliances)).toEqual({ fridge: [80, 116, 0, 70], hood: [23, 53, 66, 84] })
    const { left, right, bottom, top } = endPanels[0]
    expect([endPanels.length, (right - left) / INCH, bottom, top / INCH]).toEqual([1, 0.75, 0, 84])
    expect(drawn(p, 'Kitchen C')).toMatchObject({ endPanels: [], appliances: [] })
  })

  it('has only what is on its part of a Wall that is split', () => {
    const p = place(place(split, 'l', 'base-cabinet', 20, 14), 'r', 'base-cabinet', 100, 14)
    expect(drawn(p, 'Kitchen A').cabinets.map((c) => c.id)).toEqual(['l'])
    expect(drawn(p, 'Kitchen D').cabinets.map((c) => c.id)).toEqual(['r'])
  })

  it('names each Cabinet as the plan does', () => {
    const name = (p: Plan) => drawn(p, 'Kitchen A').cabinets.find((c) => c.id === 'base')!.name
    expect(name(fitted)).toBe('Base')
    expect(name(setBoxCode(fitted, 'base', 'B24'))).toBe('B24')
    expect(name(setBoxName(setBoxCode(fitted, 'base', 'B24'), 'base', 'Pans'))).toBe('Pans')
  })
})

describe('an End Panel past the open end of its Wall', () => {
  it('is on that side of the Wall, beside the Cabinet it covers', () => {
    const alone = wall(empty, 'w', 0, 0, 100, 0)
    for (const [y, side] of [[14, 1], [-14, -1]] as const) {
      const p = place(place(place(place(alone, 'a', 'base-cabinet', 12, y), 'z', 'base-cabinet', 88, y), 'left', 'base-end-panel', -1, y), 'right', 'base-end-panel', 101, y)
      const e = elevations(p).find((e) => e.side === side)!
      const spans = places(elevationDrawing(p, e).endPanels)
      expect([spans.left, spans.right].map(([a, b]) => [a, b])).toEqual(side > 0 ? [[-0.75, 0], [100, 100.75]] : [[100, 100.75], [-0.75, 0]])
    }
  })
})

describe('the sinks, faucets and cooktops on an Elevation', () => {
  const bases = place(place(room, 'l', 'base-cabinet', 40, 14), 'r', 'base-cabinet', 64, 14)
  it('are those over its Cabinets, at their true place, size and height', () => {
    const p = place(place(setBoxSize(bases, 'l', { width: 36 * INCH }), 'sink', 'sink', 40, 15), 'faucet', 'faucet', 40, 5)
    expect(places(drawn(p, 'Kitchen A').inCounter)).toEqual({ sink: [21.25, 54.25, 27, 36], faucet: [36.75, 38.75, 36, 50] })
    expect(places(drawn(place(bases, 'top', 'cooktop', 52, 14), 'Kitchen A').inCounter)).toEqual({ top: [34.75, 64.75, 36, 40] })
  })

  it('have a faucet where two Cabinets meet, once', () => {
    const { inCounter } = drawn(place(bases, 'faucet', 'faucet', 52, 5), 'Kitchen A')
    expect(inCounter.map((f) => f.id)).toEqual(['faucet'])
  })

  it('leave out one that is only under a Wall Cabinet', () => {
    expect(drawn(place(place(room, 'w', 'wall-cabinet', 40, 8), 'sink', 'sink', 40, 15), 'Kitchen A').inCounter).toEqual([])
  })
})

// Base Cabinets round the corner of the north and west Walls: north's from the corner, and west's from their fronts on.
const run = (p: Plan, id: string, kind: Parameters<typeof placeElement>[2], ...spots: [number, number][]) => spots.reduce((q, [x, y], i) => place(q, `${id}${i}`, kind, x, y), p)
const corner = run(room, 'n', 'base-cabinet', [14, 14], [38, 14], [62, 14])
const L = run(corner, 'w', 'base-cabinet', [14, 40], [14, 64])
const top = (p: Plan, id: string, points: [number, number][], height = 36): Plan => ({ ...p, countertops: [...p.countertops, { id, points: points.map(([x, y]) => at(x, y)), height: height * INCH }] })
const lShaped = top(L, 't', [[2.25, 2.25], [75, 2.25], [75, 27.75], [27.75, 27.75], [27.75, 77], [2.25, 77]])

describe('a Countertop on an Elevation', () => {
  it('shows only its part along this Wall', () => {
    expect(places(drawn(lShaped, 'Kitchen A').countertops)).toEqual({ t: [0, 72.75, 34.5, 36] })
    expect(places(drawn(lShaped, 'Kitchen D').countertops)).toEqual({ t: [115.5 - 74.75, 115.5, 34.5, 36] }) // the corner is on the right as you face west
    expect(drawn(lShaped, 'Kitchen B').countertops).toEqual([])
  })

  it('has no sink from its other leg', () => {
    const p = place(place(lShaped, 'here', 'sink', 50, 15), 'there', 'sink', 15, 56)
    expect(drawn(p, 'Kitchen A').inCounter.map((f) => f.id)).toEqual(['here'])
    expect(drawn(p, 'Kitchen D').inCounter.map((f) => f.id)).toEqual(['there'])
  })

  it('is not one that only starts in the corner, over the other Wall\'s Cabinets', () => {
    const p = top(run(run(room, 'w', 'base-cabinet', [14, 14], [14, 40]), 'n', 'base-cabinet', [40, 14]), 't', [[2.25, 2.25], [27.75, 2.25], [27.75, 52], [2.25, 52]])
    const west = { ...p, cabinets: p.cabinets.map((c) => (c.id === 'w0' ? { ...c, angle: 270, wall: { wallId: 'west', side: 1 as const, along: 106 * INCH } } : c)) }
    expect(drawn(west, 'Kitchen A').countertops).toEqual([])
  })

  it('is over a dishwasher too, and in two parts where it goes round something', () => {
    const p = place(place(run(room, 'n', 'base-cabinet', [14, 14], [92, 14]), 'dw', 'dishwasher', 38, 14), 'range', 'range', 65, 15)
    const round = top(p, 't', [[2.25, 2.25], [104, 2.25], [104, 27.75], [80, 27.75], [80, 4], [50, 4], [50, 27.75], [2.25, 27.75]])
    expect(drawn(round, 'Kitchen A').countertops.map((t) => [t.left / INCH, t.right / INCH])).toEqual([[0, 47.75], [77.75, 101.75]])
    const only = { ...round, cabinets: round.cabinets.filter((c) => c.id !== 'n0') }
    expect(drawn(only, 'Kitchen A').countertops.map((t) => t.left)).toEqual([0, 77.75 * INCH])
  })

  it("reaches past a Wall's free end, but not into the Wall at the other or past where one carries on in line", () => {
    const p = top(place(split, 'c', 'base-cabinet', 74, 46), 't', [[62, -4], [88, -4], [88, 64], [62, 64]])
    const [e] = elevationsOf(p, 'middle').filter((e) => elevationDrawing(p, e).countertops.length)
    const { countertops: [t], width } = elevationDrawing(p, e)
    expect([t.left / INCH, (t.right - width) / INCH].map(Math.abs).sort()).toEqual([0, 4])
    const two = drawSpace(wall(wall(empty, 'a', 0, 0, 100, 0), 'b', 100, 0, 200, 0), 'k', rectangle(0, 0, 200, 100), 'Kitchen')
    const across = top(run(two, 'c', 'base-cabinet', [80, 14], [120, 14]), 't', [[60, 2.25], [140, 2.25], [140, 27.75], [60, 27.75]])
    expect(places(drawn(across, 'Kitchen A').countertops).t.slice(0, 2)).toEqual([60, 100])
  })
})

describe('a Molding on an Elevation', () => {
  const uppers = run(run(room, 'n', 'wall-cabinet', [18, 8], [48, 8]), 'w', 'wall-cabinet', [8, 30], [8, 60])
  const path = [at(63, 2.25), at(63, 14.25), at(14.25, 14.25), at(14.25, 75)]
  it("shows only its part along this Wall's Cabinets, with its miter", () => {
    const p = drawMolding(drawMolding(uppers, 'riser', 'riser-molding', path), 'crown', 'crown-molding', path)
    expect(places(drawn(p, 'Kitchen A').moldings)).toEqual({ riser: [11.25, 60.75, 84, 87], crown: [12, 63.75, 87, 90] })
    const [riser] = drawn(p, 'Kitchen D').moldings
    expect([riser.left, riser.right].map((v) => 115.5 - v / INCH)).toEqual([72.75, 11.25])
    expect(drawn(p, 'Kitchen B').moldings).toEqual([])
  })

  it('stops where the Cabinets on its Wall do', () => {
    const p = drawMolding(run(room, 'n', 'wall-cabinet', [18, 8], [48, 8]), 'riser', 'riser-molding', [at(2.25, 14.25), at(130, 14.25)])
    expect(places(drawn(p, 'Kitchen A').moldings).riser[1]).toBeLessThan(70)
  })

  it('is not one along Base Cabinets only', () => {
    const p = drawMolding(corner, 'riser', 'riser-molding', [at(2.25, 26.25), at(75, 26.25)])
    expect(drawn(p, 'Kitchen A').moldings).toEqual([])
  })
})

describe('the Utility Points on an Elevation', () => {
  const point = (p: Plan, id: string, kind: Parameters<typeof placeElement>[2], x: number, y: number, height?: number): Plan => {
    const next = place(p, id, kind, x, y)
    return height === undefined ? next : { ...next, utilityPoints: next.utilityPoints.map((u) => (u.id === id ? { ...u, height: height * INCH } : u)) }
  }
  const shown = (p: Plan, name = 'Kitchen A') => Object.fromEntries(drawn(p, name).utilityPoints.map((u) => [u.id, [u.at / INCH, u.height / INCH, u.behind]]))

  it('are those near its face or in the footprint of what it shows', () => {
    const p = [
      ['outlet', 'outlet', 40, 3], ['drain', 'drain', 40, 16], ['gas', 'gas', 90, 12], // a backsplash outlet, a drain 14" out under the sink, and gas behind the range
      ['island', 'outlet', 70, 70], ['light', 'light', 72, 60],
      ['far', 'outlet', 120, 9], // 6 3/4" off the face
    ].reduce<Plan>((q, [id, kind, x, y]) => point(q, id as string, kind as 'outlet', x as number, y as number), place(place(place(place(room, 'base', 'base-cabinet', 40, 14), 'sink', 'sink', 40, 15), 'range', 'range', 90, 15), 'i', 'island', 70, 70))
    expect(shown(p)).toEqual({ outlet: [37.75, 44, false], drain: [37.75, 18, true], gas: [87.75, 6, true] })
  })

  it("leave out those on the Wall's other side, and have one in the Wall on the side with the room", () => {
    expect(shown(point(point(room, 'outside', 'outlet', 40, -3), 'in', 'outlet', 60, -1))).toEqual({ in: [57.75, 44, false] })
    const two = drawSpace(split, 'k', rectangle(0, 0, 144, 120), 'Kitchen')
    const p = point(point(two, 'east', 'outlet', 61, 30), 'middle', 'switch', 60, 40)
    expect(elevationsOf(p, 'middle').map((e) => elevationDrawing(p, e).utilityPoints.map((u) => u.id))).toEqual([['middle'], ['east', 'middle']])
  })

  it('have only those on its part of a Wall that is split', () => {
    const p = point(point(split, 'l', 'outlet', 20, 3), 'r', 'outlet', 100, 3)
    expect([shown(p, 'Kitchen A'), shown(p, 'Kitchen D')].map((s) => Object.keys(s))).toEqual([['l'], ['r']])
  })

  it('are behind a Cabinet or Appliance only at a height where it is', () => {
    const p = place(place(room, 'base', 'base-cabinet', 40, 14), 'upper', 'wall-cabinet', 40, 8)
    const heights = [0, 20, 34.5, 44, 54, 60, 84]
    const all = heights.reduce((q, h) => point(q, `h${h}`, 'outlet', 40, 3, h), p)
    expect(heights.filter((h) => shown(all)[`h${h}`][2])).toEqual([0, 20, 60])
  })

  it('are on a side less than 12" wide, which has an Elevation for one', () => {
    const nook = wall(room, 'stub', 12, 0, 12, 30)
    expect(widths(point(nook, 'switch', 'switch', 6, 3), 'north')).toEqual([7.5, 127.5])
  })
})

describe('the corners of an Elevation', () => {
  it('have a plain outline of what is on the Wall beside it, at its depth and height', () => {
    const p = place(L, 'upper', 'wall-cabinet', 8, 20)
    const upper = { ...p, cabinets: p.cabinets.map((c) => (c.id === 'upper' ? { ...c, wall: { wallId: 'west', side: 1 as const, along: 102 * INCH }, angle: 270, position: at(8.25, 18) } : c)) }
    expect(places(drawn(upper, 'Kitchen A').corners)).toEqual({ upper: [0, 12, 54, 84] })
    expect(places(drawn(L, 'Kitchen D').corners)).toEqual({ n0: [91.5, 115.5, 0, 34.5] })
    expect(drawn(L, 'Kitchen D').cabinets.map((c) => c.id)).toEqual(['w0', 'w1'])
  })

  it('have none for a run that starts 30" from the corner', () => {
    expect(drawn(run(room, 'w', 'base-cabinet', [14, 44]), 'Kitchen A').corners).toEqual([])
  })

  it('have Appliances and End Panels too, from the side of the Wall beside it that faces them only', () => {
    const p = place(place(split, 'fridge', 'fridge', 77, 21), 'panel', 'tall-end-panel', 58, 3)
    expect(drawn(p, 'Kitchen D').corners.map((c) => c.id)).toEqual(['fridge'])
    expect(drawn(p, 'Kitchen A').corners.map((c) => c.id)).toEqual(['panel'])
  })
})

it('has something on it with a Cabinet, Appliance, Opening or Utility Point, but not with what only stands in its corner', () => {
  const on = (p: Plan) => elevations(p).filter((e) => hasSomethingOn(p, e)).map((e) => e.name)
  expect(on(room)).toEqual([])
  for (const [kind, y] of [['base-cabinet', 14], ['fridge', 17], ['window', 0], ['outlet', 3]] as const) expect(on(place(room, 'x', kind, 72, y)), kind).toEqual(['Kitchen A'])
  const cornered = place(split, 'fridge', 'fridge', 77, 21) // on the partition, by the north Wall
  expect(drawn(cornered, 'Kitchen D').corners).toHaveLength(1)
  expect(on(cornered)).toHaveLength(1)
  expect(on(cornered)).not.toContain('Kitchen D')
  expect(on(place(split, 'x', 'window', 100, 0))).toEqual(['Kitchen D']) // the partition's far side of the north Wall
})

describe('the Front of a Cabinet on an Elevation', () => {
  const base = place(room, 'c', 'base-cabinet', 30, 14)
  const shown = (p: Plan) => drawn(p, 'Kitchen A').cabinets[0]
  const inches = (p: Plan) => shown(p).rows.map((r) => [r.kind, r.bottom / INCH, r.top / INCH, r.doors.map((d) => d.hinge).join()])

  it('is its usual one until it is set, over its toe kick', () => {
    expect(shown(base).kick / INCH).toBe(4)
    expect(inches(base)).toEqual([['drawer', 28.5, 34.5, ''], ['door', 4, 28.5, 'left']])
    expect(inches(setFrontLayout(base, 'c', 'doors'))).toEqual([['door', 4, 34.5, 'left']])
  })

  it('has an Oven opening as a row that opens nowhere, the oven placed in it within that row', () => {
    const tall = setFrontLayout(setBoxSize(place(room, 'c', 'tall-cabinet', 60, 14), 'c', { width: 33 * INCH }), 'c', 'single-oven')
    expect(inches(tall).slice(0, 2)).toEqual([['doors', 66, 84, 'left,right'], ['oven', 34.5, 66, '']])
    const p = placeFromPalette(tall, 'o', 'wall-oven', at(60, 14))
    const { left, right } = shown(p)
    expect(drawn(p, 'Kitchen A').appliances).toMatchObject([{ id: 'o', left: left + 1.5 * INCH, right: right - 1.5 * INCH, bottom: 35.5 * INCH, top: 65 * INCH }])
  })

  it('has each door hinged on the side it is as you face it', () => {
    expect(inches(setFrontRow(base, 'c', 1, { hinge: 'right' }))[1][3]).toBe('right')
    const pair = shown(setFrontLayout(setBoxSize(base, 'c', { width: 36 * INCH }), 'c', 'doors'))
    const { left, right, rows } = pair
    const middle = (left + right) / 2
    expect(rows[0].doors).toEqual([{ hinge: 'left', left, right: middle }, { hinge: 'right', left: middle, right }])
  })
})

describe('how high the Wall is on an Elevation', () => {
  const measured = setCeilingHeight(room, 'k', 108 * INCH)
  it("is its own height, or the Ceiling Height, or the usual with the 3D Model's note, and nothing is saved", () => {
    expect(drawn(measured, 'Kitchen A')).toMatchObject({ height: 108 * INCH, note: undefined })
    expect(drawn(setWallHeight(measured, 'north', 42 * INCH), 'Kitchen A')).toMatchObject({ height: 42 * INCH, note: undefined })
    const before = JSON.stringify(room)
    expect(drawn(room, 'Kitchen A')).toMatchObject({ height: 96 * INCH, note: "Ceiling Height not measured: Walls drawn 8' high" })
    expect(JSON.stringify(room)).toBe(before)
  })
  it('needs no note on a Wall with a height of its own, whatever the others lack', () => {
    const p = setWallHeight(room, 'north', 42 * INCH)
    expect(drawn(p, 'Kitchen A').note).toBeUndefined()
    expect(drawn(p, 'Kitchen B').note).toBeDefined()
  })
})
