import { itemsOver } from './fronts.ts'
import { crossings, ENDS_IT, landingAcross, landingAreas, landingOver, seenFrom as pointFrom } from './landing.ts'
import { INCH } from './length.ts'
import { applianceDoors, boxCorner, canonical, centroid, clamp, clip, clipTo, convexParts, CORNERS, EPS, frame, heightsOverlap, inside, isEndPanel, projectOverhang, proposedPlan, signedArea, topOfBox, UNDER_COUNTER, unframe, wallPoint, wholePoint, type Appliance, type Box, type BoxKind, type Door, type Fixture, type Pair, type Plan, type Point, type ProjectDocument, type Wall, type WallAttachment } from './project.ts'
import { wallOutlines } from './walls.ts'
import { narrowSpots, WALKWAY, type NarrowSpot } from './walkway.ts'

// The guideline of each rule that has a distance, from the NKBA Kitchen Planning Guidelines; exactly at it is no warning.
export const GUIDELINES = { 'dishwasher-sink': 36 * INCH, 'work-aisle': 42 * INCH, 'dishwasher-side': 21 * INCH, walkway: WALKWAY }
// The Landing Area each item needs, on one side and on the other: either may be the longer.
const LANDING_NEEDS: Partial<Record<BoxKind, Pair>> = { sink: [24 * INCH, 18 * INCH], range: [15 * INCH, 12 * INCH], cooktop: [15 * INCH, 12 * INCH] }
// Or the length it needs in any one place: beside it, or in one of these.
const LANDING_PLACES: Partial<Record<BoxKind, LandingPlace[]>> = { fridge: ['across'], microwave: ['over'], 'wall-oven': ['across', 'over'] }
const LANDING_NEED = 15 * INCH
const RUN_DEPTH = 24 * INCH // how deep a run usually is, which a microwave over it isn't
// How far an Appliance's door that drops open reaches out from its front: usual sizes, as the plan doesn't say.
const DISHWASHER_REACH = 27 * INCH
const DOOR_REACH: Partial<Record<BoxKind, number>> = { dishwasher: DISHWASHER_REACH, range: 20 * INCH, 'wall-oven': 20 * INCH }

// Something on the Proposed Plan that goes against a guideline: the `rule`, the `ids` of the items, or on a walkway of the Walls too, the `measurement` to the nearest 1/16", and
// where its marker goes. `id`, its rule and items, tells it from every other.
export type ClearanceWarning = PairWarning | LandingWarning | OnePlaceWarning
// Two items, or on a walkway any two things on the floor, too close, too far apart or in each other's way.
// `counters`, on a work aisle: how many of the two are measured from the edge of a counter, not from their front.
// A door conflict names the one whose door it is first; `doors` is for two that only meet with both doors open.
type PairWarning = { id: string; rule: keyof typeof GUIDELINES | 'door-conflict' | 'range-window'; ids: [string, string]; measurement: number; at: Point; counters?: number; doors?: true }
// One with too little counter beside it: the lengths on its left and right, and what it `needs` on one side and on the other.
type LandingWarning = { id: string; rule: 'landing-area'; ids: [string]; measurement: Pair; needs: Pair; at: Point }
// One without the length it `needs` in any one place, beside it or in its other `places`. The length is that beside it: on the side of its
// `handle` if only that counts, and otherwise the longer.
export type LandingPlace = 'across' | 'over'
type OnePlaceWarning = { id: string; rule: 'landing-area'; ids: [string]; measurement: number; needs: number; handle?: true; places: LandingPlace[]; at: Point }

// Points as `b` has them: x along its width, y out towards its front.
const seenFrom = (b: Box, pts: Point[]): Point[] => pts.map((p) => pointFrom(b, p))
const outline = (b: Box) => CORNERS.map((c) => boxCorner(b, c))

