import type { ElevationDrawing } from './elevations.ts'
import { formatLength, INCH } from './length.ts'
import { SIZE, textWidth } from './lettering.ts'

// What is written on an Elevation and where it goes: names, dimensions, what locates its Utility Points, sinks and
// cooktops, and what its Backsplashes are. Places are as in an ElevationDrawing: from the left end, and off the floor.

export type Area = { left: number; right: number; bottom: number; top: number }
type Text = Area & { text: string } // one line of lettering, in the middle of the room it takes
export type Name = Text & { id: string; scale: number; turned: boolean }
export type Label = Area & { id: string; text: string; lines: string[] }
export type Numbered = Text & { id: string; says: string }
export type Figure = Text & { of: number } // of: the place on its line that it belongs to
export type DimensionLine = { at: number; ticks: number[]; figures: Figure[] }

export const MARK = 3 * INCH // the radius of a Utility Point's mark: small, as several often stand close together
const ROW = SIZE * 1.2 // a line of lettering's height
const PAD = INCH // between lettering and what it is beside
const JOINT = 1 // how far things that only touch can overlap, being placed to the nearest 1/16"
const AWAY = 5 * INCH // from the drawing out to a line of dimensions, or from one line's figures to the next line
const MARGIN = 3 * INCH // round it all
const LOW = 36 * INCH // the lower row of widths has what starts below this
const HIGH = 48 * INCH // and the upper one what ends above this
const FLOOR: Area = { left: -Infinity, right: Infinity, bottom: -PAD, top: PAD } // its line is too heavy to read a number on

const about = (x: number, y: number, width: number, height: number): Area => ({ left: x - width / 2, right: x + width / 2, bottom: y - height / 2, top: y + height / 2 })
const line = (text: string, x: number, y: number): Text => ({ text, ...about(x, y, textWidth(text, SIZE), ROW) })
const middle = (a: Area) => ({ x: (a.left + a.right) / 2, y: (a.bottom + a.top) / 2 })
const overlap = (a: Area, b: Area) => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.top, b.top) > Math.max(a.bottom, b.bottom)
const reachOf = (all: Area[]): Area => ({
  left: Math.min(...all.map((a) => a.left)), right: Math.max(...all.map((a) => a.right)), bottom: Math.min(...all.map((a) => a.bottom)), top: Math.max(...all.map((a) => a.top)),
})

// All that is drawn over the Wall and its Backsplashes, but for Utility Points.
const inFront = (d: ElevationDrawing): Area[] => [...d.openings, ...d.cabinets, ...d.endPanels, ...d.appliances, ...d.countertops, ...d.inCounter, ...d.moldings, ...d.corners]

export function elevationLettering(d: ElevationDrawing) {
  const marks = d.utilityPoints.map((u) => ({ ...u, ...about(u.at, u.height, MARK * 2, MARK * 2) }))
  const located = withBacksplashes(d, marks, locate(d, marks, namesOn(d, marks)))
  const all = reachOf([
    { left: 0, right: d.width, bottom: 0, top: d.height },
    ...d.backsplashes, ...inFront(d), ...marks, ...located.names, ...located.labels, ...located.numbers,
  ])
  const rows = widthRows(d)
  const heights = heightLine(heightsOn(d), all.left - AWAY)
  // Clear of the heights too, whose figures can reach past the ends of the Wall where many are close together.
  const above = widthLine(rows.above, Math.max(all.top + AWAY, ...heights.figures.map((f) => f.top)), 1)
  const below = widthLine(rows.below, Math.min(all.bottom - AWAY, ...heights.figures.map((f) => f.bottom)), -1)
  const lowest = Math.min(all.bottom, ...below.figures.map((f) => f.bottom))
  const total = widthLine(wholeWidth(d), lowest - (below.figures.length ? PAD : AWAY), -1)
  const written = reachOf([all, ...[above, below, total, heights].flatMap((l) => l.figures)])
  const extent: Area = { left: written.left - MARGIN, right: written.right + MARGIN, bottom: written.bottom - MARGIN, top: written.top + MARGIN }
  return { ...located, above, below, total, heights, extent, reach: all }
}

// Names

