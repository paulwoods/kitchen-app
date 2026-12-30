import { frontRows, itemsOver, toeKick, type FrontRow } from './fronts.ts'
import { INCH } from './length.ts'
import { alongFace, ceilingNote, COUNTERTOP, roomSides, wallHeights, type Span } from './model.ts'
import { boxCorner, boxName, cabinetsUnder, CORNERS, frame, inside, isCasework, isEndPanel, isMolding, moldingAlong, OPENINGS, signedArea, spaceAt, topOfBox, UTILITIES, wallEnd, wallPoint, type Box, type BoxKind, type Cabinet, type OpeningKind, type Plan, type Point, type UtilityKind, type UtilityPoint, type Wall } from './project.ts'

// Elevations, worked out from a Plan: which there are, and what each shows, without knowing what draws it.

// One side of one Wall, `from` one place along it `to` another. `id` holds while nothing splits that side anew.
export type Elevation = { id: string; wallId: string; side: 1 | -1; from: number; to: number; spaceId?: string; space?: string; letter: string; name: string }

const NARROWEST = 12 * INCH // a side narrower than this needs something on it to have an Elevation
export const JOINT = 1 // how far things that only touch can overlap, being placed to the nearest 1/16"
const SHORT = 2 * INCH // how far off a Wall's face another can stop and still meet it
export const NEAR = 6 * INCH // how far off a Wall's face a Utility Point, or what stands in a corner, still belongs to it

// Every Elevation of a Plan: Space by Space, and in each clockwise from the one nearest the top.
export function elevations(plan: Plan): Elevation[] {
  const noSpaces = !plan.spaces.length
  const sides = plan.walls.flatMap((w) => {
    const facing = noSpaces ? roomSides(plan, w) : ([1, -1] as const)
    return facing.flatMap((side) =>
      stretches(plan, w, side).flatMap(([from, to], i) => {
        if (to - from < NARROWEST && !hasSomething(plan, w, side, [from, to])) return []
        const space = mostlyFacing(plan, w, side, [from, to])
        return noSpaces || space ? [{ id: `${w.id}.${side > 0 ? 'r' : 'l'}${i}`, wallId: w.id, side, from, to, space, middle: wallPoint(w, (from + to) / 2, (side * w.thickness) / 2) }] : []
      }))
  })
  return (noSpaces ? [undefined] : plan.spaces).flatMap((s) => {
    const round = clockwise(plan, s?.points)
    const all = sides.filter((e) => e.space === s).sort((a, b) => round(a.middle) - round(b.middle))
    const top = Math.min(...all.map((e) => e.middle.y))
    const level = all.filter((e) => e.middle.y <= top + INCH)
    const first = all.indexOf(level.reduce((a, b) => (b.middle.x < a.middle.x ? b : a), level[0]))
    return [...all.slice(first), ...all.slice(0, first)].map(({ space, middle: _, ...e }, i): Elevation =>
      ({ ...e, spaceId: space?.id, space: space?.name, letter: letters(i), name: `${space?.name ?? 'Elevation'} ${letters(i)}` }))
  })
}

export const elevationsOf = (plan: Plan, wallId: string) => elevations(plan).filter((e) => e.wallId === wallId)

// A to Z, then AA, AB and so on.
export const letters = (i: number): string => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))

