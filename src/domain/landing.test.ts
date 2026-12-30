import { describe, expect, it } from 'vitest'
import { acceptClearance, acceptedClearances, clearanceWarnings } from './clearance.ts'
import { createProject, drawCountertop, drawWall, editPlan, moveElement, placeElement, setBoxSize, setCountertopHeight, setOverhang, setWallHeight, type Box, type BoxKind, type BoxSize, type Pair, type Plan } from './project.ts'

const IN = 16
type Edit = (p: Plan) => Plan
// An item exactly there, in inches, as placing one snaps to the inch: turned 0 its front faces down the plan.
const put = (id: string, kind: BoxKind, x: number, y: number, width: number, size: BoxSize = {}): Edit => (p) => {
  const placed = setBoxSize(placeElement(p, id, kind, { x: 0, y: 0 }), id, { angle: 0, width: width * IN, ...size })
  const there = <T extends Box>(boxes: T[]) => boxes.map((b) => (b.id === id ? { ...b, position: { x: x * IN, y: y * IN } } : b))
  return { ...placed, cabinets: there(placed.cabinets), appliances: there(placed.appliances), fixtures: there(placed.fixtures) }
}
const top = (id: string, ...corners: Pair[]): Edit => (p) => drawCountertop(p, id, corners.map(([x, y]) => ({ x: x * IN, y: y * IN })))
const slab = (id: string, x0: number, y0: number, x1: number, y1: number) => top(id, [x0, y0], [x1, y0], [x1, y1], [x0, y1])
const project = (...edits: Edit[]) => editPlan(createProject('p', 'k'), 'existing', (p) => edits.reduce((q, edit) => edit(q), p))
const landings = (...edits: Edit[]) => clearanceWarnings(project(...edits)).flatMap((w) => (w.rule === 'landing-area' ? [w] : []))
// The lengths on the left and right, in inches, that the warning about the first item placed gives; undefined if it has none.
const said = (...edits: Edit[]) => landings(...edits).find((w) => /^landing-area:(r|s)$/.test(w.id))?.measurement.map((m) => m / IN)

// A run along the top of the plan, 24" deep from y = -12", its counter's edge at 13 1/2". The range is 30" wide with its middle at 0.
const range = put('r', 'range', 0, 1, 30)
const base = (id: string, from: number, to: number, size: BoxSize = {}) => put(id, 'base-cabinet', (from + to) / 2, 0, to - from, size)
const beside = (left: number, right: number) => [base('l', -15 - left, -15), base('c', 15, 15 + right)]

