import { INCH } from './length.ts'
import { boxCorner, COUNTER_HEIGHT, CORNERS, EPS, frame, inside, isEndPanel, projectOverhang, proposedPlan, topOfBox, UNDER_COUNTER, wallCorners, type Box, type BoxKind, type Pair, type Plan, type Point, type ProjectDocument } from './project.ts'

// What counter has to be to set things down on: this deep, and its top this far off the floor.
const DEPTH = 16 * INCH
const HEIGHTS: Pair = [28 * INCH, 45 * INCH]
const GAP = 3 * INCH // the widest that doesn't break it, and the least counter before an inside corner it goes on around
// How much further out than the item's own counter, past the Overhang, another reaches to make an inside corner with it by its shape alone,
// not just be a deeper one in the same run. Where a Cabinet turned a quarter from the run is under it, more than GAP is enough.
const STEP_OUT = 9 * INCH
const ENDS_IT: BoxKind[] = ['tall-cabinet', 'fridge', 'range', 'cooktop', 'sink']

// A Landing Area on one side of an item: how far it runs `straight` from it, and how far in all if it may go on `around` an inside corner.
export type LandingArea = { straight: number; around: number }

// The outlines of what counts, what ends it, the End Panels it carries on past, and what has a front, which tells which way a run goes: each
// reaching out at its front as far as a counter over it may, its first two corners being along its width.
type Outlines = { counters: Point[][]; ends: Point[][]; panels: Point[][]; fronts: Point[][] }

// A Countertop counts, or what one can lie on where none is drawn over its middle, with its Overhang: on all four sides of an Island.
function outlines(doc: ProjectDocument, item: Box): Outlines {
  const plan: Plan = proposedPlan(doc)
  const overhang = projectOverhang(doc)
  const usable = (top: number) => top >= HEIGHTS[0] && top <= HEIGHTS[1]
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
    const counter = near.find(([from, to]) => to - from >= DEPTH - 0.5)
    if (counter && on(ends, counter[1])) return 'end'
    return on(panels, front) ? 'panel' : counter ? 'counter' : 'gap'
  }
  const bends = [0, ...[...counters, ...ends, ...panels, ...turned].flat().map((p) => p.x).filter((x) => x > 0)].sort((a, b) => a - b)
  let length = 0
  let gap = 0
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
    for (const [what, start, end] of first === last ? [[first, x0, x1] as const] : [[first, x0, to] as const, [last, to, x1] as const]) {
      if (what === 'corner') return { length, corner: start }
      if (what === 'end') return { length }
      if (what === 'counter') [length, gap] = [length + end - start, 0]
      if (what === 'gap') gap += end - start
      if (gap > GAP + EPS) return { length }
    }
  }
  return { length }
}

// The Landing Areas on the left and right of an item, as you stand facing it.
export function landingAreas(doc: ProjectDocument, item: Box): [LandingArea, LandingArea] {
  const all = outlines(doc, item)
  const overhang = projectOverhang(doc)
  const side = (way: 1 | -1): LandingArea => {
    const beside = placed(all, (p) => {
      const { along, across } = frame(item.position, item.angle, p)
      return { x: way * along - item.width / 2, y: across }
    })
    // The front of the counter a sink or cooktop is in, or the item's own.
    const host = joined(beside.counters.flatMap((pts) => spansAt(pts, -item.width / 2))).find(([from, to]) => from <= 0 && to >= 0)
    const front = host?.[1] ?? item.depth / 2
    const { length, corner } = counterRun(beside, front, overhang)
    const beyond = corner !== undefined && length >= GAP ? counterRun(placed(beside, ({ x, y }) => ({ x: y - front, y: corner - x })), 0, overhang).length : 0
    return { straight: Math.round(length), around: Math.round(length + beyond) }
  }
  return [side(-1), side(1)]
}
