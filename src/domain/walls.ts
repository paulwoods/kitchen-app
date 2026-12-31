import { INCH } from './length.ts'
import { angleOf, centroid, distance, frame, nearestAngle, signedArea, unframe, wallCorners, wallPoint, wholePoint, type Plan, type Point, type Wall } from './project.ts'

// How Walls meet, worked out from where they are: the Corners between them, and where one that is drawn joins the others.
// And how a Wall's ends move when its Length is typed, on either plan.

export const DEFAULT_WALL_THICKNESS = 72 // 4 1/2"; here, as project.ts and this import each other

// How far apart what touches can be: a slanted Wall's ends are each rounded to the nearest 1/16", either way.
const JOINT = 2
const REACH = DEFAULT_WALL_THICKNESS // how near an end or a face has to be to be snapped to

export type WallEnd = 'start' | 'end'
// One end of a Wall: the middle of it, and the angle that leads `out` of the Wall there.
type End = { wall: Wall; which: WallEnd; at: Point; out: number }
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

// Whether a place, such as another Wall's end, is on or in a Wall.
export const isAgainst = (w: Wall, p: Point) => offWall(w, p) <= JOINT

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
export function faceEnd(walls: Wall[], w: Wall, which: WallEnd, side: number): number {
  const out = which === 'end' ? 1 : -1
  const own = which === 'end' ? w.length : 0
  const across = (p: Point) => frame(w.start, w.angle, p).across
  const on = corners(walls).filter((c) => c.ends.some((e) => e.wall.id === w.id && e.which === which) && side * across(c.points[0]) < 0).flatMap((c) => c.points)
    .filter((p) => Math.abs(across(p) - (side * w.thickness) / 2) <= JOINT).map((p) => frame(w.start, w.angle, p))
  return out * Math.max(out * own, ...on.map(({ along }) => out * along))
}

// Whether another Wall is at an end of this one: at an angle, straight on, or with its side to it.
export function isMet(walls: Wall[], w: Wall, which: WallEnd): boolean {
  const end = endsOf(w).find((e) => e.which === which)!
  return walls.some((o) => o.id !== w.id && (isAgainst(o, end.at) || endsOf(o).some((e) => cornerOf(end, e))))
}

// Drawing

// The ends of Walls that another can join: not one that is against another Wall already, as that is in the way.
const freeEnds = (walls: Wall[]) => walls.flatMap(endsOf).filter((e) => !walls.some((o) => o.id !== e.wall.id && isAgainst(o, e.at)))

// The nearest of what is in reach.
const nearestInReach = <T extends { off: number }>(all: T[]): T | undefined => all.filter(({ off }) => off <= REACH).sort((a, b) => a.off - b.off)[0]

// The end of a Wall at p, if either is in reach: by its two corners or its middle, whichever is nearest.
function endAt(walls: Wall[], p: Point): End | undefined {
  const off = (e: End) => Math.min(...[-0.5, 0, 0.5].map((side) => distance(unframe(e.at, e.out, 0, side * e.wall.thickness), p)))
  return freeEnds(walls).map((e) => ({ e, off: off(e), middle: distance(e.at, p) })).filter((x) => x.off <= REACH)
    .sort((a, b) => a.off - b.off || a.middle - b.middle)[0]?.e
}