// The shortest straight line between two boxes' footprints: its length, 0 if they overlap, and its middle. Where there
// are many, as between parallel sides, it is the middle one.
function shortestLine(a: Box, b: Box): { length: number; middle: Point } {
  // From each corner of either to the nearest point of the other.
  const lines = [[a, b], [b, a]].flatMap(([from, to]) => CORNERS.map((c) => {
    const p = boxCorner(from, c)
    const { along, across } = frame(to.position, to.angle, p)
    const q = unframe(to.position, to.angle, clamp(along, -to.width / 2, to.width / 2), clamp(across, -to.depth / 2, to.depth / 2))
    return { length: Math.hypot(p.x - q.x, p.y - q.y), middle: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } }
  }))
  // Two that cross can have no corner in each other.
  const crossing = clip(seenFrom(a, outline(b)), [-a.width / 2, a.width / 2], [-a.depth / 2, a.depth / 2]).length > 0
  const least = Math.min(...lines.map((l) => l.length))
  const shortest = lines.filter((l) => l.length <= least + 0.5)
  const mid = (axis: 'x' | 'y') => {
    const all = shortest.map((l) => l.middle[axis])
    return Math.round((Math.min(...all) + Math.max(...all)) / 2) || 0 // || 0 turns -0 into 0
  }
  return { length: crossing ? 0 : Math.round(least), middle: { x: mid('x'), y: mid('y') } }
}

// A dishwasher too far from the sink nearest it.
function dishwasherWarnings(doc: ProjectDocument): PairWarning[] {
  const { appliances, fixtures } = proposedPlan(doc)
  const sinks = fixtures.filter((f) => f.kind === 'sink')
  return appliances.filter((a) => a.kind === 'dishwasher').flatMap((dishwasher): PairWarning[] => {
    const [nearest] = sinks.map((sink) => ({ sink, ...shortestLine(dishwasher, sink) })).sort((a, b) => a.length - b.length)
    if (!nearest || nearest.length <= GUIDELINES['dishwasher-sink']) return []
    return [{ id: `dishwasher-sink:${dishwasher.id},${nearest.sink.id}`, rule: 'dishwasher-sink', ids: [dishwasher.id, nearest.sink.id], measurement: nearest.length, at: nearest.middle }]
  })
}

const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : 1)

// What has a work aisle in front of it, or takes the room to stand beside a dishwasher: what stands on the floor.
const AT_AISLE: BoxKind[] = ['base-cabinet', 'tall-cabinet', 'island', 'range', 'fridge', 'dishwasher']
const atAisle = (b: Box) => AT_AISLE.includes(b.kind) || (b.kind === 'wall-oven' && b.elevation === 0)

// A box once for each side that counts as a front, turned so that side is its front: all four of an Island's.
const fronts = (b: Box): Box[] =>
  (b.kind === 'island' ? [0, 90, 180, 270] : [0]).map((turn) => ({ ...b, angle: b.angle + turn, ...(turn % 180 && { width: b.depth, depth: b.width }) }))

// Whether b is turned this far from a, or as good as.
const turnedBy = (a: Box, b: Box, turn: number) => Math.abs(((((b.angle - a.angle - turn + 180) % 360) + 360) % 360) - 180) <= 0.5 + 1e-6
const parallel = (a: Box, b: Box) => turnedBy(a, b, 0) || turnedBy(a, b, 180)

// How far from y an area ends, going straight up or down (`way`) from x, y; undefined if that is not in it.
function endOf(pts: Point[], x: number, y: number, way: 1 | -1): number | undefined {
  const crossed = crossings(pts, x).map((at) => way * (at - y)).filter((d) => d > 0)
  return crossed.length % 2 ? Math.min(...crossed) : undefined
}

// Every Countertop that can lie on an item, as `a` has them, once one covers its middle: two can meet part way along it.
function topsOver(plan: Plan, a: Box, o: Box): Point[][] {
  const tops = plan.countertops.filter((t) => UNDER_COUNTER.includes(o.kind) || topOfBox(o) <= t.height)
  return tops.some((t) => inside(t.points, o.position)) ? tops.map((t) => seenFrom(a, t.points)) : []
}

// How far out an item reaches at x, `way` being the way it faces: to where the Countertop over it first ends, or without one, its Overhang.
function counterEdge(o: Box, tops: Point[][], overhang: number, x: number, middle: number, front: number, way: 1 | -1) {
  const ends = tops.flatMap((pts) => endOf(pts, x, middle, way) ?? [])
  if (ends.length) return { y: middle + way * Math.max(...ends), counter: 1 }
  return !tops.length && UNDER_COUNTER.includes(o.kind) ? { y: front + way * overhang, counter: 1 } : { y: front, counter: 0 }
}

// The front of `b`, which faces `a`, as `a` has it: from where to where their widths overlap, and how far out it is at x.
function frontSeen(a: Box, b: Box) {
  const [p, q] = seenFrom(a, [boxCorner(b, [1, 1]), boxCorner(b, [-1, 1])])
  return { from: Math.max(-a.width / 2, p.x), to: Math.min(a.width / 2, q.x), far: (x: number) => p.y + ((x - p.x) * (q.y - p.y)) / (q.x - p.x) }
}

