import { describe, expect, it } from 'vitest'
import { elevations } from './elevations.ts'
import { elevationLettering } from './elevationLettering.ts'
import { allElevations, belongsInPacket, drawingOf, elevationsWith, findElevation, islandGroupElevations, sameElevation } from './islandElevations.ts'
import { INCH } from './length.ts'
import { createProject, drawMolding, drawSpace, drawWall, placeElement, type Plan } from './project.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
const empty = createProject('p', 'k').existingPlan
const rectangle = (x: number, y: number, w: number, h: number) => [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)]
// A 30' by 20' room of 4 1/2" Walls, so there is open floor in the middle of it.
const shell = ([['north', 0, 0, 360, 0], ['east', 360, 0, 360, 240], ['south', 360, 240, 0, 240], ['west', 0, 240, 0, 0]] as const).reduce<Plan>((p, [id, x, y, x2, y2]) => drawWall(p, id, at(x, y), at(x2, y2)), empty)
const room = drawSpace(shell, 'k', rectangle(0, 0, 360, 240), 'Kitchen')

type Kind = Parameters<typeof placeElement>[2]
type Over = { angle?: number; width?: number; depth?: number; height?: number; elevation?: number; name?: string }
// A box centered exactly there, in inches, attached to no Wall and touching only what it is put against.
const put = (p: Plan, id: string, kind: Kind, x: number, y: number, { angle = 0, name, ...size }: Over = {}): Plan => {
  const placed = placeElement(p, id, kind, at(x, y))
  const inches = Object.fromEntries(Object.entries(size).map(([k, v]) => [k, v * INCH]))
  const set = <B extends { id: string; wall?: unknown }>(b: B): B => { if (b.id !== id) return b; const { wall: _, ...free } = b; return { ...free, position: at(x, y), angle, ...inches, ...(name && { name }) } as unknown as B }
  return { ...placed, cabinets: placed.cabinets.map(set), appliances: placed.appliances.map(set), fixtures: placed.fixtures.map(set) }
}
const attach = (p: Plan, id: string, kind: Kind, x: number, y: number) => placeElement(p, id, kind, at(x, y))
const top = (p: Plan, id: string, x: number, y: number, w: number, h: number): Plan => ({ ...p, countertops: [...p.countertops, { id, points: rectangle(x, y, w, h), height: 36 * INCH }] })
const point = (p: Plan, id: string, kind: Kind, x: number, y: number, height: number): Plan => {
  const next = placeElement(p, id, kind, at(x, y))
  return { ...next, utilityPoints: next.utilityPoints.map((u) => (u.id === id ? { ...u, position: at(x, y), height: height * INCH } : u)) }
}

const names = (p: Plan) => islandGroupElevations(p).map((e) => e.name)
const drawn = (p: Plan, name: string) => drawingOf(p, islandGroupElevations(p).find((e) => e.name === name)!)
const inches = (p: Plan, name: string) => drawn(p, name).width / INCH
const spots = (all: { id: string; left: number; right: number; bottom: number; top: number }[]) => Object.fromEntries(all.map((i) => [i.id, [i.left, i.right, i.bottom, i.top].map((v) => v / INCH)]))
const ids = (all: { id: string }[]) => all.map((i) => i.id)
const four = (name: string) => ['A', 'B', 'C', 'D'].map((l) => `${name} ${l}`)

const island = put(room, 'i', 'island', 180, 120) // 48" by 36", its front to the south
// Two Base Cabinets facing south, back to back with a Base and a dishwasher facing north, and an End Panel over the east end of the southern two.
const back = put(put(put(put(put(room, 's1', 'base-cabinet', 168, 132), 's2', 'base-cabinet', 192, 132), 'n1', 'base-cabinet', 168, 108, { angle: 180 }), 'dw', 'dishwasher', 192, 108, { angle: 180 }), 'panel', 'base-end-panel', 204.375, 132)

