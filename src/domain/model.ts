import { itemsOver, ovenFrame, shownRows, toeKick } from './fronts.ts'
import { FOOT, INCH, formatLength } from './length.ts'
import { isDark, lookColor, lookMaterial, STANDARD, type Material } from './looks.ts'
import {
  applianceDoors,
  asUsed,
  boxCorner,
  boxName,
  CORNERS,
  frame,
  inside,
  isCasework,
  isEndPanel,
  isMolding,
  moldingLength,
  moldingRun,
  OPENINGS,
  signedArea,
  spaceAt,
  topOfBox,
  unframe,
  UTILITIES,
  wallCorners,
  wallEnd,
  wallHeightText,
  wallPoint,
  type Appliance,
  type ApplianceDoors,
  type Backsplash,
  type Box,
  type Cabinet,
  type Door,
  type Fixture,
  type Opening,
  type Plan,
  type Point,
  type UtilityPoint,
  type Wall,
} from './project.ts'
import { corners, wallOutlines } from './walls.ts'

// The 3D Model, worked out from a Plan: what to draw, without knowing what draws it. Lengths are sixteenths of an inch, as
// everywhere; `up` is off the floor.
export type Span = [from: number, to: number]
export type Point3 = Point & { up: number }

export type Shape =
  // A box in the frame of what it is part of: along and across from `origin` facing `angle`, as `frame` has them.
  | { kind: 'box'; origin: Point; angle: number; along: Span; across: Span; up: Span }
  // An outline on the plan carried straight up. A floor's is flat: both ends are 0. Its boards run at `angle`.
  | { kind: 'prism'; points: Point[]; up: Span; angle: number }
  // Outlines with as many points each, joined up one after the next, and closed at both ends. The whole of an end can be
  // seen from its first point.
  | { kind: 'loft'; outlines: Point3[][] }

// How a door or drawer moves from shut to open.
export type Move =
  | { kind: 'swing'; at: Point; by: number } // about an upright line, by degrees clockwise on the plan
  | { kind: 'drop'; at: Point3; angle: number; by: number } // its top out and down, about a level line at `angle`, by degrees
  | { kind: 'slide'; by: Point }

// A face of a box, as you stand facing the front of what it is part of.
export type Face = 'left' | 'right' | 'back' | 'front' | 'bottom' | 'top'

// One piece of a Plan Element or a Space. `opens` is on the pieces of a door, drawer or Roll-out Tray, which move together: a
// pair of doors is two, each with an id of its own. A tray is `behind` the doors with those ids. `wallId` is the Wall it is, or is in or on, and hides with.
export type Solid = {
  id: string
  of: 'floor' | 'wall' | 'opening' | 'backsplash' | 'countertop' | 'cabinet' | 'appliance' | 'fixture' | 'utility' | 'light'
  part?: 'leaf' | 'pull' | 'toe-kick' | 'panel' | 'rack'
  wallId?: string
  opens?: Move & { id: string; behind?: string[] }
  color: string
  material?: Material // none for what has no Finish or material of its own, such as a Wall or a knob: it is plain
  glass?: true
  inside?: Look & { faces: Face[] } // the faces of a box that look different from the rest: those toward the inside of a Cabinet
  lit?: true // looks lit, whatever light falls on it
  shape: Shape
}

const COLORS = { wall: '#e4dfd3', trim: '#f4f3ef', glass: '#bcd7e8', dark: '#2a2c2f', pale: '#9a9fa5', burner: '#6b6e73', toeKick: '#55565c', plate: '#f7f7f5', socket: '#cfcdc6', lit: '#fff0bd' }

// Everything the model draws. The floors come first, each lying over those before it.
export function modelSolids(plan: Plan): Solid[] {
  const high = wallHeights(plan)
  const { heights } = high
  return [
    ...plan.spaces.map((s) => floor(s.id, s.points, { color: STANDARD.floor })),
    ...plan.flooring.map((f) => floor(f.id, f.points, look(f.material, 'flooring'))),
    ...plan.walls.flatMap((w) => wallSolids(w, heights.get(w.id)!, plan.openings.filter((o) => o.wallId === w.id))),
    ...corners(plan.walls).map((c): Solid => { // hidden with the lower Wall, whose height it has
      const [low] = c.walls.toSorted((a, b) => heights.get(a)! - heights.get(b)!)
      return { id: low, of: 'wall', wallId: low, color: COLORS.wall, shape: { kind: 'prism', points: c.points, up: [0, heights.get(low)!], angle: 0 } }
    }),
    ...plan.openings.flatMap((o) => {
      const w = plan.walls.find((w) => w.id === o.wallId)
      return w ? openingSolids(o, w) : []
    }),
    ...plan.backsplashes.flatMap((b) => {
      const w = plan.walls.find((w) => w.id === b.wallId)
      return w ? backsplashSolids(b, w, plan.openings.filter((o) => o.wallId === w.id)) : []
    }),
    ...plan.countertops.flatMap((t) => {
      const up: Span = [Math.max(0, t.height - COUNTERTOP), t.height]
      const angle = longestEdge(t.points) // before it is cut, so that the pieces match
      const sinks = plan.fixtures.filter((f) => f.kind === 'sink' && f.elevation < up[1] && topOfBox(f) > up[0])
      return sinks
        .reduce((pieces, s) => pieces.flatMap((piece) => cutOut(piece, CORNERS.map((c) => boxCorner(s, c)))), [t.points])
        .map((points): Solid => ({ id: t.id, of: 'countertop', ...look(t.material, 'countertop'), shape: { kind: 'prism', points, up, angle } }))
    }),
    ...plan.cabinets.flatMap((c) => cabinetSolids(plan, c)),
    ...plan.appliances.flatMap((a) => APPLIANCES[a.kind](parts(a, 'appliance', look(a.finish, 'appliance')), applianceDoors(a))),
    ...plan.fixtures.flatMap((f) => FIXTURES[f.kind](parts(f, 'fixture', look(f.finish, 'appliance')))),
    ...plan.utilityPoints.flatMap((u) => utilitySolids(plan, u, high)),
  ]
}

export const COUNTERTOP = 1.5 * INCH // how thick a Countertop is, down from its height: the usual, as the plan doesn't say

type Look = Pick<Solid, 'color' | 'material'>
const look = (text: string | undefined, kind: Parameters<typeof lookMaterial>[1]): Look => ({ color: lookColor(text, STANDARD[kind]), material: lookMaterial(text, kind) })

const floor = (id: string, points: Point[], look: Look): Solid => ({ id, of: 'floor', ...look, shape: { kind: 'prism', points, up: [0, 0], angle: longestEdge(points) } })

