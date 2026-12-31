import { describe, expect, it } from 'vitest'
import { changePlan } from './changes.ts'
import { INCH } from './length.ts'
import { lettering } from './lettering.ts'
import { printLayout } from './print.ts'
import { createProject, deleteElement, drawFlooring, drawMolding, drawSpace, editPlan, moveElement, placeElement, proposedPlan, replaceElement, restoreElement, setBoxName, setBoxSize, setCeilingHeight, type BoxKind, type BoxSize, type Plan } from './project.ts'

const EMPTY = createProject('p', 'k').existingPlan
type Item = { kind: BoxKind; name?: string; x?: number; y?: number; w?: number; d?: number; off?: number; angle?: number }
// A plan of free-standing items, sizes in inches, each with its kind's own unless given; `id`s are their keys.
const planOf = (items: Record<string, Item>, plan: Plan = EMPTY) =>
  Object.entries(items).reduce((p, [id, { kind, name, x = 0, y = 0, w, d, off, angle }]) => {
    const size: BoxSize = Object.fromEntries(Object.entries({ width: w, depth: d, elevation: off }).flatMap(([k, v]) => (v === undefined ? [] : [[k, v * INCH]])))
    const placed = setBoxSize(placeElement(p, id, kind, { x: 0, y: 0 }), id, { ...size, ...(angle !== undefined && { angle }) })
    const key = (['cabinets', 'appliances', 'fixtures'] as const).find((k) => placed[k].some((b) => b.id === id))!
    const there = { ...placed, [key]: placed[key].map((b) => (b.id === id ? { ...b, position: { x: x * INCH, y: y * INCH } } : b)) }
    return name ? setBoxName(there, id, name) : there
  }, plan)
// Each text as "text @ x, y", in inches, in the order it is drawn.
const inches = (v: number) => Math.round((v / INCH) * 100) / 100 || 0
const read = (plan: Plan) => lettering(plan).map((t) => `${t.text} @ ${inches(t.position.x)}, ${inches(t.position.y)}`)
const texts = (plan: Plan) => lettering(plan).map((t) => t.text)
const at = (plan: Plan, text: string) => {
  const found = lettering(plan).filter((t) => t.text === text)
  expect(found, text).toHaveLength(1)
  return { x: inches(found[0].position.x), y: inches(found[0].position.y), angle: found[0].angle }
}

// The issue's example: a 24" deep drawer base, its middle at 0, so its front at 12", and two 12" deep Cabinets over its back.
const stack = (angle = 0): Record<string, Item> => {
  const [x, y] = { 0: [0, -6], 90: [6, 0], 180: [0, 6], 270: [-6, 0] }[angle]!
  return {
    top: { kind: 'wall-cabinet', name: 'W2112', w: 21, off: 81, x, y, angle },
    mid: { kind: 'wall-cabinet', name: 'W2127', w: 21, off: 54, x, y, angle },
    base: { kind: 'base-cabinet', name: 'DB21-3', w: 21, angle },
  }
}

