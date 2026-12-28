import { FOOT, INCH, formatLength } from './length.ts'
import { lookColor, STANDARD } from './looks.ts'
import {
  boxCorner,
  CORNERS,
  frame,
  inside,
  isCasework,
  isMolding,
  moldingOutline,
  signedArea,
  spaceAt,
  topOfBox,
  unframe,
  wallEnd,
  wallPoint,
  type Appliance,
  type Box,
  type Cabinet,
  type Door,
  type Fixture,
  type Opening,
  type Plan,
  type Point,
  type Wall,
} from './project.ts'

// The 3D Model, worked out from a Plan: what to draw, without knowing what draws it. Lengths are sixteenths of an inch, as
// everywhere; `up` is off the floor.
export type Span = [from: number, to: number]
export type Point3 = Point & { up: number }

export type Shape =
  // A box in the frame of what it is part of: along and across from `origin` facing `angle`, as `frame` has them.
  | { kind: 'box'; origin: Point; angle: number; along: Span; across: Span; up: Span }
  // An outline on the plan carried straight up. A floor's is flat: both ends are 0.
  | { kind: 'prism'; points: Point[]; up: Span }

// One piece of a Plan Element or a Space. `wallId` is the Wall it is, or is in, and hides with.
export type Solid = {
  id: string
  of: 'floor' | 'wall' | 'opening' | 'countertop' | 'cabinet' | 'appliance' | 'fixture'
  part?: 'leaf' | 'pull' | 'toe-kick'
  wallId?: string
  color: string
  glass?: true
  shape: Shape
}

const COLORS = { wall: '#e4dfd3', trim: '#f4f3ef', glass: '#bcd7e8', dark: '#2a2c2f', toeKick: '#55565c' }

// Everything the model draws. The floors come first, each lying over those before it.
export function modelSolids(plan: Plan): Solid[] {
  const { heights } = wallHeights(plan)
  return [
    ...plan.spaces.map((s) => floor(s.id, s.points, STANDARD.floor)),
    ...plan.flooring.map((f) => floor(f.id, f.points, lookColor(f.material, STANDARD.flooring))),
    ...plan.walls.flatMap((w) => wallSolids(w, heights.get(w.id)!, plan.openings.filter((o) => o.wallId === w.id))),
    ...plan.openings.flatMap((o) => {
      const w = plan.walls.find((w) => w.id === o.wallId)
      return w ? openingSolids(o, w) : []
    }),
    ...plan.countertops.flatMap((t) => {
      const up: Span = [Math.max(0, t.height - COUNTERTOP), t.height]
      const sinks = plan.fixtures.filter((f) => f.kind === 'sink' && f.elevation < up[1] && topOfBox(f) > up[0])
      return sinks
        .reduce((pieces, s) => pieces.flatMap((piece) => cutOut(piece, CORNERS.map((c) => boxCorner(s, c)))), [t.points])
        .map((points): Solid => ({ id: t.id, of: 'countertop', color: lookColor(t.material, STANDARD.countertop), shape: { kind: 'prism', points, up } }))
    }),
    ...plan.cabinets.flatMap((c) => cabinetSolids(plan, c)),
    ...plan.appliances.flatMap((a) => APPLIANCES[a.kind](parts(a, 'appliance', STANDARD.appliance))),
    ...plan.fixtures.flatMap((f) => FIXTURES[f.kind](parts(f, 'fixture', STANDARD.appliance))),
  ]
}

const COUNTERTOP = 1.5 * INCH // how thick a Countertop is, down from its height: the usual, as the plan doesn't say

const floor = (id: string, points: Point[], color: string): Solid => ({ id, of: 'floor', color, shape: { kind: 'prism', points, up: [0, 0] } })

// Walls

const USUAL_CEILING = 8 * FOOT

