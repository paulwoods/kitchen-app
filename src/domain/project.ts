import { INCH } from './length.ts'

// All lengths and coordinates are whole sixteenths of an inch; y grows down the screen.
export type Point = { x: number; y: number }

// A Wall is stored as start + typed length + angle, so typed measurements stay authoritative.
export type Wall = { id: string; start: Point; length: number; angle: number; thickness: number; loadBearing: boolean }

export type OpeningKind = 'door' | 'window' | 'cased-opening'
// An Opening is stored relative to its Wall: `offset` runs from the Wall's start to the Opening's near edge.
export type Opening = { id: string; kind: OpeningKind; wallId: string; offset: number; width: number; height: number; sillHeight: number }

export type CabinetKind = 'base-cabinet' | 'wall-cabinet' | 'tall-cabinet' | 'island'
export type ApplianceKind = 'range' | 'cooktop' | 'wall-oven' | 'fridge' | 'dishwasher' | 'microwave' | 'hood'
export type FixtureKind = 'sink' | 'faucet'
export type BoxKind = CabinetKind | ApplianceKind | FixtureKind

// "Box" is a geometry word, not a domain term: the footprint Cabinets, Appliances and Fixtures share. The Owner-Builder
// never sees it. `position` is the centre, width runs along `angle`, the back faces
// away from the front (front is clockwise of the width direction), `elevation` is the height of its bottom off the floor.
type BoxOf<K extends BoxKind> = {
  id: string
  kind: K
  position: Point
  angle: number
  width: number
  depth: number
  height: number
  elevation: number
}
// A Cabinet backing onto a Wall is attached to it and follows it: `along` is its centre's distance from the Wall's
// start, `side` the face it backs onto (+1 is clockwise of the Wall's direction).
export type WallAttachment = { wallId: string; along: number; side: 1 | -1 }
export type Cabinet = BoxOf<CabinetKind> & { wall?: WallAttachment }
export type Appliance = BoxOf<ApplianceKind>
export type Fixture = BoxOf<FixtureKind>
export type Box = Cabinet | Appliance | Fixture

export type Plan = { walls: Wall[]; openings: Opening[]; cabinets: Cabinet[]; appliances: Appliance[]; fixtures: Fixture[] }

export type ProjectDocument = { id: string; name: string; existingPlan: Plan }

export const DEFAULT_WALL_THICKNESS = 72 // 4 1/2"

export function createProject(id: string, name: string): ProjectDocument {
  return { id, name, existingPlan: { walls: [], openings: [], cabinets: [], appliances: [], fixtures: [] } }
}

export const snap = (v: number) => Math.round(v / INCH) * INCH || 0 // || 0 turns -0 into 0
const snapPoint = (p: Point): Point => ({ x: snap(p.x), y: snap(p.y) })

// The Wall that clicking `from` then `to` creates; null when both corners snap to the same point.
export function measureWall(from: Point, to: Point): Omit<Wall, 'id' | 'thickness' | 'loadBearing'> | null {
  const a = snapPoint(from)
  const b = snapPoint(to)
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (dx === 0 && dy === 0) return null
  return { start: a, length: Math.round(Math.hypot(dx, dy)), angle: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360 }
}

export function drawWall(doc: ProjectDocument, id: string, from: Point, to: Point): ProjectDocument {
  const measured = measureWall(from, to)
  if (!measured) return doc
  const wall: Wall = { id, ...measured, thickness: DEFAULT_WALL_THICKNESS, loadBearing: false }
  return withPlan(doc, refit({ ...doc.existingPlan, walls: [...doc.existingPlan.walls, wall] }))
}

export function wallEnd(w: Wall): Point {
  const rad = (w.angle * Math.PI) / 180
  return { x: Math.round(w.start.x + w.length * Math.cos(rad)), y: Math.round(w.start.y + w.length * Math.sin(rad)) }
}

const isPositive = (v: number) => Number.isFinite(v) && v > 0

function updateWall(doc: ProjectDocument, id: string, change: Partial<Wall>): ProjectDocument {
  const walls = doc.existingPlan.walls.map((w) => (w.id === id ? { ...w, ...change } : w))
  return withPlan(doc, refit({ ...doc.existingPlan, walls }))
}

export function setWallLength(doc: ProjectDocument, id: string, length: number): ProjectDocument {
  return isPositive(length) ? updateWall(doc, id, { length }) : doc
}

