import { crossings } from './landing.ts'
import { INCH } from './length.ts'
import { angleOf, boxCorner, centroid, clamp, clipTo, CORNERS, distance, EPS, frame, inside, isEndPanel, projectOverhang, proposedPlan, signedArea, topOfBox, UNDER_COUNTER, unframe, wallCorners, wallPoint, type Box, type Pair, type Plan, type Point, type ProjectDocument } from './project.ts'
import { corners } from './walls.ts'

// How wide a Walkway should be, from the NKBA Kitchen Planning Guidelines.
export const WALKWAY = 36 * INCH
const TOUCH = 0.5 // how near counts as touching
const FAR = 1e6

// A narrow spot of a Walkway: the ids of what is on either side, in order, the width there and its middle.
export type NarrowSpot = { ids: [string, string]; measurement: number; at: Point }

// How this works: a circle can roll wherever its middle keeps half its width from everything. As it grows, the floor open to it only splits
// where it fits exactly between two things, touching both and nothing else: a Gap. So it can't roll from one point to another
// if, and only if, things joined by Gaps narrower than it make a ring around one of them, or reach right across. Taking the Gaps from the
// narrowest up, one that would complete such a ring is the narrowest spot of the widest way through: it is noted and left out, to find
// the next one along that way.

// One convex piece of what narrows a Walkway. A piece of a Countertop has the items under it, and any other just its own.
type Part = { pts: Point[]; middle: Point; items: { id: string; pts: Point[] }[]; wall: boolean; group: string; slanted: boolean }
// The narrowest line between two parts, from `a` to `b`.
type Gap = { parts: [Part, Part]; a: Point; b: Point; width: number; ids: [string, string] }
// Where a trip starts or ends: a line `half` long each way from `at`, the floor being to the clockwise side of `angle`; and whose it is.
type Edge = { id: string; at: Point; angle: number; half: number }
// All the Edges of one doorway or item, and once it is itself the narrow spot, the point the way goes on from.
type End = { edges: Edge[]; from?: Point }

const between = (p: Point, q: Point, t = 0.5): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t })
const sides = (pts: Point[]) => pts.map((p, i): [Point, Point] => [p, pts[(i + 1) % pts.length]])
const slanted = (angle: number) => Math.abs(angle - Math.round(angle / 90) * 90) > 1e-6
// How much of a width may be rounding: what is along a slanted Wall is placed to the nearest 1/16".
const slack = (isSlanted: boolean) => (isSlanted ? EPS : TOUCH)
// Points as they are from `origin` at `angle`: x along it, y to its clockwise side.
const seenAt = (origin: Point, angle: number, pts: Point[]): Point[] => pts.map((p) => frame(origin, angle, p)).map(({ along, across }) => ({ x: along, y: across }))
const pairId = (ids: string[]) => ids.join(',')
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)

function nearestOn(pts: Point[], p: Point): Point {
  const near = sides(pts).map(([a, b]) => {
    const [dx, dy] = [b.x - a.x, b.y - a.y]
    const t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)
    return between(a, b, clamp(t, 0, 1))
  })
  return near.reduce((m, q) => (distance(q, p) < distance(m, p) ? q : m))
}
const apart = (pts: Point[], p: Point) => (inside(pts, p) ? 0 : distance(nearestOn(pts, p), p))

// An area as convex pieces: strips across its first side, each with straight edges.
function convexPieces(pts: Point[]): Point[][] {
  const angle = angleOf([pts[0], pts[1]])
  const turned = seenAt(pts[0], angle, pts)
  const xs = turned.map((p) => p.x).sort((a, b) => a - b)
  return xs.slice(1).flatMap((x1, i) => {
    const x0 = xs[i]
    if (x1 - x0 < TOUCH) return []
    const [from, to] = [x0 + 0.01, x1 - 0.01].map((x) => crossings(turned, x).sort((a, b) => a - b))
    return from.flatMap((y, k) => (k % 2 ? [[{ x: x0, y: from[k - 1] }, { x: x1, y: to[k - 1] }, { x: x1, y: to[k] }, { x: x0, y }].map((p) => unframe(pts[0], angle, p.x, p.y))] : []))
  })
}

