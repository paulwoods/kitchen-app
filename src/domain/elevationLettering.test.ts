import { describe, expect, it } from 'vitest'
import { elevationLettering } from './elevationLettering.ts'
import { elevationDrawing, elevations, elevationsOf } from './elevations.ts'
import { setFrontLayout, setFrontRow } from './fronts.ts'
import { INCH } from './length.ts'
import { createProject, drawMolding, drawSpace, placeElement, setBoxSize, setCeilingHeight, type Plan } from './project.ts'
import { centeredWall } from './testWalls.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
type Kind = Parameters<typeof placeElement>[2]
// A room with 144" between the faces of its north Wall, whose left end is at x = 0.
const room = drawSpace(
  ([['north', -2, 0, 146, 0], ['east', 146, 0, 146, 122], ['south', 146, 122, -2, 122], ['west', -2, 122, -2, 0]] as const).reduce<Plan>((p, [id, x, y, x2, y2]) => {
    return centeredWall(p, id, at(x, y), at(x2, y2), 4 * INCH)
  }, createProject('p', 'k').existingPlan),
  'k', [at(-2, 0), at(146, 0), at(146, 122), at(-2, 122)], 'Kitchen',
)
// Something on the north Wall with its left side at `left`, `width` wide.
const put = (p: Plan, id: string, kind: Kind, left: number, width: number, y = 14): Plan => {
  const placed = setBoxSize(placeElement(p, id, kind, at(left + width / 2, y)), id, { width: width * INCH })
  // Exactly there, wherever it snapped to.
  const there = <B extends Plan['cabinets'][number] | Plan['appliances'][number]>(b: B): B =>
    b.id === id ? { ...b, position: { ...b.position, x: (left + width / 2) * INCH }, ...(b.wall && { wall: { ...b.wall, along: (left + width / 2) * INCH } }) } : b
  return {
    ...placed, cabinets: placed.cabinets.map(there), appliances: placed.appliances.map(there),
    openings: placed.openings.map((o) => (o.id === id ? { ...o, width: width * INCH, offset: left * INCH } : o)),
  }
}
const point = (p: Plan, id: string, kind: Kind, x: number, height: number, y = 3): Plan => {
  const q = placeElement(p, id, kind, at(x, y))
  return { ...q, utilityPoints: q.utilityPoints.map((u) => (u.id === id ? { ...u, height: height * INCH } : u)) }
}
const lettered = (p: Plan, wall = 'north') => elevationLettering(elevationDrawing(p, elevationsOf(p, wall)[0]))
const says = (figures: { text: string }[]) => figures.map((f) => f.text)
const rows = (p: Plan) => {
  const { above, below, total } = lettered(p)
  return { above: says(above.figures), below: says(below.figures), total: says(total.figures) }
}

