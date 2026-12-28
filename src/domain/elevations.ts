import { frontRows, toeKick, type FrontRow } from './fronts.ts'
import { INCH } from './length.ts'
import { alongFace, ceilingNote, roomSides, wallHeights, type Span } from './model.ts'
import { boxName, CORNERS, frame, isCasework, OPENINGS, signedArea, spaceAt, topOfBox, wallEnd, wallPoint, type OpeningKind, type Plan, type Point, type Wall } from './project.ts'

// Elevations, worked out from a Plan: which there are, and what each shows, without knowing what draws it.

// One side of one Wall, `from` one place along it `to` another. `id` holds while nothing splits that side anew.
export type Elevation = { id: string; wallId: string; side: 1 | -1; from: number; to: number; spaceId?: string; space?: string; letter: string; name: string }

const NARROWEST = 12 * INCH // a side narrower than this needs something on it to have an Elevation
const JOINT = 1 // how far things that only touch can overlap, being placed to the nearest 1/16"
const SHORT = 2 * INCH // how far off a Wall's face another can stop and still meet it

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
const letters = (i: number): string => (i < 26 ? '' : letters(Math.floor(i / 26) - 1)) + String.fromCharCode(65 + (i % 26))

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
  // One that carries on in line with this Wall, or leaves it on the other side, doesn't come out on this one.
  const comesOut = (o: Wall) => [o.start, wallEnd(o)].some((p) => side * frame(w.start, w.angle, p).across > w.thickness / 2 + JOINT)
  const taken = others.filter(comesOut).flatMap((o) => {
    const span = covers(w, side, o, JOINT) ?? covers(w, side, o, SHORT)
    return span ? [span] : []
  }).sort((a, b) => a[0] - b[0])
  const away = others.filter((o) => !comesOut(o))
  let at = outerCorner(away, w, side, 0)
  const last = outerCorner(away, w, side, w.length)
  const clear: Span[] = []
  for (const [from, to] of taken) {
    if (Math.min(from, last) - at > JOINT) clear.push([at, Math.min(from, last)])
    at = Math.max(at, to)
  }
  return last - at > JOINT ? [...clear, [at, last]] : clear
}

// The stretch of a Wall's face that another covers, no further off than `reach`. Walls end half their thickness past their
// corners, as they are drawn.
function covers(w: Wall, side: 1 | -1, o: Wall, reach: number): Span | undefined {
  const half = o.thickness / 2
  const corners = CORNERS.map(([i, j]) => wallPoint(o, i < 0 ? -half : o.length + half, j * half))
    .map((p) => frame(w.start, w.angle, p)).map(({ along, across }) => ({ along, off: side * across - w.thickness / 2 }))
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

const overlaps = ([a, b]: Span, [c, d]: Span) => Math.min(b, d) - Math.max(a, c) > JOINT

const openingsOn = (plan: Plan, w: Wall, part: Span) => plan.openings.filter((o) => o.wallId === w.id && overlaps([o.offset, o.offset + o.width], part))
const attached = <B extends Plan['cabinets'][number] | Plan['appliances'][number]>(boxes: B[], w: Wall, side: 1 | -1, part: Span) =>
  boxes.filter((b) => b.wall?.wallId === w.id && b.wall.side === side && overlaps([b.wall.along - b.width / 2, b.wall.along + b.width / 2], part))
const hasSomething = (plan: Plan, w: Wall, side: 1 | -1, part: Span) =>
  openingsOn(plan, w, part).length + attached(plan.cabinets, w, side, part).length + attached(plan.appliances, w, side, part).length > 0

// Where something is on an Elevation: from its left end, and off the floor.
type Placed = { id: string; name: string; left: number; right: number; bottom: number; top: number }
export type DrawnRow = Pick<FrontRow, 'kind' | 'glass'> & { bottom: number; top: number; doors: { hinge: 'left' | 'right'; left: number; right: number }[] }
export type DrawnCabinet = Placed & { kick: number; rows: DrawnRow[] } // kick: how high its toe kick is, if it has any
export type ElevationDrawing = { width: number; height: number; note?: string; openings: (Placed & { kind: OpeningKind; leaves: number })[]; cabinets: DrawnCabinet[] }

// What an Elevation shows, as you stand facing it. `height` is the Wall's, and `note` says so if it had to be guessed.
export function elevationDrawing(plan: Plan, { wallId, side, from, to }: Elevation): ElevationDrawing {
  const w = plan.walls.find((w) => w.id === wallId)!
  // The left end is where the Wall starts on the side clockwise of it, and where it ends on the other.
  const across = (a: number, b: number) => (side > 0 ? { left: a - from, right: b - from } : { left: to - b, right: to - a })
  const cabinets = attached(plan.cabinets.filter((c) => isCasework(c.kind)), w, side, [from, to]).sort((a, b) => a.depth - b.depth) // the nearer over the farther
  return {
    width: to - from,
    height: wallHeights(plan).heights.get(wallId)!,
    note: w.height === undefined ? ceilingNote(plan) : undefined,
    openings: openingsOn(plan, w, [from, to]).map((o) => ({
      id: o.id, kind: o.kind, name: OPENINGS[o.kind].label, ...across(o.offset, o.offset + o.width), bottom: o.sillHeight, top: o.sillHeight + o.height,
      leaves: o.kind !== 'door' ? 0 : o.doorType === 'double-swing' || o.doorType === 'saloon' ? 2 : 1,
    })),
    cabinets: cabinets.map((c) => {
      const { left, right } = across(c.wall!.along - c.width / 2, c.wall!.along + c.width / 2)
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
      return { id: c.id, name: boxName(c), left, right, bottom: c.elevation, top: topOfBox(c), kick, rows }
    }),
  }
}