// Everything that narrows a Walkway: Walls, whole, as no way goes through a doorway; `standing`, what stands on the floor, with the
// Overhang of a counter where no Countertop is drawn over its middle; and the Countertops over those, as a work aisle has them.
function partsOf(doc: ProjectDocument, standing: Box[]): Part[] {
  const plan = proposedPlan(doc)
  const overhang = projectOverhang(doc)
  const outline = (b: Box) => CORNERS.map((c) => boxCorner(b, c))
  const part = (pts: Point[], rest: Omit<Part, 'pts' | 'middle'>): Part[] => (Math.abs(signedArea(pts)) < 1 ? [] : [{ pts, middle: centroid(pts), ...rest }])
  const covers = (t: Plan['countertops'][number], b: Box) => (UNDER_COUNTER.includes(b.kind) || topOfBox(b) <= t.height) && inside(t.points, b.position)
  const topped = (b: Box) => plan.countertops.find((t) => covers(t, b))
  return [
    ...plan.walls.flatMap((w) => part(wallCorners(w), { items: [{ id: w.id, pts: [] }], wall: true, group: 'walls', slanted: slanted(w.angle) })),
    ...corners(plan.walls).flatMap((c) => part(c.points, { items: [{ id: c.walls[0], pts: [] }], wall: true, group: 'walls', slanted: !c.square || slanted(c.ends[0].out) })),
    ...standing.flatMap((b) => {
      const top = topped(b)
      const face = !top && UNDER_COUNTER.includes(b.kind) && !isEndPanel(b.kind) ? overhang : 0
      const end = b.kind === 'island' ? face : 0
      const pts = CORNERS.map((c) => boxCorner(b, c, { end, face: c[1] > 0 || end ? face : 0 }))
      return part(pts, { items: [{ id: b.id, pts: [] }], wall: false, group: top?.id ?? b.id, slanted: slanted(b.angle) })
    }),
    ...plan.countertops.flatMap((t) => {
      const items = standing.filter((b) => covers(t, b)).map((b) => ({ id: b.id, pts: outline(b), slanted: slanted(b.angle) }))
      return items.length ? convexPieces(t.points).flatMap((pts) => part(pts, { items, wall: false, group: t.id, slanted: items.some((b) => b.slanted) })) : []
    }),
  ]
}

// The item of a part that is at `p`: under a Countertop, the nearest, and of those equally near, the first by id.
function itemAt(part: Part, p: Point): string {
  if (part.items.length === 1) return part.items[0].id
  const all = part.items.map(({ id, pts }) => ({ id, far: apart(pts, p) }))
  const least = Math.min(...all.map((b) => b.far))
  return all.filter((b) => b.far <= least + EPS).map((b) => b.id).sort(compare)[0]
}

// The stretch of the line y = 0 nearer than `r` to a convex outline.
function nearStretch(pts: Point[], r: number): Pair | undefined {
  if (pts.every((p) => p.y >= r) || pts.every((p) => p.y <= -r)) return undefined
  const xs = sides(pts).flatMap(([p, q]) => {
    const [length, dx, dy] = [distance(p, q), q.x - p.x, q.y - p.y]
    const beside = Math.abs(dy) < 1e-9 ? [] : [-r, 0, r].flatMap((off) => {
      // Where the line is `off` to one side of this one, if that is beside it and not past its ends.
      const x = p.x - (p.y * dx) / dy + (off * length) / dy
      const along = ((x - p.x) * dx - p.y * dy) / length
      return along >= 0 && along <= length ? [x] : []
    })
    const reach = Math.abs(p.y) < r ? Math.sqrt(r * r - p.y * p.y) : -1
    return [...beside, ...(reach >= 0 ? [p.x - reach, p.x + reach] : [])]
  })
  return xs.length ? [Math.min(...xs), Math.max(...xs)] : undefined
}

// Where on a line, `along` it from `origin` at `angle`, a point is at least `r` from every part: stretches, which may be only a point.
function clearOf(parts: Part[], r: number, origin: Point, angle: number, [from, to]: Pair): Pair[] {
  const near = parts.flatMap(({ pts }) => {
    const stretch = nearStretch(seenAt(origin, angle, pts), r)
    return stretch ? [stretch] : []
  }).sort((a, b) => a[0] - b[0])
  const clear: Pair[] = []
  let x = from
  for (const [start, end] of near) {
    if (start >= x - 0.02 && x <= to) clear.push([x, Math.max(x, Math.min(start, to))])
    x = Math.max(x, end)
  }
  if (x <= to + 0.02) clear.push([x, Math.max(x, to)])
  return clear
}