// The corner of a Wall's end nearest p, if one is in reach.
export function nearestWallCorner(walls: Wall[], p: Point): Point | undefined {
  const nearest = nearestInReach(walls.flatMap(wallCorners).map((q) => ({ q, off: distance(p, q) })))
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

// How much `further` an end at `at`, on its way `out` of a Wall so `thick`, has to go to be level with the end of another Wall, for
// each, the nearest first. From there a Wall can go straight across to that end; if the other is square to this one, past a Corner.
const levels = (walls: Wall[], at: Point, out: number, thick: number) => walls.flatMap(endsOf).sort((a, b) => distance(a.at, at) - distance(b.at, at)).flatMap((e) => {
  const square = Math.abs(cos(e.out - out)) < 0.02
  if (!square && !parallel(e.out, out)) return []
  const { along } = frame(at, out, e.at)
  const further = square ? along - thick / 2 : along
  const guide: Guide = { from: wholePoint(unframe(at, out, along, 0)), to: wholePoint(e.at) }
  return [{ further, off: Math.abs(further), guide }]
})

// How much further a Wall runs into the face of one it meets at a slant, so that both corners of its end are on or in it.
const runIn = (turn: number, thick = DEFAULT_WALL_THICKNESS) => (thick / 2) * Math.abs(cos(turn) / sin(turn))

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
// level with an end of one that is parallel or square to it, or else where clicked.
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

  const nearest = (all: { length: number; off: number }[]) => nearestInReach(all.filter(({ length }) => length > 1))
  const fits = freeEnds(walls).flatMap((e) => {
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
  const level = nearestInReach(levels(walls, unframe(start, angle, along, 0), angle, DEFAULT_WALL_THICKNESS).filter(({ further }) => along + further > 1))
  return level ? measured(Math.round(along + level.further), level.guide) : measured(Math.round(along))
}

// The place on the face of a Wall in reach of p, on the side that `angle` leads to.
function onFace(walls: Wall[], p: Point, angle: number): Point | undefined {
  const near = walls.filter((w) => !parallel(w.angle, angle)).map((w) => ({ w, off: offWall(w, p) })).filter(({ off }) => off <= REACH / 2).sort((a, b) => a.off - b.off)[0]?.w
  if (!near) return undefined
  const face = wallPoint(near, frame(near.start, near.angle, p).along, (Math.sign(sin(angle - near.angle)) * near.thickness) / 2)
  return unframe(face, angle, -runIn(angle - near.angle), 0)
}

// Dragging

// Where a Wall dragged to `to` lands among the `others`, which stay put, as does its own length and angle. As a drawn one does, it
// fits an end onto another's end in reach, or else onto a face, or else goes level with an end; or else it is where it was dragged,
// to 1/16".
export function landWall(others: Wall[], dragged: Wall, to: Point): { start: Point; guide?: Guide } {
  const w = { ...dragged, start: to }
  const ends = endsOf({ ...w, start: { x: 0, y: 0 } }).map(({ which, at, out }) => ({ which, out, at: { x: to.x + at.x, y: to.y + at.y } }))
  const by = (d: Point) => wholePoint({ x: to.x + d.x, y: to.y + d.y })

  const joinable = freeEnds(others)
  const end = nearestInReach(ends.flatMap((e) => joinable.flatMap((o) => {
    const at = beside(o, e.out + 180, w.thickness)
    return at ? [{ off: distance(at, e.at), move: { x: at.x - e.at.x, y: at.y - e.at.y } }] : []
  })))
  if (end) return { start: by(end.move) }

  // The rest only slide it along its own line.
  const slide = (length: number) => unframe({ x: 0, y: 0 }, w.angle, length, 0)
  const face = nearestInReach(ends.flatMap((e, i) => others.flatMap((o) => {
    const line = comesTo(o, ends[1 - i].at, e.out)
    if (!line) return []
    const further = line.near + runIn(e.out - o.angle, w.thickness) - w.length
    // In reach by how far off the face it is, unless its slant would take it far along its line to get there.
    const off = Math.abs(further) <= 2 * REACH ? Math.abs(further * sin(e.out - o.angle)) : Infinity
    return [{ off, move: slide(e.which === 'end' ? further : -further) }]
  })))
  if (face) return { start: by(face.move) }

  const level = nearestInReach(ends.flatMap((e) => levels(others, e.at, e.out, w.thickness).map((l) => ({ ...l, move: slide(e.which === 'end' ? l.further : -l.further) }))))
  return level ? { start: by(level.move), guide: level.guide } : { start: wholePoint(to) }
}

// Thickness

// Which of a Wall's faces others touch: with an end to it, or at a Corner, on the inside of the turn.
function touchedSides(walls: Wall[], w: Wall): Set<number> {
  const sides = walls.filter((o) => o.id !== w.id).flatMap(endsOf).flatMap((e) => {
    if (parallel(e.out, w.angle)) return []
    const meets = isAgainst(w, e.at) || endsOf(w).some((own) => cornerOf(own, e))
    return meets ? [-Math.sign(sin(e.out - w.angle))] : []
  })
  return new Set(sides)
}

// Where a Wall starts once it is so `thick`, if its face on one `side` stays put. Half of an odd thickness is rounded up, always, so that
// the face stays within 1/16" however often it changes.
const startThickened = (w: Wall, thick: number, side: number) => wholePoint(unframe(w.start, w.angle, 0, -side * (Math.ceil(thick / 2) - Math.ceil(w.thickness / 2))))

// A Wall made so `thick`: away from the face that others touch, or as much on both sides if they touch neither or both.
export function thickened(walls: Wall[], w: Wall, thick: number): Wall {
  const [side, other] = touchedSides(walls, w)
  if (!side || other) return { ...w, thickness: thick }
  const next = { ...w, thickness: thick, start: startThickened(w, thick, side) }
  // Each change of a slanted Wall is rounded, so after several a Corner could come apart: then back to where the other Wall touches.
  const ends = walls.filter((o) => o.id !== w.id).flatMap(endsOf)
  for (const [i, own] of endsOf(w).entries()) for (const e of ends) {
    const was = cornerOf(e, own)
    const now = endsOf(next)[i]
    if (!was || cornerOf(e, now)) continue
    const [touch, at] = [was.points[0], unframe(now.at, w.angle, 0, (side * thick) / 2)]
    return { ...next, start: wholePoint({ x: next.start.x + touch.x - at.x, y: next.start.y + touch.y - at.y }) }
  }
  return next
}

// Which face stayed put when a Wall was only made thicker or thinner, on one side: it starts elsewhere, but was not moved. None if it
// was, or changed on both sides alike. ponytail: a Wall also dragged by just as much, to 1/8", reads the same; it would take storing
// how far a Wall was dragged, as a Countertop's `movedBy` does, to tell.
export const faceKept = (was: Wall, now: Wall): 1 | -1 | undefined =>
  was.thickness === now.thickness || was.angle !== now.angle || distance(was.start, now.start) === 0 ? undefined
    : ([1, -1] as const).find((side) => distance(startThickened(was, now.thickness, side), now.start) <= JOINT)

// Length

const along = (p: Point, angle: number, by: number) => unframe(p, angle, by, 0)

// A Wall's start, moved along it by typing a Length: from `from` out of where it was before any was typed, to `to`. Each is rounded to 1/16" from
// there, so a slanted Wall doesn't creep however often it is done, and the old Length brings back the old start.
function slid(p: Point, angle: number, from = 0, to = 0): Point {
  const [a, b] = [from, to].map((by) => wholePoint(along({ x: 0, y: 0 }, angle, by)))
  return { x: p.x + b.x - a.x, y: p.y + b.y - a.y }
}

// A Wall with a new Length, the end that is not `moving` staying put, to 1/16" on a slanted Wall.
export function resized({ startMovedBy, ...w }: Wall, length: number, moving: WallEnd): Wall {
  const by = (startMovedBy ?? 0) + (moving === 'start' ? w.length - length : 0)
  return { ...w, start: slid(w.start, w.angle, startMovedBy, by), length, ...(by && { startMovedBy: by }) }
}

// How a Wall came to be as it is `now`: how far along it typing a Length moved each end, the face that stayed put if it was made
// thicker or thinner on one side, and whether it was dragged as well, which is any other way its start is elsewhere.
function alteration(was: Wall, now: Wall) {
  const start = (now.startMovedBy ?? 0) - (was.startMovedBy ?? 0)
  const end = start + now.length - was.length
  // Turned as well, it was typed before that or after.
  const from = [was.angle, now.angle].map((angle) => ({ ...was, start: slid(was.start, angle, was.startMovedBy, now.startMovedBy) }))
  const side = faceKept(from[0], now)
  return { start, end, side, dragged: !side && from.every((f) => distance(f.start, now.start) > 0) }
}

// Whether a Wall is in another place, not just of another Length or Thickness: turned, dragged, or the same Length with both ends moved.
export function isRelocated(was: Wall, now: Wall): boolean {
  if (was.angle !== now.angle) return true
  if (was.length === now.length && distance(was.start, now.start) === 0) return false
  const { start, dragged } = alteration(was, now)
  return dragged || (start !== 0 && was.length === now.length)
}

// Where a Correction, from `before` to `after`, puts a Wall that the Proposed Plan has changed, end by end: an end that it moved by
// typing a Length stays, and the other follows. One it dragged stays where it was put, and one it made thicker or thinner keeps the same face put.
export function correctedWall(before: Wall, after: Wall, proposed: Wall): Pick<Wall, 'start' | 'length' | 'startMovedBy'> {
  const [correction, own] = [alteration(before, after), alteration(before, proposed)]
  const [start, end] = [own.start || correction.start, own.end || correction.end]
  const length = before.length + end - start
  if (length < 1) return { start: proposed.start, length: proposed.length, startMovedBy: proposed.startMovedBy } // an end that follows would pass the one that stays
  const by = (before.startMovedBy ?? 0) + start
  const placed = (at: Point) => ({ start: at, length, startMovedBy: by || undefined })
  if (own.side) return placed(startThickened({ ...after, start: slid(after.start, after.angle, after.startMovedBy, by) }, proposed.thickness, own.side))
  // How far its start goes: as far as the Correction dragged the Wall, unless it was dragged itself, and with the end that was typed.
  const angle = proposed.angle === before.angle ? after.angle : proposed.angle
  const from = slid(slid(proposed.start, proposed.angle, proposed.startMovedBy, before.startMovedBy), angle, before.startMovedBy, by)
  if (own.dragged) return placed(from)
  const to = slid(after.start, after.angle, after.startMovedBy, before.startMovedBy)
  return placed({ x: from.x + to.x - before.start.x, y: from.y + to.y - before.start.y })
}
