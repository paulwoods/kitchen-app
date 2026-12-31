import { drawnPlan, openingWall, WAS, type DrawnPlan, type PlanScreen } from './changes.ts'
import { angleOf, boxCorner, clamp, CORNERS, distance, frame, isMolding, moldingOutline, snap, unframe, wallEnd, wallPoint, type Box, type Cabinet, type Point, type ProjectDocument, type Wall } from './project.ts'

// Measurements: distances between two points of one plan page, each end keeping to what it was snapped to.

// An item an end is on: the id it was drawn with and, unless that was a ghost, `of`, the id of the first of those it replaces, or
// its own, by which its replacement is known.
export type ItemRef = { id: string; of?: string }
// An edge runs from the corner of its number to the next.
type EdgeRef = { on: ItemRef; edge: number }
// One end of a Measurement: a spot on the floor; a corner of an item (a Utility Point has one, its center); where two edges cross,
// the one that moves more freely first; or on an edge, `off` that far from its first corner, or its last if `far`, or in its
// middle, or straight across from the other end.
export type MeasuredEnd = { at: Point } | { on: ItemRef; corner: number } | { crossing: [EdgeRef, EdgeRef] } | (EdgeRef & { off: number | 'middle' | 'square'; far?: true })
// `page` is the plan page it was made on, the only one that shows it.
export type Measurement = { id: string; page: PlanScreen; from: MeasuredEnd; to: MeasuredEnd }

// An item as its corners and those of its edges, by number, that an end can be on.
export type Item = { ref: ItemRef; points: Point[]; edges: number[] }
type Line = [Point, Point]
const lineOf = ({ points }: Item, edge: number): Line => [points[edge % points.length], points[(edge + 1) % points.length]]

// Each corner of a Wall's faces, as CORNERS orders them, and whether another Wall meets each of its ends: where just one does, at an
// angle, its faces run to that one's; otherwise they are as long as the Wall, so it measures what its length says, though it is
// drawn half its thickness longer.
// ponytail: where three Walls meet, each keeps its own ends, and what shows of their corners is where their faces cross.
function wallItem(w: Wall, walls: Wall[]): Pick<Item, 'points' | 'edges'> {
  const half = w.thickness / 2
  const ends = ([w.start, wallEnd(w)] as const).map((at, i) => {
    const plain = i ? w.length : 0
    const meeting = walls.filter((o) => {
      const { along, across } = frame(o.start, o.angle, at)
      return o.id !== w.id && Math.abs(across) <= o.thickness / 2 && along >= -o.thickness / 2 && along <= o.length + o.thickness / 2
    })
    const [o] = meeting
    if (meeting.length !== 1 || Math.abs(Math.sin(((o.angle - w.angle) * Math.PI) / 180)) < 0.2) return { met: meeting.length > 0, along: () => plain }
    const near = Math.sign(frame(o.start, o.angle, i ? w.start : wallEnd(w)).across) || 1 // the side of `o` that this Wall is on
    const { along } = frame(o.start, o.angle, at)
    const partway = along > half && along < o.length - half
    const turns = Math.sign(frame(w.start, w.angle, distance(at, o.start) > distance(at, wallEnd(o)) ? o.start : wallEnd(o)).across) // the side of this Wall that `o` goes off to
    return {
      met: true,
      along: (side: number) => {
        const face = ((partway || side === turns ? near : -near) * o.thickness) / 2
        const [p, q] = [0, o.length].map((a) => frame(w.start, w.angle, wallPoint(o, a, face)))
        return p.along + ((side * half - p.across) / (q.across - p.across)) * (q.along - p.along)
      },
    }
  })
  return { points: CORNERS.map(([i, side]) => wallPoint(w, ends[i < 0 ? 0 : 1].along(side), side * half)), edges: [0, ...(ends[1].met ? [] : [1]), 2, ...(ends[0].met ? [] : [3])] }
}

const all = (points: Point[]) => ({ points, edges: points.map((_, i) => i) })
function boxItem(b: Box) {
  if (!isMolding(b.kind)) return all(CORNERS.map((c) => boxCorner(b, c)))
  const outline = all(moldingOutline(b as Cabinet))
  const n = outline.points.length
  // a loop's outline goes round once outside and once inside: the seams between the two are no edges
  return (b as Cabinet).closed ? { ...outline, edges: outline.edges.filter((i) => i !== n / 2 - 1 && i !== n - 1) } : outline
}