// The Gaps between two parts that are less than a Walkway's width apart, and none if something else is in all of them. Two that touch have one, of 0.
function gapsBetween(p: Part, q: Part, parts: Part[]): Gap[] {
  const gap = (a: Point, b: Point, width: number): Gap => {
    const [one, other] = [{ part: p, at: a, id: itemAt(p, a) }, { part: q, at: b, id: itemAt(q, b) }].sort((s, t) => compare(s.id, t.id))
    return { parts: [one.part, other.part], a: one.at, b: other.at, width, ids: [one.id, other.id] }
  }
  const [px, py, qx, qy] = [p, q].flatMap(({ pts }) => [pts.map((c) => c.x), pts.map((c) => c.y)])
  const off = (a: number[], b: number[]) => Math.max(Math.min(...a) - Math.max(...b), Math.min(...b) - Math.max(...a))
  if (off(px, qx) >= WALKWAY || off(py, qy) >= WALKWAY) return []

  const turn = Math.sign(signedArea(q.pts))
  const shared = clipTo(p.pts, sides(q.pts).map(([a, b]) => (c: Point) => turn * ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))))
  if (shared.length) {
    const at = { x: shared.reduce((s, c) => s + c.x, 0) / shared.length, y: shared.reduce((s, c) => s + c.y, 0) / shared.length }
    return [gap(at, at, 0)]
  }
  const lines = [...p.pts.map((c): [Point, Point] => [c, nearestOn(q.pts, c)]), ...q.pts.map((c): [Point, Point] => [nearestOn(p.pts, c), c])]
  const least = Math.min(...lines.map(([a, b]) => distance(a, b)))
  // Between parallel sides there are many, from the first to the last.
  const shortest = lines.filter(([a, b]) => distance(a, b) <= least + 1)
  const [a, b] = shortest.find(([a, b]) => distance(a, b) === least)!
  if (least >= WALKWAY - slack(p.slanted || q.slanted)) return []
  const across = angleOf([a, b])
  const placed = shortest.map(([a, b]) => ({ a, b, x: frame(shortest[0][0], across + 90, between(a, b)).along })).sort((s, t) => s.x - t.x)
  const [first, last] = [placed[0], placed.at(-1)!]
  const [start, end] = [between(first.a, first.b), between(last.a, last.b)]
  const length = distance(start, end)
  const at = (x: number) => gap(between(first.a, last.a, length ? x / length : 0), between(first.b, last.b, length ? x / length : 0), least <= EPS ? 0 : least)
  if (least <= EPS) return [at(length / 2)]
  const angle = angleOf([start, end])
  return clearOf(parts.filter((o) => o !== p && o !== q), least / 2 - 0.1, start, angle, [0, length]).map(([from, to]) => at((from + to) / 2))
}

// Each Gap that completes a ring of things joined by Gaps, taking them in this order, and the ring; `but` are the pairs whose Gaps to leave out.
type Ring = { gap: Gap; order: number; line: Point[] }
function ringsOf(gaps: Gap[], but: string[] = []): Ring[] {
  // What each thing is joined to so far, without rings, so there is one way at most from any to another.
  const joins = new Map<Part, { to: Part; line: Point[] }[]>()
  const way = (from: Part, to: Part, but?: Part): Point[] | undefined => {
    if (from === to) return []
    for (const join of joins.get(from) ?? []) {
      const rest = join.to === but ? undefined : way(join.to, to, from)
      if (rest) return [...join.line, ...rest]
    }
    return undefined
  }
  const join = (from: Part, to: Part, line: Point[]) => joins.set(from, [...(joins.get(from) ?? []), { to, line }])
  return gaps.flatMap((gap, order): Ring[] => {
    if (gap.width && but.includes(pairId(gap.ids))) return [] // what touches stays joined, such as two Walls at a corner
    const { parts: [one, other], a, b } = gap
    const back = way(other, one)
    if (back) return [{ gap, order, line: [one.middle, a, b, other.middle, ...back] }]
    join(one, other, [a, b, other.middle])
    join(other, one, [b, a, one.middle])
    return []
  })
}
const parted = (p: Point, q: Point, rings: Ring[]) => rings.some(({ line }) => inside(line, p) !== inside(line, q))