// How far round a room each place is, clockwise: along a Space's outline to where it is nearest, so that a room of any
// shape is gone round as you would walk it, or, with no Space, round the middle of the Walls.
function clockwise(plan: Plan, outline?: Point[]): (p: Point) => number {
  if (!outline) {
    const points = plan.walls.flatMap((w) => [w.start, wallEnd(w)])
    const between = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
    const middle = { x: between(points.map((p) => p.x)), y: between(points.map((p) => p.y)) }
    return (p) => Math.atan2(p.y - middle.y, p.x - middle.x)
  }
  const points = signedArea(outline) > 0 ? outline : outline.toReversed()
  return (p) => {
    let [best, nearest, gone] = [0, Infinity, 0]
    points.forEach((a, i) => {
      const b = points[(i + 1) % points.length]
      const length = Math.hypot(b.x - a.x, b.y - a.y)
      const { along, across } = frame(a, (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI, p)
      const at = Math.max(0, Math.min(length, along))
      const off = Math.hypot(along - at, across)
      if (off < nearest) [best, nearest] = [gone + at, off]
      gone += length
    })
    return best
  }
}

// The Space that most of a stretch of a Wall's side faces.
function mostlyFacing(plan: Plan, w: Wall, side: 1 | -1, [from, to]: Span) {
  const facing = alongFace(w, side, [from, to]).flatMap((p) => spaceAt(plan, p) ?? [])
  const count = (id: string) => facing.filter((s) => s.id === id).length
  return facing.length ? facing.reduce((a, b) => (count(b.id) > count(a.id) ? b : a)) : undefined
}

// The clear stretches of one side of a Wall, between the Walls that come out on it, to the nearest 1/16" as all lengths are.
function stretches(plan: Plan, w: Wall, side: 1 | -1): Span[] {
  const others = plan.walls.filter((o) => o !== w)
  const taken = others.filter((o) => comesOut(w, side, o)).flatMap((o) => {
    const span = covers(w, side, o, JOINT) ?? covers(w, side, o, SHORT)
    return span ? [span] : []
  }).sort((a, b) => a[0] - b[0])
  const away = others.filter((o) => !comesOut(w, side, o))
  let at = outerCorner(away, w, side, 0)
  const last = outerCorner(away, w, side, w.length)
  const clear: Span[] = []
  for (const [from, to] of taken) {
    if (Math.min(from, last) - at > JOINT) clear.push([at, Math.min(from, last)])
    at = Math.max(at, to)
  }
  return last - at > JOINT ? [...clear, [at, last]] : clear
}

// Whether another Wall comes out on a side of this one: not if it carries on in line with it, or leaves it on the other side.
const comesOut = (w: Wall, side: 1 | -1, o: Wall) => [o.start, wallEnd(o)].some((p) => side * frame(w.start, w.angle, p).across > w.thickness / 2 + JOINT)

// The Walls just past an end of a stretch of a Wall's side, `out` being the way there: coming out on it, or in line with it.
function wallsAt(plan: Plan, w: Wall, side: 1 | -1, end: number, out: 1 | -1): Wall[] {
  const places = [0, side * (w.thickness / 2 + SHORT + JOINT)].map((across) => wallPoint(w, end + (out * INCH) / 2, across))
  return plan.walls.filter((o) => o !== w && places.some((p) => {
    const { along, across } = frame(o.start, o.angle, p)
    return Math.abs(across) <= o.thickness / 2 && along >= -o.thickness / 2 && along <= o.length + o.thickness / 2
  }))
}

// The stretch of a Wall's face that another covers, no further off than `reach`. Walls end half their thickness past their
// corners, as they are drawn.
function covers(w: Wall, side: 1 | -1, o: Wall, reach: number): Span | undefined {
  const half = o.thickness / 2
  const corners = CORNERS.map(([i, j]) => wallPoint(o, i < 0 ? -half : o.length + half, j * half))
    .map((p) => fromFace(w, side, p))
  const at = corners.flatMap((a, i) => {
    const b = corners[(i + 1) % corners.length]
    const cut = (off: number) => ((a.off - off) * (b.off - off) < 0 ? [a.along + ((off - a.off) / (b.off - a.off)) * (b.along - a.along)] : [])
    return [...(a.off >= 0 && a.off <= reach ? [a.along] : []), ...cut(0), ...cut(reach)]
  })
  return at.length ? [Math.round(Math.min(...at)), Math.round(Math.max(...at))] : undefined
}

// Where a side ends, `end` along its Wall: there, or at the outside corner if a Wall there turns away from this side.
function outerCorner(others: Wall[], w: Wall, side: 1 | -1, end: number): number {
  const out = end ? 1 : -1
  const corners = others.flatMap((o) => {
    const { along, across } = frame(o.start, o.angle, wallPoint(w, end))
    const half = o.thickness / 2
    const meets = Math.abs(across) <= half + JOINT && along >= -half - JOINT && along <= o.length + half + JOINT
    const turn = Math.sin(((o.angle - w.angle) * Math.PI) / 180)
    if (!meets || Math.abs(turn) < 0.25) return [] // in line with it, or nearly
    // Where the line of this face crosses those of the other Wall's two.
    const cos = Math.cos(((o.angle - w.angle) * Math.PI) / 180)
    const from = frame(w.start, w.angle, o.start)
    return [half, -half].map((h) => from.along + (((side * w.thickness) / 2 - from.across) * cos - h) / turn)
  })
  return Math.round(out * Math.max(out * end, ...corners.map((c) => out * c)))
}

export const spanOf = (values: number[]): Span => [Math.min(...values), Math.max(...values)]
const overlaps = ([a, b]: Span, [c, d]: Span) => Math.min(b, d) - Math.max(a, c) > JOINT

const openingsOn = (plan: Plan, w: Wall, part: Span) => plan.openings.filter((o) => o.wallId === w.id && overlaps([o.offset, o.offset + o.width], part))
// What hangs on a stretch of a Wall's side: past the Wall's own end too, where an End Panel can be.
const attached = <B extends Plan['cabinets'][number] | Plan['appliances'][number]>(boxes: B[], w: Wall, side: 1 | -1, [from, to]: Span) => {
  const part: Span = [from <= 0 ? -Infinity : from, to >= w.length ? Infinity : to]
  return boxes.filter((b) => b.wall?.wallId === w.id && b.wall.side === side && overlaps([b.wall.along - b.width / 2, b.wall.along + b.width / 2], part))
}
const backsplashesOn = (plan: Plan, w: Wall, side: 1 | -1, part: Span) => plan.backsplashes.filter((b) => b.wallId === w.id && b.side === side && overlaps([b.offset, b.offset + b.width], part))
const hasSomething = (plan: Plan, w: Wall, side: 1 | -1, part: Span) =>
  openingsOn(plan, w, part).length + backsplashesOn(plan, w, side, part).length + attached(plan.cabinets, w, side, part).length + attached(plan.appliances, w, side, part).length + utilitiesBy(plan, w, side, part).length > 0
// Whether an Elevation has a Cabinet, Appliance, Opening, Backsplash or Utility Point on it: what only stands in its corner is on another.
export const hasSomethingOn = (plan: Plan, { wallId, side, from, to }: Elevation) => hasSomething(plan, plan.walls.find((w) => w.id === wallId)!, side, [from, to])

// How far along a Wall a place is, and how far off the face of one side of it.
function fromFace(w: Wall, side: 1 | -1, p: Point): { along: number; off: number } {
  const { along, across } = frame(w.start, w.angle, p)
  return { along, off: side * across - w.thickness / 2 }
}

// The Utility Points within 6" of a side's face. One inside the Wall is on the only side with a room, or else the side it is
// nearer, or on both from the very middle.
function utilitiesBy(plan: Plan, w: Wall, side: 1 | -1, [from, to]: Span): UtilityPoint[] {
  const rooms = roomSides(plan, w)
  const deepest = rooms.length === 1 && rooms[0] === side ? w.thickness : w.thickness / 2
  return plan.utilityPoints.filter((u) => {
    const { along, off } = fromFace(w, side, u.position)
    return along >= from - JOINT && along <= to + JOINT && off <= NEAR && off >= -Math.min(NEAR, deepest) - 0.01
  })
}

// Where along a Wall an area lies in front of it, over at least `least` of the first `depth` off its face.
function reaches(w: Wall, side: 1 | -1, points: Point[], depth: number, least: number): Span[] {
  const edges = points.map((p, i) => [p, points[(i + 1) % points.length]].map((q) => fromFace(w, side, q)))
  const crossing = ([a, b]: typeof edges[number], off: number) => ((a.off - off) * (b.off - off) < 0 ? [a.along + ((off - a.off) / (b.off - a.off)) * (b.along - a.along)] : [])
  // Cut where its outline turns, or comes to the face or to `depth`: between two cuts it changes evenly.
  const cuts = [...new Set(edges.flatMap((e) => [e[0].along, ...crossing(e, 0), ...crossing(e, depth)]))].sort((a, b) => a - b)
  return cuts.slice(1).reduce<Span[]>((spans, to, i) => {
    const from = cuts[i]
    const middle = (from + to) / 2
    const offs = edges.flatMap(([a, b]) => ((a.along - middle) * (b.along - middle) < 0 ? [a.off + ((middle - a.along) / (b.along - a.along)) * (b.off - a.off)] : [])).sort((a, b) => a - b)
    const covered = offs.reduce((sum, off, k) => (k % 2 ? sum + Math.max(0, Math.min(off, depth) - Math.max(offs[k - 1], 0)) : sum), 0)
    if (covered < least) return spans
    const last = spans.at(-1)
    return last && from - last[1] < JOINT ? [...spans.slice(0, -1), [last[0], to]] : [...spans, [from, to]]
  }, [])
}

// Where something is on an Elevation: from its left end, and off the floor.
// `near` is how near to you its front is, on an Elevation where some things stand in front of others.
type Placed = { id: string; name: string; left: number; right: number; bottom: number; top: number; near?: number }
export type DrawnRow = Pick<FrontRow, 'kind' | 'glass'> & { bottom: number; top: number; doors: { hinge: 'left' | 'right'; left: number; right: number }[] }
export type DrawnCabinet = Placed & { kind: BoxKind; kick: number; rows: DrawnRow[] } // kick: how high its toe kick is, if it has any
export type ElevationDrawing = {
  islandGroup?: true // of an Island Group: no Wall behind, its `width` is what stands on the floor's, and its `height` that of the highest thing on it
  width: number
  height: number
  note?: string
  backsplashes: (Placed & { material?: string })[] // on the Wall's face, behind all the rest: an Opening it meets is cut out of it by being drawn over it
  openings: (Placed & { kind: OpeningKind; leaves: number })[]
  cabinets: DrawnCabinet[] // boxes of casework, the nearer after the farther
  endPanels: (Placed & { kind: BoxKind })[]
  appliances: Placed[]
  inCounter: (Placed & { kind: BoxKind })[] // sinks, faucets and cooktops
  countertops: Placed[] // one that goes round something has a part on either side of it
  moldings: Placed[]
  corners: Placed[] // what is on the Walls at either end and stands in the corner
  utilityPoints: { id: string; kind: UtilityKind; name: string; at: number; height: number; behind: boolean; everySide?: boolean }[] // behind: a Cabinet or Appliance hides it; everySide: a light or exhaust vent over an Island Group
}

// What an Elevation shows, as you stand facing it. `height` is the Wall's, and `note` says so if it had to be guessed.
export function elevationDrawing(plan: Plan, { wallId, side, from, to }: Elevation): ElevationDrawing {
  const w = plan.walls.find((w) => w.id === wallId)!
  // The left end is where the Wall starts on the side clockwise of it, and where it ends on the other.
  const fromLeft = (along: number) => Math.round(side > 0 ? along - from : to - along) + 0 // + 0 turns -0 into 0
  const across = (a: number, b: number) => (side > 0 ? { left: fromLeft(a), right: fromLeft(b) } : { left: fromLeft(b), right: fromLeft(a) })
  const part: Span = [from, to]
  const hung = attached(plan.cabinets, w, side, part)
  const cabinets = hung.filter((c) => isCasework(c.kind)).sort((a, b) => a.depth - b.depth) // the nearer over the farther
  // From one end of a box to the other along the Wall, however it is turned.
  const lengthOf = (b: Box): Span => spanOf(CORNERS.map((c) => frame(w.start, w.angle, boxCorner(b, c)).along))
  const placed = (b: Box): Placed => ({ id: b.id, name: boxName(b), ...across(...lengthOf(b)), bottom: b.elevation, top: topOfBox(b) })
  // Over a Cabinet, and not only under it as a sink is under a Wall Cabinet.
  const inCounter = new Set(cabinets.flatMap((c) => itemsOver(plan, c, ['sink', 'faucet', 'cooktop']).filter((b) => topOfBox(b) > c.elevation && overlaps(lengthOf(b), part))))
  const appliances = attached(plan.appliances, w, side, part)
  const shown: Box[] = [...hung.filter((c) => !isMolding(c.kind)), ...appliances]

  const [before, after] = [wallsAt(plan, w, side, from, -1), wallsAt(plan, w, side, to, 1)]
  // What is long enough to run on past this Wall's end does, unless another Wall is there.
  const within = ([a, b]: Span): Span => [before.length ? Math.max(a, from) : a, after.length ? Math.min(b, to) : b]

  const countertops = plan.countertops.flatMap((t): Placed[] => {
    const under = new Set(cabinetsUnder(plan, t.id).map((c) => c.id))
    const covered = shown.filter((b) => under.has(b.id) || (appliances.some((a) => a === b) && topOfBox(b) <= t.height && inside(t.points, b.position)))
    if (!covered.length) return []
    const depths = covered.map((b) => b.depth)
    return reaches(w, side, t.points, Math.max(...depths), Math.min(...depths) / 2)
      .map(within)
      .filter((span) => covered.some((b) => overlaps(span, lengthOf(b))))
      .map((span) => ({ id: t.id, name: 'Countertop', ...across(...span), bottom: Math.max(0, t.height - COUNTERTOP), top: t.height }))
  })

  // Moldings run along the tops of Wall and Tall Cabinets, and the End Panels beside them.
  const crowned = hung.filter((c) => !isMolding(c.kind) && !['base-cabinet', 'base-end-panel'].includes(c.kind))
  const moldings = plan.cabinets.filter((c) => isMolding(c.kind)).flatMap((m): Placed[] => {
    // Only its lines along the fronts: one along a Cabinet's side is seen end on, in the miter of the line it meets.
    const spans = crowned.length ? moldingAlong(m, crowned).filter(([a, b]) => {
      const [p, q] = [fromFace(w, side, a), fromFace(w, side, b)]
      return Math.abs(q.along - p.along) > Math.abs(q.off - p.off)
    }).map((outline) => spanOf(outline.map((p) => fromFace(w, side, p).along))) : []
    if (!spans.length) return []
    const [a, b] = spanOf(crowned.flatMap(lengthOf))
    const [start, end] = within(spanOf(spans.flat()))
    return [{ id: m.id, name: boxName(m), ...across(Math.max(start, a - NEAR), Math.min(end, b + NEAR)), bottom: m.elevation, top: topOfBox(m) }]
  })

  const corners = ([[before, from], [after, to]] as const).flatMap(([walls, end]) =>
    [...plan.cabinets, ...plan.appliances].filter((b) => {
      const beside = walls.find((o) => o.id === b.wall?.wallId)
      if (!beside || !comesOut(w, side, beside)) return false
      const places = CORNERS.map((c) => fromFace(w, side, boxCorner(b, c)))
      const [near, far] = spanOf(places.map((p) => p.off))
      const middle = fromFace(w, side, b.position).along
      return near <= NEAR && far > 0 && (end === from ? middle > from : middle < to) && overlaps(lengthOf(b), part)
    }))

  // The nearest to you of what stands in front of the Wall at a place on it.
  const hides = [...shown, ...corners].map((b) => ({ b, length: lengthOf(b), front: Math.max(...CORNERS.map((c) => fromFace(w, side, boxCorner(b, c)).off)) }))
  const near = new Set(utilitiesBy(plan, w, side, part))
  const utilityPoints = plan.utilityPoints.flatMap((u) => {
    const { along, off } = fromFace(w, side, u.position)
    const footprint = shown.some((b) => {
      const { along, across } = frame(b.position, b.angle, u.position)
      return Math.abs(along) <= b.width / 2 && Math.abs(across) <= b.depth / 2
    })
    if (!near.has(u) && !(footprint && along >= from && along <= to)) return []
    const behind = hides.some(({ b, length: [a, z], front }) => along > a && along < z && off < front && u.height < topOfBox(b) && (u.height > b.elevation || !b.elevation))
    return [{ id: u.id, kind: u.kind, name: UTILITIES[u.kind].label, at: fromLeft(along), height: u.height, behind }]
  })

  return {
    width: to - from,
    height: wallHeights(plan).heights.get(wallId)!,
    note: w.height === undefined ? ceilingNote(plan) : undefined,
    // One that runs on behind a Wall that comes out here is on the next Elevation from there.
    backsplashes: backsplashesOn(plan, w, side, part).map((b) => ({ id: b.id, name: 'Backsplash', material: b.material, ...across(Math.max(b.offset, from), Math.min(b.offset + b.width, to)), bottom: b.elevation, top: b.elevation + b.height })),
    openings: openingsOn(plan, w, [from, to]).map((o) => ({
      id: o.id, kind: o.kind, name: OPENINGS[o.kind].label, ...across(o.offset, o.offset + o.width), bottom: o.sillHeight, top: o.sillHeight + o.height,
      leaves: o.kind !== 'door' ? 0 : o.doorType === 'double-swing' || o.doorType === 'saloon' ? 2 : 1,
    })),
    cabinets: cabinets.map((c) => drawnCabinet(plan, c, across(c.wall!.along - c.width / 2, c.wall!.along + c.width / 2))),
    endPanels: hung.filter((c) => isEndPanel(c.kind)).map((c) => ({ ...placed(c), kind: c.kind })),
    appliances: appliances.map(placed),
    inCounter: [...inCounter].map((b) => ({ ...placed(b), kind: b.kind })),
    countertops, moldings, corners: corners.map(placed), utilityPoints,
  }
}

// A Cabinet with its Front to you, `left` to `right` on an Elevation.
export function drawnCabinet(plan: Plan, c: Cabinet, { left, right }: { left: number; right: number }): DrawnCabinet {
  const kick = toeKick(c)
  let top = topOfBox(c)
  const rows = frontRows(plan, c).map(({ kind, glass, hinge, height }): DrawnRow => {
    const row = { kind, ...(glass && { glass }), top, bottom: Math.max(top - height, c.elevation + kick) }
    top -= height
    const middle = (left + right) / 2
    const doors: DrawnRow['doors'] =
      kind === 'door' ? [{ hinge: hinge ?? 'left', left, right }]
      : kind === 'doors' ? [{ hinge: 'left', left, right: middle }, { hinge: 'right', left: middle, right }]
      : []
    return { ...row, doors }
  }).filter((r) => r.top - r.bottom >= INCH / 2) // or nothing of it shows above the toe kick
  return { id: c.id, kind: c.kind, name: boxName(c), left, right, bottom: c.elevation, top: topOfBox(c), kick, rows }
}