describe('which Island Groups there are, and their names', () => {
  it('gives a single Island four Elevations, clockwise from the side nearest the top of the plan', () => {
    expect(names(island)).toEqual(four('Kitchen Island'))
    expect(four('Kitchen Island').map((n) => inches(island, n))).toEqual([48, 36, 48, 36])
    expect(drawn(island, 'Kitchen Island C').cabinets[0].rows.length).toBeGreaterThan(0) // its front is to the south
    expect(drawn(island, 'Kitchen Island A').cabinets[0]).toMatchObject({ rows: [], kick: 0 })
  })

  it('names them the same whichever way the Island is turned', () => {
    for (const angle of [90, 180, 270]) {
      const p = put(room, 'i', 'island', 180, 120, { angle })
      expect(names(p)).toEqual(four('Kitchen Island'))
      const front = { 90: 'D', 180: 'A', 270: 'B' }[angle]
      expect(four('Kitchen Island').filter((n) => drawn(p, n).cabinets[0].rows.length)).toEqual([`Kitchen Island ${front}`])
    }
  })

  it('numbers two in one Space, from the one nearest the top', () => {
    const two = put(put(room, 'low', 'island', 100, 180), 'high', 'island', 250, 80)
    expect(names(two)).toEqual([...four('Kitchen Island 1'), ...four('Kitchen Island 2')])
    expect(islandGroupElevations(two)[0].itemIds).toEqual(['high'])
  })

  it('names them "Island A" on with no Spaces drawn, with or without Walls', () => {
    expect(names(put(shell, 'i', 'island', 180, 120))).toEqual(four('Island'))
    expect(names(put(empty, 'i', 'island', 180, 120))).toEqual(four('Island'))
    expect(names(put(put(shell, 'i', 'island', 180, 120), 'j', 'island', 80, 120))).toEqual([...four('Island 1'), ...four('Island 2')])
  })

  it('makes one of Base Cabinets back to back with a dishwasher and an End Panel', () => {
    expect(names(back)).toEqual(four('Kitchen Island'))
    expect(islandGroupElevations(back)[0].itemIds.toSorted()).toEqual(['dw', 'n1', 'panel', 's1', 's2'])
  })

  it('makes two of what stands apart, and one when one Countertop is over both', () => {
    for (const gap of [0.125, 3]) {
      const apart = put(put(room, 'a', 'base-cabinet', 150, 120), 'b', 'base-cabinet', 174 + gap, 120)
      expect(names(apart)).toHaveLength(8)
      expect(names(top(apart, 't', 137, 107, 53, 26))).toEqual(four('Kitchen Island'))
      expect(names(top(top(apart, 't', 137, 107, 25, 26), 'u', 163, 107, 25 + gap, 26))).toHaveLength(8)
    }
    expect(names(put(put(room, 'a', 'base-cabinet', 150, 120), 'b', 'base-cabinet', 174 + 1 / 16, 120))).toHaveLength(4)
  })

  it('makes two of what meets only at a corner', () => {
    expect(names(put(put(room, 'a', 'base-cabinet', 150, 100), 'b', 'base-cabinet', 174, 124))).toHaveLength(8)
  })

  it('has none for an Appliance alone, for what is on a Wall or off the floor, or for a group in no Space', () => {
    expect(names(put(put(room, 'f', 'fridge', 100, 120), 'r', 'range', 250, 120))).toEqual([])
    expect(names(attach(put(room, 'w', 'wall-cabinet', 180, 120), 'b', 'base-cabinet', 60, 14))).toEqual([])
    expect(names(put(room, 'i', 'island', 500, 120))).toEqual([])
  })

  it('has a fridge beside a Cabinet in its group', () => {
    expect(islandGroupElevations(put(put(room, 'c', 'base-cabinet', 150, 120), 'f', 'fridge', 180, 120))[0].itemIds).toEqual(['c', 'f'])
  })

  it('goes by the widest Cabinet of a group turned at an angle', () => {
    const p = put(room, 'i', 'island', 180, 120, { angle: 30, width: 60 })
    expect(four('Kitchen Island').map((n) => inches(p, n)).toSorted()).toEqual([36, 36, 60, 60])
  })
})

// Three Base Cabinets in line running south from the north Wall, from `y` on, their fronts to the west.
const peninsula = (p: Plan, y: number) => [0, 1, 2].reduce((q, i) => put(q, `p${i}`, 'base-cabinet', 180, y + 12 + 24 * i, { angle: 90 }), p)
const run = attach(attach(attach(room, 'w0', 'base-cabinet', 156, 14), 'w1', 'base-cabinet', 180, 14), 'w2', 'base-cabinet', 204, 14) // to 26 1/4" from the Wall's middle
const joined: Plan = { ...peninsula(run, 26.25), countertops: [{ id: 't', height: 36 * INCH, points: [[144, 2.25], [216, 2.25], [216, 27.75], [193.5, 27.75], [193.5, 99.75], [166.5, 99.75], [166.5, 27.75], [144, 27.75]].map(([x, y]) => at(x, y)) }] }

