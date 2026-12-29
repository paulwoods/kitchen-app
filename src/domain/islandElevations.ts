import { drawnCabinet, elevationDrawing, elevations, elevationsOf, hasSomethingOn, JOINT, letters, NEAR, spanOf, type DrawnCabinet, type Elevation, type ElevationDrawing } from './elevations.ts'
import { itemsOver } from './fronts.ts'
import { INCH } from './length.ts'
import { COUNTERTOP, type Span } from './model.ts'
import { boxCorner, BOXES, boxName, cabinetsUnder, clip, CORNERS, frame, inside, isCasework, isEndPanel, isMolding, moldingAlong, spaceAt, topOfBox, unframe, UTILITIES, wallPoint, type Appliance, type Box, type Cabinet, type CabinetKind, type Countertop, type Plan, type Point, type UtilityPoint } from './project.ts'

// The Elevations of Island Groups, worked out from a Plan: which there are, and what each shows. Those of Walls are in elevations.ts.

// One side of one Island Group. `angle` is the way from its left end to its right as you face it: along that way, from the
// plan's origin, its floor-standing items run `from` one place `to` another, and across it from their `back` to their `front`,
// the nearest to you. `groupId` is
// that of its first Cabinet on the plan, and `id` that and the way the side faces.
export type GroupElevation = { id: string; groupId: string; itemIds: string[]; angle: number; from: number; to: number; back: number; front: number; spaceId?: string; space?: string; letter: string; name: string }
export type AnyElevation = Elevation | GroupElevation
export const isOfGroup = (e: AnyElevation): e is GroupElevation => 'itemIds' in e

type Standing = Cabinet | Appliance

const TOUCHING = 1.5 // how far apart touching sides can be: 1/16", and the rounding of what is turned
const FILLER = 3 * INCH // how far off a side a Wall, or what is attached to one, can be and still cover it
const SLIVER = INCH // what shows this little past something nearer is hidden: a dishwasher is 1/2" lower than the Cabinet behind it
const ORIGIN: Point = { x: 0, y: 0 }

const isCaseworkBox = (b: Box): b is Cabinet => BOXES[b.kind].group === 'cabinets' && isCasework(b.kind as CabinetKind)
const outline = (b: Box) => CORNERS.map((c) => boxCorner(b, c))
const holds = (b: Box, p: Point) => {
  const { along, across } = frame(b.position, b.angle, p)
  return Math.abs(along) <= b.width / 2 && Math.abs(across) <= b.depth / 2
}
// Places as you see them facing a side: x to your right, and y towards you.
const facing = (angle: number) => (p: Point): Point => {
  const { along, across } = frame(ORIGIN, angle, p)
  return { x: along, y: across }
}
// How far one angle is from another, from 0 to 180.
const apart = (a: number, b: number) => Math.abs(((((a - b) % 360) + 540) % 360) - 180)

// Which there are

// Every Elevation of a Plan: Space by Space, each one's Walls and then its Island Groups.
export function allElevations(plan: Plan): AnyElevation[] {
  const all = [...elevations(plan), ...islandGroupElevations(plan)]
  return [undefined, ...plan.spaces.map((s) => s.id)].flatMap((id) => all.filter((e) => e.spaceId === id))
}

// The one with an id: of an Island Group, also by another of its Cabinets, as when two groups become one.
export function findElevation(all: AnyElevation[], id: string | null | undefined): AnyElevation | undefined {
  const [itemId, side] = splitId(id ?? '')
  return all.find((e) => e.id === id) ?? all.find((e) => isOfGroup(e) && e.itemIds.includes(itemId) && splitId(e.id)[1] === side)
}
// The same one on another plan: of an Island Group, by any of its items that is there.
export const sameElevation = (all: AnyElevation[], e: AnyElevation): AnyElevation | undefined =>
  [e.id, ...(isOfGroup(e) ? e.itemIds.map((id) => `${id}.${splitId(e.id)[1]}`) : [])].map((id) => findElevation(all, id)).find((o) => o)
const splitId = (id: string) => [id.slice(0, id.lastIndexOf('.')), id.slice(id.lastIndexOf('.') + 1)]

// Those of a Wall, or of the Island Group an item is in.
export const elevationsWith = (plan: Plan, id: string): AnyElevation[] => [...elevationsOf(plan, id), ...islandGroupElevations(plan).filter((e) => e.itemIds.includes(id))]