// Places along a Wall, a foot apart, just off one of its faces: what it borders there.
const REACH = 6 * INCH
function alongFace(w: Wall, side: 1 | -1): Point[] {
  const count = Math.max(1, Math.round(w.length / FOOT))
  return Array.from({ length: count }, (_, i) => wallPoint(w, ((i + 0.5) * w.length) / count, side * (w.thickness / 2 + REACH)))
}

// How high each Wall is drawn, by its id: its own height, or the Ceiling Height of the Space it borders (the taller of
// two), or the tallest on the plan. With none measured, all are as high as `guessed`: 8', or the top of the tallest item.
export function wallHeights(plan: Plan): { heights: Map<string, number>; guessed?: number } {
  const ceilings = plan.spaces.flatMap((s) => s.ceilingHeight ?? [])
  const items = [
    ...[...plan.cabinets, ...plan.appliances, ...plan.fixtures].map(topOfBox),
    ...plan.openings.map((o) => o.sillHeight + o.height),
    ...plan.countertops.map((t) => t.height),
    ...plan.walls.flatMap((w) => w.height ?? []),
  ]
  const usual = ceilings.length ? Math.max(...ceilings) : Math.max(USUAL_CEILING, ...items)
  const heights = new Map(plan.walls.map((w) => {
    if (w.height !== undefined) return [w.id, w.height]
    const bordered = ([1, -1] as const).flatMap((side) => alongFace(w, side)).flatMap((p) => spaceAt(plan, p)?.ceilingHeight ?? [])
    return [w.id, bordered.length ? Math.max(...bordered) : usual]
  }))
  const guessed = !ceilings.length && plan.walls.some((w) => w.height === undefined)
  return { heights, ...(guessed && { guessed: usual }) }
}

// What the screen says when it had to guess how high to draw the Walls.
export function ceilingNote(plan: Plan): string | undefined {
  const { guessed } = wallHeights(plan)
  return guessed === undefined ? undefined : `Ceiling Height not measured: Walls drawn ${guessed % FOOT ? formatLength(guessed) : `${guessed / FOOT}'`} high`
}

// A Wall with its Openings cut out, as boxes: it is cut into lengths at each side of every Opening, and each of those
// into what is below, between and above the Openings there. Its ends reach half its thickness further, as on the plan.
function wallSolids(w: Wall, height: number, openings: Opening[]): Solid[] {
  const [start, end] = [-w.thickness / 2, w.length + w.thickness / 2]
  const cuts = [...new Set([start, end, ...openings.flatMap((o) => [o.offset, o.offset + o.width]).filter((c) => c > start && c < end)])].sort((a, b) => a - b)
  return cuts.slice(1).flatMap((to, i) => {
    const from = cuts[i]
    const here = openings.filter((o) => o.offset <= from && o.offset + o.width >= to).sort((a, b) => a.sillHeight - b.sillHeight)
    const solid: Span[] = []
    let top = 0
    for (const o of here) {
      if (o.sillHeight > top) solid.push([top, Math.min(o.sillHeight, height)])
      top = Math.max(top, o.sillHeight + o.height)
    }
    solid.push([top, height])
    return solid.filter(([a, b]) => b > a).map((up): Solid => ({ id: w.id, of: 'wall', wallId: w.id, color: COLORS.wall, shape: { kind: 'box', origin: w.start, angle: w.angle, along: [from, to], across: [-w.thickness / 2, w.thickness / 2], up } }))
  })
}