describe('a peninsula', () => {
  it('has three Elevations, against a Wall or against a Cabinet attached to one', () => {
    for (const p of [peninsula(room, 2.25), peninsula(room, 3), peninsula(run, 26.25)]) {
      expect(names(p)).toEqual(['A', 'B', 'C'].map((l) => `Kitchen Island ${l}`))
      expect(['A', 'B', 'C'].map((l) => inches(p, `Kitchen Island ${l}`)).toSorted((a, b) => a - b)).toEqual([24, 72, 72])
    }
  })

  it('has all four when what is attached covers only part of its end', () => {
    expect(names(peninsula(attach(room, 'w', 'base-cabinet', 192, 14), 26.25))).toHaveLength(4)
  })

  it('has all four when what stands against its end is lower', () => {
    const tall = put(attach(room, 'w', 'base-cabinet', 180, 14), 't', 'tall-cabinet', 180, 38.25)
    expect(names(tall)).toHaveLength(4)
    expect(names(put(attach(room, 'w', 'dishwasher', 180, 14), 'b', 'base-cabinet', 180, 38.25))).toHaveLength(3) // 1/2" lower is as good as level
  })

  it('leaves the attached Cabinets out, with their part of a shared Countertop', () => {
    const shown = names(joined).map((n) => drawn(joined, n))
    expect(shown.flatMap((d) => ids(d.cabinets)).filter((id) => id.startsWith('w'))).toEqual([])
    // Facing east, its fronts: the Wall is on the left. Facing west, it is on the right. Facing north, the overhang is on both sides.
    const tops = shown.map((d) => d.countertops.map((t) => [t.left / INCH, t.right / INCH]))
    expect(tops.toSorted((a, b) => a[0][0] - b[0][0] || a[0][1] - b[0][1])).toEqual([[[-1.5, 25.5]], [[-1.5, 72]], [[0, 73.5]]])
  })
})