// What an end can be on, of what a page draws: the ghosts last, and each kind before those that move less freely.
export function measurable({ plan, marks }: Pick<DrawnPlan, 'plan' | 'marks'>): Item[] {
  const isGhost = (id: string) => !!marks.get(id)?.includes('ghost')
  const item = <E extends { id: string; replaces?: string }>(shape: (e: E) => Pick<Item, 'points' | 'edges'> | undefined) => (e: E): Item[] => {
    const drawn = shape(e)
    return drawn ? [{ ref: isGhost(e.id) ? { id: e.id } : { id: e.id, of: e.replaces ?? e.id }, ...drawn }] : []
  }
  const items = [
    ...plan.utilityPoints.flatMap(item((u) => ({ points: [u.position], edges: [] }))),
    ...[...plan.fixtures, ...plan.appliances, ...plan.cabinets].flatMap(item(boxItem)),
    ...[...plan.countertops, ...plan.flooring].flatMap(item((a) => all(a.points))),
    ...plan.openings.flatMap(item((o) => {
      const w = openingWall(plan, o)
      return w && { points: CORNERS.map(([i, side]) => wallPoint(w, o.offset + (i < 0 ? 0 : o.width), (side * w.thickness) / 2)), edges: [1, 3] } // its jambs
    })),
    ...plan.walls.flatMap(item((w: Wall) => wallItem(w, isGhost(w.id) ? plan.walls : plan.walls.filter((o) => !isGhost(o.id))))),
  ]
  return [...items.filter((i) => i.ref.of), ...items.filter((i) => !i.ref.of)]
}

const middle = ([a, b]: Line): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
// The point `off` along a line from its start, kept within it; and how far along it p is.
const alongLine = (line: Line, off: number): Point => unframe(line[0], angleOf(line), clamp(off, 0, distance(...line)), 0)
const offOf = (line: Line, p: Point) => frame(line[0], angleOf(line), p).along
const nearestOn = (line: Line, p: Point) => alongLine(line, offOf(line, p))

// Where two lines cross, if they do.
function crossing([a, b]: Line, [c, d]: Line): Point | undefined {
  const [r, s] = [{ x: b.x - a.x, y: b.y - a.y }, { x: d.x - c.x, y: d.y - c.y }]
  const by = r.x * s.y - r.y * s.x
  if (Math.abs(by) < 1e-6 * distance(a, b) * distance(c, d)) return undefined // parallel
  const [t, u] = [s, r].map((v) => ((c.x - a.x) * v.y - (c.y - a.y) * v.x) / by)
  return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { x: a.x + t * r.x, y: a.y + t * r.y } : undefined
}

const JOINT = 2 // items that only touch can be this far apart, being placed to the nearest 1/16"

// The end that a click at p makes, and where it lands: on the first of a corner or crossing, the middle of an edge, the spot straight
// across from the `first` end, and anywhere along an edge, that is within `reach`; otherwise on the floor, to the inch.
export function snapEnd(items: Item[], p: Point, reach: number, first?: Point): { end: MeasuredEnd; at: Point } {
  type Spot = { end: MeasuredEnd; at: Point }
  // The nearest; of those that touch it, the one whose item moves most freely.
  const nearest = (spots: Spot[]) => {
    const near = spots.filter((s) => distance(s.at, p) <= reach)
    const least = near.reduce<Spot | undefined>((a, s) => (a && distance(a.at, p) <= distance(s.at, p) ? a : s), undefined)
    return least && near.find((s) => distance(s.at, least.at) <= JOINT)
  }
  const edges = items.flatMap((item) => item.edges.map((edge) => ({ on: item.ref, edge, line: lineOf(item, edge) })))
    .filter(({ line }) => distance(...line) >= 1 && distance(nearestOn(line, p), p) <= reach)
  return (
    nearest([
      ...items.flatMap(({ ref, points }) => points.map((at, corner) => ({ end: { on: ref, corner }, at }))),
      ...edges.flatMap((a, i) => edges.slice(i + 1).flatMap((b): Spot[] => {
        const at = a.on === b.on ? undefined : crossing(a.line, b.line)
        return at ? [{ end: { crossing: [{ on: a.on, edge: a.edge }, { on: b.on, edge: b.edge }] }, at }] : []
      })),
    ]) ??
    nearest(edges.map(({ on, edge, line }) => ({ end: { on, edge, off: 'middle' }, at: middle(line) }))) ??
    nearest(edges.flatMap(({ on, edge, line }): Spot[] => {
      const off = first && offOf(line, first)
      return off === undefined || off < 0 || off > distance(...line) ? [] : [{ end: { on, edge, off: 'square' }, at: alongLine(line, off) }]
    })) ??
    nearest(edges.map(({ on, edge, line }) => {
      const [long, off] = [distance(...line), clamp(Math.round(offOf(line, p)), 0, distance(...line))]
      return { end: off > long / 2 ? { on, edge, off: long - off, far: true } : { on, edge, off }, at: alongLine(line, off) }
    })) ??
    (() => { const at = { x: snap(p.x), y: snap(p.y) }; return { end: { at }, at } })()
  )
}