// The strips from one x to another in which every edge of these Countertops runs straight, less those with something between `near` and `far`.
function clearStrips(from: number, to: number, near: number, far: (x: number) => number, inTheWay: Point[][], tops: Point[][]): Pair[] {
  const bends = [from, to, ...[...inTheWay, ...tops].flat().map((s) => s.x).filter((x) => x > from && x < to)].sort((x, y) => x - y)
  return bends.slice(1).flatMap((x1, i): Pair[] => {
    const x0 = bends[i]
    const blocked = () => inTheWay.some((pts) => clip(pts, [x0 + EPS / 2, x1 - EPS / 2], [near + EPS, far((x0 + x1) / 2) - EPS]).length)
    return x1 - x0 <= EPS || blocked() ? [] : [[x0, x1]]
  })
}

// The aisle between two fronts: where it is as `a` has it, `along` its width and `across` from one front to the other, and what to warn of.
type Aisle = { a: Box; along: Pair; across: Pair; warning: PairWarning }

// The aisle between the fronts of `a` and `b` if they face each other and it is too narrow. It is only where their widths overlap and
// nothing stands between, and is looked at in strips along it, in each of which both edges run straight.
function narrowAisle(doc: ProjectDocument, a: Box, b: Box, standing: Box[]): Aisle | undefined {
  if (!turnedBy(a, b, 180)) return undefined
  const plan = proposedPlan(doc)
  const overhang = projectOverhang(doc)
  const near = a.depth / 2
  const { from, to, far } = frontSeen(a, b)
  const [middle] = seenFrom(a, [b.position])
  if (to - from <= EPS || far((from + to) / 2) - near <= EPS) return undefined

  // An item beside the aisle, round a corner, has a counter that reaches into it.
  const reaching = (o: Box) => fronts(o).map((f) => CORNERS.map((c) => boxCorner(f, c, { end: 0, face: c[1] > 0 && !parallel(a, f) && UNDER_COUNTER.includes(o.kind) ? overhang : 0 })))
  const inTheWay = [...wallOutlines(plan), ...standing.filter((o) => o.id !== a.id && o.id !== b.id).flatMap(reaching)].map((pts) => seenFrom(a, pts))
  const [topsA, topsB] = [topsOver(plan, a, a), topsOver(plan, a, b)]

  const measured = (x: number) => {
    const [ea, eb] = [counterEdge(a, topsA, overhang, x, 0, near, 1), counterEdge(b, topsB, overhang, x, middle.y, far(x), -1)]
    // A counter that reaches the other item leaves no aisle.
    return { x, gap: Math.max(0, eb.y - ea.y), y: (ea.y + eb.y) / 2, counters: ea.counter + eb.counter, joined: ea.y >= far(x) - EPS || eb.y <= near + EPS }
  }

  const strips = clearStrips(from, to, near, far, inTheWay, [...topsA, ...topsB]).flatMap(([x0, x1]) => {
    const ends = [measured(x0 + 0.01), measured(x1 - 0.01)]
    return ends.some((e) => e.joined) ? [] : [ends]
  })
  if (!strips.length) return undefined
  const least = strips.flat().reduce((m, e) => (e.gap < m.gap ? e : m))
  const measurement = Math.round(least.gap)
  if (measurement >= GUIDELINES['work-aisle']) return undefined

  // Its narrowest part, the longest if there are several.
  const narrowest: Pair[] = []
  for (const strip of strips) {
    const xs = strip.filter((e) => e.gap <= least.gap + 0.5).map((e) => e.x)
    if (!xs.length) continue
    const last = narrowest.at(-1)
    if (last && xs[0] - last[1] <= EPS) last[1] = xs.at(-1)!
    else narrowest.push([xs[0], xs.at(-1)!])
  }
  const [x0, x1] = narrowest.reduce((m, r) => (r[1] - r[0] > m[1] - m[0] ? r : m))
  const at = unframe(a.position, a.angle, (x0 + x1) / 2, measured((x0 + x1) / 2).y)
  return {
    a, along: [strips[0][0].x, strips.at(-1)![1].x], across: [near, far((from + to) / 2)],
    warning: { id: `work-aisle:${a.id},${b.id}`, rule: 'work-aisle', ids: [a.id, b.id], measurement, at: wholePoint(at), counters: least.counters },
  }
}