describe('what a side shows', () => {
  it('has the Fronts facing it, and nothing that is completely hidden', () => {
    const south = drawn(back, 'Kitchen Island C')
    expect(south.cabinets.map((c) => [c.id, c.rows.length > 0])).toEqual([['s1', true], ['s2', true]])
    expect(south.appliances).toEqual([]) // lower than the Cabinets in front of it
    expect(spots(south.endPanels)).toEqual({ panel: [48, 48.75, 0, 34.5] })
    const north = drawn(back, 'Kitchen Island A')
    expect(ids(north.cabinets)).toEqual(['n1']) // and not the one behind the dishwasher, which is 1/2" higher
    expect(spots(north.appliances)).toEqual({ dw: [0.75, 24.75, 0, 34] }) // from the End Panel, on the left as you face south
    expect(spots(north.cabinets)).toEqual({ n1: [24.75, 48.75, 0, 34.5] })
  })

  it('has an end, back or End Panel seen flat as a plain outline at its width from there', () => {
    const east = drawn(back, 'Kitchen Island B')
    expect(east.endPanels).toEqual([])
    expect(spots(east.cabinets)).toEqual({ panel: [0, 24, 0, 34.5] })
    expect(spots(east.appliances)).toEqual({ dw: [24, 48, 0, 34] })
    expect(east.cabinets.every((c) => !c.rows.length && !c.kick)).toBe(true)
  })

  it('has an item at another angle as an outline at the width it is seen', () => {
    const p = put(island, 'turned', 'base-cabinet', 214, 120, { angle: 45 })
    const { cabinets } = drawn(p, 'Kitchen Island C')
    const turned = cabinets.find((c) => c.id === 'turned')!
    expect(turned.rows).toEqual([])
    expect((turned.right - turned.left) / INCH).toBeCloseTo(33.94, 0) // its diagonal, each end to the nearest 1/16"
  })

  it('has a Front set further back, over what is behind it', () => {
    const p = put(put(room, 'near', 'base-cabinet', 150, 132), 'far', 'base-cabinet', 165, 108)
    const { cabinets } = drawn(p, 'Kitchen Island C')
    expect(cabinets.map((c) => [c.id, c.rows.length > 0]).toSorted()).toEqual([['far', true], ['near', true]])
    const near = (id: string) => cabinets.find((c) => c.id === id)!.near!
    expect(near('near')).toBeGreaterThan(near('far'))
  })

  it('has a dishwasher set into an Island on the side it faces only', () => {
    const p = put(put(room, 'i', 'island', 180, 120, { width: 96 }), 'dw', 'dishwasher', 200, 125)
    expect(names(p).filter((n) => drawn(p, n).appliances.length)).toEqual(['Kitchen Island C'])
  })

  it('has a hood, a Wall Cabinet with its Molding and a light over it at their heights', () => {
    const over = put(put(island, 'hood', 'hood', 168, 120), 'upper', 'wall-cabinet', 195, 120, { width: 24 })
    const p = point(drawMolding(over, 'crown', 'crown-molding', [at(183, 126), at(207, 126)]), 'light', 'light', 180, 120, 90)
    for (const name of four('Kitchen Island')) expect(drawn(p, name).utilityPoints.map((u) => [u.id, u.height / INCH, u.behind]), name).toEqual([['light', 90, false]])
    const south = drawn(p, 'Kitchen Island C')
    expect(spots(south.appliances)).toEqual({ hood: [-3, 27, 66, 84] })
    expect(spots(south.cabinets).upper).toEqual([27, 51, 54, 84])
    expect(south.cabinets.find((c) => c.id === 'upper')!.rows).toHaveLength(1)
    expect(spots(south.moldings).crown.slice(2)).toEqual([84, 87])
    expect(drawn(p, 'Kitchen Island A').cabinets.find((c) => c.id === 'upper')!.rows).toEqual([])
    expect(drawn(p, 'Kitchen Island C').width / INCH).toBe(48) // measured from what stands on the floor
  })

  it('has an exhaust vent over it on every side, as it has a light', () => {
    const p = point(put(island, 'hood', 'hood', 180, 120), 'v', 'exhaust-vent', 180, 120, 96)
    for (const name of four('Kitchen Island')) expect(drawn(p, name).utilityPoints.map((u) => [u.id, u.height / INCH, u.behind]), name).toEqual([['v', 96, false]])
  })

  it('has no Molding that something nearer hides, and one that shows in part under what is nearer', () => {
    const two = (high: number) => drawMolding(put(put(island, 'n', 'wall-cabinet', 180, 114, { angle: 180, height: 20 }), 's', 'wall-cabinet', 180, 126, { height: high }), 'crown', 'crown-molding', [at(195, 108), at(165, 108)])
    const crown = (high: number, side: string) => drawn(two(high), `Kitchen Island ${side}`).moldings
    expect(crown(40, 'C')).toEqual([])
    expect(crown(40, 'A')).toHaveLength(1)
    const [partly] = crown(21.5, 'C')
    expect(partly.near).toBeLessThan(drawn(two(21.5), 'Kitchen Island C').cabinets.find((c) => c.id === 's')!.near!)
  })

  it("counts what is over the Countertop's reach as over the group, and nothing further off", () => {
    const p = top(island, 't', 154, 100, 52, 60) // 22" past the south side
    const shown = (y: number) => ids(drawn(point(p, 'l', 'light', 180, y, 90), 'Kitchen Island A').utilityPoints)
    expect(shown(155)).toEqual(['l'])
    expect(shown(165)).toEqual([])
  })

  it('has a sink from where its Cabinet shows, and a faucet from everywhere', () => {
    const p = top(put(put(back, 'sink', 'sink', 180, 132), 'tap', 'faucet', 180, 122), 't', 154.5, 94.5, 52, 51)
    const over = (l: string) => ids(drawn(p, `Kitchen Island ${l}`).inCounter)
    expect(over('C')).toEqual(['sink', 'tap'])
    expect(over('A')).toEqual(['tap'])
  })

  it('has a Countertop on either side of a range set into it, from the front, and whole from the back', () => {
    const p = put(put(put(room, 'l', 'island', 150, 120), 'r', 'island', 228, 120), 'range', 'range', 189, 125)
    const round: Plan = { ...p, countertops: [{ id: 't', height: 36 * INCH, points: [[126, 102], [252, 102], [252, 138], [204, 138], [204, 112], [174, 112], [174, 138], [126, 138]].map(([x, y]) => at(x, y)) }] }
    const parts = (l: string) => drawn(round, `Kitchen Island ${l}`).countertops.map((t) => [t.left / INCH, t.right / INCH])
    expect(parts('C')).toEqual([[0, 48], [78, 126]])
    expect(parts('A')).toEqual([[0, 126]])
  })

  it('has no Wall face, note or Openings', () => {
    expect(drawn(island, 'Kitchen Island A')).toMatchObject({ islandGroup: true, note: undefined, openings: [], corners: [] })
  })
})