// A window's frame and glass, or a door shut in its Opening; a cased opening is empty.
function openingSolids(o: Opening, w: Wall): Solid[] {
  if (o.kind === 'cased-opening') return []
  const solid = (along: Span, across: Span, up: Span, look: Pick<Solid, 'color' | 'part' | 'glass'>): Solid =>
    ({ id: o.id, of: 'opening', wallId: w.id, ...look, shape: { kind: 'box', origin: w.start, angle: w.angle, along, across, up } })
  const [from, to] = [o.offset, o.offset + o.width]
  if (o.kind === 'door') return doorLeaves(o, w).flatMap(({ along, across, knobAt }) => {
    const knob = Math.min(INCH, o.width / 16)
    const high = o.sillHeight + Math.min(36 * INCH, o.height / 2)
    return [
      solid(along, across, [o.sillHeight, o.sillHeight + o.height], { part: 'leaf', color: COLORS.trim }),
      solid([knobAt - knob, knobAt + knob], [across[0] - 2 * INCH, across[1] + 2 * INCH], [high - knob, high + knob], { part: 'pull', color: COLORS.dark }),
    ]
  })
  const [bottom, top] = [o.sillHeight, o.sillHeight + o.height]
  const f = Math.min(2 * INCH, o.width / 4, o.height / 4)
  const across: Span = [-w.thickness / 2, w.thickness / 2]
  const frame = { color: COLORS.trim }
  return [
    solid([from, to], across, [bottom, bottom + f], frame),
    solid([from, to], across, [top - f, top], frame),
    solid([from, from + f], across, [bottom + f, top - f], frame),
    solid([to - f, to], across, [bottom + f, top - f], frame),
    solid([from + f, to - f], [-4, 4], [bottom + f, top - f], { color: COLORS.glass, glass: true }),
  ]
}

// Where a door's leaves are when shut, and how far along its Wall each has its knob: at the end away from its hinge, or
// from where it slides to.
function doorLeaves({ doorType, offset, width, hinge, side }: Door, w: Wall): { along: Span; across: Span; knobAt: number }[] {
  const thick = Math.min(1.75 * INCH, w.thickness)
  const [end, middle, inset] = [offset + width, offset + width / 2, Math.min(2.5 * INCH, width / 8)]
  const within: Span = [-thick / 2, thick / 2]
  if (doorType === 'double-swing' || doorType === 'saloon')
    return [{ along: [offset, middle - 1], across: within, knobAt: middle - inset }, { along: [middle + 1, end], across: within, knobAt: middle + inset }]
  const off = w.thickness / 2 + INCH / 2 // a Barn door hangs clear of its Wall
  const across: Span = doorType !== 'barn' ? within : side > 0 ? [off, off + thick] : [-off - thick, -off]
  return [{ along: [offset, end], across, knobAt: hinge === 'start' ? end - inset : offset + inset }]
}

// Which Walls hide from a camera over a place on the plan: those between it and a room. A Wall with rooms on both sides
// hides only when seen more face on than end on, or it would never be seen from outside. From inside a room none do.
export function hiddenWalls(plan: Plan): (camera: Point3) => Set<string> {
  const top = Math.max(...wallHeights(plan).heights.values()) // a camera over it is above the rooms, not in one
  const crosses = (p: Point, angle: number, not?: Wall) => plan.walls.some((w) => w !== not && meets(p, angle, w))
  const points = [...plan.walls.flatMap((w) => [w.start, wallEnd(w)]), ...[...plan.cabinets, ...plan.appliances, ...plan.fixtures].map((b) => b.position)]
  const between = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
  const middle = { x: between(points.map((p) => p.x)), y: between(points.map((p) => p.y)) }

  // The sides of a Wall with a room on them: where a Space is, or, with none drawn there, where it faces other Walls. One
  // with neither is clear of every room, unless the plan has no Space at all: then the room is where its middle is.
  const roomSides = (w: Wall): (1 | -1)[] => {
    const sides = [1, -1] as const
    const spaces = sides.filter((side) => alongFace(w, side).some((p) => spaceAt(plan, p)))
    if (spaces.length) return spaces
    const facing = sides.filter((side) => {
      const places = alongFace(w, side)
      return places.filter((p) => crosses(p, w.angle + side * 90, w)).length > places.length / 2
    })
    if (facing.length || plan.spaces.length) return facing
    return [Math.sign(frame(w.start, w.angle, middle).across) as 1 | -1]
  }
  const rooms = plan.walls.map((w) => ({ w, sides: roomSides(w) }))

  return (camera) => {
    if (camera.up <= top && (plan.spaces.some((s) => inside(s.points, camera)) || [0, 90, 180, 270].every((angle) => crosses(camera, angle)))) return new Set()
    return new Set(rooms.flatMap(({ w, sides }) => {
      const { along, across } = frame(w.start, w.angle, camera)
      if (!sides.some((side) => side * across < 0)) return []
      return sides.length > 1 && Math.abs(across) < Math.abs(along - w.length / 2) ? [] : [w.id]
    }))
  }
}

