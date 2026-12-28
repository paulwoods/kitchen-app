import { describe, expect, it } from 'vitest'
import { elevationDrawing, elevations, elevationsOf, type Elevation } from './elevations.ts'
import { setFrontLayout, setFrontRow } from './fronts.ts'
import { FOOT, INCH } from './length.ts'
import { createProject, drawSpace, drawWall, placeElement, setBoxCode, setBoxName, setBoxSize, setCeilingHeight, setWallHeight, setWallThickness, type Plan } from './project.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
const empty = createProject('p', 'k').existingPlan
const rectangle = (x: number, y: number, w: number, h: number) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]
const wall = (p: Plan, id: string, x: number, y: number, x2: number, y2: number) => drawWall(p, id, at(x, y), at(x2, y2))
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
    expect(widths(setWallThickness(room, 'east', 8 * INCH), 'north')).toEqual([137.75])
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

describe('what an Elevation shows', () => {
  // On the north Wall, whose left end you see is at 2 1/4".
  const fitted = place(place(place(room, 'base', 'base-cabinet', 30, 14), 'upper', 'wall-cabinet', 30, 8), 'win', 'window', 100, 0)

  it('has the Cabinets and Openings at their true place, width and height off the floor', () => {
    const { width, height, cabinets, openings } = drawn(fitted, 'Kitchen A')
    expect([width / INCH, height / FOOT]).toEqual([139.5, 8])
    expect(places(cabinets)).toEqual({ base: [15.75, 39.75, 0, 34.5], upper: [12.75, 42.75, 54, 84] })
    const window = fitted.openings[0]
    expect(places(openings)).toEqual({ win: [window.offset / INCH - 2.25, (window.offset + window.width) / INCH - 2.25, window.sillHeight / INCH, (window.sillHeight + window.height) / INCH] })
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
    // Facing south, the west end is on the right: 24" of Cabinet, its far side 30" from the west Wall's centerline.
    const p = setBoxSize(place(room, 'c', 'base-cabinet', 18, 106), 'c', { width: 24 * INCH })
    const { left, right } = drawn(p, 'Kitchen C').cabinets[0]
    expect([left / INCH, right / INCH]).toEqual([111.75, 135.75])
    expect(drawn(p, 'Kitchen A').cabinets).toEqual([])
  })

  it('leaves out what stands free, Islands, End Panels, Moldings and Appliances', () => {
    const free = { ...fitted, cabinets: fitted.cabinets.map(({ wall: _, ...c }) => c) }
    expect(drawn(free, 'Kitchen A').cabinets).toEqual([])
    const others = place(place(place(room, 'i', 'island', 70, 60), 'panel', 'base-end-panel', 30, 14), 'fridge', 'fridge', 90, 14)
    expect(drawn(others, 'Kitchen A').cabinets).toEqual([])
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

describe('the Front of a Cabinet on an Elevation', () => {
  const base = place(room, 'c', 'base-cabinet', 30, 14)
  const shown = (p: Plan) => drawn(p, 'Kitchen A').cabinets[0]
  const inches = (p: Plan) => shown(p).rows.map((r) => [r.kind, r.bottom / INCH, r.top / INCH, r.doors.map((d) => d.hinge).join()])

  it('is its usual one until it is set, over its toe kick', () => {
    expect(shown(base).kick / INCH).toBe(4)
    expect(inches(base)).toEqual([['drawer', 28.5, 34.5, ''], ['door', 4, 28.5, 'left']])
    expect(inches(setFrontLayout(base, 'c', 'doors'))).toEqual([['door', 4, 34.5, 'left']])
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