// Each name in the middle of the clearest part of what it names, not in the dark hole of an Oven opening if there is another row.
function namesOn(d: ElevationDrawing, marks: Area[]): Name[] {
  const boxes = [...d.cabinets, ...d.endPanels, ...d.appliances]
  const nearer = (a: Near) => boxes.filter((b) => isNearer(b, a))
  const rowsOf = (c: ElevationDrawing['cabinets'][number]) => c.rows.filter((r) => r.kind !== 'oven')
  return [
    ...d.openings.map((o) => name(o, o)),
    ...d.cabinets.map((c) => ({ c, over: nearer(c) })).map(({ c, over }) => name(widestClear(c, over), clearest(c, rowsOf(c).length ? rowsOf(c) : [c], [...d.appliances, ...d.countertops, ...d.inCounter, ...marks, ...over]))),
    ...d.appliances.map((a) => ({ a, over: nearer(a) })).map(({ a, over }) => name(widestClear(a, over), clearest(a, [a], [...d.inCounter, ...marks, ...over]))),
    ...d.inCounter.map((b) => (b.kind === 'faucet' ? { id: b.id, scale: 1, turned: false, ...line(b.name, middle(b).x, b.top + ROW / 2) } : name(b, b))), // a faucet is too narrow to have its name in it
  ]
}

// On an Elevation where some things stand in front of others.
type Near = Area & { near?: number }
const isNearer = (a: Near, b: Near) => (a.near ?? 0) > (b.near ?? 0) + JOINT

// The widest part of something that nothing `over` it reaches into at any height, or all of it if there is none.
function widestClear<A extends Area>(of: A, over: Area[]): A {
  const parts = over.filter((o) => o.bottom < of.top && o.top > of.bottom).reduce(
    (all, o) => all.flatMap((p) => (o.left >= p.right || o.right <= p.left ? [p] : [{ ...p, right: o.left }, { ...p, left: o.right }].filter((q) => q.right - q.left > JOINT))), [of])
  return parts.length ? parts.reduce((a, b) => (b.right - b.left > a.right - a.left ? b : a)) : of
}

// Level if it fits across, else upright, and smaller if neither way has room.
function name(of: Area & { id: string; name: string }, room: Area): Name {
  const long = textWidth(of.name, SIZE) * 1.1
  const [across, up] = [of.right - of.left, room.top - room.bottom]
  const turned = long > across && up > across
  const scale = Math.max(0, Math.min(1, (turned ? up : across) / long, (turned ? across : up) / SIZE))
  const [width, height] = [textWidth(of.name, SIZE) * scale, SIZE * scale]
  return { id: of.id, text: of.name, scale, turned, ...about(middle(of).x, middle(room).y, turned ? height : width, turned ? width : height) }
}

// The tallest stretch of any of the `rows` of something that is clear of what is drawn `over` it: where its name goes. With
// none high enough for a name, the tallest row.
function clearest(of: Area, rows: Pick<Area, 'bottom' | 'top'>[], over: Area[]): Area {
  const high = (a: Pick<Area, 'bottom' | 'top'>) => a.top - a.bottom
  const tallest = (areas: typeof rows) => areas.reduce<Area>((a, b) => (high(b) > high(a) ? { ...of, bottom: b.bottom, top: b.top } : a), { ...of, top: of.bottom })
  const cover = over.filter((o) => o.left < of.right && o.right > of.left)
  const clear = tallest(cover.reduce((parts, o) => parts.flatMap((p) => (o.top <= p.bottom || o.bottom >= p.top ? [p] : [{ ...p, top: Math.min(p.top, o.bottom) }, { ...p, bottom: Math.max(p.bottom, o.top) }])), rows))
  return high(clear) >= SIZE ? clear : tallest(rows)
}

// What locates Utility Points, sinks and cooktops