describe('lettering', () => {
  it('puts a lone item\'s width just inside its front and its name just past it', () => {
    expect(read(planOf({ b: { kind: 'base-cabinet' } }))).toEqual(['24" @ 0, 9', 'Base @ 0, 15'])
  })

  it("tells an item's width from the text after a name, with how far it measures", () => {
    const plan = planOf({ b: { kind: 'base-cabinet', w: 36 }, s: { kind: 'sink' } })
    expect(lettering(plan).map((t) => [t.text, t.measures])).toEqual([['36"', 36 * INCH], ['Base', undefined], ['Sink 33"', undefined]])
  })

  it('centres the width in an item too shallow to hold it by its front', () => {
    expect(at(planOf({ b: { kind: 'wall-cabinet', d: 5 } }), '30"')).toMatchObject({ y: 0 })
  })

  it('stacks names from the lowest item out, with one width when all match', () => {
    expect(read(planOf(stack()))).toEqual(['21" @ 0, 9', 'DB21-3 @ 0, 15', 'W2127 @ 0, 19.5', 'W2112 @ 0, 24'])
  })

  it.each([
    [0, 0, { x: 0, y: 1 }], [90, 90, { x: -1, y: 0 }], [180, 0, { x: 0, y: -1 }], [270, 270, { x: 1, y: 0 }],
  ])('puts the lowest name nearest the front of a stack facing %i°, never upside down', (angle, turned, out) => {
    const plan = planOf(stack(angle))
    for (const [text, off] of [['21"', 9], ['DB21-3', 15], ['W2127', 19.5], ['W2112', 24]] as const)
      expect(at(plan, text)).toEqual({ x: out.x * off || 0, y: out.y * off || 0, angle: turned })
  })

  it('turns with an item at any angle, but never upside down', () => {
    const turn = (angle: number) => at(planOf({ i: { kind: 'island', angle } }), 'Island').angle
    expect([45, 135, 225, 315].map(turn)).toEqual([45, 315, 45, 315])
  })

  it('writes a different width after the name', () => {
    expect(read(planOf({ b: { kind: 'base-cabinet', w: 36 }, s: { kind: 'sink' } }))).toEqual(['36" @ 0, 9', 'Base @ 0, 15', 'Sink 33" @ 0, 19.5'])
  })

  it("always writes a Faucet's width after its name, out from the front of what it stands on", () => {
    const sink = planOf({ b: { kind: 'base-cabinet', w: 36, angle: 180 }, s: { kind: 'sink', angle: 180 }, f: { kind: 'faucet', y: 8 } })
    expect(at(sink, 'Faucet 2"')).toEqual({ x: 0, y: -24, angle: 0 })
    expect(texts(planOf({ f: { kind: 'faucet' } }))).toEqual(['Faucet 2"'])
    expect(texts(planOf({ b: { kind: 'base-cabinet', w: 2 }, f: { kind: 'faucet' } }))).toContain('Faucet 2"')
  })

  it('keeps a Wall Cabinet over two Base Cabinets centred on itself, a row beyond both names', () => {
    const plan = planOf({ a: { kind: 'base-cabinet', name: 'B24' }, b: { kind: 'base-cabinet', name: 'B18', w: 18, x: 21 }, w: { kind: 'wall-cabinet', name: 'W3030', x: 9, y: -6 } })
    expect(read(plan)).toEqual(['24" @ 0, 9', '18" @ 21, 9', 'B24 @ 0, 15', 'B18 @ 21, 15', 'W3030 30" @ 9, 19.5'])
  })

  it('leaves out a width only if it is that of every bottom item under it', () => {
    const over = (w: number) => texts(planOf({ a: { kind: 'base-cabinet' }, b: { kind: 'base-cabinet', w, x: 12 + w / 2 }, w: { kind: 'wall-cabinet', w: 24, x: 12, y: -6 } }))
    expect(over(24)).toContain('Wall')
    expect(over(18)).toContain('Wall 24"')
  })

  it('does not stack items that only touch', () => {
    expect(texts(planOf({ a: { kind: 'base-cabinet' }, w: { kind: 'wall-cabinet', w: 24, x: 24 } }))).toEqual(['24"', '24"', 'Base', 'Wall'])
  })

  it('moves a long name out a row rather than print it over the one beside it', () => {
    const [a, b] = ['Everyday plates', 'Baking supplies']
    const plan = planOf({ a: { kind: 'base-cabinet', name: a, w: 12 }, b: { kind: 'base-cabinet', name: b, w: 12, x: 12 } })
    expect([at(plan, a), at(plan, b)]).toMatchObject([{ x: 0, y: 15 }, { x: 12, y: 19.5 }])
  })

  it('draws a name over another run at a corner, moving out only to clear its lettering', () => {
    // `side` faces right, its front at x = 12; `back` stands behind its end, facing into it.
    const corner = (w: number) => planOf({ side: { kind: 'base-cabinet', name: 'B24', w, angle: 270 }, back: { kind: 'base-cabinet', name: 'B12', w: 12, x: 8, y: -12 - w / 2 } })
    expect(at(corner(24), 'B12')).toMatchObject({ x: 8, y: -9 }) // over `side`, clear of its width
    expect(at(corner(12), 'B12')).toMatchObject({ x: 8, y: 6 }) // -3 and 1.5 are on the width
  })

  it('does not push a name past the front of an item under it that faces another way', () => {
    const plan = planOf({ side: { kind: 'base-cabinet', w: 48, angle: 270 }, w: { kind: 'wall-cabinet', name: 'W', w: 12, x: -6, y: -18 } })
    expect(at(plan, 'W 12"')).toMatchObject({ x: -6, y: -9 })
  })

  it('keeps the order of items at one height through every edit', () => {
    const plan = planOf({ a: { kind: 'wall-cabinet', name: 'A' }, b: { kind: 'wall-cabinet', name: 'B' } })
    for (const p of [plan, setBoxSize(plan, 'a', { height: 400 }), setBoxSize(plan, 'b', { depth: 100 }), setBoxName(setBoxName(plan, 'a', 'Z'), 'a', 'A')])
      expect(texts(p)).toEqual(['30"', 'A', 'B'])
  })

  it('keeps that order when one is deleted and restored, or replaced', () => {
    const existingPlan = planOf({ a: { kind: 'wall-cabinet', name: 'A' }, b: { kind: 'wall-cabinet', name: 'B' } })
    const restored = restoreElement(editPlan({ ...createProject('p', 'k'), existingPlan }, 'proposed', (p) => deleteElement(p, 'a')), 'a')
    expect(texts(proposedPlan(restored))).toEqual(['30"', 'A', 'B'])
    expect(texts(replaceElement(existingPlan, 'a', 'z'))).toEqual(['30"', 'A', 'B'])
  })

  it('clears the labels of Spaces and Flooring', () => {
    const around = [{ x: -100, y: -85 }, { x: 100, y: -85 }, { x: 100, y: 115 }, { x: -100, y: 115 }].map((q) => ({ x: q.x * INCH, y: q.y * INCH })) // its middle at 0, 15
    const base = planOf({ b: { kind: 'base-cabinet' } })
    expect(at(drawFlooring(base, 'f', around, 'Oak'), 'Base').y).toBeGreaterThan(18)
    const spaced = drawSpace(planOf({ b: { kind: 'base-cabinet', y: -10 } }), 's', around, 'Kitchen')
    expect(at(spaced, 'Base')).toMatchObject({ y: 5 }) // the name alone is lower down
    expect(at(setCeilingHeight(spaced, 's', 96 * INCH), 'Base').y).not.toBe(5) // its lines are above the middle
  })

  it('gives End Panels and moldings none, nor counts them as under anything', () => {
    expect(texts(planOf({ e: { kind: 'base-end-panel' }, w: { kind: 'wall-cabinet' } }, drawMolding(EMPTY, 'm', 'crown-molding', [{ x: -15 * INCH, y: 0 }, { x: 15 * INCH, y: 0 }])))).toEqual(['30"', 'Wall'])
  })
})