// The middles of the circles this wide that touch an Edge and run into nothing: one for each stretch of it they can.
const circlesAt = ({ at, angle, half }: Edge, width: number, parts: Part[]): Point[] => {
  const size = Math.min(width, WALKWAY - slack(slanted(angle)))
  const origin = unframe(at, angle, 0, (size + slack(slanted(angle))) / 2)
  return clearOf(parts, size / 2, origin, angle, [-half, half]).map(([from, to]) => unframe(origin, angle, (from + to) / 2, 0))
}
const LEAST = 0.1 // as good as no width

// Each side of a doorway that is in the plan, not outside it: walled in, or with something standing on the same floor and beyond that side.
function doorEnds(plan: Plan, parts: Part[], standing: Box[], walled: Ring[]): End[] {
  const walls = parts.filter((p) => p.wall)
  return plan.openings.filter((o) => o.kind !== 'window').sort((a, b) => compare(a.id, b.id)).flatMap((o): End[] => {
    const w = plan.walls.find((w) => w.id === o.wallId)
    if (!w) return []
    const edges = ([1, -1] as const).map((side): Edge => ({ id: w.id, at: wallPoint(w, o.offset + o.width / 2, (side * w.thickness) / 2), angle: w.angle + (side < 0 ? 180 : 0), half: o.width / 2 }))
    return [{
      edges: edges.filter((e) => circlesAt(e, LEAST, walls).some((p) =>
        parted(p, { x: FAR, y: FAR * 1.1 }, walled)
        || (parts.some(({ pts }) => pts.some((c) => frame(e.at, e.angle, c).across > w.thickness)) && standing.some((b) => !parted(p, b.position, walled))))),
    }]
  })
}

// The edge at the front of an item, or of the counter it is in: as far out as its `holders`, and the Countertops over it, go on from it.
function frontOf(item: Box, holders: Box[], parts: Part[], tops: Plan['countertops']): Edge {
  const groups = tops.filter((t) => inside(t.points, item.position)).map((t) => t.id)
  const ids = [item.id, ...holders.map((b) => b.id)]
  const around = parts.filter((p) => !p.wall && (groups.includes(p.group) || (p.items.length === 1 && ids.includes(p.items[0].id))))
    .map((p) => seenAt(item.position, item.angle, p.pts))
  const edgeAt = (x: number) => {
    const spans = around.map((pts) => crossings(pts, x).sort((a, b) => a - b)).filter((ys) => ys.length === 2).sort((a, b) => a[0] - b[0])
    return Math.max(item.depth / 2, spans.reduce((y, [from, to]) => (from <= y + EPS ? Math.max(y, to) : y), 0))
  }
  const half = item.width / 2
  const [left, middle, right] = [edgeAt(-half + 1), edgeAt(0), edgeAt(half - 1)]
  const straight = Math.abs((left + right) / 2 - middle) <= EPS
  const y = straight ? middle : Math.max(left, middle, right)
  const turn = straight ? (Math.atan2(right - left, item.width - 2) * 180) / Math.PI : 0
  return { id: holders[0]?.id ?? item.id, at: unframe(item.position, item.angle, 0, y), angle: item.angle + (Math.abs(right - left) <= EPS ? 0 : turn), half }
}

// The two things on either side of a circle that can grow no more: of all it touches, those most nearly opposite each other.
function heldBy(at: Point, width: number, parts: Part[]): NarrowSpot | undefined {
  const touched = parts.flatMap((part) => {
    const p = nearestOn(part.pts, at)
    const far = distance(p, at)
    return far <= width / 2 + EPS + TOUCH ? [{ part, id: itemAt(part, p), way: { x: (p.x - at.x) / (far || 1), y: (p.y - at.y) / (far || 1) } }] : []
  })
  const pairs = touched.flatMap((s) => touched.filter((t) => s.id < t.id).map((t) => ({ s, t, turn: Math.round((s.way.x * t.way.x + s.way.y * t.way.y) * 50) })))
  const [best] = pairs.sort((a, b) => a.turn - b.turn || compare(pairId([a.s.id, a.t.id]), pairId([b.s.id, b.t.id])))
  if (!best) return undefined
  // Between two that face each other, the distance itself.
  const facing = best.turn === -50 ? Math.min(...best.s.part.pts.map((p) => apart(best.t.part.pts, p)), ...best.t.part.pts.map((p) => apart(best.s.part.pts, p))) : width
  return { ids: [best.s.id, best.t.id], measurement: Math.round(facing), at }
}