describe('the Utility Points of an Island Group', () => {
  const on = (p: Plan, id: string) => islandGroupElevations(p).flatMap((e) => drawingOf(p, e).utilityPoints.filter((u) => u.id === id).map((u) => [e.letter, u.behind]))

  it('are on the nearest side within 6", and there only', () => {
    expect(on(point(island, 'o', 'outlet', 204, 120, 20), 'o')).toEqual([['B', false]])
    expect(on(point(island, 'o', 'outlet', 202, 135, 20), 'o')).toEqual([['B', false]])
    expect(on(point(island, 'o', 'outlet', 160, 143, 20), 'o')).toEqual([['C', false]]) // 5" out from it
    expect(on(point(island, 'o', 'outlet', 160, 146, 20), 'o')).toEqual([])
  })

  it('are dashed further in, on the side the front of what they are in faces', () => {
    expect(on(point(island, 'd', 'drain', 180, 120, 18), 'd')).toEqual([['C', true]])
    expect(on(point(back, 'd', 'drain', 192, 109, 18), 'd')).toEqual([['A', true]]) // in the dishwasher
  })

  it('are on the nearest side with an Elevation where their own has none', () => {
    const p = peninsula(room, 2.25)
    expect(on(point(p, 'o', 'outlet', 174, 4, 20), 'o')).toEqual([['A', false]]) // 1 3/4" from the end at the Wall, 6" from the west side
    // Its front turned to the Wall, so a drain inside is on whichever side it is nearer.
    const turned: Plan = { ...p, cabinets: p.cabinets.map((c) => ({ ...c, angle: 180 })) }
    expect(on(point(turned, 'd', 'drain', 181, 50, 18), 'd')).toEqual([[islandGroupElevations(p).find((e) => e.angle === 270)!.letter, true]])
  })

  it('leave out one in a Cabinet attached to a Wall', () => {
    expect(on(point(peninsula(run, 26.25), 'd', 'drain', 180, 22, 18), 'd')).toEqual([])
  })

  it('leave out one in the Wall that a peninsula stands against', () => {
    expect(on(point(peninsula(room, 2.25), 'o', 'outlet', 180, 0, 44), 'o')).toEqual([])
  })
})

describe('the dimensions of an Island Group', () => {
  const four24 = [0, 1, 2, 3].reduce((p, i) => put(p, `c${i}`, 'base-cabinet', 144 + 24 * i, 120), room)
  const covered = top(four24, 't', 130.5, 106.5, 99, 27)
  const written = (p: Plan, name: string) => elevationLettering(drawn(p, name))

  it('run from end to end of what stands on the floor, with the reach of the Countertop past each end', () => {
    const { total, below, heights } = written(covered, 'Kitchen Island C')
    expect(total.figures.map((f) => f.text)).toEqual(['1 1/2"', '96"', '1 1/2"'])
    expect(below.figures.map((f) => f.text)).toEqual(['24"', '24"', '24"', '24"'])
    expect(heights.figures.map((f) => f.text)).toEqual(['36"'])
    expect(written(four24, 'Kitchen Island C').total.figures.map((f) => f.text)).toEqual(['96"'])
  })

  it('locate things from the end of the Cabinets', () => {
    const { labels, numbers } = written(point(covered, 'o', 'outlet', 142, 132, 20), 'Kitchen Island C')
    expect([...labels.map((l) => l.text), ...numbers.map((n) => n.says)]).toEqual(['Outlet 10" from left, 20" up'])
  })

  it('locate what is past the end of the Cabinets too', () => {
    const p = point(top(island, 't', 144, 102, 72, 36), 'l', 'light', 210, 120, 90)
    const { labels, numbers } = written(p, 'Kitchen Island C')
    expect([...labels.map((l) => l.text), ...numbers.map((n) => n.says)]).toEqual(['Light 54" from left, 90" up'])
    const before = written(point(top(island, 't', 132, 102, 72, 36), 'l', 'light', 150, 120, 90), 'Kitchen Island C')
    expect([...before.labels.map((l) => l.text), ...before.numbers.map((n) => n.says)]).toEqual(['Light 6" past the left end, 90" up'])
  })

  it('break at the edges you can see, and not behind something nearer', () => {
    const p = put(put(put(room, 'a', 'base-cabinet', 150, 132), 'b', 'base-cabinet', 174, 132), 'far', 'island', 186, 102)
    expect(written(p, 'Kitchen Island C').below.figures.map((f) => f.text)).toEqual(['24"', '24"', '24"'])
    const wide = put(put(room, 'near', 'base-cabinet', 180, 132), 'far', 'island', 180, 102, { width: 72 })
    expect(written(wide, 'Kitchen Island C').below.figures.map((f) => f.text)).toEqual(['24"', '24"', '24"'])
  })

  it('put the name of what is partly hidden where it shows', () => {
    const p = put(put(room, 'near', 'base-cabinet', 150, 132), 'far', 'base-cabinet', 165, 108)
    const far = written(p, 'Kitchen Island C').names.find((n) => n.id === 'far')!
    expect(far.left / INCH).toBeGreaterThanOrEqual(24)
  })
})