export function islandGroupElevations(plan: Plan): GroupElevation[] {
  const groups = islandGroups(plan).flatMap((items) => {
    const cabinets = items.filter(isCaseworkBox)
    const widest = cabinets.reduce((a, b) => (b.width > a.width ? b : a))
    const turned = ((widest.angle % 90) + 90) % 90
    const square = 90 - turned < 1e-6 ? 0 : turned
    const all = [0, 1, 2, 3].map((i) => {
      const angle = square + 90 * i
      const points = items.flatMap(outline).map(facing(angle))
      const [from, to] = spanOf(points.map((p) => p.x)).map(Math.round)
      const [back, front] = spanOf(points.map((p) => p.y)).map(Math.round)
      return { id: `${cabinets[0].id}.i${i}`, groupId: cabinets[0].id, itemIds: items.map((b) => b.id), angle, from, to, back, front }
    })
    const [{ angle, from, to, back, front }] = all
    const center = unframe(ORIGIN, angle, (from + to) / 2, (back + front) / 2)
    const space = spaceAt(plan, center)
    if (plan.spaces.length && !space) return []
    const sides = all.filter((e) => !isCovered(plan, items, e.angle))
    return sides.length ? [{ space, center, sides: fromTheTop(sides) }] : []
  }).sort((a, b) => a.center.y - b.center.y || a.center.x - b.center.x)
  return groups.flatMap(({ space, sides }) => {
    const beside = groups.filter((g) => g.space === space)
    const number = beside.length > 1 ? ` ${beside.findIndex((g) => g.sides === sides) + 1}` : ''
    return sides.map((e, i): GroupElevation => ({ ...e, spaceId: space?.id, space: space?.name, letter: letters(i), name: `${space ? `${space.name} ` : ''}Island${number} ${letters(i)}` }))
  })
}

// Sides that go clockwise, from the one nearest the top of the plan on: the one on the left, of two level with each other.
function fromTheTop<S extends Pick<GroupElevation, 'angle' | 'from' | 'to' | 'front'>>(sides: S[]): S[] {
  const middles = sides.map((e) => unframe(ORIGIN, e.angle, (e.from + e.to) / 2, e.front))
  const top = Math.min(...middles.map((p) => p.y))
  const left = Math.min(...middles.filter((p) => p.y <= top + INCH).map((p) => p.x))
  const first = middles.findIndex((p) => p.y <= top + INCH && p.x === left)
  return [...sides.slice(first), ...sides.slice(0, first)]
}

// What stands on the floor away from the Walls, by group: what touches, or is under one Countertop, is in the same one. Each
// has a Cabinet that is more than an End Panel.
function islandGroups(plan: Plan): Standing[][] {
  const tops = plan.countertops.map((t) => new Set(under(plan, t).map((b) => b.id)))
  const joined = (a: Standing, b: Standing) => touch(a, b) || tops.some((ids) => ids.has(a.id) && ids.has(b.id))
  let left = [...plan.cabinets, ...plan.appliances].filter((b) => !b.wall && !b.elevation && !isMolding(b.kind))
  const groups: Standing[][] = []
  while (left.length) {
    const group = [left[0]]
    left = left.slice(1)
    for (const a of group) { // goes on through those it adds
      group.push(...left.filter((b) => joined(a, b)))
      left = left.filter((b) => !group.includes(b))
    }
    groups.push(group)
  }
  return groups.filter((g) => g.some(isCaseworkBox))
}

// Whether two boxes touch along a side, or overlap: not only at a corner.
function touch(a: Box, b: Box): boolean {
  const local = outline(b).map((p) => frame(a.position, a.angle, p)).map(({ along, across }) => ({ x: along, y: across }))
  const [x, y] = [a.width / 2 + TOUCHING, a.depth / 2 + TOUCHING]
  const shared = clip(local, [-x, x], [-y, y])
  const size = (values: number[]) => Math.max(...values) - Math.min(...values)
  return shared.length > 0 && Math.max(size(shared.map((p) => p.x)), size(shared.map((p) => p.y))) > 2 * TOUCHING
}

// What a Countertop covers, attached to a Wall or not.
const under = (plan: Plan, t: Countertop): Standing[] =>
  [...cabinetsUnder(plan, t.id), ...plan.appliances.filter((a) => topOfBox(a) <= t.height && inside(t.points, a.position))]

