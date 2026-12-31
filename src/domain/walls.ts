import { INCH } from './length.ts'
import { angleOf, centroid, distance, frame, nearestAngle, signedArea, unframe, wallCorners, wallPoint, wholePoint, type Plan, type Point, type Wall } from './project.ts'

// How Walls meet, worked out from where they are: the Corners between them, and where one that is drawn joins the others.

export const DEFAULT_WALL_THICKNESS = 72 // 4 1/2"; here, as project.ts and this import each other

// How far apart what touches can be: a slanted Wall's ends are each rounded to the nearest 1/16", either way.
const JOINT = 2
const REACH = DEFAULT_WALL_THICKNESS // how near an end or a face has to be to be snapped to

// One end of a Wall: the middle of it, and the angle that leads `out` of the Wall there.
type End = { wall: Wall; which: 'start' | 'end'; at: Point; out: number }
const endsOf = (w: Wall): End[] => [
  { wall: w, which: 'start', at: w.start, out: w.angle + 180 },
  { wall: w, which: 'end', at: wallPoint(w, w.length), out: w.angle },
]

const sin = (angle: number) => Math.sin((angle * Math.PI) / 180)
const cos = (angle: number) => Math.cos((angle * Math.PI) / 180)
const parallel = (a: number, b: number) => Math.abs(sin(a - b)) < 0.02 // to about 1°

// How far `off` the outline of a Wall a point is; 0 in it.
function offWall(w: Wall, p: Point): number {
  const { along, across } = frame(w.start, w.angle, p)
  return Math.hypot(Math.max(-along, along - w.length, 0), Math.max(Math.abs(across) - w.thickness / 2, 0))
}

// The solid piece between two Walls whose ends meet at an angle. `points` go clockwise from the inside of the turn, where the
// Walls touch; it is `square` if the turn is 90°, however thick they are. `height` is the lower Wall's: none if both run to the ceiling.
export type Corner = { id: string; walls: [string, string]; ends: [End, End]; points: Point[]; square: boolean; height?: number }

function cornerOf(a: End, b: End): Corner | undefined {
  const [ina, inb] = [a.out + 180, b.out + 180] // into each Wall
  if (parallel(ina, inb)) return undefined
  const turn = Math.sign(sin(inb - ina))
  const [ha, hb] = [a.wall.thickness / 2, b.wall.thickness / 2]
  const touch = unframe(a.at, ina, 0, turn * ha)
  if (distance(touch, unframe(b.at, inb, 0, -turn * hb)) > JOINT) return undefined
  // The other corner of each end, and as far along its outer face as the piece goes: to where the two faces meet or, in a
  // sharp turn, as far as in a square one.
  const [outerA, outerB] = [unframe(a.at, ina, 0, -turn * ha), unframe(b.at, inb, 0, turn * hb)]
  const between = cos(inb - ina)
  const square = Math.abs(between) < 0.02
  const tipA = unframe(outerA, a.out, 2 * hb, 0)
  const { along, across } = frame(outerB, b.out, outerA)
  const tips = between > 0.02 ? [tipA, unframe(outerB, b.out, 2 * ha, 0)] : [unframe(outerB, b.out, along - (across * cos(a.out - b.out)) / sin(a.out - b.out), 0)]
  const points = [touch, outerA, ...tips, outerB]
  const [p, q] = [a.wall.height ?? Infinity, b.wall.height ?? Infinity]
  const height = Math.min(p, q)
  return {
    id: `${a.wall.id}.${a.which}/${b.wall.id}.${b.which}`, walls: [a.wall.id, b.wall.id], ends: [a, b], points: signedArea(points) > 0 ? points : [touch, ...points.slice(1).reverse()], square,
    ...(height < Infinity && { height }),
  }
}

// Every Corner between these Walls. There is none where another Wall fills the place.
// ponytail: tries every pair of ends; index them by place if a plan ever has hundreds of Walls.
export function corners(walls: Wall[]): Corner[] {
  const ends = walls.flatMap(endsOf)
  return ends.flatMap((a, i) => ends.slice(i + 1).flatMap((b) => {
    const corner = a.wall === b.wall ? undefined : cornerOf(a, b)
    return corner && !walls.some((w) => !corner.walls.includes(w.id) && offWall(w, centroid(corner.points)) === 0) ? [corner] : []
  }))
}