describe('the sides in the Project Packet', () => {
  const included = (p: Plan, overhang = 1.5) => islandGroupElevations(p).filter((e) => belongsInPacket(p, e, overhang * INCH)).map((e) => e.letter).join('')
  // Drawers and a dishwasher to the south, side by side, 48" by 24".
  const working = put(put(room, 'drawers', 'base-cabinet', 168, 120), 'dw', 'dishwasher', 192, 120)

  it('are those with drawers and a dishwasher, seating opposite, and an outlet at one end, but not the bare end', () => {
    const seating = top(working, 't', 154.5, 96, 51, 37.5) // 12" past the north side, 1 1/2" past the rest
    expect(included(point(seating, 'o', 'outlet', 204, 120, 20))).toBe('ABC')
  })

  it("are those with a Front or an Appliance's front, and not the backs and ends", () => {
    expect(included(island)).toBe('C')
    expect(included(back)).toBe('AC')
    expect(included(put(put(room, 'c', 'base-cabinet', 168, 120), 'dw', 'dishwasher', 192, 120, { angle: 180 }))).toBe('AC')
    expect(included(put(put(room, 'c', 'base-cabinet', 168, 120), 'dw', 'dishwasher', 192, 120, { angle: 270 }))).toBe('BC')
    expect(included(put(put(room, 'c', 'base-cabinet', 168, 120), 'dw', 'dishwasher', 192, 120, { angle: 90 }))).toBe('C') // its front is against the Cabinet
  })

  it('are not brought in by a light overhead alone, but are by a Utility Point of their own', () => {
    expect(included(point(island, 'l', 'light', 180, 120, 90))).toBe('C')
    expect(included(point(island, 'l', 'light', 180, 103, 20))).toBe('AC') // under the Countertop
    expect(included(point(island, 'o', 'outlet', 157, 120, 20))).toBe('CD')
  })

  it("go by whether the Countertop reaches further than the Project's Overhang", () => {
    const reaching = (north: number) => top(island, 't', 154.5, 102 - north, 51, north + 37.5)
    expect(included(reaching(1.5))).toBe('C')
    expect(included(reaching(3))).toBe('AC')
    expect(included(reaching(3), 3)).toBe('C')
    expect(included(reaching(3), 0)).toBe('ABCD')
  })

  it('are not brought in by a cooktop or hood, whichever way it is turned', () => {
    const turned = put(room, 'i', 'island', 180, 120, { angle: 90 })
    expect(included(put(put(turned, 'cook', 'cooktop', 180, 120), 'hood', 'hood', 180, 120))).toBe('D')
  })

  it('are not brought in by the usual Overhang of a Countertop over Cabinets of different depths', () => {
    const p = put(island, 'dw', 'dishwasher', 216, 126) // flush in front, 12" short of the back
    expect(included(top(p, 't', 154.5, 100.5, 75, 39))).toBe('C')
    expect(included(top(p, 't', 154.5, 90, 75, 49.5))).toBe('AC')
  })

  it('are measured from the side as a whole, where a group is not a plain rectangle', () => {
    // An L: 72" along the north, and 24" more at its west end, all facing south.
    const L = [[156, 108], [180, 108], [204, 108], [156, 132]].reduce((p, [x, y], i) => put(p, `c${i}`, 'base-cabinet', x, y, { angle: 180 }), room)
    const along = (points: number[][]): Plan => ({ ...L, countertops: [{ id: 't', height: 36 * INCH, points: points.map(([x, y]) => at(x, y)) }] })
    expect(included(along([[142.5, 94.5], [217.5, 94.5], [217.5, 121.5], [169.5, 121.5], [169.5, 145.5], [142.5, 145.5]]))).toBe('A')
    expect(included(along([[142.5, 94.5], [217.5, 94.5], [217.5, 145.5], [142.5, 145.5]]))).toBe('A') // square over the corner of the L
  })

  it('go by the Overhang the same on a group turned at an angle', () => {
    const turned = put(room, 'i', 'island', 180, 120, { angle: 30 })
    const corners = (reach: number) => [[-25.5, -18 - reach], [25.5, -18 - reach], [25.5, 19.5], [-25.5, 19.5]].map(([x, y]) => {
      const [cos, sin] = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6)]
      return { x: Math.round((180 + x * cos - y * sin) * INCH), y: Math.round((120 + x * sin + y * cos) * INCH) }
    })
    const covered = (reach: number): Plan => ({ ...turned, countertops: [{ id: 't', height: 36 * INCH, points: corners(reach) }] })
    expect(included(covered(1.5))).toHaveLength(1)
    expect(included(covered(12))).toHaveLength(2)
  })

  it('leave out the reach of a Countertop over what a peninsula stands against', () => {
    expect(names(joined)).toHaveLength(3)
    expect(included(joined)).toHaveLength(1)
  })

  it("are, of a Wall, those with something on them as before", () => {
    const p = attach(island, 'w', 'base-cabinet', 60, 14)
    expect(allElevations(p).filter((e) => belongsInPacket(p, e, 0)).map((e) => e.name)).toEqual(['Kitchen A', 'Kitchen Island C'])
  })
})