// Whether going from p at an angle comes to a Wall.
function meets(p: Point, angle: number, w: Wall): boolean {
  const [a, b] = [frame(p, angle, w.start), frame(p, angle, wallEnd(w))]
  if (a.across === b.across || Math.min(a.across, b.across) > 0 || Math.max(a.across, b.across) < 0) return false
  return a.along + (a.across / (a.across - b.across)) * (b.along - a.along) > 0
}

// Countertops

// What is left of an area with a convex outline (its corners clockwise on screen) cut out of it, in pieces.
function cutOut(points: Point[], hole: Point[]): Point[][] {
  let rest = points
  const pieces: Point[][] = []
  hole.forEach((a, i) => {
    const b = hole[(i + 1) % hole.length]
    pieces.push(clip(rest, b, a))
    rest = clip(rest, a, b)
  })
  const some = (area: Point[]) => area.length >= 3 && Math.abs(signedArea(area)) >= 1
  return some(rest) ? pieces.filter(some) : [points]
}

// The part of an area on the clockwise side of the line from a to b.
function clip(points: Point[], a: Point, b: Point): Point[] {
  const side = (p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)
  return points.flatMap((p, i) => {
    const q = points[(i + 1) % points.length]
    const [sp, sq] = [side(p), side(q)]
    const t = sp / (sp - sq)
    return [...(sp >= 0 ? [p] : []), ...(sp * sq < 0 ? [{ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) }] : [])]
  })
}

// Cabinets, Appliances and Fixtures

// Makes the pieces of a box, each given from its left end, its back and its bottom, as you stand facing its front.
type Parts = ReturnType<typeof parts>
function parts(b: Box, of: Solid['of'], standard: string) {
  const { width: w, depth: d, height: h } = b
  const color = lookColor(b.finish, standard)
  const box = (along: Span, out: Span, up: Span, look: Pick<Solid, 'part' | 'glass'> & { color?: string } = {}): Solid => ({
    id: b.id, of, color, ...look,
    shape: { kind: 'box', origin: b.position, angle: b.angle, along: [along[0] - w / 2, along[1] - w / 2], across: [out[0] - d / 2, out[1] - d / 2], up: [b.elevation + up[0], b.elevation + up[1]] },
  })
  const face = Math.min(0.75 * INCH, d / 4) // how thick a door or drawer front is, within the depth
  const gap = Math.min(2, w / 32, h / 32) // round each front
  return {
    w, d, h, face, box,
    // A plain front, and a dark panel such as glass or controls set on one.
    front: ([l, r]: Span, [bottom, top]: Span) => box([l + gap, r - gap], [d - face, d], [bottom + gap, top - gap]),
    slab: ([l, r]: Span, [bottom, top]: Span) => box([l + gap, r - gap], [d - face, d - face / 4], [bottom + gap, top - gap]),
    dark: (along: Span, up: Span) => box(along, [d - face / 4, d], up, { color: COLORS.dark }),
    // A door with a frame of rails round a panel set back.
    panelled: ([left, right]: Span, [low, high]: Span) => {
      const [l, r, bottom, top] = [left + gap, right - gap, low + gap, high - gap]
      const rail = Math.min(2.25 * INCH, (r - l) / 4, (top - bottom) / 4)
      const out: Span = [d - face, d]
      return [
        box([l, l + rail], out, [bottom, top]), box([r - rail, r], out, [bottom, top]),
        box([l + rail, r - rail], out, [bottom, bottom + rail]), box([l + rail, r - rail], out, [top - rail, top]),
        box([l + rail, r - rail], [d - face, d - face / 3], [bottom + rail, top - rail]),
      ]
    },
    // A handle, centered at a place on the front and standing out from it: `long` one way and thin the other.
    pull: (at: number, up: number, way: 'level' | 'upright', long: number) => {
      const [a, u] = way === 'level' ? [long / 2, INCH / 4] : [INCH / 4, long / 2]
      return box([at - a, at + a], [d, d + INCH], [up - u, up + u], { part: 'pull', color: COLORS.dark })
    },
    // A box open at the top, its sides `thick`.
    openTop: ([back, out]: Span, [bottom, top]: Span, thick: number) => {
      const t = Math.min(thick, w / 4, (out - back) / 4, (top - bottom) / 4)
      return [
        box([0, w], [back, out], [bottom, bottom + t]),
        box([0, t], [back, out], [bottom + t, top]), box([w - t, w], [back, out], [bottom + t, top]),
        box([t, w - t], [back, back + t], [bottom + t, top]), box([t, w - t], [out - t, out], [bottom + t, top]),
      ]
    },
  }
}