// Whether two are parts of one aisle: in line with each other, with nothing right across it between them and no
// break in the runs wide enough to be an aisle itself.
function sameAisle(p: Aisle, q: Aisle, obstacles: Point[][]): boolean {
  if (!parallel(p.a, q.a)) return false
  const corners = seenFrom(p.a, q.along.flatMap((x) => q.across.map((y) => unframe(q.a.position, q.a.angle, x, y))))
  const [xs, ys] = [corners.map((c) => c.x), corners.map((c) => c.y)]
  const across: Pair = [Math.max(p.across[0], Math.min(...ys)), Math.min(p.across[1], Math.max(...ys))]
  if (across[1] - across[0] <= EPS) return false
  const gap: Pair = [Math.min(p.along[1], Math.max(...xs)), Math.max(p.along[0], Math.min(...xs))]
  if (gap[1] - gap[0] <= EPS) return true
  if (gap[1] - gap[0] > GUIDELINES['work-aisle'] + EPS) return false
  // How far across what stands in the gap reaches, with no way through before it.
  const inGap = obstacles.map((pts) => clip(seenFrom(p.a, pts), gap, across).map((c) => c.y)).filter((ys) => ys.length).map((ys): Pair => [Math.min(...ys), Math.max(...ys)])
  const reached = inGap.sort((r, s) => r[0] - s[0]).reduce((y, [from, to]) => (from <= y + EPS ? Math.max(y, to) : y), across[0])
  return reached < across[1] - EPS
}

// The narrowest pair of each work aisle that is too narrow; of those equally narrow, the first by id, so it is always the same one.
// `covers` tells whether any of them, accepted or not, already warns of a narrow spot on a Walkway.
function aisleWarnings(doc: ProjectDocument): { warnings: PairWarning[]; covers: (spot: NarrowSpot) => boolean } {
  const plan = proposedPlan(doc)
  const standing = [...plan.cabinets, ...plan.appliances].filter(atAisle).sort(byId)
  const left = standing
    .flatMap((a, i) => standing.slice(i + 1).flatMap((b) => fronts(a).flatMap((fa) => fronts(b).flatMap((fb) => narrowAisle(doc, fa, fb, standing) ?? []))))
    .sort((p, q) => p.warning.measurement - q.warning.measurement || byId(p.warning, q.warning))
  const obstacles = [...wallOutlines(plan), ...standing.map(outline)]
  const all = [...left]
  const aisles: Aisle[][] = []
  while (left.length) {
    const aisle = [left.shift()!]
    aisles.push(aisle)
    for (const p of aisle) for (const q of left.filter((q) => sameAisle(p, q, obstacles))) aisle.push(...left.splice(left.indexOf(q), 1)) // grows as it goes
  }
  // Within an aisle from end to end, or just past that, as an End Panel or an Island's Overhang is.
  const past = projectOverhang(doc) + INCH
  const within = (aisle: Aisle[], p: Point) => {
    const [{ a }] = aisle
    const corners = seenFrom(a, aisle.flatMap((q) => q.along.flatMap((x) => q.across.map((y) => unframe(q.a.position, q.a.angle, x, y)))))
    return clip(seenFrom(a, [p]), ...(['x', 'y'] as const).map((axis): Pair => [Math.min(...corners.map((c) => c[axis])) - past, Math.max(...corners.map((c) => c[axis])) + past]) as [Pair, Pair]).length > 0
  }
  const covers = ({ ids, measurement, at }: NarrowSpot) => {
    if (ids.some((id) => plan.walls.some((w) => w.id === id))) return false
    const told = ({ warning }: Aisle) => warning.measurement <= measurement + INCH // one much narrower is something else in the aisle
    return all.some((q) => told(q) && q.warning.ids.every((id) => ids.includes(id))) || aisles.some((aisle) => told(aisle[0]) && within(aisle, at))
  }
  return { warnings: aisles.map(([{ warning }]) => warning), covers }
}

// Where a Walkway goes, besides doorways: the front of each of these.
const WALKED_TO: BoxKind[] = ['sink', 'range', 'cooktop', 'fridge']