// A label beside each that has room for one. Where two would run into each other, or one has no room, a number on the
// drawing and what the label would say in a list, from left to right. A sink or cooktop with a label needs no name in it.
function locate(d: ElevationDrawing, marks: (Area & ElevationDrawing['utilityPoints'][number])[], names: Name[]) {
  const boxes = d.inCounter.filter((b) => b.kind !== 'faucet').map((b) => ({ ...b, at: middle(b).x, height: b.bottom, mark: false }))
  const items = [...marks.map((u) => ({ ...u, mark: true })), ...boxes]
    .filter((i) => d.islandGroup || (i.at >= -JOINT && i.at <= d.width + JOINT)) // one past the end of a Wall is located on the next Elevation
    .map((i) => {
      const along = i.at < -JOINT ? `${formatLength(-i.at)} past the left end` : `${formatLength(Math.max(0, i.at))} from left`
      const lines = [i.name, `${along}, ${formatLength(i.height)} up`]
      return { ...i, lines, text: lines.join(' '), spots: labelSpots(i, lines, d) }
    })
    .sort((a, b) => a.at - b.at || b.height - a.height)
  type Item = (typeof items)[number]

  // Those whose labels, where they would go first, run into each other or each other's marks are all numbered alike.
  const crowds = (a: Item, b: Item) => a !== b && (!a.spots.length || !b.spots.length ? overlap(a, b) : overlap(a.spots[0], b.spots[0]) || overlap(a.spots[0], b) || overlap(b.spots[0], a))
  const inTheWay: (Area & { id: string })[] = [...marks, ...d.inCounter]
  const spotted = items.filter((a) => !items.some((b) => crowds(a, b))).flatMap((item) => {
    const spot = item.spots.find((s) => ![...inTheWay, ...names.filter((n) => n.id !== item.id)].some((o) => overlap(s, o)))
    return spot ? [{ item, spot }] : []
  })
  const placed = spotted.filter((a) => !spotted.some((b) => a !== b && overlap(a.spot, b.spot)))
  const labels = placed.map(({ item, spot }): Label => ({ id: item.id, text: item.text, lines: item.lines, ...spot }))
  const labelled = new Set(labels.map((l) => l.id))
  const kept = names.filter((n) => !labelled.has(n.id))

  const numbers: Numbered[] = []
  items.filter((i) => !labelled.has(i.id)).forEach((item, i) => {
    const text = String(i + 1)
    const others = [...inTheWay.filter((o) => o.id !== item.id), ...kept, ...labels, ...numbers, FLOOR]
    numbers.push({ id: item.id, says: item.text, ...numberSpot(item, text, others) })
  })
  return { names: kept, labels, numbers }
}

// Where a label can go, best first: under what it locates, over it, or to either side, no further out than the Wall.
function labelSpots(item: Area, lines: string[], { width, height }: ElevationDrawing): Area[] {
  const [w, h] = [Math.max(...lines.map((l) => textWidth(l, SIZE))), ROW * lines.length]
  if (w > width) return []
  const { x, y } = middle(item)
  const level = Math.max(w / 2, Math.min(width - w / 2, x))
  return [about(level, item.bottom - h / 2, w, h), about(level, item.top + h / 2, w, h), about(item.right + PAD + w / 2, y, w, h), about(item.left - PAD - w / 2, y, w, h)]
    .filter((s) => s.left >= 0 && s.right <= width && s.bottom >= 0 && s.top <= height)
}

// The nearest place for a number that is clear of the `others`: at the ends of a sink or cooktop, or else round the item, going out.
function numberSpot(item: Area & { mark: boolean }, text: string, others: Area[]): Text {
  const { x, y } = middle(item)
  const half = textWidth(text, SIZE) / 2
  const inside = item.mark ? [] : [line(text, item.left + PAD + half, y), line(text, item.right - PAD - half, y)]
  const round = (out: number) => {
    const [dx, dy] = [(item.right - item.left) / 2 + half + out, (item.top - item.bottom) / 2 + ROW / 2 + out]
    return [[0, -dy], [0, dy], [dx, 0], [-dx, 0], [dx, -dy], [-dx, -dy], [dx, dy], [-dx, dy]].map(([a, b]) => line(text, x + a, y + b))
  }
  const clear = (spots: Text[]) => spots.find((s) => !others.some((o) => overlap(s, o)))
  let spot = clear(inside)
  for (let out = 0; !spot; out += ROW / 4) spot = clear(round(out)) // there is always room far enough out
  return spot
}

// Backsplashes