// What closes an Edge off altogether: whatever is nearest in front of its middle.
function closedBy({ id, at, angle }: Edge, parts: Part[]): NarrowSpot[] {
  const p = unframe(at, angle, 0, EPS)
  const [other] = parts.map((part) => ({ id: itemAt(part, p), far: Math.round(apart(part.pts, p)) })).filter((o) => o.id !== id).sort((a, b) => a.far - b.far || compare(a.id, b.id))
  return other ? [{ ids: [id, other.id].sort(compare) as [string, string], measurement: 0, at }] : []
}

// The narrow spots of the widest way from one End to another; none if a circle of the full width can roll all the way, or only Walls part them.
// `ringsBut` gives the rings in order, those of `walled` first, without the Gaps of these pairs; no way goes through one whose Gap is `shut`, as between two things under one Countertop.
function spotsBetween(ends: [End, End], parts: Part[], ringsBut: (pairs: string[]) => Ring[], walled: Ring[], shut: (g: Gap) => boolean, circlesOf: (end: End, width: number) => Point[]): NarrowSpot[] {
  let rings = ringsBut([])
  const walls = parts.filter((p) => p.wall)
  const reached = (ps: Point[], qs: Point[], by: Ring[]) => ps.some((p) => qs.some((q) => !parted(p, q, by)))
  const passes = (width: number, by: Ring[], [one, other] = ends) => reached(circlesOf(one, width), circlesOf(other, width), by)
  const [ps, qs] = ends.map((end) => end.edges.flatMap((e) => circlesAt(e, LEAST, walls)))
  if (!reached(ps, qs, walled) || passes(WALKWAY, rings)) return []

  const closed = ends.find((end) => !circlesOf(end, 0).length)
  if (closed) return closedBy(closed.edges.find((e) => circlesAt(e, LEAST, walls).some((p) => (closed === ends[0] ? qs : ps).some((q) => !parted(p, q, walled))))!, parts)

  const spots: NarrowSpot[] = []
  let [width, order] = [0, -1]
  // Every ring before this one lets the circle by, as one that doesn't is noted and left out.
  const by = () => rings.filter((r) => r.order < order)
  const note = (spot: NarrowSpot) => {
    spots.push(spot)
    rings = ringsBut(spots.map((s) => pairId(s.ids)))
  }
  // Up to this width, what stops the circle first may be one of the Ends, where it no longer fits.
  const growTo = (next: number) => {
    for (let tries = 0; tries < 2 && !passes(next, by()); tries++) {
      let [fits, not] = [width, next]
      while (not - fits > 0.02) {
        const mid = (fits + not) / 2
        if (passes(mid, by())) fits = mid
        else not = mid
      }
      const [one, other] = ends.map((end) => circlesOf(end, fits))
      const pair = one.flatMap((p) => other.map((q) => [p, q])).find(([p, q]) => !parted(p, q, by()))
      if (!pair) return
      const held = ends.map((end, i): End => ({ ...end, from: pair[i] }))
      const at = !ends[0].from && (ends[1].from || passes(next, by(), [held[0], ends[1]]) || !passes(next, by(), [ends[0], held[1]])) ? 0 : 1
      if (ends[at].from) return
      ends = at ? [ends[0], held[1]] : [held[0], ends[1]]
      width = fits
      const spot = heldBy(pair[at], fits, parts)
      if (spot) note(spot)
    }
    width = next
  }
  for (let ring = rings[0]; ring; ring = rings.find((r) => r.order > order)!) {
    const { gap } = ring
    order = ring.order
    if (gap.width > width) {
      const before = rings
      growTo(gap.width)
      if (rings !== before) { // without that spot the rings are others: look at this one again
        order--
        continue
      }
    }
    if (passes(gap.width, [...by(), ring])) continue
    if (shut(gap)) return []
    note({ ids: gap.ids, measurement: Math.round(gap.width), at: between(gap.a, gap.b) })
    if (!gap.width) return spots // closed off altogether
  }
  order = Infinity
  growTo(WALKWAY)
  return spots
}