// The item an end is on, as it stands on this page now: itself, or its replacement, or the ghost it has become. An end put on a ghost
// keeps to that place: the old one of an item moved since, or that of one removed or replaced.
export function itemOf(items: Item[], { id, of }: ItemRef): Item | undefined {
  const live = (test: (ref: ItemRef) => boolean) => items.find((i) => i.ref.of && test(i.ref))
  const drawn = (id: string) => items.find((i) => i.ref.id === id)
  if (of) return live((r) => r.id === id) ?? live((r) => r.of === of) ?? drawn(id)
  const own = id.replace(WAS, '')
  return drawn(own + WAS) ?? items.find((i) => i.ref.id === own && !i.ref.of) ?? drawn(id)
}

// Where two edges cross. If they no longer do but their items still cross, that is where the second edge, or else the first, or else
// neither, is still one of the two, nearest to the spot where the first edge comes closest to the second. Otherwise it is that spot.
function crossingOrNear([a, i]: [Item, number], [b, j]: [Item, number]): Point {
  const [line, other] = [lineOf(a, i), lineOf(b, j)]
  const closest = (points: Point[], off: (p: Point) => number) => points.reduce((p, q) => (off(q) < off(p) ? q : p))
  const met = crossing(line, other)
  if (met) return met
  const spot = closest([...line, ...other.map((p) => nearestOn(line, p))], (p) => distance(p, nearestOn(other, p)))
  const crossings = ([[a.edges, [j]], [[i], b.edges], [a.edges, b.edges]] as const)
    .map(([es, fs]) => es.flatMap((e) => fs.flatMap((f) => crossing(lineOf(a, e), lineOf(b, f)) ?? [])))
    .find((found) => found.length)
  return crossings ? closest(crossings, (p) => distance(p, spot)) : spot
}

// Where an end is now; undefined if what it is on is not drawn. One straight across needs the `first` end's place.
export function endPoint(items: Item[], end: MeasuredEnd, first?: Point): Point | undefined {
  if ('at' in end) return end.at
  if ('crossing' in end) {
    const [a, b] = end.crossing.map(({ on }) => itemOf(items, on))
    return a && b && crossingOrNear([a, end.crossing[0].edge], [b, end.crossing[1].edge])
  }
  const item = itemOf(items, end.on)
  if (!item) return undefined
  if ('corner' in end) return item.points[end.corner]
  const line = lineOf(item, end.edge)
  if (end.off === 'middle') return middle(line)
  if (end.off === 'square') return first && nearestOn(line, first)
  return alongLine(line, end.far ? distance(...line) - end.off : end.off)
}

export const addMeasurement = (doc: ProjectDocument, m: Measurement): ProjectDocument => ({ ...doc, measurements: [...(doc.measurements ?? []), m] })
export const removeMeasurement = (doc: ProjectDocument, id: string): ProjectDocument => ({ ...doc, measurements: doc.measurements?.filter((m) => m.id !== id) })

// Whether a page shows its Measurements, as it does until told not to.
export const measurementsShown = (doc: ProjectDocument, page: PlanScreen) => !doc.measurementsHidden?.includes(page)
export function showMeasurements(doc: ProjectDocument, page: PlanScreen, on: boolean): ProjectDocument {
  const hidden = (doc.measurementsHidden ?? []).filter((p) => p !== page)
  return { ...doc, measurementsHidden: on ? hidden : [...hidden, page] }
}
// `doc` showing them on the pages that `as` does, for an Undo, which leaves that as it is.
export function withShownAs(doc: ProjectDocument, as: ProjectDocument): ProjectDocument {
  const { measurementsHidden: _, ...rest } = doc
  return as.measurementsHidden ? { ...rest, measurementsHidden: as.measurementsHidden } : rest
}

// The Measurements a page shows, with where their ends are now. One whose item is not drawn is kept but left out, so it is there
// again once the item is.
export type DrawnMeasurement = Measurement & { points: Line }
export function drawnMeasurements(doc: ProjectDocument, page: PlanScreen, drawing: Pick<DrawnPlan, 'plan' | 'marks'> = drawnPlan(doc, page)): DrawnMeasurement[] {
  const made = measurementsShown(doc, page) ? (doc.measurements ?? []).filter((m) => m.page === page) : []
  if (!made.length) return []
  const items = measurable(drawing)
  return made.flatMap((m) => {
    const from = endPoint(items, m.from)
    const to = from && endPoint(items, m.to, from)
    return to ? [{ ...m, points: [from, to] }] : []
  })
}