// How far towards you each edge of an area is at `x`, from its farthest: it lies between the first and second, the third and fourth, and so on.
const slice = (points: Point[], x: number): number[] =>
  points.flatMap((a, i) => {
    const b = points[(i + 1) % points.length]
    return (a.x - x) * (b.x - x) < 0 ? [a.y + ((x - a.x) / (b.x - a.x)) * (b.y - a.y)] : []
  }).sort((a, b) => a - b)
// The stretches between the places where any of these areas turns: in each of them they change evenly.
const evenParts = (areas: Point[][]): Span[] => {
  const cuts = [...new Set(areas.flat().map((p) => p.x))].sort((a, b) => a - b)
  return cuts.slice(1).map((to, i) => [cuts[i], to])
}
// The nearest of these areas at `x`; -Infinity if none is there.
const nearestAt = (areas: Point[][], x: number) => Math.max(...areas.map((a) => slice(a, x).at(-1) ?? -Infinity))

// Whether a side is behind Walls, or what is attached to them and as high, from end to end.
function isCovered(plan: Plan, items: Standing[], angle: number): boolean {
  const see = facing(angle)
  const mine = items.map((b) => ({ points: outline(b).map(see), top: topOfBox(b) }))
  const others = [
    ...plan.walls.map((w) => CORNERS.map(([i, j]) => wallPoint(w, i < 0 ? -w.thickness / 2 : w.length + w.thickness / 2, (j * w.thickness) / 2))).map((points) => ({ points, top: Infinity })), // as drawn, half their thickness past their corners
    ...[...plan.cabinets, ...plan.appliances].filter((b) => b.wall && !b.elevation && !isMolding(b.kind)).map((b) => ({ points: outline(b), top: topOfBox(b) })),
  ].map((o) => ({ ...o, points: o.points.map(see) }))
  const open = evenParts([...mine, ...others].map((o) => o.points)).filter(([a, b]) => {
    const x = (a + b) / 2
    const face = nearestAt(mine.map((o) => o.points), x)
    const top = Math.max(...mine.filter((o) => nearestAt([o.points], x) === face).map((o) => o.top))
    return face > -Infinity && !others.some((o) => {
      const edges = slice(o.points, x)
      return o.top >= top - SLIVER && edges.length > 0 && edges.at(-1)! > face && edges[0] <= face + FILLER
    })
  })
  return open.reduce((sum, [a, b]) => sum + b - a, 0) <= SLIVER
}

// What each shows

export const drawingOf = (plan: Plan, e: AnyElevation): ElevationDrawing => (isOfGroup(e) ? groupDrawing(plan, e) : elevationDrawing(plan, e))

type Seen = { left: number; right: number; bottom: number; top: number; near: number }