describe('lettering on the Change Plan', () => {
  // Each text of the Change Plan, as `read` gives it, a ghost's marked; the current ones must be as on the Proposed Plan.
  const change = (existingPlan: Plan, edit: (p: Plan) => Plan) => {
    const doc = editPlan({ ...createProject('p', 'k'), existingPlan }, 'proposed', edit)
    const { plan, marks } = changePlan(doc)
    const all = lettering(plan, marks).map((t) => ({ ghost: marks.get(t.id)?.includes('ghost'), line: `${t.text} @ ${inches(t.position.x)}, ${inches(t.position.y)}` }))
    expect(all.filter((t) => !t.ghost).map((t) => t.line)).toEqual(read(proposedPlan(doc)))
    return all.map((t) => (t.ghost ? `ghost ${t.line}` : t.line))
  }
  const base = (more: Partial<Item> = {}): Item => ({ kind: 'base-cabinet', name: 'B24', ...more })
  const wall = (more: Partial<Item> = {}): Item => ({ kind: 'wall-cabinet', name: 'W2430', w: 24, y: -6, ...more })
  const widen = (p: Plan) => setBoxName(setBoxSize(replaceElement(p, 'b', 'n'), 'n', { width: 27 * INCH }), 'n', 'B27')

  it('puts a replaced Cabinet beyond its replacement', () => {
    expect(change(planOf({ b: base() }), widen)).toEqual(['27" @ 0, 9', 'B27 @ 0, 15', 'ghost B24 24" @ 0, 19.5'])
  })

  it('puts it beyond the Wall Cabinet above, too', () => {
    expect(change(planOf({ b: base(), w: wall() }), widen)).toEqual(['27" @ 0, 9', 'B27 @ 0, 15', 'W2430 24" @ 0, 19.5', 'ghost B24 24" @ 0, 24'])
  })

  it("leaves out a ghost's width if it is that of the current one at the bottom", () => {
    expect(change(planOf({ b: base() }), (p) => setBoxName(replaceElement(p, 'b', 'n'), 'n', 'DB24'))).toEqual(['24" @ 0, 9', 'DB24 @ 0, 15', 'ghost B24 @ 0, 19.5'])
  })

  it('letters a removed stack as the Existing Plan does', () => {
    const plan = planOf({ b: base(), w: wall(), n: wall({ name: 'W2130', w: 21, off: 90 }) })
    expect(change(plan, (p) => ['b', 'w', 'n'].reduce(deleteElement, p))).toEqual(read(plan).map((t) => `ghost ${t}`))
  })

  it('puts a removed stack beyond what replaces its bottom, lowest first', () => {
    const plan = planOf({ b: base(), w: wall() })
    expect(change(plan, (p) => widen(deleteElement(p, 'w')))).toEqual(['27" @ 0, 9', 'B27 @ 0, 15', 'ghost B24 24" @ 0, 19.5', 'ghost W2430 24" @ 0, 24'])
  })

  it("leaves out a ghost's width if it is that of the ghost under it, whatever is new there", () => {
    const plan = planOf({ b: base(), w: wall() })
    const gone = (p: Plan) => deleteElement(deleteElement(p, 'b'), 'w')
    const island = planOf({ i: { kind: 'island', w: 60, d: 24, y: 18 } }).cabinets[0]
    expect(change(plan, (p) => ({ ...gone(p), cabinets: [island] })).slice(-2).map((t) => t.split(' @')[0])).toEqual(['ghost B24 24"', 'ghost W2430'])
  })

  it('puts the old place of one moved a little beyond its new one, and lets one moved clear stand alone', () => {
    const plan = planOf({ b: base() })
    const by = (x: number) => change(plan, (p) => moveElement(p, 'b', { x: x * INCH, y: 0 }))
    expect(by(6)).toEqual(['24" @ 6, 9', 'B24 @ 6, 15', 'ghost B24 @ 0, 19.5'])
    expect(by(60)).toEqual(['24" @ 60, 9', 'ghost 24" @ 0, 9', 'B24 @ 60, 15', 'ghost B24 @ 0, 15'])
  })

  it('moves a ghost out to clear the names of current ones beside it, whichever is lower', () => {
    const plan = planOf({ a: base({ name: 'Everyday plates', w: 12 }), b: base({ name: 'Baking supplies', w: 12, x: 12, off: 1 }) })
    expect(change(plan, (p) => deleteElement(p, 'a'))).toEqual(['12" @ 12, 9', 'ghost 12" @ 0, 9', 'Baking supplies @ 12, 15', 'ghost Everyday plates @ 0, 19.5'])
  })

  it("moves only ghosts to clear a removed Flooring's label", () => {
    const around = [{ x: -100, y: -85 }, { x: 100, y: -85 }, { x: 100, y: 115 }, { x: -100, y: 115 }].map((q) => ({ x: q.x * INCH, y: q.y * INCH })) // its middle at 0, 15
    const plan = drawFlooring(planOf({ b: base() }), 'f', around, 'Oak')
    expect(change(plan, (p) => deleteElement(p, 'f'))).toEqual(['24" @ 0, 9', 'B24 @ 0, 15'])
    expect(change(plan, (p) => deleteElement(deleteElement(p, 'f'), 'b'))).toEqual(read(plan).map((t) => `ghost ${t}`))
  })

  it("prints a ghost's name at the edge of the plan whole", () => {
    const plan = planOf({ b: base({ d: 1 }), ...Object.fromEntries([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [`w${n}`, wall({ y: 0, d: 1, off: 50 + n })])) })
    const { plan: drawn, marks } = changePlan(editPlan({ ...createProject('p', 'k'), existingPlan: plan }, 'proposed', widen))
    const { view } = printLayout(drawn, marks)
    const lowest = lettering(drawn, marks).find((t) => marks.get(t.id)?.includes('ghost'))!
    expect(view.y + view.h).toBeCloseTo(lowest.position.y + lowest.depth / 2) // so the plan would end nearer without it
  })

  it("turns a replaced Faucet's name with the Sink it stood on, not with the new Faucet", () => {
    const plan = planOf({ s: { kind: 'sink', angle: 180 }, f: { kind: 'faucet', y: 8 } })
    const texts = change(plan, (p) => replaceElement(p, 'f', 'n'))
    expect(texts.slice(-2)).toEqual(['Faucet 2" @ 0, -18.5', 'ghost Faucet 2" @ 0, -23'])
  })
})

it('prints names at the edge of the plan whole', () => {
  const name = 'The very long name of a small Cabinet that stands at the edge of the plan, going on and on well past the margin'
  const plan = planOf({ b: { kind: 'base-cabinet', name } })
  const { view } = printLayout(plan)
  const { position, width } = lettering(plan).find((t) => t.text === name)!
  expect(view.x).toBeLessThanOrEqual(position.x - width / 2)
  expect(view.x + view.w).toBeGreaterThanOrEqual(position.x + width / 2)
})