// Each narrow spot on the way from a doorway to another, or to one of those, that no work aisle warning covers.
function walkwayWarnings(doc: ProjectDocument, covers: (spot: NarrowSpot) => boolean): PairWarning[] {
  const plan = proposedPlan(doc)
  const standing = [...plan.cabinets, ...plan.appliances].filter((b) => atAisle(b) || (isEndPanel(b.kind) && b.elevation === 0)).sort(byId)
  const fronts = [...plan.fixtures, ...plan.appliances].filter((b) => WALKED_TO.includes(b.kind)).sort(byId).map((b) => {
    const holders = cabinetsHolding(plan, b).filter((c) => standing.includes(c))
    const item = facing(plan, b)
    // One in an Island may be used from either side, as the plan doesn't say.
    const either = (b.kind === 'sink' || b.kind === 'cooktop') && holders.some((c) => c.kind === 'island')
    return [item, ...(either ? [{ ...item, angle: item.angle + 180 }] : [])].map((item) => ({ item, holders }))
  })
  return narrowSpots(doc, standing, fronts, covers).map(({ ids: [one, other], measurement, at }) => {
    const wallFirst = plan.walls.some((w) => w.id === one) && !plan.walls.some((w) => w.id === other)
    return { id: `walkway:${one},${other}`, rule: 'walkway', ids: wallFirst ? [other, one] : [one, other], measurement, at: wholePoint(at) } // an item is named before a Wall
  })
}

// How near `o` comes to `side`, the space a dishwasher's open door takes as a box whose front is the side to stand at, if it is at a right
// angle to the dishwasher, wholly to that side and not behind a Wall; and the middle of where it is nearest. `tops` are the Countertops over it.
function besideDoor(doc: ProjectDocument, side: Box, o: Box, tops: Point[][]): { measurement: number; at: Point } | undefined {
  const front = fronts(o).find((f) => turnedBy(side, f, 180))
  if (!front && !turnedBy(side, o, 0)) return undefined
  const overhang = front ? projectOverhang(doc) : 0 // none at its back
  const near = side.depth / 2
  const { from, to, far } = frontSeen(side, front ?? { ...o, angle: o.angle + 180 })
  if (to - from <= EPS || Math.min(far(from), far(to)) < near - EPS) return undefined

  const [middle] = seenFrom(side, [o.position])
  const walls = wallOutlines(proposedPlan(doc)).map((pts) => seenFrom(side, pts))
  const ends = clearStrips(from, to, near, far, walls, tops).flatMap(([x0, x1]) => [x0 + 0.01, x1 - 0.01])
    .map((x) => ({ x, gap: Math.max(0, counterEdge(o, tops, overhang, x, middle.y, far(x), -1).y - near) }))
  if (!ends.length) return undefined
  const least = Math.min(...ends.map((e) => e.gap))
  const nearest = ends.filter((e) => e.gap <= least + 0.5).map((e) => e.x)
  return { measurement: Math.round(least), at: wholePoint(unframe(side.position, side.angle, (Math.min(...nearest) + Math.max(...nearest)) / 2, near + least / 2)) }
}

// The nearest item too close to each side of a dishwasher to stand there with its door open; of those equally near, the first by id.
function besideWarnings(doc: ProjectDocument): PairWarning[] {
  const plan = proposedPlan(doc)
  const standing = [...plan.cabinets, ...plan.appliances].filter(atAisle).sort(byId)
  return plan.appliances.filter((a) => a.kind === 'dishwasher').flatMap((dishwasher) => {
    const front = dishwasher.depth / 2
    // The counter along the dishwasher's own run reaches this far out over the space, and is not what stands beside it.
    const own = clamp(counterEdge(dishwasher, topsOver(plan, dishwasher, dishwasher), projectOverhang(doc), 0, 0, front, 1).y - front, 0, DISHWASHER_REACH)
    return [-90, 90].flatMap((turn): PairWarning[] => {
      const sideFrom = (out: number): Box => ({ ...dishwasher, position: unframe(dishwasher.position, dishwasher.angle, 0, front + (out + DISHWASHER_REACH) / 2), angle: dishwasher.angle + turn, width: DISHWASHER_REACH - out, depth: dishwasher.width })
      const side = sideFrom(own)
      const [nearest] = standing.filter((o) => o.id !== dishwasher.id).flatMap((o): PairWarning[] => {
        // One that stands no further out than that counter is measured as if no Countertop were drawn.
        const found = besideDoor(doc, side, o, topsOver(plan, side, o)) ?? besideDoor(doc, sideFrom(0), o, [])
        return found ? [{ id: `dishwasher-side:${dishwasher.id},${o.id}`, rule: 'dishwasher-side', ids: [dishwasher.id, o.id], ...found }] : []
      }).sort((p, q) => p.measurement - q.measurement)
      return nearest && nearest.measurement < GUIDELINES['dishwasher-side'] ? [nearest] : []
    })
  })
}