// A Front's rows, from top to bottom; together they are as high as the Cabinet, its toe kick included.
export type FrontRow = { kind: 'drawer' | 'false' | 'door' | 'doors'; height: number }
const DRAWER = 6 * INCH
const TALL_SPLIT = 54 * INCH // off the floor
const SINGLE_DOOR = 24 * INCH // the widest

// The usual Front of a Cabinet for its kind and width, and for a sink or cooktop over it. End Panels and Moldings have none.
export function frontRows(plan: Plan, c: Cabinet): FrontRow[] {
  if (!isCasework(c.kind)) return []
  const doors = (height: number): FrontRow => ({ kind: c.width > SINGLE_DOOR ? 'doors' : 'door', height })
  if (c.kind === 'wall-cabinet') return [doors(c.height)]
  if (c.kind === 'tall-cabinet') {
    const upper = topOfBox(c) - TALL_SPLIT
    return upper > 0 && upper < c.height ? [doors(upper), doors(c.height - upper)] : [doors(c.height)]
  }
  const top: FrontRow = { kind: over(plan, c, ['sink', 'cooktop']) ? 'false' : 'drawer', height: Math.min(DRAWER, c.height) }
  return c.height > DRAWER ? [top, doors(c.height - DRAWER)] : [top]
}

// Whether one of these is over a Cabinet: by more than 3" each way, as one over the Cabinet beside it may reach a little past.
function over(plan: Plan, c: Cabinet, kinds: Box['kind'][]): boolean {
  return [...plan.appliances, ...plan.fixtures].filter((b) => kinds.includes(b.kind)).some((b) => {
    const corners = CORNERS.map((k) => frame(c.position, c.angle, boxCorner(b, k)))
    const shared = (values: number[], size: number) => Math.min(size / 2, Math.max(...values)) - Math.max(-size / 2, Math.min(...values)) > Math.min(3 * INCH, size / 2)
    return shared(corners.map((q) => q.along), c.width) && shared(corners.map((q) => q.across), c.depth)
  })
}

const PULL = 6 * INCH