export function setWallAngle(doc: ProjectDocument, id: string, angle: number): ProjectDocument {
  return Number.isFinite(angle) ? updateWall(doc, id, { angle: ((angle % 360) + 360) % 360 }) : doc
}

export function setWallThickness(doc: ProjectDocument, id: string, thickness: number): ProjectDocument {
  return isPositive(thickness) ? updateWall(doc, id, { thickness }) : doc
}

export function setWallLoadBearing(doc: ProjectDocument, id: string, loadBearing: boolean): ProjectDocument {
  return updateWall(doc, id, { loadBearing })
}

// Deleting from the Existing Plan corrects the record; it is not a Remove Change. A Wall takes its Openings with it
// and leaves its Cabinets where they stand.
export function deleteElement(doc: ProjectDocument, id: string): ProjectDocument {
  const plan = doc.existingPlan
  const next: Plan = refit({
    ...plan,
    walls: plan.walls.filter((w) => w.id !== id),
    openings: plan.openings.filter((o) => o.id !== id && o.wallId !== id),
    cabinets: plan.cabinets.filter((b) => b.id !== id),
    appliances: plan.appliances.filter((b) => b.id !== id),
    fixtures: plan.fixtures.filter((b) => b.id !== id),
  })
  const changed = (['walls', 'openings', 'cabinets', 'appliances', 'fixtures'] as const).some((k) => next[k].length !== plan[k].length)
  return changed ? { ...doc, existingPlan: next } : doc
}

export const OPENINGS: Record<OpeningKind, { label: string; width: number; height: number; sillHeight: number }> = {
  door: { label: 'Door', width: 32 * INCH, height: 80 * INCH, sillHeight: 0 },
  window: { label: 'Window', width: 36 * INCH, height: 48 * INCH, sillHeight: 36 * INCH },
  'cased-opening': { label: 'Cased opening', width: 36 * INCH, height: 80 * INCH, sillHeight: 0 },
}

// How far from a Wall's face a drop still counts as "on" it.
const REACH = 24 * INCH

// Where p sits relative to a Wall: `along` from its start, `across` its centreline (+ is clockwise of its direction).
function wallFrame(w: Wall, p: Point) {
  const rad = (w.angle * Math.PI) / 180
  const dx = p.x - w.start.x
  const dy = p.y - w.start.y
  return { along: dx * Math.cos(rad) + dy * Math.sin(rad), across: -dx * Math.sin(rad) + dy * Math.cos(rad) }
}

// The Wall nearest p within reach; a Wall that `prefer` picks wins over nearer ones while it is in reach.
function nearestWall(plan: Plan, p: Point, prefer: (w: Wall) => boolean = () => false): Wall | undefined {
  let best: Wall | undefined
  let bestDist = Infinity
  for (const w of plan.walls) {
    const { along, across } = wallFrame(w, p)
    const beyond = along < 0 ? -along : along > w.length ? along - w.length : 0
    const dist = Math.hypot(beyond, across)
    if (dist > w.thickness / 2 + REACH) continue
    const better = !best || (prefer(w) ? !prefer(best) || dist < bestDist : !prefer(best) && dist < bestDist)
    if (better) [best, bestDist] = [w, dist]
  }
  return best
}