it("links a Wall to its own Elevations, and what is in an Island Group to all of the group's", () => {
  const p = attach(put(back, 'upper', 'wall-cabinet', 180, 120), 'w', 'base-cabinet', 60, 14)
  const linked = (id: string) => elevationsWith(p, id).map((e) => e.name)
  expect(linked('north')).toEqual(['Kitchen A'])
  for (const id of ['s1', 'panel', 'dw']) expect(linked(id), id).toEqual(four('Kitchen Island'))
  for (const id of ['w', 'upper']) expect(linked(id), id).toEqual([])
})

describe('all the Elevations of a plan', () => {
  it("have a Space's Island Groups after its Walls, and the Walls' as they were", () => {
    const two = put(drawSpace(island, 'y', rectangle(400, 0, 200, 200), 'Yard'), 'j', 'island', 500, 100)
    expect(allElevations(two).map((e) => e.name)).toEqual(['Kitchen A', 'Kitchen B', 'Kitchen C', 'Kitchen D', ...four('Kitchen Island'), ...four('Yard Island')])
    expect(elevations(island)).toEqual(elevations(room))
  })

  it('find the same side of a group on another plan, whichever of its Cabinets are left there', () => {
    const chosen = islandGroupElevations(back).find((e) => e.name === 'Kitchen Island C')!
    const fewer: Plan = { ...back, cabinets: back.cabinets.filter((c) => c.id !== 's1') }
    expect(sameElevation(allElevations(fewer), chosen)?.name).toBe('Kitchen Island C')
    expect(sameElevation(allElevations(room), chosen)).toBeUndefined()
    expect(sameElevation(allElevations(room), elevations(room)[1])?.name).toBe('Kitchen B')
  })

  it('keep a choice while the group still has the Cabinet and side it was made by', () => {
    const chosen = islandGroupElevations(island)[1]
    const more = put(island, 'c', 'base-cabinet', 216, 120)
    expect(findElevation(allElevations(more), chosen.id)).toMatchObject({ id: chosen.id, name: 'Kitchen Island B' })
    const merged: Plan = { ...more, cabinets: more.cabinets.toReversed() }
    expect(findElevation(allElevations(merged), chosen.id)?.name).toBe('Kitchen Island B')
    expect(findElevation(allElevations(room), chosen.id)).toBeUndefined()
    expect(findElevation(allElevations(room), 'north.r0')?.name).toBe('Kitchen A')
  })
})