// Whether two spots are in one narrow stretch: straight from one to the other there is nothing in the way, and nowhere is in a circle of the full width that fits.
function sameStretch(p: Point, q: Point, parts: Part[]): boolean {
  const length = distance(p, q)
  for (let x = 0; x < length;) {
    const at = between(p, q, x / length)
    const near = parts.map(({ pts }) => nearestOn(pts, at)).reduce((m, c) => (distance(c, at) < distance(m, at) ? c : m))
    const room = distance(near, at)
    if (room < TOUCH || parts.some(({ pts }) => inside(pts, at))) return false
    // The circle that touches what is nearest, on this side of it.
    const middle = between(near, at, Math.max(1, WALKWAY / 2 / room))
    if (parts.every(({ pts }) => apart(pts, middle) >= WALKWAY / 2 - TOUCH)) return false
    x += Math.min(room, INCH)
  }
  return true
}

// The narrow spots on the Walkways of the Proposed Plan, from each doorway to each other one and to the front of each item in `fronts`, but
// those already `covered`; of each narrow stretch only the narrowest, and of those equally narrow the first by id, so it is always the same one.
// `fronts` has each item as many times as it has fronts, with the Cabinets it is in, and `standing` is what stands on the floor.
export function narrowSpots(doc: ProjectDocument, standing: Box[], fronts: { item: Box; holders: Box[] }[][], covered: (spot: NarrowSpot) => boolean): NarrowSpot[] {
  const plan = proposedPlan(doc)
  if (!plan.openings.some((o) => o.kind !== 'window')) return []
  const parts = partsOf(doc, standing)
  const all = parts.flatMap((p, i) => parts.slice(i + 1).flatMap((q) => gapsBetween(p, q, parts)))
  const shut = (g: Gap) => g.width === 0 && g.parts[0].group === g.parts[1].group
  const walls = (g: Gap) => g.parts.filter((p) => p.wall).length
  // Of those equally wide, where something meets a Wall last, so that is what is said to close a way off.
  const gaps = all.filter((g) => !shut(g)).sort((a, b) => Math.round(a.width) - Math.round(b.width) || walls(a) - walls(b) || compare(pairId(a.ids), pairId(b.ids)))

  const joined = all.filter(shut).sort((a, b) => walls(b) - walls(a)) // Walls first
  const keptRings = new Map<string, Ring[]>()
  const ringsBut = (pairs: string[]) => {
    const key = pairs.toSorted(compare).join(' ')
    const rings = keptRings.get(key) ?? ringsOf([...joined, ...gaps], pairs)
    keptRings.set(key, rings)
    return rings
  }
  const walled = ringsBut([]).filter(({ gap }) => shut(gap) && walls(gap))
  const doors = doorEnds(plan, parts, standing, walled)
  const items = fronts.map((sides): End => ({ edges: sides.map(({ item, holders }) => frontOf(item, holders, parts, plan.countertops)) }))
  // Kept, as every trip asks for the same ones.
  const circles = new Map<Edge, Map<number, Point[]>>()
  const circlesOf = (end: End, width: number) => (end.from ? [end.from] : end.edges.flatMap((e) => {
    const kept = circles.get(e) ?? new Map<number, Point[]>()
    const all = kept.get(width) ?? circlesAt(e, Math.max(LEAST, width), parts)
    circles.set(e, kept.set(width, all))
    return all
  }))
  const found = doors.flatMap((door, i) => [...doors.slice(i + 1), ...items].flatMap((end) => spotsBetween([door, end], parts, ringsBut, walled, shut, circlesOf)))
  const left = [...new Map(found.map((s) => [[...s.ids, s.measurement, s.at.x, s.at.y].join(), s])).values()] // many trips pass the same ones
    .filter((s) => s.ids[0] !== s.ids[1] && !covered(s))
    .sort((a, b) => a.measurement - b.measurement || compare(pairId(a.ids), pairId(b.ids)) || a.at.x - b.at.x || a.at.y - b.at.y)
  const spots: NarrowSpot[] = []
  while (left.length) {
    const stretch = [left.shift()!]
    // ponytail: two spots between the same two things count as one, the narrower, as a warning is told by its items; number them if that hides one that matters.
    if (!spots.some((s) => pairId(s.ids) === pairId(stretch[0].ids))) spots.push(stretch[0])
    for (const p of stretch) for (const q of left.filter((q) => distance(p.at, q.at) < 1 || sameStretch(p.at, q.at, parts))) stretch.push(...left.splice(left.indexOf(q), 1)) // grows as it goes
  }
  return spots
}