function cabinetSolids(plan: Plan, c: Cabinet): Solid[] {
  const p = parts(c, 'cabinet', STANDARD.cabinet)
  const { w, d, h, face } = p
  if (isMolding(c.kind)) return [{ id: c.id, of: 'cabinet', color: lookColor(c.finish, STANDARD.cabinet), shape: { kind: 'prism', points: moldingOutline(c), up: [c.elevation, topOfBox(c)] } }]
  if (!isCasework(c.kind)) return [p.box([0, w], [0, d], [0, h])]
  const kick = c.kind !== 'wall-cabinet' && c.elevation === 0 ? Math.min(4 * INCH, h / 4) : 0
  const body: Span = [0, d - face]
  let top = h
  const fronts = frontRows(plan, c).flatMap((row) => {
    const up: Span = [Math.max(top - row.height, kick), top]
    top -= row.height
    if (up[1] - up[0] < INCH / 2) return [] // nothing of it shows above the toe kick
    const middle = (up[0] + up[1]) / 2
    if (row.kind === 'false') return [p.front([0, w], up)]
    if (row.kind === 'drawer') return [p.front([0, w], up), p.pull(w / 2, middle, 'level', Math.min(PULL, w / 2))]
    const long = Math.min(PULL, (up[1] - up[0]) / 3)
    const inset = Math.min(1.25 * INCH, w / 8)
    // Within reach: near the top of a low door, and the bottom of a high one.
    const at = c.elevation + middle < 48 * INCH ? up[1] - inset - long / 2 : up[0] + inset + long / 2
    if (row.kind === 'door') return [...p.panelled([0, w], up), p.pull(w - inset, at, 'upright', long)]
    return [...p.panelled([0, w / 2], up), ...p.panelled([w / 2, w], up), p.pull(w / 2 - inset, at, 'upright', long), p.pull(w / 2 + inset, at, 'upright', long)]
  })
  return [
    ...(over(plan, c, ['sink']) ? p.openTop(body, [kick, h], 0.75 * INCH) : [p.box([0, w], body, [kick, h])]), // open, so the basin shows
    ...(kick ? [p.box([0, w], [0, d - face - Math.min(3 * INCH, d / 4)], [0, kick], { part: 'toe-kick', color: COLORS.toeKick })] : []),
    ...fronts,
  ]
}

// Four burners on a flat top, up to `h`.
const burners = ({ w, d, h, box }: Parts, high: number) =>
  [0.27, 0.73].flatMap((x) => [0.3, 0.72].map((y) => {
    const r = Math.min(w, d) * 0.15
    return box([x * w - r, x * w + r], [y * d - r, y * d + r], [h - high, h], { color: COLORS.dark })
  }))

