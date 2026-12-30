import { INCH } from './length.ts'
import { boxCorner, COUNTER_HEIGHT, CORNERS, EPS, frame, inside, isEndPanel, projectOverhang, proposedPlan, topOfBox, UNDER_COUNTER, wallCorners, type Box, type BoxKind, type Pair, type Plan, type Point, type ProjectDocument } from './project.ts'

// What counter has to be to set things down on: this deep, and its top this far off the floor.
const DEPTH = 16 * INCH
const HEIGHTS: Pair = [28 * INCH, 45 * INCH]
const GAP = 3 * INCH // the widest that doesn't break it, and the least counter before an inside corner it goes on around
// How much further out than the item's own counter, past the Overhang, another reaches to make an inside corner with it by its shape alone,
// not just be a deeper one in the same run. Where a Cabinet turned a quarter from the run is under it, more than GAP is enough.
const STEP_OUT = 9 * INCH
const ACROSS = 48 * INCH // the furthest from an item's front to the edge of counter across from it
export const ENDS_IT: BoxKind[] = ['tall-cabinet', 'fridge', 'range', 'cooktop', 'sink']

// A Landing Area on one side of an item: how far it runs `straight` from it, and how far in all if it may go on `around` an inside corner.
export type LandingArea = { straight: number; around: number }

// The outlines of what counts, what ends it, the End Panels it carries on past, and what has a front, which tells which way a run goes: each
// reaching out at its front as far as a counter over it may, its first two corners being along its width.
type Outlines = { counters: Point[][]; ends: Point[][]; panels: Point[][]; fronts: Point[][] }

// A Countertop counts, or what one can lie on where none is drawn over its middle, with its Overhang: on all four sides of an Island.
// Only one whose top is at a height that `fits`, if given.
function outlines(doc: ProjectDocument, item: Box, fits: (top: number) => boolean = () => true): Outlines {
  const plan: Plan = proposedPlan(doc)
  const overhang = projectOverhang(doc)
  const usable = (top: number) => top >= HEIGHTS[0] && top <= HEIGHTS[1] && fits(top)
  const boxes = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].filter((b) => b.id !== item.id)
  const outline = (b: Box, face = 0, end = 0) => CORNERS.map((c) => boxCorner(b, c, { end, face: c[1] > 0 || end ? face : 0 }))
  const bare = boxes.filter((b) => UNDER_COUNTER.includes(b.kind) && !isEndPanel(b.kind) && usable(topOfBox(b)) && !plan.countertops.some((t) => inside(t.points, b.position)))
  return {
    counters: [...plan.countertops.filter((t) => usable(t.height)).map((t) => t.points), ...bare.map((b) => outline(b, overhang, b.kind === 'island' ? overhang : 0))],
    ends: [...plan.walls.filter((w) => (w.height ?? Infinity) > COUNTER_HEIGHT).map(wallCorners), ...boxes.filter((b) => ENDS_IT.includes(b.kind)).map((b) => outline(b))], // a counter can lie on a low Wall
    panels: boxes.filter((b) => isEndPanel(b.kind) && b.elevation < HEIGHTS[1]).map((b) => outline(b)),
    fronts: boxes.filter((b) => b.kind === 'base-cabinet' || b.kind === 'dishwasher').map((b) => outline(b, overhang + GAP)),
  }
}

// A point as `b` has it: x along its width, y out towards its front.
export const seenFrom = (b: Box, p: Point): Point => {
  const { along, across } = frame(b.position, b.angle, p)
  return { x: along, y: across }
}

// Where a line straight up and down at x crosses the edges of an outline.
export const crossings = (pts: Point[], x: number) => pts.flatMap((s, i) => {
  const t = pts[(i + 1) % pts.length]
  return s.x > x !== t.x > x ? [s.y + ((x - s.x) * (t.y - s.y)) / (t.x - s.x)] : []
})
// From where to where an outline runs, straight up or down at x.
function spansAt(pts: Point[], x: number): Pair[] {
  const ys = crossings(pts, x).sort((a, b) => a - b)
  return ys.flatMap((y, i): Pair[] => (i % 2 ? [[ys[i - 1], y]] : []))
}