// How far one convex outline reaches into another, the least either would have to move for the two only to touch, and the middle of
// where they overlap; undefined if they don't, or only touch, to within rounding.
function overlap(p: Point[], q: Point[]): { depth: number; at: Point } | undefined {
  if (!signedArea(p) || !signedArea(q)) return undefined
  let depth = Infinity
  for (const pts of [q, p]) {
    for (const [i, a] of pts.entries()) {
      const b = pts[(i + 1) % pts.length]
      const long = Math.hypot(b.x - a.x, b.y - a.y)
      if (!long) continue
      const [x, y] = [(a.y - b.y) / long, (b.x - a.x) / long]
      const [ps, qs] = [p, q].map((o) => o.map((c) => c.x * x + c.y * y))
      depth = Math.min(depth, Math.max(...ps) - Math.min(...qs), Math.max(...qs) - Math.min(...ps))
      if (depth <= EPS) return undefined
    }
  }
  const way = Math.sign(signedArea(q))
  const shared = clipTo(p, q.map((a, i) => {
    const b = q[(i + 1) % q.length]
    return (c) => way * ((b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x))
  }))
  return { depth: Math.round(depth), at: wholePoint(centroid(shared)) }
}

// The Cabinets an Appliance or Fixture is in, or is over or under.
const cabinetsHolding = (plan: Plan, a: Appliance | Fixture) => plan.cabinets.filter((c) => itemsOver(plan, c, [a.kind]).includes(a))

// What takes up floor, as convex outlines, between two heights: an item, or all the floor a door passes over as it opens.
type Occupied = { id: string; elevation: number; height: number; parts: Point[][] }

// The quarter circle a leaf passes over, its arc in 48 straight steps. `place` gives a point by how far along the line it shuts on and how
// far out; it hangs at `hung`, and `reach` is how far along it goes when shut, negative towards the start. `to` is the side it opens to.
const quarter = (place: (along: number, out: number) => Point, hung: number, reach: number, to: 1 | -1 = 1) => [
  place(hung, 0),
  ...Array.from({ length: 49 }, (_, i) => (i * Math.PI) / 96).map((turn) => place(hung + reach * Math.cos(turn), to * Math.abs(reach) * Math.sin(turn))),
]

// The floor each leaf of a door in a Wall passes over, from the centreline of its Wall as the plan draws it: a quarter circle for each side it swings to.
function swept({ doorType, offset, width, hinge, side }: Door, w: Wall): Point[][] {
  const leaf = (hung: number, reach: number, to: 1 | -1) => quarter((along, out) => wallPoint(w, along, out), hung, reach, to)
  const end = offset + width
  if (doorType === 'swing') return [hinge === 'start' ? leaf(offset, width, side) : leaf(end, -width, side)]
  const sides = (doorType === 'double-swing' ? [side] : doorType === 'saloon' ? [1, -1] : []) as Door['side'][] // a Pocket or Barn door swings to neither
  return sides.flatMap((to) => [leaf(offset, width / 2, to), leaf(end, -width / 2, to)])
}

// The floor an Appliance's doors pass over, from its front: a rectangle for one that drops open, and a quarter circle for each hinged at a side.
function sweptBy(a: Appliance): Point[][] {
  const place = (along: number, out: number) => unframe(a.position, a.angle, along, a.depth / 2 + out)
  const end = a.width / 2
  const reach = DOOR_REACH[a.kind]
  if (reach) return [[place(-end, 0), place(end, 0), place(end, reach), place(-end, reach)]]
  const doors = applianceDoors(a)
  if (!doors) return []
  const each = doors === 'pair' ? end : a.width
  return [...(doors !== 'right' ? [quarter(place, -end, each)] : []), ...(doors !== 'left' ? [quarter(place, end, -each)] : [])]
}

// The floor each door takes as it opens, and the ids of what the Appliance it is on is built into.
function openDoors(plan: Plan): (Occupied & { builtInto: string[] })[] {
  const inWalls = plan.openings.flatMap((o) => {
    const w = plan.walls.find((w) => w.id === o.wallId)
    return o.kind === 'door' && w ? [{ id: o.id, elevation: o.sillHeight, height: o.height, parts: swept(o, w), builtInto: [] }] : []
  })
  const onAppliances = plan.appliances.flatMap((a) => {
    const parts = sweptBy(a)
    if (!parts.length) return []
    return [{ id: a.id, elevation: a.elevation, height: a.height, parts, builtInto: cabinetsHolding(plan, a).map((c) => c.id) }]
  })
  return [...inWalls, ...onAppliances]
}