describe('the widths on an Elevation', () => {
  const run = put(put(put(room, 'a', 'base-cabinet', 0, 24), 'b', 'base-cabinet', 24, 30), 'c', 'base-cabinet', 54, 36)

  it('are those of the items and gaps in each of two rows, with the whole width once', () => {
    const p = put(put(put(run, 'l', 'wall-cabinet', 0, 30, 8), 'win', 'window', 33, 36, 0), 'r', 'wall-cabinet', 72, 18, 8)
    expect(rows(p)).toEqual({ below: ['24"', '30"', '36"', '54"'], above: ['30"', '3"', '36"', '3"', '18"', '54"'], total: ['144"'] })
  })

  it('have a fridge and a door in both rows, and a window only in the upper one', () => {
    const p = put(put(put(room, 'fridge', 'fridge', 0, 36, 17), 'door', 'door', 50, 32, 0), 'win', 'window', 100, 40, 0)
    expect(rows(p)).toMatchObject({ below: ['36"', '14"', '32"', '62"'], above: ['36"', '14"', '32"', '18"', '40"', '4"'] })
  })

  it('are not broken by a wall oven in a Tall Cabinet, a sink, a faucet, a cooktop or a Molding', () => {
    const plain = put(run, 'tall', 'tall-cabinet', 100, 33)
    const full = put(put(put(put(plain, 'oven', 'wall-oven', 101.5, 30), 'sink', 'sink', 56, 32, 15), 'tap', 'faucet', 70, 2, 5), 'top', 'cooktop', 24, 30)
    const crowned = drawMolding(full, 'm', 'crown-molding', [at(98, 26), at(135, 26)])
    expect(rows(crowned)).toEqual(rows(plain))
    expect(rows(plain).above).toEqual(['100"', '33"', '11"'])
  })

  it('have a figure for a corner outline, and for what stands in it once', () => {
    const p = placeElement(put(room, 'n', 'base-cabinet', 24, 24), 'w', 'base-cabinet', at(12, 15))
    const west = { ...p, cabinets: p.cabinets.map((c) => (c.id === 'w' ? { ...c, position: at(12, 14), angle: 270, wall: { wallId: 'west', side: 1 as const, along: 108 * INCH } } : c)) }
    expect(rows(west).below).toEqual(['24"', '24"', '96"'])
  })

  it('have only the whole width where nothing breaks a row', () => {
    expect(rows(room)).toEqual({ above: [], below: [], total: ['144"'] })
    expect(rows(run).above).toEqual([])
  })

  it('stay clear of each other where they are wider than what they measure', () => {
    const p = put(put(put(put(run, 'p1', 'base-end-panel', 90, 0.75), 'p2', 'base-end-panel', 90.75, 0.75), 'p3', 'base-end-panel', 91.5, 0.75), 'd', 'base-cabinet', 93, 24)
    const { figures } = lettered(p).below
    expect(says(figures)).toEqual(['24"', '30"', '36"', '3/4"', '3/4"', '3/4"', '3/4"', '24"', '27"'])
    apart(figures)
  })
})