// Which way the longest edge of an outline runs, in degrees from 0 up to 180.
function longestEdge(points: Point[]): number {
  const edges = points.map((p, i) => ({ x: points[(i + 1) % points.length].x - p.x, y: points[(i + 1) % points.length].y - p.y }))
  const { x, y } = edges.reduce((a, b) => (Math.hypot(b.x, b.y) > Math.hypot(a.x, a.y) ? b : a))
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 180
}

// Which way the grain of a box runs: along its length, whichever that is.
export function grainOf({ along, across, up }: Extract<Shape, { kind: 'box' }>): 'along' | 'across' | 'up' {
  const [l, d, h] = [along, across, up].map(([from, to]) => to - from)
  return h >= l && h >= d ? 'up' : l >= d ? 'along' : 'across'
}

// Walls

const USUAL_CEILING = 8 * FOOT

// Places along a Wall, or part of it, a foot apart, just off one of its faces: what it borders there.
const REACH = 6 * INCH
export function alongFace(w: Wall, side: 1 | -1, [from, to]: Span = [0, w.length]): Point[] {
  const count = Math.max(1, Math.round((to - from) / FOOT))
  return Array.from({ length: count }, (_, i) => wallPoint(w, from + ((i + 0.5) * (to - from)) / count, side * (w.thickness / 2 + REACH)))
}

// How high each Wall is drawn, by its id: its own height, or the Ceiling Height of the Space it borders (the taller of
// two), or the tallest on the plan. With none measured, all are as high as `guessed`: 8', or the top of the tallest item.
// `usual` is how high one is that has neither, and so the ceiling where none is measured.
export function wallHeights(plan: Plan): { heights: Map<string, number>; usual: number; guessed?: number } {
  const ceilings = plan.spaces.flatMap((s) => s.ceilingHeight ?? [])
  const items = [
    ...[...plan.cabinets, ...plan.appliances, ...plan.fixtures].map(topOfBox),
    ...plan.openings.map((o) => o.sillHeight + o.height),
    ...plan.countertops.map((t) => t.height),
    ...plan.backsplashes.map((b) => b.elevation + b.height),
    ...plan.walls.flatMap((w) => w.height ?? []),
  ]
  const usual = ceilings.length ? Math.max(...ceilings) : Math.max(USUAL_CEILING, ...items)
  const heights = new Map(plan.walls.map((w) => {
    if (w.height !== undefined) return [w.id, w.height]
    const bordered = ([1, -1] as const).flatMap((side) => alongFace(w, side)).flatMap((p) => spaceAt(plan, p)?.ceilingHeight ?? [])
    return [w.id, bordered.length ? Math.max(...bordered) : usual]
  }))
  const guessed = !ceilings.length && plan.walls.some((w) => w.height === undefined)
  return { heights, usual, ...(guessed && { guessed: usual }) }
}

// What the screen says when it had to guess how high to draw the Walls.
export function ceilingNote(plan: Plan): string | undefined {
  const { guessed } = wallHeights(plan)
  return guessed === undefined ? undefined : `Ceiling Height not measured: Walls drawn ${guessed % FOOT ? formatLength(guessed) : `${guessed / FOOT}'`} high`
}

// What is left of a stretch of a Wall, `bottom` to `height` off the floor, with its Openings cut out: it is cut into lengths at
// each side of every Opening, and each of those into what is below, between and above the Openings there.
function cutOutOpenings([start, end]: Span, [bottom, height]: Span, openings: Opening[]): { along: Span; up: Span }[] {
  const cuts = [...new Set([start, end, ...openings.flatMap((o) => [o.offset, o.offset + o.width]).filter((c) => c > start && c < end)])].sort((a, b) => a - b)
  return cuts.slice(1).flatMap((to, i) => {
    const from = cuts[i]
    const here = openings.filter((o) => o.offset <= from && o.offset + o.width >= to).sort((a, b) => a.sillHeight - b.sillHeight)
    const solid: Span[] = []
    let top = bottom
    for (const o of here) {
      if (o.sillHeight > top) solid.push([top, Math.min(o.sillHeight, height)])
      top = Math.max(top, o.sillHeight + o.height)
    }
    solid.push([top, height])
    return solid.filter(([a, b]) => b > a).map((up) => ({ along: [from, to] as Span, up }))
  })
}

// A Wall as boxes.
const wallSolids = (w: Wall, height: number, openings: Opening[]): Solid[] =>
  cutOutOpenings([0, w.length], [0, height], openings).map(({ along, up }) =>
    ({ id: w.id, of: 'wall', wallId: w.id, color: COLORS.wall, shape: { kind: 'box', origin: w.start, angle: w.angle, along, across: [-w.thickness / 2, w.thickness / 2], up } }))

const BACKSPLASH_THICK = INCH / 8 // how thick a Backsplash is drawn: a plate over it has to stand out from it

// Each piece goes from one end to the other as a loft, whose pattern goes by its place in the model, so that the pieces match.
const backsplashSolids = (b: Backsplash, w: Wall, openings: Opening[]): Solid[] =>
  cutOutOpenings([b.offset, b.offset + b.width], [b.elevation, b.elevation + b.height], openings).map(({ along, up: [low, high] }) => {
    const face = w.thickness / 2
    const outlines = along.map((at) => ([[face, low], [face + BACKSPLASH_THICK, low], [face + BACKSPLASH_THICK, high], [face, high]] as const).map(([off, up]): Point3 => ({ ...wallPoint(w, at, b.side * off), up })))
    return { id: b.id, of: 'backsplash', wallId: w.id, ...look(b.material, 'backsplash'), shape: { kind: 'loft', outlines } }
  })