describe('too little landing area beside a range or cooktop', () => {
  it('is one warning with both lengths, marked on the short side', () => {
    expect(landings(range, ...beside(18, 9), put('f', 'fridge', 15 + 9 + 18, 3, 36))).toEqual([
      { id: 'landing-area:r', rule: 'landing-area', ids: ['r'], measurement: [18 * IN, 9 * IN], needs: [15 * IN, 12 * IN], at: { x: 19.5 * IN, y: 1 * IN } },
    ])
  })

  it('needs 15" on one side and 12" on the other, either way round', () => {
    expect(landings(range, ...beside(15, 12))).toEqual([])
    expect(landings(range, ...beside(12, 15))).toEqual([])
    expect(said(range, ...beside(12, 14))).toEqual([12, 14])
    expect(said(range, ...beside(40, 11.9375))).toEqual([40, 11.9375])
    expect(landings(put('i', 'island', 0, 0, 90, { depth: 36 * IN }), put('r', 'cooktop', 0, 0, 30))).toEqual([])
  })

  it('is marked on the item if both sides are short, and told as you stand facing it however it is turned', () => {
    expect(landings(range)).toMatchObject([{ measurement: [0, 0], at: { x: 0, y: 1 * IN } }])
    expect(landings(range, ...beside(9, 6))).toMatchObject([{ measurement: [9 * IN, 6 * IN], at: { x: 0, y: 1 * IN } }])
    const turned = (id: string, x: number, y: number, width: number, kind: BoxKind = 'base-cabinet') => put(id, kind, x, y, width, { angle: 90 })
    // Turned 90 its front faces left, so its left is up the plan.
    expect(said(turned('r', 0, 0, 30, 'range'), turned('a', 0, -24, 18), turned('b', 0, 19.5, 9))).toEqual([18, 9])
  })

  it('ends at a Tall Cabinet, a fridge, another range or cooktop, or a sink, drawn over or not', () => {
    for (const kind of ['tall-cabinet', 'fridge', 'range', 'cooktop', 'sink'] as const) {
      const row = [range, ...beside(18, 60), put('e', kind, 15 + 9 + 15, 0, 30)]
      expect(said(...row), kind).toEqual([18, 9])
      expect(said(...row, slab('t', 15, -12, 75, 13.5)), kind).toEqual([18, 9])
    }
    for (const kind of ['wall-cabinet', 'hood', 'microwave', 'faucet'] as const) expect(landings(range, ...beside(18, 60), put('e', kind, 39, 0, 30)), kind).toEqual([])
  })

  it('ends at a Wall, unless the counter can lie on it', () => {
    const across: Edit = (p) => drawWall(p, 'w', { x: 26 * IN, y: -60 * IN }, { x: 26 * IN, y: 60 * IN })
    const row = [range, ...beside(18, 10), base('d', 15 + 13, 60), slab('t', 15, -12, 60, 13.5), across]
    expect(said(...row)).toEqual([18, 8.75]) // the Wall is 4 1/2" thick
    expect(landings(...row, (p) => setWallHeight(p, 'w', 34 * IN))).toEqual([])
  })

  it('carries on past an End Panel or a gap of up to 3", which add nothing', () => {
    const past = (gap: number) => [range, base('l', -40, -15), base('c', 15 + gap, 15 + gap + 11)]
    expect(said(...past(3))).toEqual([25, 11])
    expect(said(...past(3.5))).toEqual([25, 0])
    const panel = put('p', 'base-end-panel', 15.375, 0, 0.75)
    const run = [range, base('l', -40, -15), panel, base('c', 15.75, 26.75)]
    expect(said(...run)).toEqual([25, 11])
    expect(said(...run, slab('t', 15, -12, 26.75, 13.5))).toEqual([25, 11])
    expect(said(range, base('l', -40, -15), put('p', 'tall-end-panel', 15.375, 0, 0.75), base('c', 15.75, 26.75))).toEqual([25, 11])
  })

  it('counts only counter at least 16" deep and 28" to 45" off the floor', () => {
    const drawn = (depth: number, height = 36) => said(range, base('l', -40, -15), base('c', 15, 40), slab('t', 15, 13.5 - depth, 40, 13.5), (p) => setCountertopHeight(p, 't', height * IN))
    expect(drawn(15)).toEqual([25, 0])
    expect(drawn(16)).toBeUndefined()
    expect([28, 45].map((h) => drawn(25.5, h))).toEqual([undefined, undefined])
    expect([27, 46].map((h) => drawn(25.5, h))).toEqual([[25, 0], [25, 0]])
    // A Cabinet with no Countertop counts with its Overhang, 1 1/2".
    const bare = (size: BoxSize) => said(range, base('l', -40, -15), base('c', 15, 40, size))
    expect(bare({ depth: 14 * IN })).toEqual([25, 0])
    expect(bare({ depth: 14.5 * IN })).toBeUndefined()
    expect(bare({ height: 46 * IN })).toEqual([25, 0])
  })

  it('counts a dishwasher, and counter between two items in full for both', () => {
    expect(landings(range, base('l', -40, -15), put('d', 'dishwasher', 27, 0, 24))).toEqual([])
    expect(landings(range, ...beside(15, 15), put('q', 'cooktop', 45, 0, 30), base('far', 60, 75))).toEqual([])
  })

  it('ends at an inside corner, however far the counter goes on around it', () => {
    // The run around the corner faces left, its counter's edge at x = 24".
    const around = put('b', 'base-cabinet', 37.5, 37.5, 48, { angle: 90 })
    expect(said(range, base('l', -40, -15), base('c', 15, 49.5), around)).toEqual([25, 9])
    const drawn = top('t', [15, -12], [49.5, -12], [49.5, 61.5], [24, 61.5], [24, 13.5], [15, 13.5])
    expect(said(range, base('l', -40, -15), base('c', 15, 49.5), around, drawn)).toEqual([25, 9])
  })

  it('ends at an inside corner though only a narrow Cabinet is around it', () => {
    for (const width of [9, 12, 24]) {
      const row = [range, base('l', -40, -15), base('c', 15, 49.5), put('b', 'base-cabinet', 37.5, 12 + width / 2, width, { angle: 90 })]
      expect(said(...row), `${width}" wide`).toEqual([25, 9])
      const end = 12 + width
      expect(said(...row, top('t', [15, -12], [49.5, -12], [49.5, end], [24, end], [24, 13.5], [15, 13.5])), `${width}" wide, drawn`).toEqual([25, 9])
    }
  })

  it('goes by the Overhang of the Project, however large', () => {
    const at = (overhang: number) => clearanceWarnings(setOverhang(project(range, ...beside(25, 25)), overhang * IN))
    for (const overhang of [0, 9, 12]) expect(at(overhang), `${overhang}"`).toEqual([])
  })

  it('is not ended by a deeper Cabinet in the same run', () => {
    expect(landings(range, base('l', -40, -15), base('c', 15, 21), base('d', 21, 45, { depth: 30 * IN }))).toEqual([])
  })

  it('is not short by rounding along a slanted Wall', () => {
    const turned = (id: string, kind: BoxKind, width: number) => put(id, kind, 0, 0, width, { angle: 30 })
    const at = (id: string, along: number): Edit => (p) => {
      const there = <T extends Box>(boxes: T[]) => boxes.map((b) => (b.id === id ? { ...b, position: { x: Math.round(along * IN * Math.cos(Math.PI / 6)), y: Math.round(along * IN * Math.sin(Math.PI / 6)) } } : b))
      return { ...p, cabinets: there(p.cabinets), appliances: there(p.appliances) }
    }
    for (let x = 0; x < 20; x++) expect(landings(turned('r', 'range', 30), at('r', x), turned('a', 'base-cabinet', 15), at('a', x - 22.5), turned('b', 'base-cabinet', 12), at('b', x + 21)), `at ${x}`).toEqual([])
  })
})