// The outlines of all that is Wall, or of all of it that is higher than `above`: the Walls themselves, and the Corners between them.
export const wallOutlines = ({ walls }: Pick<Plan, 'walls'>, above = 0): Point[][] => {
  const high = (o: { height?: number }) => (o.height ?? Infinity) > above
  return [...walls.filter(high).map(wallCorners), ...corners(walls).filter(high).map((c) => c.points)]
}

// How far along a Wall its face on one `side` runs at an end of it: on over the Corner there, if it is on the outside of the turn.
export function faceEnd(walls: Wall[], w: Wall, which: End['which'], side: number): number {
  const out = which === 'end' ? 1 : -1
  const own = which === 'end' ? w.length : 0
  const across = (p: Point) => frame(w.start, w.angle, p).across
  const on = corners(walls).filter((c) => c.ends.some((e) => e.wall.id === w.id && e.which === which) && side * across(c.points[0]) < 0).flatMap((c) => c.points)
    .filter((p) => Math.abs(across(p) - (side * w.thickness) / 2) <= JOINT).map((p) => frame(w.start, w.angle, p))
  return out * Math.max(out * own, ...on.map(({ along }) => out * along))
}

// Whether another Wall is at an end of this one: at an angle, straight on, or with its side to it.
export function isMet(walls: Wall[], w: Wall, which: End['which']): boolean {
  const end = endsOf(w).find((e) => e.which === which)!
  return walls.some((o) => o.id !== w.id && (offWall(o, end.at) <= JOINT || endsOf(o).some((e) => cornerOf(end, e))))
}

// Drawing

// The end of a Wall at p, if either is in reach: by its two corners or its middle, whichever is nearest.
function endAt(walls: Wall[], p: Point): End | undefined {
  const off = (e: End) => Math.min(...[-0.5, 0, 0.5].map((side) => distance(unframe(e.at, e.out, 0, side * e.wall.thickness), p)))
  return walls.flatMap(endsOf).map((e) => ({ e, off: off(e), middle: distance(e.at, p) })).filter((x) => x.off <= REACH)
    .sort((a, b) => a.off - b.off || a.middle - b.middle)[0]?.e
}

// The corner of a Wall's end nearest p, if one is in reach.
export function nearestWallCorner(walls: Wall[], p: Point): Point | undefined {
  const nearest = walls.flatMap(wallCorners).map((q) => ({ q, off: distance(p, q) })).filter(({ off }) => off <= REACH).sort((a, b) => a.off - b.off)[0]
  return nearest && wholePoint(nearest.q)
}

// Where the end of a Wall this `thick` goes to join another's `end`, `into` being the way from there into the new Wall: straight on
// from it, or beside the Corner between them. Undefined if it would lie back over the other.
function beside(end: End, into: number, thick: number): Point | undefined {
  if (parallel(into, end.out)) return cos(into - end.out) > 0 ? end.at : undefined
  const turn = Math.sign(sin(into - (end.out + 180)))
  const touch = unframe(end.at, end.out + 180, 0, (turn * end.wall.thickness) / 2)
  return unframe(touch, into, 0, (turn * thick) / 2)
}

// The line a Wall's end was made level with another's by.
export type Guide = { from: Point; to: Point }

// The length at which a Wall running from `start` at `angle` is level with the end of one that runs the same way or back, nearest
// `along`: from there, another Wall can go straight across to that end.
function levelWith(walls: Wall[], start: Point, angle: number, along: number): { length: number; to: Point } | undefined {
  return walls.filter((w) => parallel(w.angle, angle)).flatMap(endsOf).map((e) => ({ length: Math.round(frame(start, angle, e.at).along), to: e.at }))
    .filter(({ length }) => length > 1 && Math.abs(length - along) <= REACH).sort((a, b) => Math.abs(a.length - along) - Math.abs(b.length - along))[0]
}

// How much further a new Wall runs into the face of one it meets at a slant, so that both corners of its end are on or in it.
const runIn = (turn: number) => (DEFAULT_WALL_THICKNESS / 2) * Math.abs(cos(turn) / sin(turn))