// A window's frame and glass, or a door shut in its Opening; a cased opening is empty.
function openingSolids(o: Opening, w: Wall): Solid[] {
  if (o.kind === 'cased-opening') return []
  const solid = (along: Span, across: Span, up: Span, look: Pick<Solid, 'color' | 'part' | 'glass' | 'opens'>): Solid =>
    ({ id: o.id, of: 'opening', wallId: w.id, ...look, shape: { kind: 'box', origin: w.start, angle: w.angle, along, across, up } })
  const [from, to] = [o.offset, o.offset + o.width]
  if (o.kind === 'door') return doorLeaves(asUsed(o), w).flatMap(({ along, across, knobAt, move }, i) => {
    const knob = Math.min(INCH, o.width / 16)
    const high = o.sillHeight + Math.min(36 * INCH, o.height / 2)
    const opens = { id: `${o.id}/${i}`, ...move }
    return [
      solid(along, across, [o.sillHeight, o.sillHeight + o.height], { part: 'leaf', color: COLORS.trim, opens }),
      solid([knobAt - knob, knobAt + knob], [across[0] - 2 * INCH, across[1] + 2 * INCH], [high - knob, high + knob], { part: 'pull', color: COLORS.dark, opens }),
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

// Where a door's leaves are when shut, how far along its Wall each has its knob (at the end away from its hinge, or from
// where it slides to), and how it opens: as the plan draws it.
function doorLeaves({ doorType, offset, width, hinge, side }: Door, w: Wall): { along: Span; across: Span; knobAt: number; move: Move }[] {
  const thick = Math.min(1.75 * INCH, w.thickness)
  const [end, middle, inset] = [offset + width, offset + width / 2, Math.min(2.5 * INCH, width / 8)]
  const within: Span = [-thick / 2, thick / 2]
  // Hung on the face it opens to, so it clears the sides of its Opening. A Saloon door swings to both; it is drawn open to one.
  const swing = (hung: number, way: 1 | -1): Move => ({ kind: 'swing', at: wallPoint(w, hung, (side * thick) / 2), by: 90 * way * side })
  const slide = (by: number): Move => ({ kind: 'slide', by: unframe({ x: 0, y: 0 }, w.angle, hinge === 'start' ? -by : by, 0) })
  if (doorType === 'double-swing' || doorType === 'saloon')
    return [
      { along: [offset, middle - 1], across: within, knobAt: middle - inset, move: swing(offset, 1) },
      { along: [middle + 1, end], across: within, knobAt: middle + inset, move: swing(end, -1) },
    ]
  const off = w.thickness / 2 + INCH / 2 // a Barn door hangs clear of its Wall
  const across: Span = doorType !== 'barn' ? within : side > 0 ? [off, off + thick] : [-off - thick, -off]
  const move =
    doorType === 'swing' ? (hinge === 'start' ? swing(offset, 1) : swing(end, -1))
    : slide(doorType === 'barn' ? width : width - 2 * inset) // a Pocket door leaves the edge with its knob out, to shut it by
  return [{ along: [offset, end], across, knobAt: hinge === 'start' ? end - inset : offset + inset, move }]
}

// Which Walls hide from a camera over a place on the plan: those between it and a room. A Wall with rooms on both sides
// hides only when seen more face on than end on, or it would never be seen from outside. From inside a room none do.
export function hiddenWalls(plan: Plan): (camera: Point3) => Set<string> {
  const top = Math.max(...wallHeights(plan).heights.values()) // a camera over it is above the rooms, not in one
  const rooms = plan.walls.map((w) => ({ w, sides: roomSides(plan, w) }))

  return (camera) => {
    if (camera.up <= top && (plan.spaces.some((s) => inside(s.points, camera)) || [0, 90, 180, 270].every((angle) => crosses(plan, camera, angle)))) return new Set()
    return new Set(rooms.flatMap(({ w, sides }) => {
      const { along, across } = frame(w.start, w.angle, camera)
      if (!sides.some((side) => side * across < 0)) return []
      return sides.length > 1 && Math.abs(across) < Math.abs(along - w.length / 2) ? [] : [w.id]
    }))
  }
}

// The sides of a Wall with a room on them: where a Space is, or, with none drawn there, where it faces other Walls. One
// with neither is clear of every room, unless the plan has no Space at all: then the room is where its middle is.
export function roomSides(plan: Plan, w: Wall): (1 | -1)[] {
  const sides = [1, -1] as const
  const spaces = sides.filter((side) => alongFace(w, side).some((p) => spaceAt(plan, p)))
  if (spaces.length) return spaces
  const facing = sides.filter((side) => {
    const places = alongFace(w, side)
    return places.filter((p) => crosses(plan, p, w.angle + side * 90, w)).length > places.length / 2
  })
  if (facing.length || plan.spaces.length) return facing
  const points = [...plan.walls.flatMap((w) => [w.start, wallEnd(w)]), ...[...plan.cabinets, ...plan.appliances, ...plan.fixtures].map((b) => b.position)]
  const between = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2
  const middle = { x: between(points.map((p) => p.x)), y: between(points.map((p) => p.y)) }
  return [Math.sign(frame(w.start, w.angle, middle).across) as 1 | -1]
}

const crosses = (plan: Plan, p: Point, angle: number, not?: Wall) => plan.walls.some((w) => w !== not && meets(p, angle, w))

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

// A place in a box: along from its left end, out from its back and up from its bottom.
type Place = [along: number, out: number, up: number]

// A round outline about a place, or an oval one: `ra` along, and `rb` across that, which is level and out from the back at a
// `tilt` of 0, and upright at 90.
const ROUND = 24
function ring([along, out, up]: Place, ra: number, rb = ra, tilt = 0): Place[] {
  const t = (tilt * Math.PI) / 180
  return Array.from({ length: ROUND }, (_, i) => {
    const [a, b] = [ra * Math.cos((2 * Math.PI * i) / ROUND), rb * Math.sin((2 * Math.PI * i) / ROUND)]
    return [along + a, out + b * Math.cos(t), up + b * Math.sin(t)]
  })
}

// Makes the pieces of a box, each given from its left end, its back and its bottom, as you stand facing its front.
type Parts = ReturnType<typeof parts>
function parts(b: Pick<Box, 'id' | 'position' | 'angle' | 'width' | 'depth' | 'height' | 'elevation'>, of: Solid['of'], own: Look) {
  const { width: w, depth: d, height: h } = b
  const { color } = own
  const detail = of !== 'cabinet' && isDark(color) ? COLORS.pale : COLORS.dark // glass, knobs and burners, to stand out on it
  const box = (along: Span, out: Span, up: Span, look: Pick<Solid, 'part' | 'glass' | 'inside'> & Partial<Look> = {}): Solid => ({
    id: b.id, of, ...(look.color ? { color } : own), ...look,
    shape: { kind: 'box', origin: b.position, angle: b.angle, along: [along[0] - w / 2, along[1] - w / 2], across: [out[0] - d / 2, out[1] - d / 2], up: [b.elevation + up[0], b.elevation + up[1]] },
  })
  const loft = (outlines: Place[][], look: Pick<Solid, 'part' | 'lit'> & { color?: string } = {}): Solid => ({
    id: b.id, of, ...(look.color ? { color } : own), ...look,
    shape: { kind: 'loft', outlines: outlines.map((outline) => outline.map(([along, out, up]) => ({ ...unframe(b.position, b.angle, along - w / 2, out - d / 2), up: b.elevation + up }))) },
  })
  const face = Math.min(0.75 * INCH, d / 4) // how thick a door or drawer front is, within the depth
  const gap = Math.min(2, w / 32, h / 32) // round each front
  const place = (along: number) => unframe(b.position, b.angle, along - w / 2, d / 2) // along its front
  let count = 0
  const moving = (move: Move & { behind?: string[] }, pieces: Solid[]) => {
    const opens = { id: `${b.id}/${count++}`, ...move }
    return pieces.map((s) => ({ ...s, opens }))
  }
  return {
    w, d, h, face, detail, box, loft,
    // An upright disc, and a knob on the front.
    disc: ([along, out]: [number, number], r: number, up: Span, look?: Parameters<typeof loft>[1]) => loft(up.map((u) => ring([along, out, u], r)), look),
    knob: (along: number, up: number, r: number) => loft([d, d + INCH].map((out) => ring([along, out, up], r, r, 90)), { part: 'pull', color: detail }),
    // A plain front, and a panel such as glass or controls set on one, dark unless the front is.
    front: ([l, r]: Span, [bottom, top]: Span) => box([l + gap, r - gap], [d - face, d], [bottom + gap, top - gap]),
    slab: ([l, r]: Span, [bottom, top]: Span) => box([l + gap, r - gap], [d - face, d - face / 4], [bottom + gap, top - gap]),
    dark: (along: Span, up: Span) => box(along, [d - face / 4, d], up, { part: 'panel', color: detail }),
    // A door with a frame of rails round a panel set back, or round glass; or only a thin frame, round an `open` shelf.
    panelled: ([left, right]: Span, [low, high]: Span, panel: 'solid' | 'glass' | 'open' = 'solid') => {
      const [l, r, bottom, top] = [left + gap, right - gap, low + gap, high - gap]
      const rail = Math.min(panel === 'open' ? BOARD : 2.25 * INCH, (r - l) / 4, (top - bottom) / 4)
      const out: Span = [d - face, d]
      return [
        box([l, l + rail], out, [bottom, top]), box([r - rail, r], out, [bottom, top]),
        box([l + rail, r - rail], out, [bottom, bottom + rail]), box([l + rail, r - rail], out, [top - rail, top]),
        ...(panel === 'open' ? [] : [box([l + rail, r - rail], [d - face, d - face / 3], [bottom + rail, top - rail], panel === 'glass' ? { color: COLORS.glass, glass: true } : {})]),
      ]
    },
    // A handle, centered at a place on the front and standing out from it: `long` one way and thin the other.
    pull: (at: number, up: number, way: 'level' | 'upright', long: number) => {
      const [a, u] = way === 'level' ? [long / 2, INCH / 4] : [INCH / 4, long / 2]
      return box([at - a, at + a], [d, d + INCH], [up - u, up + u], { part: 'pull', color: detail })
    },
    // A box open at the top, its sides `thick`.
    openTop: ([l, r]: Span, [back, out]: Span, [bottom, top]: Span, thick: number, look?: Look) => {
      const t = Math.min(thick, (r - l) / 4, (out - back) / 4, (top - bottom) / 4)
      return [
        box([l, r], [back, out], [bottom, bottom + t], look),
        box([l, l + t], [back, out], [bottom + t, top], look), box([r - t, r], [back, out], [bottom + t, top], look),
        box([l + t, r - t], [back, back + t], [bottom + t, top], look), box([l + t, r - t], [out - t, out], [bottom + t, top], look),
      ]
    },
    // The body behind the fronts, from `low` to `high`, hollow behind the part of its front given; with no `lid`, open at
    // the top. `inner` is the room inside, and `t` how thick its thinnest sides are. With an `inside`, that is the
    // look of the face of each board that is toward the room inside.
    hollow: ([left, right]: Span, [bottom, top]: Span, [low, high]: Span, lid = true, inside?: Look) => {
      const t = Math.min(BOARD, w / 16, d / 16, (high - low) / 16)
      const body: Span = [0, d - face]
      const along: Span = [Math.max(left, t), Math.min(right, w - t)]
      const up: Span = [Math.max(bottom, low + t), lid ? Math.min(top, high - t) : high]
      const facing = (...faces: Face[]) => inside && { inside: { ...inside, faces } }
      return {
        t, inner: { along, out: [t, d - face] as Span, up },
        pieces: [
          box([0, along[0]], body, [low, high], facing('right')), box([along[1], w], body, [low, high], facing('left')), box(along, [0, t], [low, high], facing('front')),
          box(along, [t, d - face], [low, up[0]], facing('top')), ...(lid ? [box(along, [t, d - face], [up[1], high], facing('bottom'))] : []),
        ],
      }
    },
    // A door hung at one end of its place on the front. A little past square, or from straight in front it would be only an edge.
    hinged: (side: 'left' | 'right', [l, r]: Span, pieces: Solid[]) => moving(side === 'left' ? { kind: 'swing', at: place(l), by: 105 } : { kind: 'swing', at: place(r), by: -105 }, pieces),
    // A door hung at its bottom edge.
    dropped: (bottom: number, pieces: Solid[]) => moving({ kind: 'drop', at: { ...place(0), up: b.elevation + bottom }, angle: b.angle, by: 90 }, pieces),
    // A drawer, or a tray behind doors with these ids.
    drawer: (pieces: Solid[], behind?: string[]) => moving({ kind: 'slide', by: unframe({ x: 0, y: 0 }, b.angle, 0, 0.75 * d), ...(behind && { behind }) }, pieces),
    // A rack in an oven or dishwasher: bars from back to front, on one at each end.
    rack: ({ along: [l, r], out: [back, out] }: { along: Span; out: Span }, up: number) => {
      const t = Math.min(INCH / 4, w / 64, d / 64, h / 64)
      const bar = (along: Span, out: Span) => box(along, out, [up - t, up + t], { part: 'rack', color: detail })
      return [
        bar([l, r], [back, back + 2 * t]), bar([l, r], [out - 2 * t, out]),
        ...Array.from({ length: 7 }, (_, i) => l + ((i + 1) * (r - l)) / 8).map((at) => bar([at - t, at + t], [back + 2 * t, out - 2 * t])),
      ]
    },
  }
}

const PULL = 6 * INCH
const BOARD = 0.75 * INCH // how thick a Cabinet's sides and shelves are
const TRAY = 3.5 * INCH // how high a Roll-out Tray is
const SHELF_GAP = 4 * INCH // the least from one shelf behind doors to the next, when it is set how many

// What the inside of a Cabinet looks like: natural wood unless its words say.
const insideLook = (c: Cabinet) => look(lookColor(c.insideFinish, '') ? c.insideFinish : 'Natural', 'cabinet')

function cabinetSolids(plan: Plan, c: Cabinet): Solid[] {
  if (isMolding(c.kind)) return [molding(c)]
  const p = parts(c, 'cabinet', look(c.finish, 'cabinet'))
  const { w, d, h, face } = p
  if (!isCasework(c.kind)) return [p.box([0, w], [0, d], [0, h])]
  const inside = insideLook(c)
  const kick = toeKick(c)
  // A sink that reaches down into it: it is open at the top, and shelves and drawer boxes stay below the basin.
  const sinks = itemsOver(plan, c, ['sink']).filter((s) => s.elevation < topOfBox(c) && topOfBox(s) > c.elevation)
  const room = Math.min(h, ...sinks.map((s) => s.elevation - c.elevation))
  const { t, inner, pieces: body } = p.hollow([0, w], [kick, h], [kick, h], !sinks.length, inside)
  const within: Span = [inner.out[0], 0.9 * inner.out[1]] // a shelf stops short of the doors
  // Roll-out Trays with as much room between them as under and over them, all lower where that leaves too little. An open door
  // stands within its end of the Cabinet by up to its own thickness, which they clear.
  const trays = (count: number, [low, high]: Span, behind: string[]) => {
    const over = Math.max(t / 2, Math.min(t, (high - low - t) / 2)) // the board over them
    const between = high - low - t - over
    if (between <= 0) return [] // that board and the one under them fill the row
    const tall = Math.min(TRAY, (0.75 * between) / count)
    const gap = (between - count * tall) / (count + 1)
    const side = Math.min(0.4 * w, Math.max(1.5 * t, face))
    return Array.from({ length: count }, (_, i) => low + t + gap + i * (tall + gap))
      .filter((bottom) => bottom + tall <= room)
      .flatMap((bottom) => p.drawer(p.openTop([side, w - side], within, [bottom, bottom + tall], BOARD / 1.5, inside), behind))
  }
  const rows = shownRows(plan, c).map((row) => ({ ...row, up: [row.bottom - c.elevation, row.top - c.elevation] as Span }))
  const fronts = rows.flatMap((row) => {
    const { up } = row
    const high = up[1] - up[0]
    if (row.kind === 'shelf') return p.panelled([0, w], up, 'open')
    if (row.kind === 'false') {
      const faces: Face[] = ['back', ...(up[0] > inner.up[0] ? ['bottom' as const] : []), ...(up[1] < h ? ['top' as const] : [])] // not where it is in the Cabinet's floor or top
      return [p.front([0, w], up), p.box(inner.along, [d - face - t, d - face], up, { inside: { ...inside, faces } })] // a board behind it, as nothing opens there
    }
    if (row.kind === 'oven') {
      const { side, end } = ovenFrame(w, high)
      const [l, r, bottom, top] = [side, w - side, up[0] + end, up[1] - end]
      const [out, deep, wide]: Span[] = [[d - face, d], [t, d - face], [l - side / 4, r + side / 4]]
      const dark = (along: Span, out: Span, up: Span) => p.box(along, out, up, { part: 'panel', color: COLORS.dark })
      return [
        p.box([0, l], out, up), p.box([r, w], out, up), p.box([l, r], out, [up[0], bottom]), p.box([l, r], out, [top, up[1]]),
        p.box(inner.along, [within[1], d - face], [top, up[1]], { inside: { ...inside, faces: up[1] < h ? ['back', 'top'] : ['back'] } }), // from there back to the board over it, or the dark shows under an open door
        // Dark all round, outside what an oven set into the hole takes up; its back shows through the oven's own. They overlap in
        // the corners, or the inside of the Cabinet shows there.
        dark(wide, [t, t + end / 4], [bottom - end / 4, top + end / 4]), dark([l - side / 4, l], deep, [bottom, top]), dark([r, r + side / 4], deep, [bottom, top]),
        dark(wide, deep, [bottom - end / 4, bottom]), dark(wide, [t, within[1]], [top, top + end / 4]),
      ]
    }
    const panel = row.glass ? 'glass' : 'solid'
    const middle = (up[0] + up[1]) / 2
    if (row.kind === 'drawer') {
      const [bottom, rim] = [up[0] + 0.15 * high, Math.min(up[1] - 0.25 * high, room)]
      return p.drawer([
        p.front([0, w], up), p.pull(w / 2, middle, 'level', Math.min(PULL, w / 2)),
        ...(rim > bottom ? p.openTop([inner.along[0] + t / 2, inner.along[1] - t / 2], inner.out, [bottom, rim], BOARD / 1.5, inside) : []),
      ])
    }
    const long = Math.min(PULL, high / 3)
    const inset = Math.min(1.25 * INCH, w / 8)
    // Within reach: near the top of a low door, and the bottom of a high one.
    const at = c.elevation + middle < 48 * INCH ? up[1] - inset - long / 2 : up[0] + inset + long / 2
    const doors = row.kind === 'door'
      ? p.hinged(row.hinge ?? 'left', [0, w], [...p.panelled([0, w], up, panel), p.pull(row.hinge === 'right' ? inset : w - inset, at, 'upright', long)])
      : [
          ...p.hinged('left', [0, w / 2], [...p.panelled([0, w / 2], up, panel), p.pull(w / 2 - inset, at, 'upright', long)]),
          ...p.hinged('right', [w / 2, w], [...p.panelled([w / 2, w], up, panel), p.pull(w / 2 + inset, at, 'upright', long)]),
        ]
    if (row.trays) return [...doors, ...trays(row.trays, up, [...new Set(doors.map((s) => s.opens.id))])]
    const thick = Math.min(t, high / 8) / 2
    const count = row.shelves === undefined ? (high < 28 * INCH ? 1 : 2) : Math.max(0, Math.min(row.shelves, Math.floor(high / SHELF_GAP) - 1))
    const shelves = Array.from({ length: count }, (_, i) => up[0] + ((i + 1) / (count + 1)) * high).filter((at) => at + thick <= room)
    return [
      ...shelves.map((at) => p.box(inner.along, within, [at - thick, at + thick], inside)),
      ...doors,
    ]
  })
  return [
    ...body,
    ...(sinks.length ? [] : rows.slice(1)).map(({ up }) => p.box(inner.along, within, [Math.max(kick, up[1] - t / 2), up[1] + t / 2], inside)), // where one row meets the next
    ...(kick ? [p.box([0, w], [0, d - face - Math.min(3 * INCH, d / 4)], [0, kick], { part: 'toe-kick', color: COLORS.toeKick })] : []),
    ...fronts,
  ]
}

// A molding's profile, carried along its path and mitered where that turns. A riser is a board; a crown leans out from the Cabinets
// in a cove, between a flat at the bottom and one at the top. Each place on it is part of the way through it, and how high up it is.
function molding(c: Cabinet): Solid {
  const cove = Array.from({ length: 9 }, (_, i) => (i * Math.PI) / 16).map((t) => [1 - (5 / 6) * Math.cos(t), 1 / 6 + (2 / 3) * Math.sin(t)])
  const profile = c.kind === 'crown-molding' ? [[0, 1], [0, 0], [1 / 6, 0], ...cove, [1, 1]] : [[0, 1], [0, 0], [1, 0], [1, 1]]
  const runs = profile.map(([part, up]) => moldingRun(c, part).map((p): Point3 => ({ ...p, up: c.elevation + up * c.height })))
  const corners = c.path!.map((_, i) => runs.map((run) => run[i]))
  return { id: c.id, of: 'cabinet', ...look(c.finish, 'cabinet'), shape: { kind: 'loft', outlines: c.closed ? [...corners, corners[0]] : corners } }
}

// Four burners on a flat top, up to `h`.
const burners = ({ w, d, h, detail, disc }: Parts, high: number) =>
  [0.27, 0.73].flatMap((x) => [0.3, 0.72].flatMap((y) => {
    const r = Math.min(w, d) * 0.15
    return [disc([x * w, y * d], r, [h - high, h - high / 2], { color: detail }), disc([x * w, y * d], 0.45 * r, [h - high / 2, h], { color: COLORS.burner })]
  }))

// A body up to `high`, hollow behind its door, with two racks: an oven's or a dishwasher's.
function oven(p: Parts, door: Span, high: number): Solid[] {
  const { inner, pieces } = p.hollow([0, p.w], door, [0, high])
  const [bottom, top] = inner.up
  const out: Span = [inner.out[0], 0.92 * inner.out[1]]
  return [...pieces, ...[0.3, 0.65].flatMap((at) => p.rack({ ...inner, out }, bottom + at * (top - bottom)))]
}

// One look for each kind, stretched to its size.
const APPLIANCES: Record<Appliance['kind'], (p: Parts, doors?: ApplianceDoors) => Solid[]> = {
  range: (p) => {
    const { w, h } = p
    const high = Math.min(INCH / 2, h / 16)
    return [
      ...oven(p, [0.2 * h, 0.86 * h], h - high), ...burners(p, high),
      p.slab([0, w], [0.86 * h, h - high]), ...[0.1, 0.24, 0.5, 0.76, 0.9].map((x) => p.knob(x * w, (1.86 * h - high) / 2, Math.min(0.03 * h, w / 20))),
      ...p.dropped(0.2 * h, [p.slab([0, w], [0.2 * h, 0.86 * h]), p.dark([0.2 * w, 0.8 * w], [0.35 * h, 0.7 * h]), p.pull(w / 2, 0.8 * h, 'level', 0.8 * w)]),
      p.front([0, w], [0, 0.2 * h]),
    ]
  },
  cooktop: (p) => {
    const { w, d, h, detail } = p
    const high = Math.min(INCH / 2, h / 4)
    const knobs = [0.26, 0.42, 0.58, 0.74].map((y) => p.disc([w / 2, y * d], 0.045 * Math.min(w, d), [h - high, h], { color: detail }))
    return [p.box([0, w], [0, d], [0, h - high]), ...burners(p, high), ...knobs]
  },
  'wall-oven': (p) => {
    const { w, h } = p
    return [
      ...oven(p, [0, 0.86 * h], h),
      p.slab([0, w], [0.86 * h, h]), p.dark([0.3 * w, 0.7 * w], [0.9 * h, 0.96 * h]),
      ...p.dropped(0, [p.slab([0, w], [0, 0.86 * h]), p.dark([0.15 * w, 0.85 * w], [0.2 * h, 0.65 * h]), p.pull(w / 2, 0.78 * h, 'level', 0.8 * w)]),
    ]
  },
  fridge: (p, doors) => {
    const { w, h } = p
    const { t, inner, pieces } = p.hollow([0, w], [0, h], [0, h])
    const up: Span = [0.33 * h, h] // over the freezer drawer
    const boards = [0.33, 0.55, 0.77].map((at) => p.box(inner.along, inner.out, [at * h - t / 2, at * h + t / 2]))
    return [
      ...pieces, ...boards,
      ...(doors !== 'pair'
        ? p.hinged(doors ?? 'left', [0, w], [p.front([0, w], up), p.pull((doors === 'right' ? 0.08 : 0.92) * w, 0.6 * h, 'upright', 0.35 * h)])
        : [
            ...p.hinged('left', [0, w / 2], [p.front([0, w / 2], up), p.pull(0.46 * w, 0.6 * h, 'upright', 0.35 * h)]),
            ...p.hinged('right', [w / 2, w], [p.front([w / 2, w], up), p.pull(0.54 * w, 0.6 * h, 'upright', 0.35 * h)]),
          ]),
      ...p.drawer([p.front([0, w], [0, 0.33 * h]), p.pull(w / 2, 0.29 * h, 'level', 0.7 * w), ...p.openTop(inner.along, inner.out, [0.08 * h, 0.25 * h], BOARD)]),
    ]
  },
  dishwasher: (p) => {
    const { w, h } = p
    return [...oven(p, [0.1 * h, h], h), ...p.dropped(0.1 * h, [p.slab([0, w], [0.1 * h, h]), p.dark([0.02 * w, 0.98 * w], [0.9 * h, 0.98 * h]), p.pull(w / 2, 0.82 * h, 'level', 0.8 * w)])]
  },
  // Its controls are on the side its door opens at.
  microwave: (p, doors) => {
    const { w, h } = p
    const along = (from: number, to: number): Span => (doors === 'right' ? [(1 - to) * w, (1 - from) * w] : [from * w, to * w])
    const door = along(0, 0.78)
    return [
      ...p.hollow(door, [0, h], [0, h]).pieces,
      p.slab(along(0.78, 1), [0, h]), p.dark(along(0.8, 0.96), [0.1 * h, 0.9 * h]),
      ...p.hinged(doors === 'right' ? 'right' : 'left', door, [p.slab(door, [0, h]), p.dark(along(0.06, 0.68), [0.15 * h, 0.85 * h]), p.pull(along(0.74, 0.74)[0], h / 2, 'upright', 0.7 * h)]),
    ]
  },
  hood: ({ w, d, h, box, loft }) => {
    const [l, r, out] = [0.33 * w, 0.67 * w, 0.5 * d] // its chimney
    const level = ([left, right]: Span, front: number, up: number): Place[] => [[left, 0, up], [right, 0, up], [right, front, up], [left, front, up]]
    return [box([0, w], [0, d], [0, 0.12 * h]), loft([level([0, w], d, 0.12 * h), level([l, r], out, 0.45 * h)]), box([l, r], [0, out], [0.45 * h, h])]
  },
}
const FIXTURES: Record<Fixture['kind'], (p: Parts) => Solid[]> = {
  sink: ({ w, d, h, detail, openTop, disc }) => {
    const t = Math.min(INCH / 2, w / 4, d / 4, h / 4)
    return [...openTop([0, w], [0, d], [0, h], t), disc([w / 2, d / 2], Math.min(1.75 * INCH, w / 8, d / 8), [t, 1.25 * t], { color: detail })]
  },
  // A round base, and a pipe up from the back of it, over, and down to its spout.
  faucet: ({ w, d, h, detail, disc, loft }) => {
    const r = Math.min(0.6 * INCH, 0.15 * Math.min(w, d, h))
    const [reach, rise] = [d / 2 - r, Math.min(d / 2 - r, 0.35 * h)]
    const bend = Array.from({ length: 13 }, (_, i) => 180 - 15 * i).map((deg) => {
      const t = (deg * Math.PI) / 180
      return ring([w / 2, d / 2 + reach * Math.cos(t), h - r - rise + rise * Math.sin(t)], r, r, deg)
    })
    const base = 0.08 * h
    return [
      loft([ring([w / 2, d / 2, 0], w / 2, d / 2), ring([w / 2, d / 2, base], w / 2, d / 2)]),
      loft([ring([w / 2, r, base], r, r, 180), ...bend, ring([w / 2, d - r, 0.4 * h], r)]),
      disc([w / 2, d - r], 0.7 * r, [0.38 * h, 0.4 * h], { color: detail }),
    ]
  },
}

// Utility Points

const [PLATE, REGISTER, VENT, LIGHT] = [{ long: 2.75 * INCH, high: 4.5 * INCH }, { long: 10 * INCH, high: 4 * INCH }, { long: 8 * INCH, high: 8 * INCH }, { across: 8 * INCH, high: 0.75 * INCH }]
const THICK = INCH / 4 // how far a plate or grille stands out

// Outlets, switches, registers and exhaust vents on what is nearest, facing the room, a register or vent at the floor or
// ceiling lying flat in it, and lights by themselves. A register has slots, and a vent the round end of its duct. Water, drain and gas are not drawn.
function utilitySolids(plan: Plan, u: UtilityPoint, { heights, usual }: ReturnType<typeof wallHeights>): Solid[] {
  if (u.kind === 'water-supply' || u.kind === 'drain' || u.kind === 'gas') return []
  const ceiling = spaceAt(plan, u.position)?.ceilingHeight ?? usual
  const top = Math.min(u.height, ceiling)
  const fixture = (position: Point, angle: number, width: number, depth: number, height: number, bottom: number) =>
    parts({ id: u.id, position, angle, width, depth, height, elevation: Math.max(0, Math.min(bottom, ceiling - height)) }, u.kind === 'light' ? 'light' : 'utility', { color: COLORS.plate })
  if (u.kind === 'light') {
    const { w, h, disc } = fixture(u.position, 0, LIGHT.across, LIGHT.across, LIGHT.high, top - LIGHT.high)
    return [disc([w / 2, w / 2], 0.4 * w, [0, h], { color: COLORS.lit, lit: true }), disc([w / 2, w / 2], w / 2, [0.3 * h, 0.8 * h])]
  }
  const vent = u.kind === 'exhaust-vent'
  const { long, high } = vent ? VENT : u.kind === 'hvac-register' ? REGISTER : PLATE
  const up: Span = [top - high / 2, top + high / 2]
  const on = nearestFace(plan, u, heights, long, up)
  const angle = on?.angle ?? 0
  const slot = { part: 'panel', color: COLORS.dark } as const
  if ((vent || u.kind === 'hvac-register') && (top === 0 || top === ceiling)) {
    const { w, d, h, box, disc } = fixture(clearOfWalls(plan, u.position, angle, long, high), angle, long, high, THICK, top - THICK)
    return [box([0, w], [0, d], [0.2 * h, 0.8 * h]), ...(vent ? [disc([w / 2, d / 2], 0.4 * w, [0, h], slot)] : slots(w).map((along) => box(along, [0.15 * d, 0.85 * d], [0, h], slot)))]
  }
  const { w, d, h, box, loft } = fixture(on ? unframe(on.at, angle, 0, THICK / 2) : u.position, angle, long, THICK, high, up[0])
  const raised = (along: Span, up: Span, look: Parameters<typeof box>[3]) => box(along, [0.8 * d, d], up, look)
  return [
    box([0, w], [0, 0.8 * d], [0, h]),
    ...(vent ? [loft([0.8 * d, d].map((out) => ring([w / 2, out, h / 2], 0.4 * w, 0.4 * w, 90)), slot)]
      : u.kind === 'hvac-register' ? slots(w).map((along) => raised(along, [0.15 * h, 0.85 * h], slot))
      : u.kind === 'outlet' ? [[0.14, 0.45], [0.55, 0.86]].map(([from, to]) => raised([0.25 * w, 0.75 * w], [from * h, to * h], { color: COLORS.socket }))
      : [raised([0.32 * w, 0.68 * w], [0.22 * h, 0.78 * h], {})]),
  ].map((s) => ({ ...s, ...(on?.wallId && { wallId: on.wallId }) }))
}

const slots = (w: number) => Array.from({ length: 8 }, (_, i): Span => [(0.08 + 0.11 * i) * w, (0.14 + 0.11 * i) * w])

const beyond = (v: number, [from, to]: Span) => Math.max(from - v, v - to, 0)

// The side of a Wall that something `across` it goes on: where the room is, if there is one on one side only and it is in the
// Wall or just past it, or else the side it is on.
function sideFor(plan: Plan, w: Wall, across: number): 1 | -1 {
  const sides = roomSides(plan, w)
  const near = Math.abs(across) < w.thickness / 2 + REACH
  return (near && sides.length === 1 && sides[0]) || (across < 0 ? -1 : 1)
}

// The side of a Wall, or the back of a Cabinet, nearest a Utility Point: where on it to put something `long`, taking up `up`,
// and which way that faces. On a Wall it is clear of the Openings and of the Walls that meet it. The back of a Cabinet
// counts only where it shows, and may have an End Panel on it; it never counts for an exhaust vent, whose duct leaves through a Wall.
function nearestFace(plan: Plan, u: UtilityPoint, heights: Map<string, number>, long: number, up: Span): { at: Point; angle: number; wallId?: string } | undefined {
  // The place nearest `along` that is within a length and clear of what is `taken` of it, or as good as can be.
  const fit = (along: number, length: Span, taken: Span[] = []) => {
    const [from, to] = [length[0] + long / 2, length[1] - long / 2]
    if (from > to) return (from + to) / 2
    const best = Math.max(from, Math.min(to, along))
    const free = [best, ...taken.flatMap(([a, b]) => [a - long / 2, b + long / 2])]
      .filter((at) => at >= from && at <= to && taken.every(([a, b]) => at + long / 2 <= a + 0.01 || at - long / 2 >= b - 0.01))
    return free.length ? free.reduce((a, b) => (Math.abs(b - along) < Math.abs(a - along) ? b : a)) : best
  }
  const walls = plan.walls.map((w) => {
    const { along, across } = frame(w.start, w.angle, u.position)
    const half = w.thickness / 2
    const side = sideFor(plan, w, across)
    const openings = plan.openings.filter((o) => o.wallId === w.id && o.sillHeight < up[1] && o.sillHeight + o.height > up[0]).map((o): Span => [o.offset, o.offset + o.width])
    const meeting = plan.walls.filter((o) => o !== w).flatMap((o): Span[] => {
      // Where the sides of the other Wall cross a line just off this face.
      const corners = wallCorners(o).map((q) => frame(w.start, w.angle, q)).map((q) => ({ along: q.along, off: side * q.across - half - THICK }))
      const crossed = corners.flatMap((a, i) => {
        const b = corners[(i + 1) % 4]
        return a.off * b.off < 0 ? [a.along + (a.off / (a.off - b.off)) * (b.along - a.along)] : []
      })
      return crossed.length ? [[Math.min(...crossed), Math.max(...crossed)]] : []
    })
    return {
      at: wallPoint(w, fit(along, [0, w.length], [...openings, ...meeting]), side * half), angle: side > 0 ? w.angle : w.angle + 180, wallId: w.id,
      distance: Math.hypot(beyond(along, [0, w.length]), beyond(across, [-half, half]), beyond(u.height, [0, heights.get(w.id)!])),
    }
  })
  const backs = plan.cabinets.filter((c) => isCasework(c.kind)).flatMap((c) => {
    const { along, across } = frame(c.position, c.angle, u.position)
    const [half, back] = [c.width / 2, -c.depth / 2]
    const a = fit(along, [-half, half])
    const behind = (by: number) => unframe(c.position, c.angle, a, back - by * INCH)
    const beside = [...plan.cabinets.filter((o) => o !== c && !isMolding(o.kind)), ...plan.appliances].filter((o) => o.elevation < topOfBox(c) && topOfBox(o) > c.elevation)
    const areas = (panels: boolean) => beside.filter((o) => isEndPanel(o.kind) === panels).map((o) => CORNERS.map((k) => boxCorner(o, k)))
    const hidden = [...wallOutlines(plan), ...areas(false)]
    if ([1, 3, 5].some((by) => hidden.some((area) => inside(area, behind(by))))) return []
    const panels = areas(true).filter((area) => inside(area, behind(0.25))).flat().map((q) => frame(c.position, c.angle, q).across)
    return [{
      at: unframe(c.position, c.angle, a, Math.min(back, ...panels)), angle: c.angle + 180,
      distance: Math.hypot(beyond(along, [-half, half]), across - back, beyond(u.height, [c.elevation, topOfBox(c)])),
    }]
  })
  return [...walls, ...(u.kind === 'exhaust-vent' ? [] : backs)].reduce<((typeof walls)[number] | (typeof backs)[number]) | undefined>((a, b) => (a && a.distance <= b.distance ? a : b), undefined)
}

// Where something lying flat at a place has its middle once it is moved out of the Walls.
const clearOfWalls = (plan: Plan, at: Point, angle: number, long: number, deep: number): Point =>
  plan.walls.reduce((p, w) => {
    const { along, across } = frame(w.start, w.angle, p)
    const turn = ((angle - w.angle) * Math.PI) / 180
    const clear = (w.thickness + long * Math.abs(Math.sin(turn)) + deep * Math.abs(Math.cos(turn))) / 2
    if (along < 0 || along > w.length || Math.abs(across) >= clear) return p
    return unframe(p, w.angle, 0, sideFor(plan, w, across) * clear - across)
  }, at)

// What the model says of an item when it is clicked: its name as the plan has it, or its kind, and its size.
export function itemLine(plan: Plan, id: string): string | undefined {
  const find = <T extends { id: string }>(list: T[]) => list.find((e) => e.id === id)
  const box = find<Box>([...plan.cabinets, ...plan.appliances, ...plan.fixtures])
  if (box) return `${boxName(box)}: ${isMolding(box.kind) ? `${formatLength(moldingLength(box as Cabinet))} long` : `${formatLength(box.width)} wide`}, ${formatLength(box.depth)} deep, ${formatLength(box.height)} high`
  const opening = find(plan.openings)
  if (opening) return `${OPENINGS[opening.kind].label}: ${formatLength(opening.width)} wide, ${formatLength(opening.height)} high`
  const wall = find(plan.walls)
  if (wall) return `Wall: ${formatLength(wall.length)} long, ${wallHeightText(wall.height)}${wall.height === undefined ? '' : ' high'}`
  const area = ({ points }: { points: Point[] }) => (['x', 'y'] as const).map((k) => formatLength(Math.max(...points.map((q) => q[k])) - Math.min(...points.map((q) => q[k])))).join(' by ')
  const top = find(plan.countertops)
  if (top) return `Countertop: ${area(top)}, ${formatLength(top.height)} high`
  const splash = find(plan.backsplashes)
  if (splash) return `Backsplash${splash.material ? `, ${splash.material}` : ''}: ${formatLength(splash.width)} wide, ${formatLength(splash.height)} high, ${formatLength(splash.elevation)} off the floor`
  const flooring = find(plan.flooring)
  if (flooring) return `${flooring.material}: ${area(flooring)}`
  const utility = find(plan.utilityPoints)
  if (utility) return `${UTILITIES[utility.kind].label}: ${formatLength(utility.height)} off the floor`
  const space = find(plan.spaces)
  return space && `${space.name}: ${area(space)}`
}

// The camera

export const solidPoints = ({ shape: s }: Solid): Point3[] =>
  s.kind === 'loft' ? s.outlines.flat() : (s.kind === 'prism' ? s.points : s.along.flatMap((along) => s.across.map((across) => unframe(s.origin, s.angle, along, across)))).flatMap((p) => s.up.map((up) => ({ ...p, up })))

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