function groupDrawing(plan: Plan, e: GroupElevation): ElevationDrawing {
  const see = facing(e.angle)
  const items = [...plan.cabinets, ...plan.appliances].filter((b) => e.itemIds.includes(b.id))
  const cabinets = items.filter(isCaseworkBox)
  const fromLeft = (x: number) => Math.round(x - e.from) + 0 // + 0 turns -0 into 0
  const across = ([a, b]: Span) => ({ left: fromLeft(a), right: fromLeft(b) })
  const seen = (b: Box): Seen => {
    const points = outline(b).map(see)
    return { ...across(spanOf(points.map((p) => p.x))), bottom: b.elevation, top: topOfBox(b), near: Math.max(...points.map((p) => p.y)) }
  }
  const tops = plan.countertops.flatMap((t) => {
    const covered = under(plan, t)
    return covered.some((b) => e.itemIds.includes(b.id)) ? [{ t, others: covered.filter((b) => !e.itemIds.includes(b.id)) }] : []
  })
  const isOver = (p: Point) => items.some((b) => holds(b, p)) || tops.some(({ t, others }) => inside(t.points, p) && partOver(e, others)(p))

  const countertops = tops.flatMap(({ t, others }) => countertopSpans(e, t, items, others).map((span) => ({ id: t.id, name: 'Countertop', ...across(span), bottom: Math.max(0, t.height - COUNTERTOP), top: t.height })))

  const overhead = [...plan.cabinets, ...plan.appliances].filter((b) => !b.wall && b.elevation > 0 && !isMolding(b.kind) && b.kind !== 'cooktop' && isOver(b.position))
  const boxes = [...items, ...overhead].flatMap((b): (Seen & { b: Standing })[] => {
    // An Appliance set into a Cabinet is in its face, so shows on the side it faces only.
    const host = isCaseworkBox(b) || isEndPanel(b.kind) ? undefined : [...items, ...overhead].find((c) => isCaseworkBox(c) && holds(c, b.position) && b.elevation < topOfBox(c) && c.elevation < topOfBox(b))
    if (!host) return [{ b, ...seen(b) }]
    return apart(b.angle, e.angle) < 45 ? [{ b, ...seen(b), near: Math.max(seen(b).near, seen(host).near) }] : []
  })
  const shown = boxes.filter((s) => !isHidden(s, boxes))
  const placed = ({ b, ...s }: (typeof shown)[number]) => ({ ...s, id: b.id, name: boxName(b), kind: b.kind })
  const isEdgeOn = ({ b }: { b: Box }) => isEndPanel(b.kind) && Math.min(apart(b.angle, e.angle), apart(b.angle + 180, e.angle)) < 45

  const inCounter = [...plan.appliances.filter((a) => a.kind === 'cooktop'), ...plan.fixtures].flatMap((b) => {
    const over = cabinets.filter((c) => itemsOver(plan, c, [b.kind]).includes(b) && topOfBox(b) > c.elevation)
    if (!over.length && !(isOver(b.position) && b.elevation > 0)) return []
    const s = { ...seen(b), ...(over.length && { near: Math.max(...over.map((c) => seen(c).near)) }) } // as near as the face of what it is in
    const counters = countertops.map((t) => ({ ...t, near: Infinity }))
    return isHidden(s, [...boxes, ...counters]) ? [] : [{ ...s, id: b.id, name: boxName(b), kind: b.kind }]
  })

  // Moldings run along the tops of the Wall and Tall Cabinets here, and the End Panels beside them.
  const crowned = [...items, ...overhead].filter((b) => ['wall-cabinet', 'tall-cabinet', 'wall-end-panel', 'tall-end-panel', 'refrigerator-end-panel'].includes(b.kind))
  const moldings = plan.cabinets.filter((c) => isMolding(c.kind)).flatMap((m) => {
    const lines = crowned.length ? moldingAlong(m, crowned) : []
    if (!lines.length) return []
    const [start, end] = spanOf(lines.flat().map((p) => see(p).x))
    const [a, b] = spanOf(crowned.flatMap(outline).map((p) => see(p).x))
    const s = { ...across([Math.max(start, a - NEAR), Math.min(end, b + NEAR)]), bottom: m.elevation, top: topOfBox(m), near: Math.max(...lines.flat().map((p) => see(p).y)) }
    return isHidden(s, boxes) ? [] : [{ ...s, id: m.id, name: boxName(m) }]
  })

  const sides = islandGroupElevations(plan).filter((o) => o.groupId === e.groupId)
  const utilityPoints = plan.utilityPoints.flatMap((u) => {
    const lit = u.kind === 'light' && isOver(u.position) && [...items.filter((b) => holds(b, u.position)).map(topOfBox), ...tops.filter(({ t }) => inside(t.points, u.position)).map(({ t }) => t.height)].every((top) => u.height >= top)
    const place = lit ? { angle: e.angle, behind: false, everySide: true as const } : sideOf(plan, items, sides, u)
    return place && apart(place.angle, e.angle) < 1 ? [{ id: u.id, kind: u.kind, name: UTILITIES[u.kind].label, at: fromLeft(see(u.position).x), height: u.height, behind: place.behind, ...('everySide' in place && { everySide: place.everySide }) }] : []
  })

  const drawnCabinets = shown.filter((s) => isCaseworkBox(s.b) || (isEndPanel(s.b.kind) && !isEdgeOn(s))).map((s): DrawnCabinet =>
    isCaseworkBox(s.b) && apart(s.b.angle, e.angle) < 0.1 ? { ...drawnCabinet(plan, s.b, s), near: s.near } : { ...placed(s), kick: 0, rows: [] })
  const appliances = shown.filter((s) => !isCaseworkBox(s.b) && !isEndPanel(s.b.kind)).map(placed)
  return {
    islandGroup: true,
    width: e.to - e.from,
    height: Math.max(...[...boxes, ...countertops, ...inCounter, ...moldings].map((s) => s.top), ...utilityPoints.map((u) => u.height)),
    note: undefined,
    openings: [],
    cabinets: drawnCabinets,
    endPanels: shown.filter(isEdgeOn).map(placed),
    appliances, inCounter, countertops, moldings, corners: [], utilityPoints,
  }
}