// One for each two of which a door hits the other: how far it reaches into that, or if neither does, the two doors into each other.
function doorWarnings(doc: ProjectDocument): PairWarning[] {
  const plan = proposedPlan(doc)
  const doors = openDoors(plan).sort((a, b) => (a.id < b.id ? -1 : 1))
  const items = [...plan.cabinets, ...plan.appliances].map((b): Occupied => ({ id: b.id, elevation: b.elevation, height: b.height, parts: convexParts(b) }))
  const found = new Map<string, PairWarning>()
  const check = (a: Occupied, b: Occupied, both?: { doors: true }) => {
    if (!heightsOverlap(a, b)) return
    const id = `door-conflict:${[a.id, b.id].sort().join()}`
    for (const hit of a.parts.flatMap((p) => b.parts.flatMap((q) => overlap(p, q) ?? []))) {
      const known = found.get(id)
      if (known && (known.measurement >= hit.depth || known.doors !== both?.doors)) continue
      found.set(id, { id, rule: 'door-conflict', ids: [a.id, b.id], measurement: hit.depth, at: hit.at, ...both })
    }
  }
  for (const door of doors) for (const item of items) if (item.id !== door.id && !door.builtInto.includes(item.id)) check(door, item)
  doors.forEach((a, i) => doors.slice(i + 1).forEach((b) => check(a, b, { doors: true })))
  return [...found.values()]
}

// The Wall a range or cooktop backs onto: for a cooktop, that of the Cabinet its middle is in. Neither has one in an Island.
function wallBehind(plan: Plan, a: Appliance): WallAttachment | undefined {
  const under = cabinetsHolding(plan, a).filter((c) => c.kind === 'island' || c.kind === 'base-cabinet')
  if (under.some((c) => c.kind === 'island')) return undefined
  return a.kind === 'range' ? a.wall : (under.find((c) => inside(outline(c), a.position)) ?? under[0])?.wall
}

// A range or cooktop with any of its width under a window, whether or not that opens, as the plan doesn't say.
function windowWarnings(doc: ProjectDocument): PairWarning[] {
  const plan = proposedPlan(doc)
  return plan.appliances.filter((a) => a.kind === 'range' || a.kind === 'cooktop').flatMap((a) => {
    const wallId = wallBehind(plan, a)?.wallId
    const w = plan.walls.find((w) => w.id === wallId)
    if (!w) return []
    const alongs = outline(a).map((p) => frame(w.start, w.angle, p).along)
    return plan.openings.filter((o) => o.kind === 'window' && o.wallId === w.id).flatMap((o): PairWarning[] => {
      const [from, to] = [Math.max(o.offset, Math.min(...alongs)), Math.min(o.offset + o.width, Math.max(...alongs))]
      if (to - from <= EPS) return []
      const at = wallPoint(w, (from + to) / 2, frame(w.start, w.angle, a.position).across)
      return [{ id: `range-window:${a.id},${o.id}`, rule: 'range-window', ids: [a.id, o.id], measurement: Math.round(to - from), at: wholePoint(at) }]
    })
  })
}

// The way an item in a counter faces: as the Base Cabinet it is in does, since it looks the same turned right round.
function facing(plan: Plan, b: Appliance | Fixture): Box {
  const under = b.kind === 'range' ? undefined : cabinetsHolding(plan, b).find((c) => c.kind === 'base-cabinet' && parallel(b, c))
  return under ? { ...b, angle: under.angle } : b
}

// A sink, range or cooktop with too little counter beside it.
function landingWarnings(doc: ProjectDocument): LandingWarning[] {
  const plan = proposedPlan(doc)
  return [...plan.fixtures, ...plan.appliances].flatMap((b): LandingWarning[] => {
    const needs = LANDING_NEEDS[b.kind]
    if (!needs) return []
    const item = facing(plan, b)
    const areas = landingAreas(doc, item)
    const slack = item.angle % 90 ? EPS : 0 // items along a slanted Wall are placed to the nearest 1/16", so touch only to within rounding
    // With each side as the longer: only a sink's may go on around a corner. The one that falls short by least is what to say.
    const [{ lengths, short }] = [0, 1].map((longer) => {
      const lengths = areas.map((a, i) => (i === longer && b.kind === 'sink' ? a.around : a.straight)) as Pair
      const short = lengths.map((length, i) => Math.max(0, needs[i === longer ? 0 : 1] - slack - length))
      return { lengths, short }
    }).sort((p, q) => p.short[0] + p.short[1] - q.short[0] - q.short[1])
    if (!short[0] && !short[1]) return []
    const middle = (i: 0 | 1) => (i ? 1 : -1) * (item.width + areas[i].straight) / 2
    const along = short[0] && short[1] ? 0 : middle(short[0] ? 0 : 1)
    return [{ id: `landing-area:${b.id}`, rule: 'landing-area', ids: [b.id], measurement: lengths, needs, at: wholePoint(unframe(item.position, item.angle, along, 0)) }]
  })
}