// One look for each kind, stretched to its size.
const APPLIANCES: Record<Appliance['kind'], (p: Parts) => Solid[]> = {
  range: (p) => {
    const { w, d, h, face } = p
    const high = Math.min(INCH / 2, h / 16)
    return [
      p.box([0, w], [0, d - face], [0, h - high]), ...burners(p, high),
      p.slab([0, w], [0.86 * h, h - high]), p.dark([0.1 * w, 0.9 * w], [0.89 * h, 0.95 * h]),
      p.slab([0, w], [0.2 * h, 0.86 * h]), p.dark([0.2 * w, 0.8 * w], [0.35 * h, 0.7 * h]), p.pull(w / 2, 0.8 * h, 'level', 0.8 * w),
      p.front([0, w], [0, 0.2 * h]),
    ]
  },
  cooktop: (p) => {
    const high = Math.min(INCH / 2, p.h / 4)
    return [p.box([0, p.w], [0, p.d], [0, p.h - high]), ...burners(p, high)]
  },
  'wall-oven': (p) => {
    const { w, d, h, face } = p
    return [
      p.box([0, w], [0, d - face], [0, h]),
      p.slab([0, w], [0.86 * h, h]), p.dark([0.3 * w, 0.7 * w], [0.9 * h, 0.96 * h]),
      p.slab([0, w], [0, 0.86 * h]), p.dark([0.15 * w, 0.85 * w], [0.2 * h, 0.65 * h]), p.pull(w / 2, 0.78 * h, 'level', 0.8 * w),
    ]
  },
  fridge: (p) => {
    const { w, d, h, face } = p
    return [
      p.box([0, w], [0, d - face], [0, h]),
      p.front([0, w], [0.33 * h, h]), p.pull(0.92 * w, 0.6 * h, 'upright', 0.35 * h),
      p.front([0, w], [0, 0.33 * h]), p.pull(w / 2, 0.29 * h, 'level', 0.7 * w),
    ]
  },
  dishwasher: (p) => {
    const { w, d, h, face } = p
    return [p.box([0, w], [0, d - face], [0, h]), p.slab([0, w], [0.1 * h, h]), p.dark([0.02 * w, 0.98 * w], [0.9 * h, 0.98 * h]), p.pull(w / 2, 0.82 * h, 'level', 0.8 * w)]
  },
  microwave: (p) => {
    const { w, d, h, face } = p
    return [p.box([0, w], [0, d - face], [0, h]), p.slab([0, w], [0, h]), p.dark([0.06 * w, 0.68 * w], [0.15 * h, 0.85 * h]), p.dark([0.8 * w, 0.96 * w], [0.1 * h, 0.9 * h]), p.pull(0.74 * w, h / 2, 'upright', 0.7 * h)]
  },
  hood: ({ w, d, h, box }) => [box([0, w], [0, d], [0, 0.35 * h]), box([0.33 * w, 0.67 * w], [0, 0.5 * d], [0.35 * h, h])],
}
const FIXTURES: Record<Fixture['kind'], (p: Parts) => Solid[]> = {
  sink: ({ d, h, openTop }) => openTop([0, d], [0, h], INCH / 2),
  faucet: ({ w, d, h, box }) => [box([0, w], [0, d], [0, 0.08 * h]), box([0.3 * w, 0.7 * w], [0.1 * d, 0.5 * d], [0.08 * h, 0.9 * h]), box([0.3 * w, 0.7 * w], [0.1 * d, d], [0.9 * h, h])],
}

// The camera

export const solidPoints = ({ shape: s }: Solid): Point3[] =>
  (s.kind === 'prism' ? s.points : s.along.flatMap((along) => s.across.map((across) => unframe(s.origin, s.angle, along, across)))).flatMap((p) => s.up.map((up) => ({ ...p, up })))

// The box round the whole model: its middle, which the camera looks at, and its corners.
export function bounds(solids: Solid[]): { target: Point3; points: Point3[] } {
  const all = solids.flatMap(solidPoints)
  const [x, y, up] = (['x', 'y', 'up'] as const).map((k): Span => all.reduce<Span>(([lo, hi], p) => [Math.min(lo, p[k]), Math.max(hi, p[k])], [Infinity, -Infinity]))
  const middle = ([lo, hi]: Span) => (lo + hi) / 2
  return { target: { x: middle(x), y: middle(y), up: middle(up) }, points: x.flatMap((x) => y.flatMap((y) => up.map((up) => ({ x, y, up })))) }
}

// How the camera is turned, in degrees: `facing` 0 looks toward the top of the plan and goes up clockwise; `down` 0 is level.
export type Turn = { facing: number; down: number }
export const START: Turn = { facing: 0, down: 35 }

// How far from `target` the camera has to be, turned so, for all the points to be in view, with a little to spare. `fov` is
// the whole angle it sees from top to bottom, and `aspect` its picture's width over its height.
export function fitAway(points: Point3[], target: Point3, { facing, down, aspect, fov }: Turn & { aspect: number; fov: number }): number {
  const [d, half] = [down, fov / 2].map((deg) => (deg * Math.PI) / 180)
  const away = points.map((p) => {
    const { along: right, across: back } = frame(target, facing, p)
    const up = p.up - target.up
    const near = back * Math.cos(d) + up * Math.sin(d)
    const high = up * Math.cos(d) - back * Math.sin(d)
    return near + Math.max(Math.abs(high), Math.abs(right) / aspect) / Math.tan(half)
  })
  return Math.max(...away) * 1.05
}