// Whether the Project Packet has a page for it. Of a Wall, if something is on it. Of an Island Group, if a Front or an
// Appliance's front faces it, it has a Utility Point that is not on every side, or a Countertop reaches past it for seating.
export function belongsInPacket(plan: Plan, e: AnyElevation, overhang: number): boolean {
  if (!isOfGroup(e)) return hasSomethingOn(plan, e)
  const { cabinets, appliances, inCounter, utilityPoints } = groupDrawing(plan, e)
  const shown = new Set([...appliances, ...inCounter].map((a) => a.id))
  return cabinets.some((c) => c.rows.length) || plan.appliances.some((a) => shown.has(a.id) && apart(a.angle, e.angle) < 45)
    || utilityPoints.some((u) => !u.everySide) || reachesPast(plan, e, overhang)
}

// Whether a Countertop goes further than `overhang` past what stands on a side: in front of it, and as far from all else it covers.
function reachesPast(plan: Plan, e: GroupElevation, overhang: number): boolean {
  const see = facing(e.angle)
  const items = [...plan.cabinets, ...plan.appliances].filter((b) => e.itemIds.includes(b.id))
  const outlines = items.map((b) => outline(b).map(see))
  return plan.countertops.some((t) => {
    const covered = under(plan, t)
    if (!covered.some((b) => e.itemIds.includes(b.id))) return false
    const others = covered.filter((b) => !e.itemIds.includes(b.id))
    const [shape, isPart] = [t.points.map(see), partOver(e, others)]
    // Every inch along, a little off the sixteenths that corners are on.
    for (let x = e.from + 0.3; x < e.to; x += INCH) {
      const [face, edge] = [nearestAt(outlines, x), nearestAt([shape], x)]
      const p = unframe(ORIGIN, e.angle, x, edge)
      if (face > -Infinity && edge > face && isPart(p) && [...items, ...others].every((b) => {
        const { along, across } = frame(b.position, b.angle, p)
        return Math.max(Math.abs(along) - b.width / 2, Math.abs(across) - b.depth / 2) > overhang + TOUCHING
      })) return true
    }
    return false
  })
}

// Whether something is behind what is nearer, but for a sliver of its height.
// ponytail: a box turned at an angle hides as if all of it were as near as its nearest corner; cut its outline up if that ever shows.
function isHidden(s: Seen, all: Seen[]): boolean {
  const nearer = all.filter((o) => o.near > s.near + JOINT && Math.min(o.right, s.right) - Math.max(o.left, s.left) > JOINT)
  const cuts = [...new Set([s.left, s.right, ...nearer.flatMap((o) => [o.left, o.right]).filter((x) => x > s.left && x < s.right)])].sort((a, b) => a - b)
  return cuts.slice(1).every((to, i) => {
    const from = cuts[i]
    if (to - from <= JOINT) return true
    const over = nearer.filter((o) => o.left < to && o.right > from).sort((a, b) => a.bottom - b.bottom)
    let [open, at] = [0, s.bottom]
    for (const o of over) {
      open += Math.max(0, Math.min(o.bottom, s.top) - at)
      at = Math.max(at, Math.min(o.top, s.top))
    }
    return open + s.top - at <= SLIVER
  })
}

// Whether a place is over a group's part of a Countertop, whose other part covers `others`, attached to a Wall: not past an
// end or face of the group that one of them is beyond.
function partOver(e: GroupElevation, others: Box[]): (p: Point) => boolean {
  const see = facing(e.angle)
  const beyond = others.map((b) => outline(b).map(see)).map((points) => ({ x: spanOf(points.map((p) => p.x)), y: spanOf(points.map((p) => p.y)) }))
  const shares = ([a, b]: Span, [c, d]: Span) => Math.min(b, d) - Math.max(a, c) > INCH
  const [level, deep] = [beyond.filter((o) => shares(o.y, [e.back, e.front])), beyond.filter((o) => shares(o.x, [e.from, e.to]))]
  const limits = [
    ...(level.some((o) => o.x[1] <= e.from + INCH) ? [(p: Point) => p.x >= e.from] : []),
    ...(level.some((o) => o.x[0] >= e.to - INCH) ? [(p: Point) => p.x <= e.to] : []),
    ...(deep.some((o) => o.y[1] <= e.back + INCH) ? [(p: Point) => p.y >= e.back] : []),
    ...(deep.some((o) => o.y[0] >= e.front - INCH) ? [(p: Point) => p.y <= e.front] : []),
  ]
  return (p) => limits.every((within) => within(see(p)))
}