// What each one is of and its height, on a part of it that shows and clear of all the other lettering, which is placed
// first and doesn't move for it. One with no room for that is numbered after the rest,
// and one that nothing shows of says nothing.
function withBacksplashes(d: ElevationDrawing, marks: Area[], { names, labels, numbers }: ReturnType<typeof locate>): ReturnType<typeof locate> {
  const hiding = inFront(d)
  const over = [...hiding, ...marks, ...names, ...labels, ...numbers]
  const all = d.backsplashes.filter((b) => spotOn(b, JOINT, JOINT, hiding)).map((b) => {
    const [what, high] = [b.material ?? b.name, `${formatLength(b.top - b.bottom)} high`]
    const label = [[what, high], [`${what}, ${high}`]].flatMap((lines): Label[] => {
      const spot = spotOn(b, Math.max(...lines.map((l) => textWidth(l, SIZE))), lines.length > 1 ? ROW * lines.length : SIZE, over)
      return spot ? [{ id: b.id, text: lines.join(' '), lines, ...spot }] : []
    })[0]
    return { b, label, says: `${b.name}${b.material ? `, ${b.material}` : ''}, ${high}` }
  })
  const allLabels = [...labels, ...all.flatMap(({ label }) => label ?? [])]
  const allNumbers = [...numbers]
  for (const { b, says } of all.filter((a) => !a.label).sort((a, c) => a.b.left - c.b.left)) {
    const text = String(allNumbers.length + 1)
    const others = [...over, ...allLabels, ...allNumbers]
    const spot = spotOn(b, textWidth(text, SIZE), SIZE, others)
    allNumbers.push({ id: b.id, says, ...(spot ? { text, ...spot } : numberSpot({ ...widestClear<Area>(b, hiding), mark: false }, text, [...marks, ...names, ...allLabels, ...allNumbers, FLOOR])) })
  }
  return { names, labels: allLabels, numbers: allNumbers }
}

// The place nearest the middle of an area for something `w` wide and `h` high to be on it and clear of what is `over` it, if there is one.
function spotOn(area: Area, w: number, h: number, over: Area[]): Area | undefined {
  const near = over.filter((o) => overlap(area, o))
  const { x, y } = middle(area)
  const xs = [x, ...[area.right, ...near.map((o) => o.left)].map((v) => v - PAD - w / 2), ...[area.left, ...near.map((o) => o.right)].map((v) => v + PAD + w / 2)]
  const ys = [y, ...[area.top, ...near.map((o) => o.bottom)].map((v) => v - h / 2), ...[area.bottom, ...near.map((o) => o.top)].map((v) => v + h / 2)]
  return xs.flatMap((x) => ys.map((y) => about(x, y, w, h)))
    .filter((s) => s.left >= area.left && s.right <= area.right && s.bottom >= area.bottom && s.top <= area.top && !near.some((o) => overlap(s, o)))
    .map((s) => ({ s, away: Math.hypot(middle(s).x - x, middle(s).y - y) }))
    .reduce<{ s?: Area; away: number }>((a, b) => (b.away < a.away ? b : a), { away: Infinity }).s
}

// Dimensions

// Where each row of widths is broken, from one end to the other: at both sides of what is in it. What is within something
// else's width breaks nothing. A row that nothing breaks is empty, as the whole width says it all.
function widthRows(d: ElevationDrawing): { below: number[]; above: number[] } {
  const items = [...d.cabinets, ...d.endPanels, ...d.appliances, ...d.corners]
  const windows = d.openings.filter((o) => o.kind === 'window')
  const others = d.openings.filter((o) => o.kind !== 'window')
  const cuts = (all: Near[]) => {
    const spans = all.map((a) => ({ ...a, left: Math.max(0, a.left), right: Math.min(d.width, a.right) })).filter((s) => s.right > s.left)
    const isSeen = (s: Near) => (x: number) => !spans.some((o) => isNearer(o, s) && o.left < x - JOINT && o.right > x + JOINT)
    const outer = spans.filter((s, i) => !spans.some((o, j) => i !== j && !isNearer(s, o) && o.left <= s.left + JOINT && o.right >= s.right - JOINT && (o.right - o.left > s.right - s.left || j < i)))
    const inner = outer.flatMap((s) => [s.left, s.right].filter(isSeen(s))).filter((c) => c > JOINT && c < d.width - JOINT).sort((a, b) => a - b)
    const apart = inner.reduce<number[]>((kept, c) => (kept.length && c - kept.at(-1)! <= JOINT ? kept : [...kept, c]), [])
    return apart.length ? [0, ...apart, d.width] : []
  }
  return { below: cuts([...items, ...others].filter((a) => a.bottom < LOW)), above: cuts([...items, ...others, ...windows].filter((a) => a.top > HIGH)) }
}