// The box around an item and whatever holds it, or is over or under it, that ends a Landing Area, such as a Tall Cabinet or range: counter
// beside the item starts at the side of that.
function withHolders(plan: Plan, a: Appliance): Box {
  const holders = [...cabinetsHolding(plan, a), ...itemsOver(plan, a, ENDS_IT)].filter((b) => ENDS_IT.includes(b.kind))
  const pts = [a, ...holders].flatMap((b) => seenFrom(a, outline(b)))
  const [xs, ys] = [pts.map((p) => p.x), [...pts.map((p) => p.y), RUN_DEPTH - a.depth / 2]]
  const [left, right, back, front] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
  return { ...a, position: unframe(a.position, a.angle, (left + right) / 2, (back + front) / 2), width: right - left, depth: front - back }
}

// A fridge, microwave or wall oven with too little counter in every place it could be.
function onePlaceWarnings(doc: ProjectDocument): OnePlaceWarning[] {
  const plan = proposedPlan(doc)
  const standing = [...plan.cabinets, ...plan.appliances].filter(atAisle)
  return plan.appliances.flatMap((a): OnePlaceWarning[] => {
    const places = LANDING_PLACES[a.kind]
    if (!places) return []
    // Along a slanted Wall, to within rounding, as above.
    const enough = (length: number) => length >= LANDING_NEED - (a.angle % 90 ? EPS : 0)
    const item = withHolders(plan, a)
    const [left, right] = landingAreas(doc, item).map((area) => area.straight)
    const doors = applianceDoors(a)
    const handleSide = doors === 'left' ? 1 : doors === 'right' ? -1 : 0 // opposite its hinges
    const measurement = handleSide ? (handleSide > 0 ? right : left) : Math.max(left, right)
    if (enough(measurement) || places.some((place) => enough(place === 'across' ? landingAcross(doc, a, standing) : landingOver(doc, a)))) return []
    const at = wholePoint(unframe(item.position, item.angle, (handleSide * (item.width + measurement)) / 2, 0))
    return [{ id: `landing-area:${a.id}`, rule: 'landing-area', ids: [a.id], measurement, needs: LANDING_NEED, ...(handleSide && { handle: true }), places, at }]
  })
}

// Every Clearance Warning on the Proposed Plan, accepted or not. Worked out from it, never stored, and nothing is refused.
// Kept for each Project document, which is never changed in place, as every screen asks more than once.
const worked = new WeakMap<ProjectDocument, ClearanceWarning[]>()
function allWarnings(doc: ProjectDocument): ClearanceWarning[] {
  const before = worked.get(doc)
  if (before) return before
  const aisles = aisleWarnings(doc)
  const all = [...dishwasherWarnings(doc), ...aisles.warnings, ...walkwayWarnings(doc, aisles.covers), ...besideWarnings(doc), ...doorWarnings(doc), ...windowWarnings(doc), ...landingWarnings(doc), ...onePlaceWarnings(doc)]
  worked.set(doc, all)
  return all
}
// One is accepted at its measurement, or both of them: at any other it is a warning again.
const isAccepted = (doc: ProjectDocument, w: ClearanceWarning) => canonical(doc.acceptedClearances?.[w.id]) === canonical(w.measurement)

// Those that show on the plan and the Overview, then those the Owner-Builder accepted.
export const clearanceWarnings = (doc: ProjectDocument) => allWarnings(doc).filter((w) => !isAccepted(doc, w))
export const acceptedClearances = (doc: ProjectDocument) => allWarnings(doc).filter((w) => isAccepted(doc, w))

// Accepts a Clearance Warning as it now measures, or takes that back; one the plan doesn't have is left alone.
export function acceptClearance(doc: ProjectDocument, id: string, accept: boolean): ProjectDocument {
  const warning = allWarnings(doc).find((w) => w.id === id)
  if (!warning) return doc
  const accepted = { ...doc.acceptedClearances }
  if (accept) accepted[id] = warning.measurement
  else delete accepted[id]
  return { ...doc, acceptedClearances: accepted }
}