// Where a line from `from` at `angle` comes to the near face of a Wall between its ends: how far along, and how far on it leaves it.
function comesTo(w: Wall, from: Point, angle: number): { near: number; far: number; at: number } | undefined {
  if (parallel(w.angle, angle)) return undefined
  const { along, across } = frame(w.start, w.angle, from)
  const rate = sin(angle - w.angle) // how fast it crosses
  const [near, far] = [-1, 1].map((side) => ((side * Math.sign(rate) * w.thickness) / 2 - across) / rate)
  const at = along + near * cos(angle - w.angle)
  return at >= -JOINT && at <= w.length + JOINT ? { near, far, at } : undefined
}

export type Measured = Pick<Wall, 'start' | 'length' | 'angle'> & { guide?: Guide }

// The Wall that clicking `from` then `to` creates among `walls`; null when it would have no length. None of them moves or changes.
// Its angle is a multiple of 5° and wins over all else. It starts beside the end of a Wall in reach, on the side it is drawn
// towards, or on the face of one, or where clicked. Its end only slides along its line: to fit another Wall's end or face, or else
// level with an end of one that is parallel, or else where clicked.
export function measureWall(from: Point, to: Point, walls: Wall[] = []): Measured | null {
  const end = endAt(walls, from)
  let angle = nearestAngle(angleOf([end?.at ?? from, to]))
  // Beside a Corner it starts to one side of where that end's middle is: square to it if it is seen so from either place.
  const aside = end && beside(end, angle, DEFAULT_WALL_THICKNESS)
  const seen = aside && nearestAngle(angleOf([aside, to]))
  if (seen !== undefined && Math.abs(cos(seen - end!.out)) < 0.02) angle = seen
  const start = wholePoint((end && beside(end, angle, DEFAULT_WALL_THICKNESS)) ?? onFace(walls, from, angle) ?? from)
  const { along } = frame(start, angle, to)
  if (along < INCH / 2) return null
  const measured = (length: number, guide?: Guide): Measured => ({ start, length, angle, ...(guide && { guide }) })

  const nearest = (all: { length: number; off: number }[]) => all.filter(({ length, off }) => length > 1 && off <= REACH).sort((a, b) => a.off - b.off)[0]
  const fits = walls.flatMap(endsOf).flatMap((e) => {
    const at = beside(e, angle + 180, DEFAULT_WALL_THICKNESS)
    const spot = at && frame(start, angle, at)
    return spot && Math.abs(spot.across) <= JOINT ? [{ length: Math.round(spot.along), off: Math.abs(spot.along - along) }] : []
  })
  // A Wall is also in reach where the line as clicked, before its angle was rounded, comes to it: at the far end of a long
  // Wall the two lines are inches apart, and meet a slanted Wall further apart still.
  const clicked = { angle: angleOf([start, to]), along: distance(start, to) }
  const faces = walls.flatMap((w) => {
    const line = comesTo(w, start, angle)
    if (!line) return []
    const off = (l: { near: number; far: number } | undefined, at: number) => (l ? Math.max(l.near - at, at - l.far, 0) : Infinity)
    return [{ length: Math.round(line.near + runIn(angle - w.angle)), off: Math.min(off(line, along), off(comesTo(w, start, clicked.angle), clicked.along)) }]
  })
  const fit = nearest(fits) ?? nearest(faces)
  if (fit) return measured(fit.length)
  const level = levelWith(walls, start, angle, along)
  return level ? measured(level.length, { from: wholePoint(unframe(start, angle, level.length, 0)), to: wholePoint(level.to) }) : measured(Math.round(along))
}

// The place on the face of a Wall in reach of p, on the side that `angle` leads to.
function onFace(walls: Wall[], p: Point, angle: number): Point | undefined {
  const near = walls.filter((w) => !parallel(w.angle, angle)).map((w) => ({ w, off: offWall(w, p) })).filter(({ off }) => off <= REACH / 2).sort((a, b) => a.off - b.off)[0]?.w
  if (!near) return undefined
  const face = wallPoint(near, frame(near.start, near.angle, p).along, (Math.sign(sin(angle - near.angle)) * near.thickness) / 2)
  return unframe(face, angle, -runIn(angle - near.angle), 0)
}