const deep = ([from, to]: Pair) => to - from >= DEPTH - 0.5

// Those that overlap or touch, as one.
const joined = (spans: Pair[]) => [...spans].sort((a, b) => a[0] - b[0]).reduce<Pair[]>((all, [from, to]) => {
  const last = all.at(-1)
  return last && from <= last[1] + EPS ? [...all.slice(0, -1), [last[0], Math.max(last[1], to)]] : [...all, [from, to]]
}, [])

// The same outlines, each point placed by `to`.
function placed(o: Outlines, to: (p: Point) => Point): Outlines {
  const each = (all: Point[][]) => all.map((pts) => pts.map(to))
  return { counters: each(o.counters), ends: each(o.ends), panels: each(o.panels), fronts: each(o.fronts) }
}

// What there is `at` each x from the first of these bends to the last, in strips: what, from where and to where.
function* strips<T>(xs: number[], at: (x: number) => T): Generator<[T, number, number]> {
  const bends = [...xs].sort((a, b) => a - b)
  for (const [i, x1] of bends.slice(1).entries()) {
    const x0 = bends[i]
    if (x1 - x0 <= 0.02) continue
    const [first, last] = [at(x0 + 0.01), at(x1 - 0.01)]
    // Where one turns into the other, as at a slanted edge.
    let [from, to] = [x0, x1]
    while (first !== last && to - from > 0.1) {
      const mid = (from + to) / 2
      if (at(mid) === first) from = mid
      else to = mid
    }
    if (first === last) yield [first, x0, x1]
    else yield* [[first, x0, to], [last, to, x1]] as [T, number, number][]
  }
}

// How far counter runs along x from 0, its front at about y = `front` and what is in front of it further on; and where, if it ends at an inside corner.
function counterRun({ counters, ends, panels, fronts }: Outlines, front: number, overhang: number): { length: number; corner?: number } {
  const turned = fronts.filter(([p, q]) => Math.abs(q.y - p.y) > Math.abs(q.x - p.x))
  const at = (x: number): 'counter' | 'panel' | 'gap' | 'corner' | 'end' => {
    const spans = joined(counters.flatMap((pts) => spansAt(pts, x)))
    // On the counter whose front is at y, or against that front, where nobody can stand.
    const on = (all: Point[][], y: number) => all.some((pts) => spansAt(pts, x).some(([from, to]) => from < y + GAP - EPS && to > y - DEPTH + EPS))
    const near = spans.filter(([from, to]) => from <= front + GAP && to > front - DEPTH + EPS)
    const reach = Math.max(...near.map(([, to]) => to)) - front
    const aroundCorner = () => turned.some((pts) => spansAt(pts, x).some(([, to]) => to > front + GAP))
    if (reach > STEP_OUT + overhang || (reach > GAP && aroundCorner())) return on(ends, front) ? 'end' : 'corner'
    const counter = near.find(deep)
    if (counter && on(ends, counter[1])) return 'end'
    return on(panels, front) ? 'panel' : counter ? 'counter' : 'gap'
  }
  const bends = [0, ...[...counters, ...ends, ...panels, ...turned].flat().map((p) => p.x).filter((x) => x > 0)]
  let length = 0
  let gap = 0
  for (const [what, start, end] of strips(bends, at)) {
    if (what === 'corner') return { length, corner: start }
    if (what === 'end') return { length }
    if (what === 'counter') [length, gap] = [length + end - start, 0]
    if (what === 'gap') gap += end - start
    if (gap > GAP + EPS) return { length }
  }
  return { length }
}