// Where a group's part of a Countertop shows along a side: in two where something as high stands in front of it, as a range
// it goes round does.
function countertopSpans(e: GroupElevation, t: Countertop, items: Standing[], others: Box[]): Span[] {
  const see = facing(e.angle)
  const isPart = partOver(e, others)
  const shape = t.points.map(see)
  const boxes = items.map((b) => ({ points: outline(b).map(see), high: topOfBox(b) >= t.height - JOINT }))
  const high = boxes.filter((b) => b.high).map((b) => b.points)
  const ends = [{ x: e.from, y: 0 }, { x: e.to, y: 0 }] // where a shared one can be cut
  // Of one that goes on over what is attached to a Wall, what reaches past the group there is only a strip along that.
  const least = others.length ? Math.min(...boxes.map((b) => { const [y0, y1] = spanOf(b.points.map((p) => p.y)); return y1 - y0 })) / 2 : 0
  return evenParts([shape, ...high, ends]).reduce<Span[]>((spans, [from, to]) => {
    const x = (from + to) / 2
    const edges = slice(shape, x)
    if (!edges.length || !isPart(unframe(ORIGIN, e.angle, x, (e.back + e.front) / 2))) return spans
    const deep = edges.reduce((sum, y, i) => (i % 2 ? sum + Math.max(0, Math.min(y, e.front) - Math.max(edges[i - 1], e.back)) : sum), 0)
    if (deep < least || edges.at(-1)! < nearestAt(high, x) - JOINT) return spans
    const last = spans.at(-1)
    return last && from - last[1] < JOINT ? [...spans.slice(0, -1), [last[0], to]] : [...spans, [from, to]]
  }, [])
}

// The one side of a group that a Utility Point is on, if it is on any: the nearest within 6", or, further in, the one that the
// front of what it is in faces, where it is `behind` that. A side with no Elevation gives it to the nearest that has.
function sideOf(plan: Plan, items: Standing[], sides: GroupElevation[], { position }: UtilityPoint): { angle: number; behind: boolean } | undefined {
  const holder = items.toReversed().find((b) => holds(b, position)) // an Appliance before the Cabinet it is in
  const inWall = plan.walls.some((w) => {
    const { along, across } = frame(w.start, w.angle, position)
    return Math.abs(across) <= w.thickness / 2 + INCH && along >= -w.thickness / 2 && along <= w.length + w.thickness / 2
  })
  const inAttached = [...plan.cabinets, ...plan.appliances].some((b) => b.wall && holds(b, position))
  if (!holder && (inWall || inAttached)) return undefined // it is that Wall's
  const all = [0, 90, 180, 270].map((turn) => ({ angle: sides[0].angle + turn, off: offSide(items, sides[0].angle + turn, position) }))
  const nearest = (some: typeof all) => some.reduce((a, b) => (b.off < a.off ? b : a))
  const its = nearest(all).off <= NEAR ? nearest(all) : holder && all.reduce((a, b) => (apart(b.angle, holder.angle) < apart(a.angle, holder.angle) ? b : a))
  if (!its) return undefined
  const drawn = all.filter((s) => sides.some((o) => apart(o.angle, s.angle) < 1))
  const on = drawn.includes(its) ? its : nearest(drawn)
  return { angle: on.angle, behind: !!holder && on.off > NEAR }
}

// How far a place is from a side of a group: from the nearest face on it with nothing of the group in front.
function offSide(items: Standing[], angle: number, position: Point): number {
  const see = facing(angle)
  const p = see(position)
  const faces = items.map((b) => outline(b).map(see)).map((points) => ({ x: spanOf(points.map((q) => q.x)), y: Math.max(...points.map((q) => q.y)) }))
  return Math.min(...faces.map(({ x: [a, b], y }) => {
    const x = Math.max(a, Math.min(b, p.x))
    return faces.some((o) => o.x[0] < x && o.x[1] > x && o.y > y + JOINT) ? Infinity : Math.hypot(p.x - x, p.y - y)
  }))
}