// The plan point `along` a Wall from its start and `across` its centreline: the inverse of wallFrame.
export function wallPoint(w: Wall, along: number, across = 0): Point {
  const rad = (w.angle * Math.PI) / 180
  return { x: w.start.x + along * Math.cos(rad) - across * Math.sin(rad), y: w.start.y + along * Math.sin(rad) + across * Math.cos(rad) }
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// The stretch of a Wall clear of the Walls meeting its ends (ends within 1/16" touch): from `start` to `end` along it.
function clearSpan(plan: Plan, w: Wall) {
  const meeting = (p: Point) =>
    plan.walls.find((o) => o.id !== w.id && [o.start, wallEnd(o)].some((q) => Math.hypot(q.x - p.x, q.y - p.y) <= 1))
  const atStart = meeting(w.start)
  const atEnd = meeting(wallEnd(w))
  return { start: atStart ? atStart.thickness / 2 : 0, end: w.length - (atEnd ? atEnd.thickness / 2 : 0) }
}

// Offset that centres an Opening of `width` on `along`, kept within the Wall's clear span.
function fitOffset(plan: Plan, w: Wall, along: number, width: number) {
  const { start, end } = clearSpan(plan, w)
  return clamp(snap(along - width / 2), start, end - width)
}

// Seats a Cabinet against a Wall's face, kept within its clear span; centred, overhanging, if the span is too short.
function attachTo(plan: Plan, c: Cabinet, w: Wall, along: number, side: 1 | -1): Cabinet {
  const { start, end } = clearSpan(plan, w)
  const lo = start + c.width / 2
  const hi = end - c.width / 2
  const a = lo > hi ? (start + end) / 2 : clamp(along, lo, hi)
  const p = wallPoint(w, a, side * (w.thickness / 2 + c.depth / 2))
  return {
    ...c,
    wall: { wallId: w.id, along: a, side },
    position: { x: Math.round(p.x), y: Math.round(p.y) },
    angle: side > 0 ? w.angle : (w.angle + 180) % 360,
  }
}

// Re-seats everything that hangs off a Wall after Walls change: Openings stay in their Wall's clear span (narrowed if
// they no longer fit), attached Cabinets follow their Wall, and Cabinets whose Wall is gone stay put, free-standing.
function refit(plan: Plan): Plan {
  const wallOf = (id: string) => plan.walls.find((w) => w.id === id)
  const openings = plan.openings.map((o) => {
    const { start, end } = clearSpan(plan, wallOf(o.wallId)!)
    const width = Math.min(o.width, end - start)
    return { ...o, width, offset: clamp(o.offset, start, end - width) }
  })
  const cabinets = plan.cabinets.map((c) => {
    if (!c.wall) return c
    const w = wallOf(c.wall.wallId)
    if (w) return attachTo(plan, c, w, c.wall.along, c.wall.side)
    const { wall: _, ...free } = c
    return free
  })
  return { ...plan, openings, cabinets }
}

const box = (group: BoxGroup, label: string, w: number, d: number, h: number, elevation = 0) =>
  ({ group, label, width: w * INCH, depth: d * INCH, height: h * INCH, elevation: elevation * INCH })
type BoxGroup = 'cabinets' | 'appliances' | 'fixtures'

// Starting sizes for each kind of box; every one is editable once placed.
export const BOXES: Record<BoxKind, ReturnType<typeof box>> = {
  'base-cabinet': box('cabinets', 'Base', 24, 24, 34.5),
  'wall-cabinet': box('cabinets', 'Wall', 30, 12, 30, 54),
  'tall-cabinet': box('cabinets', 'Tall', 24, 24, 84),
  island: box('cabinets', 'Island', 48, 36, 34.5),
  range: box('appliances', 'Range', 30, 26, 36),
  cooktop: box('appliances', 'Cooktop', 30, 21, 4, 36),
  'wall-oven': box('appliances', 'Wall oven', 30, 24, 50, 20),
  fridge: box('appliances', 'Fridge', 36, 30, 70),
  dishwasher: box('appliances', 'Dishwasher', 24, 24, 34),
  microwave: box('appliances', 'Microwave', 30, 15, 17, 66),
  hood: box('appliances', 'Hood', 30, 20, 18, 66),
  sink: box('fixtures', 'Sink', 33, 22, 9, 27),
  faucet: box('fixtures', 'Faucet', 2, 2, 14, 36),
}

const SNAPS_TO_WALL: BoxKind[] = ['base-cabinet', 'wall-cabinet', 'tall-cabinet']

// Where a box dropped at `at` ends up: wall Cabinets attach to the nearest Wall, everything else stays put.
// An attached Cabinet keeps to its Wall while in reach, so one in a corner doesn't flip to the other Wall.
function placeBox(plan: Plan, b: Box, at: Point): Box {
  const current = 'wall' in b ? b.wall?.wallId : undefined
  const w = SNAPS_TO_WALL.includes(b.kind) ? nearestWall(plan, at, (w) => w.id === current) : undefined
  const { wall: _, ...free } = b as Cabinet
  if (!w) return { ...free, position: snapPoint(at) } as Box
  const { along, across } = wallFrame(w, at)
  return attachTo(plan, free as Cabinet, w, snap(along), across >= 0 ? 1 : -1)
}

export type ElementKind = OpeningKind | BoxKind

// Drops a new Opening, Cabinet, Appliance or Fixture from the palette onto the Existing Plan.
export function placeElement(doc: ProjectDocument, id: string, kind: ElementKind, at: Point): ProjectDocument {
  const plan = doc.existingPlan
  if (kind in OPENINGS) {
    const w = nearestWall(plan, at)
    if (!w) return doc
    const { label: _, ...size } = OPENINGS[kind as OpeningKind]
    const { start, end } = clearSpan(plan, w)
    const width = Math.min(size.width, end - start)
    const opening: Opening = { id, kind: kind as OpeningKind, wallId: w.id, ...size, width, offset: fitOffset(plan, w, wallFrame(w, at).along, width) }
    return withPlan(doc, { openings: [...plan.openings, opening] })
  }
  const { group, label: _, ...size } = BOXES[kind as BoxKind]
  const placed = placeBox(plan, { id, kind: kind as BoxKind, ...size, angle: 0, position: at } as Box, at)
  return withPlan(doc, { [group]: [...plan[group], placed] })
}

const withPlan = (doc: ProjectDocument, change: Partial<Plan>): ProjectDocument => ({ ...doc, existingPlan: { ...doc.existingPlan, ...change } })

// Moves any Plan Element by `by`, keeping it within the placement rules for its kind.
export function moveElement(doc: ProjectDocument, id: string, by: Point): ProjectDocument {
  const plan = doc.existingPlan
  const opening = plan.openings.find((o) => o.id === id)
  if (opening) {
    const w = plan.walls.find((w) => w.id === opening.wallId)!
    const centre = wallPoint(w, opening.offset + opening.width / 2)
    const along = wallFrame(w, { x: centre.x + by.x, y: centre.y + by.y }).along
    const offset = fitOffset(plan, w, along, opening.width)
    return withPlan(doc, { openings: plan.openings.map((o) => (o.id === id ? { ...o, offset } : o)) })
  }
  const wall = plan.walls.find((w) => w.id === id)
  if (wall) return updateWall(doc, id, { start: snapPoint({ x: wall.start.x + by.x, y: wall.start.y + by.y }) })
  return updateBox(doc, id, (b) => placeBox(plan, b, { x: b.position.x + by.x, y: b.position.y + by.y }))
}

// Applies `change` to the Cabinet, Appliance or Fixture with this id; unknown ids leave the document as it was.
function updateBox(doc: ProjectDocument, id: string, change: (b: Box) => Box): ProjectDocument {
  const plan = doc.existingPlan
  for (const group of ['cabinets', 'appliances', 'fixtures'] as const) {
    const list: Box[] = plan[group]
    if (list.some((b) => b.id === id)) return withPlan(doc, { [group]: list.map((b) => (b.id === id ? change(b) : b)) })
  }
  return doc
}

const isHeight = (v: number) => Number.isFinite(v) && v >= 0

export type BoxSize = Partial<Pick<Box, 'width' | 'depth' | 'height' | 'elevation' | 'angle'>>

// Typed sizes are applied, then the placement rule re-runs so an attached Cabinet stays against its Wall's face
// (and keeps its Wall's angle: an attached Cabinet turns only with its Wall).
export function setBoxSize(doc: ProjectDocument, id: string, size: BoxSize): ProjectDocument {
  const { width = 1, depth = 1, height = 1, elevation = 0, angle = 0 } = size
  if (![width, depth, height].every(isPositive) || !isHeight(elevation) || !Number.isFinite(angle)) return doc
  if (size.angle !== undefined) size = { ...size, angle: ((angle % 360) + 360) % 360 }
  return updateBox(doc, id, (b) => placeBox(doc.existingPlan, { ...b, ...size } as Box, b.position))
}

export type OpeningSize = Partial<Pick<Opening, 'width' | 'height' | 'sillHeight'>>

// A new width keeps the Opening centred where it was; it must still fit within its Wall.
export function setOpeningSize(doc: ProjectDocument, id: string, size: OpeningSize): ProjectDocument {
  const plan = doc.existingPlan
  const o = plan.openings.find((o) => o.id === id)
  const w = o && plan.walls.find((w) => w.id === o.wallId)
  if (!o || !w) return doc
  const { width = o.width, height = o.height, sillHeight = o.sillHeight } = size
  const span = clearSpan(plan, w)
  if (!isPositive(width) || width > span.end - span.start || !isPositive(height) || !isHeight(sillHeight)) return doc
  const offset = fitOffset(plan, w, o.offset + o.width / 2, width)
  return withPlan(doc, { openings: plan.openings.map((x) => (x.id === id ? { ...x, width, height, sillHeight, offset } : x)) })
}