type Room = { left: number; right: number; bottom: number; top: number; text: string }
const apart = (texts: Room[]) => {
  const clashes = texts.flatMap((a, i) => texts.slice(i + 1).filter((b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 0.01 && Math.min(a.top, b.top) - Math.max(a.bottom, b.bottom) > 0.01).map((b) => `${a.text} / ${b.text}`))
  expect(clashes).toEqual([])
}

describe('the heights on an Elevation', () => {
  const measured = setCeilingHeight(room, 'k', 100 * INCH)
  const heights = (p: Plan) => says(lettered(p).heights.figures)

  it('are each height once, from the floor, lowest first', () => {
    const p = put(put(put(put(put(measured, 'base', 'base-cabinet', 0, 24), 'l', 'wall-cabinet', 0, 24, 8), 'r', 'wall-cabinet', 60, 24, 8), 'tall', 'tall-cabinet', 110, 24), 'win', 'window', 26, 30, 0)
    const top = { ...p, countertops: [{ id: 't', points: [at(0, 2), at(25, 2), at(25, 27), at(0, 27)], height: 36 * INCH }] }
    expect(heights(top)).toEqual(['36"', '54"', '84"', '100"']) // the window's sill is level with the Countertop, and its top with the Cabinets'
  })

  it('have the top of a floor-standing Appliance, the bottom and top of a hung one, and the top of a Molding and a door', () => {
    const p = put(put(put(measured, 'fridge', 'fridge', 0, 36, 17), 'hood', 'hood', 40, 30, 12), 'door', 'door', 100, 32, 0)
    expect(heights(p)).toEqual(['66"', '70"', '80"', '84"', '100"'])
    const crowned = drawMolding(put(measured, 'w', 'wall-cabinet', 0, 30, 8), 'm', 'crown-molding', [at(0, 14), at(30, 14)])
    expect(heights(crowned)).toEqual(['54"', '84"', '87"', '100"'])
  })

  it('say "not measured" for a guessed Wall height, with no figure', () => {
    expect(heights(room)).toEqual(['not measured'])
  })

  it('leave out a sink, a cooktop and what is in the corner, and stay clear of each other', () => {
    const p = put(put(put(measured, 'base', 'base-cabinet', 0, 36), 'sink', 'sink', 1, 33, 15), 'w', 'wall-cabinet', 60, 30, 8)
    const close = setBoxSize(put(p, 'v', 'wall-cabinet', 100, 30, 8), 'v', { elevation: 55 * INCH })
    expect(heights(close)).toEqual(['54"', '55"', '84"', '85"', '100"'])
    apart(lettered(close).heights.figures)
  })
})

describe('what locates Utility Points, sinks and cooktops on an Elevation', () => {
  const base = put(room, 'base', 'base-cabinet', 36, 36)
  const all = (p: Plan, wall?: string) => {
    const { names, labels, numbers } = lettered(p, wall)
    apart([...names, ...labels, ...numbers])
    return { labels: says(labels), list: numbers.map((n) => `${n.text} ${n.says}`) }
  }

  it("is a label with the center's distance from the left end and its height", () => {
    expect(all(point(room, 'o', 'outlet', 42, 44)).labels).toEqual(['Outlet 42" from left, 44" up'])
    expect(all(put(room, 'top', 'cooktop', 40, 30)).labels).toEqual([])
    expect(all(put(base, 'top', 'cooktop', 40, 30)).labels).toEqual(['Cooktop 55" from left, 36" up'])
  })

  it("measures from that side's own left on the Wall's other side", () => {
    const p = point(centeredWall(room, 'middle', at(72, 0), at(72, 62)), 'o', 'switch', 72, 48, 22)
    const [one, other] = elevationsOf(p, 'middle').map((e) => elevationLettering(elevationDrawing(p, e)).labels[0].text)
    const from = [one, other].map((t) => Number(/Switch ([\d]+)/.exec(t)![1]))
    expect(from.toSorted((a, b) => a - b)).toEqual([20, 40]) // from the north Wall's face, and from the free end
  })

  it('is a number, and a line in the list, for a drain and two supplies under one sink', () => {
    const p = point(point(point(put(base, 'sink', 'sink', 38, 32, 15), 'hot', 'water-supply', 48, 20), 'cold', 'water-supply', 60, 20), 'drain', 'drain', 54, 18, 16)
    const { labels, list } = all(p)
    expect(labels).toEqual([])
    expect(list).toEqual(['1 Water supply 48" from left, 20" up', '2 Sink 54" from left, 27" up', '3 Drain 54" from left, 18" up', '4 Water supply 60" from left, 20" up'])
  })

  it('stays a label for those with room, and is numbered only where they crowd', () => {
    const p = point(point(point(room, 'a', 'outlet', 20, 44), 'b', 'outlet', 100, 44), 'c', 'switch', 106, 48)
    const { labels, list } = all(p)
    expect(labels).toEqual(['Outlet 20" from left, 44" up'])
    expect(list).toEqual(['1 Outlet 100" from left, 44" up', '2 Switch 106" from left, 48" up'])
  })

  it('keeps clear even of those in the same place, at either end and at the floor', () => {
    const p = [[72, 44], [72, 44], [72, 45], [1, 30], [143, 30], [72, 0], [20, 96]].reduce((q, [x, h], i) => point(q, `u${i}`, 'outlet', x, h), base)
    const { labels, list } = all(p)
    expect(labels.length + list.length).toBe(7)
    expect(list.length).toBeGreaterThanOrEqual(3)
  })
})

it("keeps a Cabinet's name out of the hole of an Oven opening, unless it has no other row", () => {
  const room = centeredWall(createProject('p', 'k').existingPlan, 'w', { x: 0, y: 0 }, { x: 200 * INCH, y: 0 })
  const tall = setFrontLayout(placeElement(room, 'c', 'tall-cabinet', { x: 100 * INCH, y: 15 * INCH }), 'c', 'single-oven')
  const up = (p: Plan) => {
    const n = elevationLettering(elevationDrawing(p, elevationsOf(p, 'w')[0])).names.find((n) => n.id === 'c')!
    return (n.bottom + n.top) / 2 / INCH
  }
  expect(up(tall)).toBe(75) // in the doors, from 66" to 84"
  expect(up(setFrontRow(setFrontLayout(tall, 'c', 'doors'), 'c', 0, { kind: 'oven' }))).toBe(42)
})

it('keeps the widths clear of heights that are bunched at the top of the Wall', () => {
  const plan = setCeilingHeight(room, 'k', 97 * INCH)
  const panels = [84, 90, 91, 92, 93, 94, 95, 96].map((top, i) => ({ id: `p${i}`, name: 'Panel', kind: 'tall-end-panel' as const, left: i * 12, right: (i + 1) * 12, bottom: 0, top: top * INCH }))
  const { above, heights } = elevationLettering({ ...elevationDrawing(plan, elevations(plan)[0]), endPanels: panels })
  expect(heights.figures).toHaveLength(9)
  apart([...above.figures, ...heights.figures])
})

it('letters every Elevation of a room without the dimensions running into the drawing', () => {
  for (const e of elevations(room)) {
    const { above, below, total, heights, extent } = elevationLettering(elevationDrawing(room, e))
    expect(total.at).toBeLessThanOrEqual(below.at)
    expect(below.at).toBeLessThan(0)
    expect(above.at).toBeGreaterThan(96 * INCH)
    expect(heights.at).toBeLessThan(0)
    for (const f of [...total.figures, ...heights.figures]) expect([f.left > extent.left, f.right < extent.right, f.bottom > extent.bottom, f.top < extent.top]).toEqual([true, true, true, true])
  }
})

describe('what a Backsplash says on an Elevation', () => {
  const splash = (p: Plan, id: string, left: number, width: number, height = 18, material?: string): Plan =>
    ({ ...p, backsplashes: [...p.backsplashes, { id, wallId: 'north', side: 1, offset: left * INCH, width: width * INCH, elevation: 36 * INCH, height: height * INCH, material }] })
  const written = (p: Plan) => {
    const all = lettered(p)
    apart([...all.names, ...all.labels, ...all.numbers])
    return { ...all, label: (id: string) => all.labels.find((l) => l.id === id) }
  }

  it('is its material, if it has one, and its height, each on its own', () => {
    const { label } = written(splash(splash(room, 'low', 0, 60, 18, 'Zellige'), 'high', 60, 36, 48))
    expect(label('low')!.lines).toEqual(['Zellige', '18" high'])
    expect(label('high')!.lines).toEqual(['Backsplash', '48" high'])
    expect(label('low')!.right).toBeLessThanOrEqual(60 * INCH)
    expect(label('high')!.left).toBeGreaterThanOrEqual(60 * INCH)
  })

  it('is on one line where it is too low for two', () => {
    expect(written(splash(room, 'b', 0, 100, 4, 'Quartz')).label('b')!.lines).toEqual(['Quartz, 4" high'])
  })

  it('is clear of a window that cuts it, what stands in front, and what else is written, none of which moves for it', () => {
    const plain = point(point(put(put(put(put(room, 'win', 'window', 40, 36, 0), 'range', 'range', 90, 30), 'hood', 'hood', 90, 30, 12), 'base', 'base-cabinet', 0, 36), 'o', 'outlet', 20, 44), 's', 'switch', 82, 46)
    const p = splash(plain, 'b', 0, 144, 18, 'Tile')
    const before = lettered(plain)
    const after = written(p)
    expect(after.names).toEqual(before.names)
    expect(after.labels.filter((l) => l.id !== 'b')).toEqual(before.labels)
    expect(after.numbers.filter((n) => n.id !== 'b')).toEqual(before.numbers)
    const said = after.label('b')!
    const { openings, cabinets, appliances } = elevationDrawing(p, elevationsOf(p, 'north')[0])
    apart([said, ...[...openings, ...cabinets, ...appliances].map((a) => ({ ...a, text: a.name }))])
  })

  it('is a number, and in the list, where there is no room for it', () => {
    const { labels, numbers } = written(splash(room, 'b', 10, 12, 18, 'Handmade zellige'))
    expect(labels).toEqual([])
    expect(numbers.map((n) => [n.text, n.says])).toEqual([['1', 'Backsplash, Handmade zellige, 18" high']])
    expect([numbers[0].left >= 10 * INCH, numbers[0].right <= 22 * INCH]).toEqual([true, true])
  })

  it('has its number where it shows, though it is too low to hold one', () => {
    const { numbers } = written(splash(put(room, 'fridge', 'fridge', 0, 36, 17), 'b', 0, 120, 3))
    expect(numbers).toHaveLength(1)
    expect([numbers[0].left >= 36 * INCH, numbers[0].right <= 120 * INCH]).toEqual([true, true])
  })

  it('is nothing where something hides all of it', () => {
    const { labels, numbers } = written(splash(put(room, 'fridge', 'fridge', 0, 36, 17), 'b', 2, 30))
    expect([labels, numbers]).toEqual([[], []])
  })
})