// The whole width, and past either end of an Island Group how far its Countertop reaches.
function wholeWidth(d: ElevationDrawing): number[] {
  const tops = d.islandGroup ? d.countertops : []
  const [left, right] = [Math.min(0, ...tops.map((t) => t.left)), Math.max(d.width, ...tops.map((t) => t.right))]
  return [...(left < -JOINT ? [left] : []), 0, d.width, ...(right > d.width + JOINT ? [right] : [])]
}

// A row of widths `at` a height, its figures on the side `out` of it. Those too narrow for their figure have it on a second
// line further out, moved along to clear each other.
function widthLine(cuts: number[], at: number, out: 1 | -1): DimensionLine {
  const parts = cuts.slice(1).map((to, i) => ({ of: (cuts[i] + to) / 2, room: to - cuts[i], text: formatLength(to - cuts[i]) }))
  const wide = (p: (typeof parts)[number]) => textWidth(p.text, SIZE) + PAD <= p.room
  const narrow = parts.filter((p) => !wide(p))
  const moved = spread(narrow.map((p) => ({ at: p.of, size: textWidth(p.text, SIZE) + PAD })))
  const figures = parts.map((p): Figure => ({
    of: p.of, ...(wide(p) || cuts.length === 2 ? line(p.text, p.of, at + out * (PAD / 2 + ROW / 2)) : line(p.text, moved[narrow.indexOf(p)], at + out * (PAD + ROW * 1.5))),
  }))
  return { at, ticks: cuts, figures }
}

// Each height that matters once, lowest first. A Wall whose height is a guess has no figure.
function heightsOn(d: ElevationDrawing): { of: number; text: string }[] {
  const both = (a: Area) => [a.bottom, a.top]
  const measured = [
    ...d.countertops.map((t) => t.top),
    ...[...d.cabinets, ...d.endPanels].filter((c) => c.kind !== 'base-cabinet' && c.kind !== 'base-end-panel').flatMap(both),
    ...d.appliances.flatMap(both),
    ...d.moldings.map((m) => m.top),
    ...d.openings.flatMap((o) => (o.kind === 'window' ? both(o) : [o.top])),
    ...(d.note === undefined && !d.islandGroup ? [d.height] : []),
  ].filter((h) => h > 0) // what stands on the floor has only a top
  return [
    ...[...new Set(measured)].map((of) => ({ of, text: formatLength(of) })),
    ...(d.note === undefined ? [] : [{ of: d.height, text: 'not measured' }]),
  ].sort((a, b) => a.of - b.of)
}

function heightLine(heights: { of: number; text: string }[], at: number): DimensionLine {
  const places = spread(heights.map((h) => ({ at: h.of, size: ROW })))
  return { at, ticks: [0, ...heights.map((h) => h.of)], figures: heights.map((h, i) => ({ of: h.of, ...line(h.text, at - 3 * PAD - textWidth(h.text, SIZE) / 2, places[i]) })) }
}

// Places as near as can be to where each wants to be, in order, with room for the `size` of each: those that would run into
// each other move apart about their middle.
function spread(wants: { at: number; size: number }[]): number[] {
  type Group = { start: number; size: number; count: number } // several side by side, from `start`
  const groups: (Group & { sum: number })[] = []
  for (const { at, size } of wants) {
    let next = { start: at - size / 2, size, count: 1, sum: at - size / 2 } // sum: of where each would have its group start
    for (let last = groups.at(-1); last && last.start + last.size > next.start; last = groups.at(-1)) {
      groups.pop()
      const [count, sum] = [last.count + next.count, last.sum + next.sum - next.count * last.size]
      next = { start: sum / count, size: last.size + next.size, count, sum }
    }
    groups.push(next)
  }
  const starts = groups.flatMap((g) => Array.from({ length: g.count }, (_, i) => ({ g, first: i === 0 })))
  let edge = 0
  return wants.map(({ size }, i) => {
    if (starts[i].first) edge = starts[i].g.start
    edge += size
    return edge - size / 2
  })
}