describe('too little landing area beside a sink', () => {
  // 33" wide in a Base Cabinet of 36", so 1 1/2" of counter each side is over that.
  const sink = (left: number, right: number) => [put('s', 'sink', 0, 0, 33), base('b', -18, 18), base('l', -16.5 - left, -18), base('c', 18, 16.5 + right)]

  it('needs 24" on one side and 18" on the other, either way round', () => {
    expect(landings(...sink(24, 18))).toEqual([])
    expect(landings(...sink(18, 24))).toEqual([])
    expect(landings(...sink(24, 17))).toMatchObject([{ measurement: [24 * IN, 17 * IN], needs: [24 * IN, 18 * IN], at: { x: 25 * IN, y: 0 } }])
    expect(said(...sink(23, 23))).toEqual([23, 23])
  })

  it('is the same with a Countertop drawn, and in an Island', () => {
    expect(landings(...sink(24, 18), slab('t', -40.5, -12, 34.5, 13.5))).toEqual([])
    expect(said(...sink(24, 17), slab('t', -40.5, -12, 33.5, 13.5))).toEqual([24, 17])
    const island = (width: number) => said(put('i', 'island', 0, 0, width, { depth: 36 * IN }), put('s', 'sink', 0, 4, 33))
    expect(island(79)).toBeUndefined()
    expect(island(60)).toEqual([15, 15]) // 13 1/2" and the Overhang at its end
  })

  it('carries on past a dishwasher or an End Panel beside it, but not a Tall Cabinet', () => {
    const beside = (...edits: Edit[]) => said(put('s', 'sink', 0, 0, 33), base('b', -16.5, 16.5), base('l', -40.5, -16.5), ...edits)
    expect(beside(put('d', 'dishwasher', 28.5, 0, 24))).toBeUndefined()
    const panel = put('p', 'base-end-panel', 16.875, 0, 0.75)
    expect(beside(panel, base('c', 17.25, 35.25))).toBeUndefined()
    expect(beside(put('t', 'tall-cabinet', 28.5, 0, 24))).toEqual([24, 0])
  })

  // The run around the corner faces left, its counter's edge at x = 16 1/2" + `gap`, and goes on for `beyond` past the first one's.
  const corner = (gap: number, beyond: number) => {
    const edge = 16.5 + gap
    return [put('s', 'sink', 0, 0, 33), base('b', -34.5, edge + 25.5), put('r', 'base-cabinet', edge + 13.5, 13.5 + beyond / 2, beyond, { angle: 90 })]
  }

  it('goes on around an inside corner for its 24" side, if 3" or more lie before it', () => {
    expect(said(...corner(6, 18))).toBeUndefined()
    expect(said(...corner(3, 21))).toBeUndefined()
    expect(said(...corner(2, 40))).toEqual([18, 2])
    expect(said(...corner(6, 17))).toEqual([18, 23])
    // The same the other way round.
    const mirrored = (gap: number) => [put('s', 'sink', 0, 0, 33), base('b', -(16.5 + gap + 25.5), 34.5), put('r', 'base-cabinet', -(16.5 + gap + 13.5), 13.5 + 9, 18, { angle: 270 })]
    expect(said(...mirrored(6))).toBeUndefined()
    expect(said(...mirrored(2))).toEqual([2, 18])
  })

  it('goes on around one with only a narrow Cabinet around it', () => {
    const around = (gap: number) => [put('s', 'sink', 0, 0, 33), base('b', -34.5, 16.5 + gap + 25.5), put('r', 'base-cabinet', 16.5 + gap + 13.5, 12 + 4.5, 9, { angle: 90 })]
    expect(said(...around(2))).toEqual([18, 2])
    for (const kind of ['fridge', 'tall-cabinet'] as const) expect(said(...around(17), put('f', kind, 16.5 + 17 + 13.5, 21 + 18, 36, { angle: 90 })), kind).toBeUndefined() // 17" and 7 1/2"
    expect(said(...around(16))).toEqual([18, 23.5])
  })

  it('goes on around one under a Countertop, and to what ends it there', () => {
    const drawn = top('t', [-34.5, -12], [48, -12], [48, 31.5], [22.5, 31.5], [22.5, 13.5], [-34.5, 13.5])
    expect(said(...corner(6, 18), drawn)).toBeUndefined()
    expect(said(...corner(6, 40), put('f', 'fridge', 37.5, 13.5 + 10 + 18, 36, { angle: 90 }))).toEqual([18, 16])
  })

  it('needs its 18" side straight', () => {
    const [, , around] = corner(6, 30)
    expect(said(put('s', 'sink', 0, 0, 33), base('b', -28.5, 48), around)).toEqual([12, 36])
    // Around a corner on both sides: only one of them can be the 24" side.
    const both = [put('s', 'sink', 0, 0, 33), base('b', -48, 48), around, put('q', 'base-cabinet', -36, 13.5 + 15, 30, { angle: 270 })]
    expect(landings(...both)).toMatchObject([{ measurement: [36 * IN, 6 * IN] }])
  })

  it('is told by the way the Cabinet it is in faces, since a sink looks the same turned round', () => {
    const flipped = put('s', 'sink', 0, 0, 33, { angle: 180 })
    const [, ...rest] = corner(6, 18)
    expect(said(flipped, ...rest)).toBeUndefined()
    expect(said(flipped, base('b', -34.5, 20))).toEqual([18, 3.5])
  })
})

describe('accepting one', () => {
  const doc = project(range, ...beside(18, 9))
  const accepted = acceptClearance(doc, 'landing-area:r', true)

  it('hides it until the length on either side changes, or that is undone', () => {
    expect(clearanceWarnings(accepted)).toEqual([])
    expect(acceptedClearances(accepted)).toHaveLength(1)
    expect(clearanceWarnings(acceptClearance(accepted, 'landing-area:r', false))).toHaveLength(1)
    const now = (...edits: Edit[]) => clearanceWarnings(editPlan(accepted, 'proposed', (p) => edits.reduce((q, edit) => edit(q), p))).map((w) => w.measurement)
    expect(now(base('more', -45, -33))).toEqual([[30 * IN, 9 * IN]])
    expect(now(base('more', 24, 25))).toEqual([[18 * IN, 10 * IN]])
    expect(now(...['r', 'l', 'c'].map((id): Edit => (p) => moveElement(p, id, { x: 0, y: 48 * IN })))).toEqual([])
  })
})