// The Landing Areas on the left and right of an item, as you stand facing it.
export function landingAreas(doc: ProjectDocument, item: Box): [LandingArea, LandingArea] {
  const all = outlines(doc, item)
  const overhang = projectOverhang(doc)
  const side = (way: 1 | -1): LandingArea => {
    const beside = placed(all, (p) => {
      const { x, y } = seenFrom(item, p)
      return { x: way * x - item.width / 2, y }
    })
    // The front of the counter a sink or cooktop is in, or the item's own, or that of the counter beside it if the item is deeper, as a fridge is.
    const host = joined(beside.counters.flatMap((pts) => spansAt(pts, -item.width / 2))).find(([from, to]) => from <= 0 && to >= 0)
    const own = item.depth / 2
    const starts = [0, ...beside.counters.flat().map((p) => p.x).filter((x) => x > 0 && x <= GAP + EPS)].sort((a, b) => a - b)
    const [next] = starts.flatMap((x) => joined(beside.counters.flatMap((pts) => spansAt(pts, x + 0.02))).filter(([from, to]) => from < own && to > -own + EPS))
    const front = host?.[1] ?? Math.min(own, next?.[1] ?? own)
    const { length, corner } = counterRun(beside, front, overhang)
    const beyond = corner !== undefined && length >= GAP ? counterRun(placed(beside, ({ x, y }) => ({ x: y - front, y: corner - x })), 0, overhang).length : 0
    return { straight: Math.round(length), around: Math.round(length + beyond) }
  }
  return [side(-1), side(1)]
}

// The most counter in one run within an item's width, of what is counter `at` each x; `all` is every outline that tells.
function longestWithin(item: Box, all: Point[][], at: (x: number) => boolean): number {
  const half = item.width / 2
  let [longest, length, gap] = [0, 0, 0]
  for (const [counter, start, end] of strips([-half, half, ...all.flat().map((p) => p.x).filter((x) => x > -half && x < half)], at)) {
    if (counter) [length, gap] = [(gap > GAP + EPS ? 0 : length) + end - start, 0]
    else gap += end - start
    longest = Math.max(longest, length)
  }
  return Math.round(longest)
}

// How much of an item's width has counter across from it, near enough and with none of `standing`, nor a Wall, between.
export function landingAcross(doc: ProjectDocument, item: Box, standing: Box[]): number {
  const { counters, ends } = placed(outlines(doc, item), (p) => seenFrom(item, p))
  // What a counter can lie on may stick out from under it.
  const between = [
    ...proposedPlan(doc).walls.map((w) => ({ pts: wallCorners(w), under: false })),
    ...standing.filter((b) => b.id !== item.id).map((b) => ({ pts: CORNERS.map((c) => boxCorner(b, c)), under: UNDER_COUNTER.includes(b.kind) })),
  ].map(({ pts, under }) => ({ pts: pts.map((p) => seenFrom(item, p)), under }))
  const furthest = item.depth / 2 + ACROSS + (item.angle % 90 ? EPS : 0.5)
  return longestWithin(item, [...counters, ...ends, ...between.map((b) => b.pts)], (x) => {
    const counter = joined(counters.flatMap((pts) => spansAt(pts, x))).find(([from]) => from > 0)
    if (!counter || !deep(counter) || counter[0] > furthest) return false
    const [edge] = counter
    return !ends.some((pts) => spansAt(pts, x).some(([from, to]) => from < edge + DEPTH - EPS && to > edge + EPS))
      && !between.some(({ pts, under }) => spansAt(pts, x).some(([from, to]) => from > 0 && from < edge - EPS && !(under && to > edge + EPS)))
  })
}

// How much of an item's width has counter running over or under it, however deep.
export function landingOver(doc: ProjectDocument, item: Box): number {
  const { counters, ends } = placed(outlines(doc, item, (top) => top <= item.elevation + EPS || top >= topOfBox(item) - EPS), (p) => seenFrom(item, p))
  const onIt = ([from, to]: Pair) => Math.min(to, item.depth / 2) - Math.max(from, -item.depth / 2) > GAP
  return longestWithin(item, [...counters, ...ends], (x) =>
    joined(counters.flatMap((pts) => spansAt(pts, x))).some(onIt) && !ends.some((pts) => spansAt(pts, x).some(onIt)))
}
