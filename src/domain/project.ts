import { INCH, formatLength } from './length.ts'
import type { Payment } from './budget.ts'
import type { CabinetLine } from './cabinetLines.ts'
import type { PlanScreen } from './changes.ts'
import type { StoredRow } from './fronts.ts'
import type { MovedLength } from './lengths.ts'
import type { Measurement } from './measurements.ts'
import type { Permit, PermitDecision } from './permits.ts'
import type { Warranty } from './warranties.ts'
import type { PurchaseDetails } from './purchases.ts'
import type { Selection } from './selections.ts'
import type { Quote, Subcontractor } from './subcontractors.ts'
import type { TaskOverrides } from './tasks.ts'
import type { UnitPrices } from './unitPrices.ts'
import { correctedWall, corners, DEFAULT_WALL_THICKNESS, isAgainst, isMet, landWall, measureWall, resized, thickened, wallOutlines, type WallEnd } from './walls.ts'

// All lengths and coordinates are whole sixteenths of an inch; y grows down the screen.
export type Point = { x: number; y: number }

// A Wall is stored as start + typed length + angle, so typed measurements stay authoritative. `startMovedBy` is how far along it typing
// Lengths has moved its start in all, less than 0 if outwards, absent if nowhere: what is on it is measured from its start, so that tells what
// stayed put, and a Wall that was only resized from one that was dragged.
export type Wall = { id: string; start: Point; length: number; angle: number; thickness: number; loadBearing: boolean; height?: number; startMovedBy?: number } // height: only a Wall that stops short of the ceiling has one

export type OpeningKind = 'door' | 'window' | 'cased-opening'
// An Opening is stored relative to its Wall: `offset` runs from the Wall's start to the Opening's near edge.
type OpeningOf<K extends OpeningKind> = { id: string; replaces?: string; kind: K; wallId: string; offset: number; width: number; height: number; sillHeight: number }
// Which way a door swings, relative to its Wall's direction: `hinge` is the end of the Opening its leaf hangs from, or
// slides towards; `side`, the side of the Wall it opens to, or hangs on (+1 is clockwise of the Wall's direction).
export type DoorDirection = { hinge: 'start' | 'end'; side: 1 | -1 }
export type DoorType = 'swing' | 'double-swing' | 'saloon' | 'pocket' | 'barn'
export const DOOR_DEFAULTS: DoorDirection & { doorType: DoorType } = { doorType: 'swing', hinge: 'start', side: 1 }
// A direction the Door Type has no use for is kept, so it is there again when the type is switched back.
export type Door = OpeningOf<'door'> & DoorDirection & { doorType: DoorType }
export type Opening = Door | OpeningOf<'window' | 'cased-opening'>

export type EndPanelKind = 'base-end-panel' | 'wall-end-panel' | 'tall-end-panel' | 'refrigerator-end-panel'
export type MoldingKind = 'riser-molding' | 'crown-molding'
export type CabinetKind = 'base-cabinet' | 'wall-cabinet' | 'tall-cabinet' | 'island' | EndPanelKind | MoldingKind
export type ApplianceKind = 'range' | 'cooktop' | 'wall-oven' | 'fridge' | 'dishwasher' | 'microwave' | 'hood'
export type FixtureKind = 'sink' | 'faucet'
export type BoxKind = CabinetKind | ApplianceKind | FixtureKind

// "Box" is a geometry word, not a domain term: the footprint Cabinets, Appliances and Fixtures share. The Owner-Builder
// never sees it. `position` is the centre, width runs along `angle`, the back faces
// away from the front (front is clockwise of the width direction), `elevation` is the height of its bottom off the floor.
type BoxOf<K extends BoxKind> = {
  id: string
  replaces?: string
  kind: K
  position: Point
  angle: number
  width: number
  depth: number
  height: number
  elevation: number
  finish?: string // e.g. "oak", "stainless": what it looks like, so refacing or a new colour is a Modify
  name?: string // the Owner-Builder's own name for it, e.g. "Prep sink", shown in place of its kind's: only a label, never a Change
}
// A Cabinet or Appliance backing onto a Wall is attached to it and follows it: `along` is its centre's distance from the Wall's
// start, `side` the face it backs onto (+1 is clockwise of the Wall's direction).
export type WallAttachment = { wallId: string; along: number; side: 1 | -1 }
// `code` is its Cabinet Code, e.g. "B24", as the Owner-Builder typed it: only a label, never a Change, though a
// different one flags what was ordered or done. `notes` are the Owner-Builder's reminders about it, of one or more
// lines: only a label too, and flagging nothing, as its name. Neither a duplicate nor a replacement takes them.
// `insideFinish` is what its inside looks like, as `finish` is for the rest of it; absent, it is not recorded.
// `finishedLeft` and `finishedRight` are its Finished Sides, left and right as you stand facing its front (left is the
// start of its width); absent, never false, while not finished, so a side set back is no Modify.
// `front` is its Front once one is set; until then it is absent, and has the usual one.
// A molding is a `path` of points, in whole sixteenths from its `position` as it is turned by its `angle`. Those two change only when
// all of it is moved, so its shape and its place are told apart; `width` is 0, its length being its lines'. `closed` is a loop, back
// to its first point; `roomSide`, the side of the path its room is on (+1 is clockwise of its direction).
export type Cabinet = BoxOf<CabinetKind> & { wall?: WallAttachment; code?: string; notes?: string; insideFinish?: string; finishedLeft?: true; finishedRight?: true; front?: StoredRow[]; path?: Point[]; closed?: true; roomSide?: 1 | -1 }
// `hookups` are absent until the Owner-Builder gives some: they say what it takes, not work to be done, so are never a Change.
// `cutout`, only on those in `CUTOUT_KINDS`, is the opening it fits into, absent until any of it is given: it never changes the size
// drawn, nor is a Change. It is one model's, so a duplicate takes it but a replacement doesn't.
// `doors`, only on those in `DOOR_CHOICES`, are absent until set, and then `applianceDoors` tells the usual ones: like Hookups, never a Change.
export type Appliance = BoxOf<ApplianceKind> & { wall?: WallAttachment; hookups?: Hookups; cutout?: Cutout; doors?: ApplianceDoors }
export type Fixture = BoxOf<FixtureKind> & { hookups?: Hookups; cutout?: Cutout }
export type Box = Cabinet | Appliance | Fixture

// Countertops, Flooring and Spaces are areas: polygons of snapped corners, in drawing order.
// A Countertop's `movedBy` is how far it has been dragged in all, absent if nowhere: typing a Side displaces corners too,
// so they can't tell whether a resized one also moved.
export type Countertop = { id: string; replaces?: string; points: Point[]; movedBy?: Point; height: number; material?: string } // height: the counter top, off the floor; material: e.g. "quartz", so a new surface is a Modify
export type Flooring = { id: string; replaces?: string; points: Point[]; material: string }
export type Space = { id: string; points: Point[]; name: string; ceilingHeight?: number } // ceilingHeight: absent until measured, never assumed

// A rectangle on one side of one Wall: `offset` is where it starts along the Wall, and `elevation` its bottom off the floor.
export type Backsplash = { id: string; replaces?: string; wallId: string; side: 1 | -1; offset: number; width: number; elevation: number; height: number; material?: string }

export type UtilityKind = 'water-supply' | 'drain' | 'outlet' | 'switch' | 'light' | 'gas' | 'hvac-register' | 'exhaust-vent'
// `height` is off the floor; `volts` and `amps`, only on electrical points, are absent while not known; `servedIds` links its Served
// Elements in the order they were linked, the first being the one it moves with, and is absent when it has none. `oldRating` is the text
// the two were read from, kept until both are filled in: only a label, never a Change.
export type UtilityPoint = { id: string; replaces?: string; kind: UtilityKind; position: Point; height: number; volts?: number; amps?: number; oldRating?: string; servedIds?: string[] }

// The Hookups of an Appliance or Fixture: the volts and amps of its circuit, and each other service by the kind of Utility Point that
// provides it. One it doesn't take, or that isn't known, is absent, never false.
export const SERVICES = ['gas', 'water-supply', 'drain', 'exhaust-vent'] as const satisfies UtilityKind[]
export type Service = (typeof SERVICES)[number]
export type Hookups = { volts?: number; amps?: number } & Partial<Record<Service, true>>

export const CUTOUT_KINDS: readonly BoxKind[] = ['cooktop', 'wall-oven', 'microwave', 'dishwasher', 'fridge', 'sink']
export const CUTOUT_LENGTHS = ['width', 'height', 'depth'] as const
export type Cutout = Partial<Record<(typeof CUTOUT_LENGTHS)[number], number>>

// How a fridge's or microwave's doors are hinged, left and right as you stand facing it.
export const APPLIANCE_DOORS = { left: 'Hinged left', right: 'Hinged right', pair: 'Pair of doors' } as const
export type ApplianceDoors = keyof typeof APPLIANCE_DOORS
export const DOOR_CHOICES: Partial<Record<BoxKind, readonly ApplianceDoors[]>> = { fridge: ['left', 'right', 'pair'], microwave: ['left', 'right'] }
const PAIR_WIDTH = 30 * INCH // how wide a fridge usually is to have a pair of doors
// An Appliance's doors as set, or else the usual ones for its kind and width; undefined for a kind that has no such setting.
export const applianceDoors = ({ kind, width, doors }: Appliance): ApplianceDoors | undefined =>
  DOOR_CHOICES[kind] && (doors ?? (kind === 'fridge' && width >= PAIR_WIDTH ? 'pair' : 'left'))

export type Plan = {
  walls: Wall[]
  openings: Opening[]
  cabinets: Cabinet[]
  appliances: Appliance[]
  fixtures: Fixture[]
  countertops: Countertop[]
  backsplashes: Backsplash[]
  flooring: Flooring[]
  spaces: Space[]
  utilityPoints: UtilityPoint[]
}

// `proposedPlan` is absent until the Owner-Builder first edits it; until then it is the Existing Plan, unchanged.
// `taskOverrides` is what the Owner-Builder made of the Tasks; absent until they make any. So are `subcontractors`,
// `quotes`, `purchaseDetails` (keyed by Purchase id), `permitDecisions` and `allowances` (both by Change id), `unitPrices`, `permits`, `contingency` (a
// percentage), `payments` and `warranties` until the first is recorded, `cabinetLines` until one is added, `cabinetLineId` (the chosen one)
// until one is chosen, `overhang` until it is set, and `acceptedClearances` (the distance each Clearance Warning was accepted at, or both of a sink's or range's Landing Area, by
// its id, which holds its rule and items) until one is accepted, as is `acceptedHookups` (what each Hookup Warning found when it was accepted).
// `measurements`, those of all three plan pages, is absent until one is made, and `measurementsHidden`, the pages told not to show theirs, until one is.
// `movedLengths`, where the lengths displayed on each plan page were moved to, is absent while all are in their usual places.
// `ownLengths` says its Walls are measured by their own rectangles; one saved before they were is converted when it is read (see `withOwnLengths`).
export type ProjectDocument = {
  id: string
  name: string
  existingPlan: Plan
  proposedPlan?: Plan
  taskOverrides?: TaskOverrides
  subcontractors?: Subcontractor[]
  quotes?: Quote[]
  cabinetLines?: CabinetLine[]
  cabinetLineId?: string
  selections?: Selection[]
  purchaseDetails?: Record<string, PurchaseDetails>
  permitDecisions?: Record<string, PermitDecision>
  permits?: Permit[]
  allowances?: Record<string, number>
  unitPrices?: UnitPrices
  contingency?: number
  payments?: Payment[]
  warranties?: Warranty[]
  overhang?: number
  acceptedClearances?: Record<string, number | Pair>
  acceptedHookups?: Record<string, string>
  measurements?: Measurement[]
  measurementsHidden?: PlanScreen[]
  movedLengths?: MovedLength[]
  ownLengths?: true
}

// The Proposed Plan: a copy of the Existing Plan that keeps every Plan Element id (ADR-0001).
export const proposedPlan = (doc: ProjectDocument): Plan => doc.proposedPlan ?? doc.existingPlan

export type PlanName = 'existing' | 'proposed'

// Runs a command (every command below edits one Plan, returning it unchanged when it refuses) on one of the Project's
// plans. Editing the Existing Plan is a Correction: once the Proposed Plan is stored apart, the Correction is carried
// into it wherever it is untouched (ADR-0004), so it never shows up as a Change. A refused edit returns `doc` itself.
export function editPlan(doc: ProjectDocument, which: PlanName, cmd: (plan: Plan) => Plan): ProjectDocument {
  if (which === 'proposed') {
    const plan = proposedPlan(doc)
    const edited = cmd(plan)
    return edited === plan ? doc : { ...doc, proposedPlan: edited }
  }
  const edited = cmd(doc.existingPlan)
  if (edited === doc.existingPlan) return doc
  return { ...doc, existingPlan: edited, ...(doc.proposedPlan && { proposedPlan: carryCorrection(doc.existingPlan, edited, doc.proposedPlan) }) }
}

export function createProject(id: string, name: string): ProjectDocument {
  return { id, name, ownLengths: true, existingPlan: { walls: [], openings: [], cabinets: [], appliances: [], fixtures: [], countertops: [], backsplashes: [], flooring: [], spaces: [], utilityPoints: [] } }
}

// Renames a Project; a blank name is refused.
export function renameProject(doc: ProjectDocument, name: string): ProjectDocument {
  return name.trim() ? { ...doc, name: name.trim() } : doc
}

// The whole Project document under a new id and name, to try another design beside it. Documents are never changed in
// place, so the copy can share everything with the original.
export const duplicateProject = (doc: ProjectDocument, id: string, name: string): ProjectDocument => ({ ...doc, id, name })

export const snap = (v: number) => Math.round(v / INCH) * INCH || 0 // || 0 turns -0 into 0
const snapPoint = (p: Point): Point => ({ x: snap(p.x), y: snap(p.y) })

// The angle of a drawn Wall, and any typed angle, is a multiple of this, from 0 to 355.
export const ANGLE_STEP = 5
export const nearestAngle = (angle: number) => (((Math.round(angle / ANGLE_STEP) * ANGLE_STEP) % 360) + 360) % 360

export function drawWall(plan: Plan, id: string, from: Point, to: Point): Plan {
  const measured = measureWall(from, to, plan.walls)
  if (!measured) return plan
  const { start, length, angle } = measured
  const wall: Wall = { id, start, length, angle, thickness: DEFAULT_WALL_THICKNESS, loadBearing: false }
  return refit({ ...plan, walls: [...plan.walls, wall] }, plan)
}

export function wallEnd(w: Pick<Wall, 'start' | 'length' | 'angle'>): Point {
  const rad = (w.angle * Math.PI) / 180
  return { x: Math.round(w.start.x + w.length * Math.cos(rad)) || 0, y: Math.round(w.start.y + w.length * Math.sin(rad)) || 0 } // || 0 turns -0 into 0
}

const isPositive = (v: number) => Number.isFinite(v) && v > 0

function updateWall(plan: Plan, id: string, change: Partial<Wall>): Plan {
  return refit(patch(plan, 'walls', id, (w) => ({ ...w, ...change })), plan)
}

// Gives a Wall a Length by moving one end of it along its line. What is on it stays where it is in the room, if it still fits.
export function setWallLength(plan: Plan, id: string, length: number, moving: WallEnd = 'end'): Plan {
  const w = plan.walls.find((w) => w.id === id)
  if (!w || !isPositive(length)) return plan
  const by = moving === 'start' ? length - w.length : 0
  return refit(patch(measuredFrom(plan, (wallId) => (wallId === id ? by : 0)), 'walls', id, () => resized(w, length, moving)), plan)
}

// The Plan with what is on each Wall measured from `by` further back than its start.
const measuredFrom = (plan: Plan, by: (wallId: string) => number): Plan => {
  const on = <E extends { wallId: string; offset: number }>(e: E): E => (by(e.wallId) ? { ...e, offset: e.offset + by(e.wallId) } : e)
  const against = <B extends Cabinet | Appliance>(b: B): B => (b.wall && by(b.wall.wallId) ? { ...b, wall: { ...b.wall, along: b.wall.along + by(b.wall.wallId) } } : b)
  return { ...plan, openings: plan.openings.map(on), backsplashes: plan.backsplashes.map(on), cabinets: plan.cabinets.map(against), appliances: plan.appliances.map(against) }
}
const startMoved = ({ walls }: Plan) => {
  const by = new Map(walls.map((w) => [w.id, w.startMovedBy ?? 0]))
  return (wallId: string) => by.get(wallId) ?? 0
}

// The Plan with each Wall that is just where it was, though it got there by being dragged as well, taken as never moved.
const inStep = (was: Plan, now: Plan): Plan => ({
  ...now,
  walls: now.walls.map((w) => {
    const old = was.walls.find((o) => o.id === w.id)
    return old && old.length === w.length && old.angle === w.angle && same(old.start, w.start) ? { ...w, startMovedBy: old.startMovedBy } : w
  }),
})

// How far apart rounding can put what is against a slanted Wall and has stayed put: its place and the Wall's start are each rounded, on both plans.
const SETTLED = 3
const hasSettled = (b: Box, from: Point, to: Point) => b.angle % 90 !== 0 && distance(from, to) <= SETTLED

// A plan `now` with what is on its Walls as it compares with the same in the plan it `was`: measured from where each Wall's start was before
// any Length was typed, and without what rounding a slanted Wall's ends to 1/16" moved what is against it.
export function comparable(was: Plan, now: Plan): Plan {
  now = inStep(was, now)
  const plan = measuredFrom(now, startMoved(now))
  if (was === now) return plan
  const before = measuredFrom(was, startMoved(was))
  const olds = new Map([...before.cabinets, ...before.appliances].map((b) => [b.id, b]))
  const back = (b: Box) => unframe(b.position, b.angle, 0, -b.depth / 2)
  const settled = <B extends Cabinet | Appliance>(b: B): B => {
    const old = olds.get(b.id) ?? olds.get(b.replaces ?? '')
    if (!b.wall || !old?.wall || b.wall.wallId !== old.wall.wallId || b.wall.side !== old.wall.side || Math.abs(b.wall.along - old.wall.along) > 0.001) return b
    const next = { ...b, wall: old.wall }
    const [from, to] = [back(b), back(old)]
    if (b.angle !== old.angle || !hasSettled(b, from, to)) return next
    return { ...next, position: b.depth === old.depth ? old.position : { x: b.position.x + to.x - from.x, y: b.position.y + to.y - from.y } }
  }
  return { ...plan, cabinets: plan.cabinets.map(settled), appliances: plan.appliances.map(settled) }
}

// The Existing Plan with what is on each Wall measured from where that starts on the Proposed Plan, if it is there.
export const asOnProposed = (existing: Plan, proposed: Plan): Plan => {
  const [was, now] = [startMoved(existing), startMoved(inStep(existing, proposed))]
  const there = new Set(proposed.walls.map((w) => w.id))
  return measuredFrom(existing, (wallId) => (there.has(wallId) ? was(wallId) - now(wallId) : 0))
}

export function setWallAngle(plan: Plan, id: string, angle: number): Plan {
  return Number.isFinite(angle) ? updateWall(plan, id, { angle: nearestAngle(angle) }) : plan
}

export function setWallThickness(plan: Plan, id: string, thickness: number): Plan {
  const w = plan.walls.find((w) => w.id === id)
  return w && isPositive(thickness) ? updateWall(plan, id, thickened(plan.walls, w, thickness)) : plan
}

// Sets the height of a Wall that stops short of the ceiling; `undefined` runs it to the ceiling again.
export function setWallHeight(plan: Plan, id: string, height: number | undefined): Plan {
  return height === undefined || isPositive(height) ? updateWall(plan, id, { height }) : plan
}

export function setWallLoadBearing(plan: Plan, id: string, loadBearing: boolean): Plan {
  return updateWall(plan, id, { loadBearing })
}

// A Wall's height in words: without one it runs to the ceiling.
export const wallHeightText = (height?: number) => (height === undefined ? 'to the ceiling' : formatLength(height))

export type WallJoin = { end: 'start' | 'end'; otherId: string; refused?: string }

export const distance = (p: Point, q: Point) => Math.hypot(p.x - q.x, p.y - q.y)

// Points within 1/16" of each other touch, e.g. where two Walls meet.
const touches = (p: Point, q: Point) => distance(p, q) <= 1

// Each end of a Wall where another Wall carries straight on from it: directions the same or opposite (within 1/2°),
// both its ends on this Wall's centreline (within 1/16") and its near end no further from this end than the Wall is
// thick, or than a Wall crossing between them that both stop at; it runs on past this end, not back over it.
export function wallJoins(doc: ProjectDocument, id: string): WallJoin[] {
  const plan = doc.existingPlan
  const w = plan.walls.find((w) => w.id === id)
  if (!w) return []
  return (['start', 'end'] as const).flatMap((end): WallJoin[] => {
    const at = end === 'start' ? w.start : wallEnd(w)
    const other = plan.walls.find((o) => {
      if (o.id === id) return false
      const turn = (((o.angle - w.angle) % 180) + 180) % 180
      const [near, far] = nearEndFirst(o, at)
      if (Math.min(turn, 180 - turn) > 0.5 || (distance(near, at) > w.thickness && !plan.walls.some((x) => x.id !== o.id && x.id !== id && isAgainst(x, at) && isAgainst(x, near)))) return false
      if ([near, far].some((q) => Math.abs(wallFrame(w, q).across) > 1)) return false
      const { along } = wallFrame(w, far)
      return end === 'start' ? along < 0 : along > w.length
    })
    return other ? [{ end, otherId: other.id, ...refusal(doc, joining(w, other, at)) }] : []
  })
}

// A Wall's two ends, the one nearer `at` first.
const nearEndFirst = (w: Wall, at: Point) => (distance(w.start, at) <= distance(wallEnd(w), at) ? [w.start, wallEnd(w)] : [wallEnd(w), w.start])

// Two in-line Walls joining at `at` (`a`'s end there), as one running far end to far end, across any gap: the Wall
// joined at its own end keeps its id and start; if neither is (two starts meet), `a` is kept and starts from the
// other's far end.
function joining(a: Wall, b: Wall, at: Point) {
  const endsAt = (w: Wall) => nearEndFirst(w, at)[0] !== w.start
  const farOf = (w: Wall) => nearEndFirst(w, at)[1]
  const [kept, gone, start] = endsAt(a) ? [a, b, a.start] : endsAt(b) ? [b, a, b.start] : [a, b, wallEnd(b)]
  const wall: Wall = { ...kept, start, length: Math.round(distance(farOf(a), farOf(b))) }
  return { kept, gone, wall }
}

// Why two in-line Walls can't be joined, if they can't. The join is carried into the Proposed Plan field by field
// (ADR-0004), which only holds if the Proposed Plan left both Walls, and all it re-measures, as they are.
function refusal(doc: ProjectDocument, { kept, gone, wall }: ReturnType<typeof joining>): { refused?: string } {
  if (kept.thickness !== gone.thickness) return { refused: `Thickness differs: ${formatLength(kept.thickness)} vs ${formatLength(gone.thickness)}` }
  if (kept.height !== gone.height) return { refused: `Height differs: ${wallHeightText(kept.height)} vs ${wallHeightText(gone.height)}` }
  if (kept.loadBearing !== gone.loadBearing) return { refused: 'Only one of these Walls is load-bearing' }
  const proposed = doc.proposedPlan
  if (!proposed) return {}
  const remeasured = same(wall.start, kept.start) ? [gone] : [kept, gone]
  const hung = (p: Plan, wallId: string) =>
    [...p.openings.filter((o) => o.wallId === wallId).map(openingAsUsed), ...p.backsplashes.filter((b) => b.wallId === wallId), ...[...p.cabinets, ...p.appliances].filter((b) => b.wall?.wallId === wallId).map(asPlaced)]
      .sort((x, y) => x.id.localeCompare(y.id))
  const changed = [gone, kept].find((w) => {
    if (!same(w, proposed.walls.find((x) => x.id === w.id))) return true
    return remeasured.includes(w) && !same(hung(doc.existingPlan, w.id), hung(proposed, w.id))
  })
  return changed ? { refused: `The Proposed Plan has changed the ${formatLength(changed.length)} Wall or something on it` } : {}
}

// Joins a Wall with the in-line Wall at its `end` into one Wall on the Existing Plan: a Correction, never a Change.
// It needs both plans to know whether the Correction can be carried (`refusal`), so it is not a plain command.
export function joinWalls(doc: ProjectDocument, id: string, end: WallJoin['end']): ProjectDocument {
  const join = wallJoins(doc, id).find((j) => j.end === end)
  if (!join || join.refused) return doc
  const next = editPlan(doc, 'existing', (plan) => joinOnPlan(plan, id, join.otherId, end))
  if (!doc.proposedPlan || !next.proposedPlan) return next
  // A door on a Wall that ran the other way was turned round. On the Proposed Plan each turns from its own direction: one
  // its type has no use for may differ there, and so was not carried.
  const doorIn = (p: Plan, id: string) => p.openings.find((o): o is Door => o.id === id && o.kind === 'door')
  const turned = (d: Door) => doorIn(doc.existingPlan, d.id)?.side !== doorIn(next.existingPlan, d.id)?.side
  const openings = next.proposedPlan.openings.map((o) => (o.kind === 'door' && turned(o) ? { ...o, ...flipped(doorIn(doc.proposedPlan!, o.id)!) } : o))
  return { ...next, proposedPlan: { ...next.proposedPlan, openings } }
}

function joinOnPlan(plan: Plan, id: string, otherId: string, end: WallJoin['end']): Plan {
  const [a, b] = [id, otherId].map((i) => plan.walls.find((w) => w.id === i)!)
  const { kept, gone, wall: joined } = joining(a, b, end === 'start' ? a.start : wallEnd(a))
  // What hangs off either Wall is re-measured along the joined one from where it stands, on the same face.
  const old = (wallId: string) => (wallId === a.id ? a : wallId === b.id ? b : undefined)
  const along = (w: Wall, at: number) => Math.round(wallFrame(joined, wallPoint(w, at)).along)
  const opposed = (w: Wall) => Math.cos(((w.angle - joined.angle) * Math.PI) / 180) < 0
  const openings = plan.openings.map((o) => {
    const w = old(o.wallId)
    if (!w) return o
    const moved = { ...o, wallId: joined.id, offset: along(w, o.offset + o.width / 2) - o.width / 2 }
    return moved.kind === 'door' && opposed(w) ? { ...moved, ...flipped(moved) } : moved
  })
  const backsplashes = plan.backsplashes.map((b): Backsplash => {
    const w = old(b.wallId)
    if (!w) return b
    const turned = opposed(w)
    return { ...b, wallId: joined.id, side: turned ? (-b.side as 1 | -1) : b.side, offset: along(w, turned ? b.offset + b.width : b.offset) }
  })
  const rehome = <B extends Cabinet | Appliance>(x: B): B => {
    const w = x.wall && old(x.wall.wallId)
    if (!w || !x.wall) return x
    const side = opposed(w) ? (-x.wall.side as 1 | -1) : x.wall.side
    return { ...x, wall: { wallId: joined.id, along: along(w, x.wall.along), side } }
  }
  const walls = plan.walls.flatMap((w) => (w === kept ? [joined] : w === gone ? [] : [w]))
  return refit({ ...plan, walls, openings, backsplashes, cabinets: plan.cabinets.map(rehome), appliances: plan.appliances.map(rehome) })
}

// Deletes a Plan Element (on the Existing Plan, a Correction, never a Remove Change). A Wall takes its Openings and
// Backsplashes with it and leaves its Cabinets where they stand; a Served Element leaves its Utility Points in place, no longer linked to it.
export function deleteElement(plan: Plan, id: string): Plan {
  const kept = Object.fromEntries(
    PLAN_KEYS.map((k) => [k, (plan[k] as Entry[]).filter((e) => e.id !== id && !(ON_WALL.includes(k) && e.wallId === id))]),
  ) as unknown as Plan
  const next = refit({ ...plan, ...kept, utilityPoints: kept.utilityPoints.map((u) => relinked(u, (ids) => ids.filter((s) => s !== id))) })
  const changed = PLAN_KEYS.some((k) => next[k].length !== plan[k].length)
  return changed ? next : plan
}

export const OPENINGS: Record<OpeningKind, { label: string; width: number; height: number; sillHeight: number }> = {
  door: { label: 'Door', width: 32 * INCH, height: 80 * INCH, sillHeight: 0 },
  window: { label: 'Window', width: 36 * INCH, height: 48 * INCH, sillHeight: 36 * INCH },
  'cased-opening': { label: 'Cased opening', width: 36 * INCH, height: 80 * INCH, sillHeight: 0 },
}

// `hinge` and `side` name the button that flips that direction; a type without one has no use for it.
export const DOOR_TYPES: Record<DoorType, { label: string; hinge?: string; side?: string; slides?: boolean }> = {
  swing: { label: 'Swing', hinge: 'Flip hinges', side: 'Flip side' },
  'double-swing': { label: 'Double Swing', side: 'Flip side' },
  saloon: { label: 'Saloon' },
  pocket: { label: 'Pocket', hinge: 'Flip slide', slides: true },
  barn: { label: 'Barn', hinge: 'Flip slide', side: 'Flip side', slides: true },
}

// A door with any direction its type has no use for at its default, to compare doors by what can be seen of them.
export const asUsed = (door: Door): Door => {
  const type = DOOR_TYPES[door.doorType]
  return { ...door, hinge: type.hinge ? door.hinge : DOOR_DEFAULTS.hinge, side: type.side ? door.side : DOOR_DEFAULTS.side }
}
const openingAsUsed = (o: Opening) => (o.kind === 'door' ? asUsed(o) : o)

// How far from a Wall's face a drop still counts as "on" it.
const REACH = 24 * INCH

// Where p sits relative to `origin` facing `angle`: `along` that direction, `across` it (+ is clockwise of it).
export function frame(origin: Point, angle: number, p: Point) {
  const rad = (angle * Math.PI) / 180
  const dx = p.x - origin.x
  const dy = p.y - origin.y
  return { along: dx * Math.cos(rad) + dy * Math.sin(rad), across: -dx * Math.sin(rad) + dy * Math.cos(rad) }
}

// The inverse of frame: the plan point `along` and `across` from `origin` facing `angle`.
export function unframe(origin: Point, angle: number, along: number, across: number): Point {
  const rad = (angle * Math.PI) / 180
  return { x: origin.x + along * Math.cos(rad) - across * Math.sin(rad), y: origin.y + along * Math.sin(rad) + across * Math.cos(rad) }
}

// Where p sits relative to a Wall: `along` from its start, `across` its centreline.
const wallFrame = (w: Wall, p: Point) => frame(w.start, w.angle, p)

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
export const wallPoint = (w: Wall, along: number, across = 0): Point => unframe(w.start, w.angle, along, across)

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// The stretch of a Wall that things can go on, from `start` to `end` along it: all of it, as its Corners are no part of it.
// `openEnded`, it goes on without limit past an end that no Wall meets.
function clearSpan(plan: Plan, w: Wall, openEnded = false) {
  const open = (which: 'start' | 'end') => openEnded && !isMet(plan.walls, w, which)
  return { start: open('start') ? -Infinity : 0, end: open('end') ? Infinity : w.length }
}

// Offset, to 1/16", that centres an Opening of `width` on `along`, kept within the Wall's clear span.
function fitOffset(plan: Plan, w: Wall, along: number, width: number) {
  const { start, end } = clearSpan(plan, w)
  return clamp(Math.round(along - width / 2), start, end - width)
}

// Seats a Cabinet or Appliance against a Wall's face, kept within its clear span; centred, overhanging, if the span is
// too short. An End Panel can go past an open end (`openEnded`: see `clearSpan`).
function attachTo<B extends Cabinet | Appliance>(plan: Plan, b: B, w: Wall, along: number, side: 1 | -1, openEnded = false): B {
  const { start, end } = clearSpan(plan, w, openEnded)
  const lo = start + b.width / 2
  const hi = end - b.width / 2
  const a = lo > hi ? (start + end) / 2 : clamp(along, lo, hi)
  const p = wallPoint(w, a, side * (w.thickness / 2 + b.depth / 2))
  return {
    ...b,
    wall: { wallId: w.id, along: a, side },
    position: { x: Math.round(p.x), y: Math.round(p.y) },
    angle: side > 0 ? w.angle : (w.angle + 180) % 360,
  }
}

// Takes a Cabinet or Appliance off its Wall, where it stands.
function freeStanding<B extends Cabinet | Appliance>(b: B): B {
  const { wall: _, ...free } = b
  return free as B // TypeScript can't see that B less its optional `wall` is still a B
}

// What an attached End Panel touches on its side away from the end of the Wall that `out` points to.
const coveredBy = (plan: Plan, b: Cabinet | Appliance, out: 1 | -1) =>
  [...plan.cabinets, ...plan.appliances].find((n) => {
    if (!n.wall || !b.wall || n.wall.wallId !== b.wall.wallId || n.wall.side !== b.wall.side || !heightsOverlap(n, b)) return false
    const off = out * (b.wall.along - n.wall.along)
    return off > 0 && Math.abs(off - (n.width + b.width) / 2) <= 1
  })

// Re-seats everything that hangs off a Wall after Walls change: Openings and Backsplashes stay in their Wall's clear span
// (narrowed if they no longer fit), attached Cabinets and Appliances follow their Wall, and those whose Wall is gone stay put,
// free-standing. An End Panel past its Wall's open end keeps touching what it covers, or stays as far past it if that is gone;
// which it covers is told from the plan as it `was` where a Correction has already moved one of them.
// An Appliance the Wall moves takes its linked Utility Points along.
function refit(plan: Plan, was = plan): Plan {
  const wallOf = (id: string) => plan.walls.find((w) => w.id === id)
  const openings = plan.openings.map((o) => {
    const { start, end } = clearSpan(plan, wallOf(o.wallId)!)
    const width = Math.min(o.width, end - start)
    return { ...o, width, offset: clamp(o.offset, start, end - width) }
  })
  const follow = <B extends Cabinet | Appliance>(b: B, followers: string[] = []): B => {
    if (!b.wall) return b
    const w = wallOf(b.wall.wallId)
    if (!w) return freeStanding(b)
    const { along, side } = b.wall
    const seated = attachTo(plan, b, w, along, side)
    const past = along - seated.wall!.along
    if (!past || !isEndPanel(b.kind)) return seated
    const out = past > 0 ? 1 : -1
    const old = [...was.cabinets, ...was.appliances].find((o) => o.id === b.id)
    const coveredId = (coveredBy(plan, b, out) ?? (old && coveredBy(was, old, out)))?.id
    const covered = [...plan.cabinets, ...plan.appliances].find((n) => n.id === coveredId && n.wall?.wallId === w.id && !followers.includes(n.id))
    if (covered) return attachTo(plan, b, w, follow(covered, [...followers, b.id]).wall!.along + (out * (covered.width + b.width)) / 2, side, true)
    const oldWall = was.walls.find((o) => o.id === old?.wall?.wallId)
    const wasPast = old?.wall && oldWall ? out * (old.wall.along - attachTo(was, old, oldWall, old.wall.along, old.wall.side).wall!.along) : 0
    return attachTo(plan, b, w, seated.wall!.along + out * clamp(wasPast, 0, Math.abs(past)), side, true)
  }
  const next = { ...plan, openings, backsplashes: refitBacksplashes(plan), cabinets: plan.cabinets.map((c) => follow(c)), appliances: plan.appliances.map((a) => follow(a)) }
  return plan.appliances.reduce((p, a) => (a.wall ? carryUtilityPoints(plan, p, a.id) : p), next)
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
  'base-end-panel': box('cabinets', 'Base end panel', 0.75, 24, 34.5),
  'wall-end-panel': box('cabinets', 'Wall end panel', 0.75, 12, 30, 54),
  'tall-end-panel': box('cabinets', 'Tall end panel', 0.75, 24, 84),
  'refrigerator-end-panel': box('cabinets', 'Refrigerator end panel', 0.75, 24, 84), // as high as its Wall or the ceiling, where that is known: see `wallOrCeilingHeight`
  'riser-molding': box('cabinets', 'Riser molding', 0, 0.75, 3, 84), // both as high as the usual Wall and Tall Cabinets, where there are none along it: see `newMolding`
  'crown-molding': box('cabinets', 'Crown molding', 0, 3, 3, 84),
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
const END_PANELS: Record<EndPanelKind, true> = { 'base-end-panel': true, 'wall-end-panel': true, 'tall-end-panel': true, 'refrigerator-end-panel': true }
export const isEndPanel = (kind: BoxKind): kind is EndPanelKind => kind in END_PANELS
const MOLDINGS: Record<MoldingKind, true> = { 'riser-molding': true, 'crown-molding': true }
export const isMolding = (kind: BoxKind): kind is MoldingKind => kind in MOLDINGS
// A Cabinet that is a box of casework, so has sides to finish: neither an End Panel nor a molding.
export const isCasework = (kind: CabinetKind) => !isEndPanel(kind) && !isMolding(kind)

// A box's own name if it has one; otherwise a Cabinet's code; otherwise its kind's name.
export const boxName = (b: Box) => b.name ?? ('code' in b ? b.code : undefined) ?? BOXES[b.kind].label

// The usual catalog code for a Cabinet of this kind and size, only ever suggested: manufacturers differ. None for an
// Island, usually built of several Cabinets, for an End Panel or a molding, or when a size in the code isn't whole inches.
export function cabinetCodeHint({ kind, width, height }: Cabinet): string | undefined {
  if (kind === 'island' || !isCasework(kind)) return undefined
  const sizes = (kind === 'base-cabinet' ? [width] : [width, height]).map((s) => s / INCH)
  return sizes.every(Number.isInteger) ? `${BOXES[kind].label[0]}${sizes.join('')}` : undefined
}

// The cooktop sits in the Countertop and an Island stands free; neither attaches.
const SNAPS_TO_WALL: BoxKind[] = ['base-cabinet', 'wall-cabinet', 'tall-cabinet', ...(Object.keys(END_PANELS) as EndPanelKind[]), 'range', 'wall-oven', 'fridge', 'dishwasher', 'microwave', 'hood']

// Where a box dropped at `at` ends up: what backs onto a Wall attaches to the nearest one, everything else stays put.
// An attached box keeps to its Wall while in reach, so one in a corner doesn't flip to the other Wall.
// A new or moved one lands on the inch; one placed again `where` it stands keeps its exact spot, e.g. flush with a neighbour.
// An End Panel may be past its Wall's open end: `settle` has it back if there is nothing there to cover.
function placeBox(plan: Plan, b: Box, at: Point, where: 'inch' | 'exact' = 'inch'): Box {
  const current = 'wall' in b ? b.wall?.wallId : undefined
  const w = SNAPS_TO_WALL.includes(b.kind) ? nearestWall(plan, at, (w) => w.id === current) : undefined
  const { wall: _, ...free } = b as Cabinet
  if (!w) return { ...free, position: where === 'exact' ? at : snapPoint(at) } as Box
  const { along, across } = wallFrame(w, at)
  return attachTo(plan, free as Cabinet, w, where === 'exact' ? along : snap(along), across >= 0 ? 1 : -1, isEndPanel(b.kind))
}

// How close a dropped box's end must land to a neighbour's to slide over and touch it; a wider gap, e.g. for a filler, is kept.
const SNAP_REACH = 3 * INCH
const IN_COUNTER: BoxKind[] = ['sink', 'faucet', 'cooktop']
const NEVER_SNAPS: BoxKind[] = [...IN_COUNTER, ...(Object.keys(MOLDINGS) as MoldingKind[])]

const sameWay = (a: Box, b: Box) => (((a.angle - b.angle) % 360) + 360) % 360 === 0

// How far b, centred at p, stands off n's end along n's width: negative when they overlap, Infinity when they are not
// side by side (their depths don't overlap).
function endGap(n: Box, b: Box, p: Point) {
  const { along, across } = frame(n.position, n.angle, p)
  return Math.abs(across) < (n.depth + b.depth) / 2 - 1 ? Math.abs(along) - (n.width + b.width) / 2 : Infinity
}

type Upright = Pick<Box, 'elevation' | 'height'>
export const heightsOverlap = (a: Upright, b: Upright) => a.elevation < b.elevation + b.height && b.elevation < a.elevation + a.height

// A dropped or dragged box whose end lands within SNAP_REACH of a neighbour's end slides over to touch it, and one dropped
// partly on top of a neighbour is pushed out to its nearer end. Neighbours face the same way, have overlapping heights,
// and are not sinks, faucets, cooktops or moldings. A free-standing box lines its front up with the neighbour's; an attached one
// just slides along its Wall. If the new spot lands on another neighbour or past the Wall's clear span, the box stays put;
// but an End Panel may go past the Wall's open end to cover what is on that Wall.
function snapToNeighbours(plan: Plan, b: Box): Box {
  if (NEVER_SNAPS.includes(b.kind)) return b
  const neighbours = [...plan.cabinets, ...plan.appliances].filter((n) => n.id !== b.id && !NEVER_SNAPS.includes(n.kind) && sameWay(n, b) && heightsOverlap(n, b))
  const [n] = neighbours.filter((n) => endGap(n, b, b.position) <= SNAP_REACH).sort((m, n) => endGap(m, b, b.position) - endGap(n, b, b.position))
  if (!n) return b
  const { along, across } = frame(n.position, n.angle, b.position)
  const attached = 'wall' in b ? b.wall : undefined
  const to = unframe(n.position, n.angle, (along < 0 ? -1 : 1) * (n.width + b.width) / 2, attached ? across : (n.depth - b.depth) / 2)
  let moved: Box = { ...b, position: { x: Math.round(to.x), y: Math.round(to.y) } }
  if (attached) {
    const w = plan.walls.find((w) => w.id === attached.wallId)!
    const a = wallFrame(w, to).along
    const covers = isEndPanel(b.kind) && 'wall' in n && n.wall?.wallId === w.id
    moved = attachTo(plan, b as Cabinet, w, a, attached.side, covers)
    if (Math.abs(moved.wall!.along - a) > 1) return b // clamped: past the clear span
  }
  return neighbours.some((o) => o !== n && endGap(o, moved, moved.position) < -1) ? b : moved
}

// An End Panel kept within its Wall's clear span.
function onItsWall(plan: Plan, b: Cabinet): Cabinet {
  const w = b.wall && plan.walls.find((w) => w.id === b.wall!.wallId)
  return w ? attachTo(plan, b, w, b.wall!.along, b.wall!.side) : b
}

// Where a dropped, dragged or widened box ends up beside its neighbours; undefined for an End Panel with no room there.
function settle(plan: Plan, b: Box): Box | undefined {
  if (!isEndPanel(b.kind)) return snapToNeighbours(plan, b)
  const within = onItsWall(plan, b as Cabinet)
  const snapped = [b, within].flatMap((from) => {
    const to = snapToNeighbours(plan, from)
    return to === from ? [] : [to as Cabinet]
  })
  return [...snapped, within].find((p) => hasRoom(plan, p))
}

// The outlines of all that is Wall but for one: the Corners at its ends are no part of it.
const outlinesBut = (plan: Plan, wallId?: string) => [...plan.walls.filter((w) => w.id !== wallId).map(wallCorners), ...corners(plan.walls).map((c) => c.points)]

// Whether an End Panel overlaps no Cabinet or Appliance beside it, nor, past the end of its own Wall, another Wall.
function hasRoom(plan: Plan, b: Cabinet): boolean {
  const slack = 1.5 // both are placed to the nearest 1/16", so what only touches can overlap by a little
  const runsInto = (outline: Point[]) => stretchTaken(b, outline).some(([from, to]) => from < b.width / 2 - slack && to > slack - b.width / 2)
  const beside = [...plan.cabinets, ...plan.appliances].filter((o) => o.id !== b.id && !NEVER_SNAPS.includes(o.kind) && heightsOverlap(o, b))
  const past = b.wall && Math.abs(onItsWall(plan, b).wall!.along - b.wall.along) > 1
  const walls = past ? outlinesBut(plan, b.wall!.wallId) : []
  return ![...beside.flatMap(convexParts), ...walls].some(runsInto)
}

// How far p is off a box's footprint; 0 inside it.
function offBox(b: Box, p: Point) {
  const { along, across } = frame(b.position, b.angle, p)
  return Math.hypot(Math.max(0, Math.abs(along) - b.width / 2), Math.max(0, Math.abs(across) - b.depth / 2))
}

export const topOfBox = (b: Box) => b.elevation + b.height
// What a molding runs along, whose corners its points snap to and which its room side is away from; and what it starts on top of.
const HOLDS_MOLDING: BoxKind[] = ['wall-cabinet', 'tall-cabinet']
const BESIDE_MOLDING: BoxKind[] = [...HOLDS_MOLDING, ...(Object.keys(END_PANELS) as EndPanelKind[])]

// Where a molding's point placed at `at` lands: on the nearest front or back corner in reach of what it can run along, or else on the inch.
export function moldingCorner(plan: Plan, at: Point): { point: Point; snapped?: true } {
  const [corner] = plan.cabinets
    .filter((c) => BESIDE_MOLDING.includes(c.kind))
    .flatMap((c) => CORNERS.map((k) => boxCorner(c, k)))
    .filter((p) => distance(p, at) <= SNAP_REACH)
    .sort((p, q) => distance(p, at) - distance(q, at))
  return corner ? { point: wholePoint(corner), snapped: true } : { point: snapPoint(at) }
}

// Each line of a path, from one point to the next; a closed one's last goes back to the first.
const pathLines = (points: Point[], closed?: boolean): [Point, Point][] =>
  (closed ? points : points.slice(0, -1)).map((p, i) => [p, points[(i + 1) % points.length]])
const unit = ([a, b]: [Point, Point]): Point => ({ x: (b.x - a.x) / distance(a, b), y: (b.y - a.y) / distance(a, b) })
const dot = (u: Point, v: Point) => u.x * v.x + u.y * v.y
export const angleOf = ([a, b]: [Point, Point]) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI

const SHARPEST = Math.cos((165 * Math.PI) / 180) // a corner turning further back than this has a miter too long to be one
// Whether a molding can take this path: a line at least, or three for a loop, each of some length and none folding back over the one before.
export function isPath(points: Point[], closed?: boolean): boolean {
  if (points.length < (closed ? 3 : 2)) return false
  const lines = pathLines(points, closed)
  if (lines.some(([a, b]) => touches(a, b))) return false
  const ways = lines.map(unit)
  return ways.every((u, i) => (!closed && i === ways.length - 1) || dot(u, ways[(i + 1) % ways.length]) > SHARPEST)
}

// The path `out` from this one, to its clockwise side if positive, its corners mitered.
function pathBeside(points: Point[], closed: boolean | undefined, out: number): Point[] {
  const ways = pathLines(points, closed).map(unit)
  return points.map((p, i) => {
    const after = ways[i] ?? ways[i - 1]
    const before = ways[i - 1] ?? (closed ? ways.at(-1)! : after)
    const by = out / (1 + dot(before, after))
    return { x: p.x - (before.y + after.y) * by, y: p.y + (before.x + after.x) * by }
  })
}

// How much of the line from a to b the convex `outlines` lie along, no further to its clockwise side than `within`.
const liesAlong = ([a, b]: [Point, Point], outlines: Point[][], within: Pair): number =>
  outlines.reduce((sum, outline) => {
    const local = outline.map((p) => frame(a, angleOf([a, b]), p)).map(({ along, across }) => ({ x: along, y: across }))
    const xs = clip(local, [EPS, distance(a, b) - EPS], within).map((p) => p.x)
    return sum + (xs.length ? Math.max(...xs) - Math.min(...xs) : 0)
  }, 0)

// A molding along `points`, or null if they make no path. Its room side is the one with less of the Cabinets along it, and it starts at the
// highest top along it: of the risers for a crown, or else of the Wall and Tall Cabinets.
export function newMolding(plan: Plan, id: string, kind: MoldingKind, points: Point[], closed = false): Cabinet | null {
  const pts = points.map(wholePoint)
  if (!isPath(pts, closed)) return null
  const lines = pathLines(pts, closed)
  const of = (kinds: BoxKind[]) => plan.cabinets.filter((c) => kinds.includes(c.kind))
  const beside = of(BESIDE_MOLDING).flatMap(convexParts)
  const held = (within: Pair) => lines.reduce((sum, l) => sum + liesAlong(l, beside, within), 0)
  const tops = (kinds: BoxKind[]) => of(kinds).filter((c) => lines.some((l) => liesAlong(l, convexParts(c), [-INCH, INCH]) > 0)).map(topOfBox)
  const risers = kind === 'crown-molding' ? tops(['riser-molding']) : []
  const under = risers.length ? risers : tops(HOLDS_MOLDING)
  const { group: _, label: __, ...size } = BOXES[kind]
  return {
    id, kind, ...size, angle: 0, position: pts[0],
    path: pts.map((p) => shiftBetween(pts[0], p)), ...(closed && { closed }), roomSide: held([EPS, INCH]) <= held([-INCH, -EPS]) ? 1 : -1,
    ...(under.length && { elevation: Math.max(...under) }),
  }
}

export function drawMolding(plan: Plan, id: string, kind: MoldingKind, points: Point[], closed = false): Plan {
  const m = newMolding(plan, id, kind, points, closed)
  return m ? { ...plan, cabinets: [...plan.cabinets, m] } : plan
}

// The points of a molding's path, on the plan.
export const moldingPoints = (m: Cabinet): Point[] => m.path!.map((p) => unframe(m.position, m.angle, p.x, p.y))
// How far its thickness goes to the clockwise side of its path: a crown's out into the room, and a riser's back over the Cabinets.
const thickness = (m: Cabinet) => m.depth * m.roomSide! * (m.kind === 'crown-molding' ? 1 : -1)
// A molding's path run `part` of the way through its thickness: 0 along its line, 1 along its other side.
export const moldingRun = (m: Cabinet, part: number): Point[] => pathBeside(moldingPoints(m), m.closed, part * thickness(m))

// A molding's outline on the plan; a loop's is cut through at its first corner.
export function moldingOutline(m: Cabinet): Point[] {
  const ring = (pts: Point[]) => (m.closed ? [...pts, pts[0]] : pts)
  return [...ring(moldingRun(m, 0)), ...ring(moldingRun(m, 1)).reverse()]
}

// Each line of a molding: its `length` along the Cabinets, and its `cut` length, that of the board it takes, from the furthest tip
// of its miters at one end to the furthest at the other. A `slanted` one can be 1/16" off, its ends being rounded to the plan's.
export function moldingLines(m: Cabinet): { length: number; cut: number; slanted: boolean }[] {
  const [on, other] = [0, 1].map((part) => pathLines(moldingRun(m, part), m.closed))
  return pathLines(m.path!, m.closed).map(([a, b], i) => {
    const length = distance(a, b)
    // How far along the line its other side starts, and ends, from where it starts.
    const [start, end] = other[i].map((p) => dot(unit(on[i]), shiftBetween(on[i][0], p)))
    return { length: Math.round(length), cut: Math.round(Math.max(length, end) - Math.min(0, start)), slanted: a.x !== b.x && a.y !== b.y }
  })
}

// A molding's total length, with miters: what its lines are cut from.
export const moldingLength = (m: Cabinet) => moldingLines(m).reduce((sum, l) => sum + l.cut, 0)

// Each line of a molding as its own four corners; any other box as its own: outlines that `clip` can take.
export const convexParts = (b: Box): Point[][] => {
  if (!isMolding(b.kind)) return [CORNERS.map((c) => boxCorner(b, c))]
  const [on, other] = [0, 1].map((part) => pathLines(moldingRun(b as Cabinet, part), (b as Cabinet).closed))
  return on.map(([p, q], i) => [p, q, other[i][1], other[i][0]])
}

// The outline of each line of a molding that runs along any of these boxes.
export const moldingAlong = (m: Cabinet, boxes: Box[]): Point[][] => {
  const outlines = boxes.flatMap(convexParts)
  return pathLines(moldingPoints(m), m.closed).flatMap((line, i) => (liesAlong(line, outlines, [-INCH, INCH]) > INCH ? [convexParts(m)[i]] : []))
}

// Gives a molding another path, where it stands; refused if that is none, or is the one it has.
function reshape(plan: Plan, id: string, change: (path: Point[], m: Cabinet) => Point[] | undefined): Plan {
  const m = plan.cabinets.find((c) => c.id === id)
  const path = m?.path && change(m.path, m)?.map(wholePoint)
  return !path || !isPath(path, m.closed) || same(path, m.path) ? plan : patch(plan, 'cabinets', id, (c) => ({ ...c, path }))
}

// Moves one point of a molding to `at`, snapped as in drawing.
export const setMoldingPoint = (plan: Plan, id: string, index: number, at: Point): Plan =>
  reshape(plan, id, (path, m) => {
    const { along, across } = frame(m.position, m.angle, moldingCorner(plan, at).point)
    return path.map((p, i) => (i === index ? { x: along, y: across } : p))
  })

// Stretches one line of a molding to `length`, along itself, and shifts the rest of the path with it. A loop's is shifted only as
// far as the first line running back the other way, which is stretched too (or if none does, only the next point is).
export function setLineLength(plan: Plan, id: string, line: number, length: number): Plan {
  if (!isPositive(length)) return plan
  return reshape(plan, id, (path, { closed }) => {
    const ways = pathLines(path, closed).map(unit)
    const u = ways[line]
    if (!u) return undefined
    const n = path.length
    // Running back the other way, give or take what rounding its ends to 1/16" turns a line.
    const back = ways.map((_, k) => k + 1).find((k) => k < n && dot(u, ways[(line + k) % n] ?? u) < -0.9999) ?? 1
    const shifted = closed ? Array.from({ length: back }, (_, k) => (line + 1 + k) % n) : path.map((_, i) => i).slice(line + 1)
    const [from, far] = [path[line], path[(line + 1) % n]]
    const by = shiftBetween(far, wholePoint({ x: from.x + length * u.x, y: from.y + length * u.y }))
    const next = path.map((p, i) => (shifted.includes(i) ? { x: p.x + by.x, y: p.y + by.y } : p))
    // No line may be turned about, as one too short to give that much would be.
    return pathLines(next, closed).every((l, i) => !touches(...l) && dot(unit(l), ways[i]) > 0) ? next : undefined
  })
}

// Puts a molding's room side on the other side of its path.
export const flipMolding = (plan: Plan, id: string): Plan =>
  plan.cabinets.some((c) => c.id === id && c.path) ? patch(plan, 'cabinets', id, (c) => ({ ...c, roomSide: c.roomSide === 1 ? -1 : 1 })) : plan

const utility = (group: UtilityGroup, label: string, height: number, circuit?: { volts: number; amps: number }) => ({ group, label, height: height * INCH, circuit })
type UtilityGroup = 'plumbing' | 'electrical' | 'gas' | 'hvac'

// Starting heights (off the floor) and circuits for each kind of Utility Point; every one is editable once placed.
export const UTILITIES: Record<UtilityKind, ReturnType<typeof utility>> = {
  'water-supply': utility('plumbing', 'Water supply', 20),
  drain: utility('plumbing', 'Drain', 18),
  outlet: utility('electrical', 'Outlet', 44, { volts: 120, amps: 20 }),
  switch: utility('electrical', 'Switch', 48, { volts: 120, amps: 15 }),
  light: utility('electrical', 'Light', 96, { volts: 120, amps: 15 }),
  gas: utility('gas', 'Gas', 6),
  'hvac-register': utility('hvac', 'HVAC register', 0),
  'exhaust-vent': utility('hvac', 'Exhaust vent', 90), // clear of the top of a hood at its starting height, and under an 8' ceiling
}

export type ElementKind = OpeningKind | BoxKind | UtilityKind

// Drops a new Opening, Cabinet, Appliance, Fixture or Utility Point from the palette onto a plan; a molding is drawn instead (see `drawMolding`).
// The Plan is left as it was for an Opening with no Wall in reach, or an End Panel with no room.
export function placeElement(plan: Plan, id: string, kind: ElementKind, at: Point): Plan {
  if (isMolding(kind as BoxKind)) return plan
  if (kind in UTILITIES) {
    const { group: _, label: __, circuit, ...rest } = UTILITIES[kind as UtilityKind]
    const u: UtilityPoint = { id, kind: kind as UtilityKind, position: snapPoint(at), ...rest, ...circuit }
    return { ...plan, utilityPoints: [...plan.utilityPoints, u] }
  }
  if (kind in OPENINGS) {
    const w = nearestWall(plan, at)
    if (!w) return plan
    const { label: _, ...size } = OPENINGS[kind as OpeningKind]
    const { start, end } = clearSpan(plan, w)
    const width = Math.min(size.width, end - start)
    const opening = { id, kind, wallId: w.id, ...size, width, offset: fitOffset(plan, w, wallFrame(w, at).along, width), ...(kind === 'door' && DOOR_DEFAULTS) } as Opening
    return { ...plan, openings: [...plan.openings, opening] }
  }
  const { group, label: _, ...size } = BOXES[kind as BoxKind]
  let b = placeBox(plan, { id, kind: kind as BoxKind, ...size, angle: 0, position: at } as Box, at)
  if (b.kind === 'refrigerator-end-panel') {
    const there = { ...plan, cabinets: [...plan.cabinets, onItsWall(plan, b as Cabinet)] }
    b = { ...b, height: wallOrCeilingHeight(there, id) ?? b.height }
  }
  const placed = settle(plan, b)
  return placed ? { ...plan, [group]: [...plan[group], placed] } : plan
}

// How high a Cabinet can reach where it stands: its Wall, if that has a height of its own, or else the ceiling, if measured.
const wallOrCeilingHeight = (plan: Plan, id: string): number | undefined => {
  const wallId = plan.cabinets.find((c) => c.id === id)?.wall?.wallId
  return plan.walls.find((w) => w.id === wallId)?.height ?? spaceOf(plan, id)?.ceilingHeight
}

// Applies `change` to the one of `plan[key]` with this id; an unknown id leaves the Plan as it was.
function patch<K extends keyof Plan>(plan: Plan, key: K, id: string, change: (e: Plan[K][number]) => Plan[K][number]): Plan {
  const list: Plan[K][number][] = plan[key]
  return list.some((e) => e.id === id) ? { ...plan, [key]: list.map((e) => (e.id === id ? change(e) : e)) } : plan
}

export const PLAN_KEYS = ['walls', 'openings', 'cabinets', 'appliances', 'fixtures', 'countertops', 'backsplashes', 'flooring', 'spaces', 'utilityPoints'] as const
type Entry = { id: string } & Record<string, unknown>
// The lists of what is part of a Wall, or on it, and goes when it does.
const ON_WALL: readonly (typeof PLAN_KEYS)[number][] = ['openings', 'backsplashes']
// As text, field by field, whatever their order: Postgres keeps a saved Project's fields in an order of its own.
const inOrder = (_: string, v: unknown) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v)
export const canonical = (v: unknown) => JSON.stringify(v, inOrder)
const same = (a: unknown, b: unknown) => canonical(a) === canonical(b)
// A Plan Element but for its notes and cutout, which its replacement doesn't take and are no change to it.
const withoutNotesOrCutout = <E extends object>(e: E): E => {
  const { notes: _, cutout: __, ...rest } = e as E & { notes?: string; cutout?: Cutout }
  return rest as unknown as E
}
// The same less an Appliance's Hookups and doors, which don't place it either.
const asPlaced = <E extends object>(e: E): E => {
  const { hookups: _, doors: __, ...rest } = withoutNotesOrCutout(e) as E & { hookups?: Hookups; doors?: ApplianceDoors }
  return rest as unknown as E
}

// Untouched follows, edited stays, field by field (but a Countertop's outline: see `mergeCountertop`; and a Wall's ends: see `mergeWall`): each field the Proposed Plan still has as `before` takes its
// value from `after`; a replacement is merged against the original it `replaces`, but for its notes and cutout. A new Plan Element or Space is
// always added. An Opening or a Backsplash can't outlive its Wall, and a Utility Point loses its link to a Served Element that is gone. The
// text of an old Rating isn't carried: it goes once its own Utility Point has both volts and amps.
function carryCorrection(existing: Plan, corrected: Plan, own: Plan): Plan {
  const [before, after, proposed] = [existing, corrected, own].map((p) => comparable(existing, p))
  const merged = Object.fromEntries(
    PLAN_KEYS.map((key) => {
      const merge = key === 'countertops' ? mergeCountertop : key === 'walls' ? mergeWall : mergeFields
      const was = new Map((before[key] as Entry[]).map((e) => [e.id, e]))
      const now = new Map((after[key] as Entry[]).map((e) => [e.id, e]))
      const kept = (proposed[key] as Entry[]).flatMap((e): Entry[] => {
        const [b, a] = [was.get(e.id), now.get(e.id)]
        if (!b) {
          // a replacement stands in for its original; one whose original is deleted stays, as an Add
          const [ob, oa] = [was.get(e.replaces as string), now.get(e.replaces as string)]
          return [ob && oa ? merge(withoutNotesOrCutout(ob), withoutNotesOrCutout(oa), e) : e]
        }
        if (a) return [merge(b, a, e)]
        return untouched(b, e) ? [] : [e] // deleted: gone if untouched, kept (now an Add) if edited
      })
      const added = (after[key] as Entry[]).filter((e) => !was.has(e.id) && !kept.some((k) => k.id === e.id))
      return [key, [...kept, ...added]]
    }),
  ) as unknown as Plan
  const walls = new Set(merged.walls.map((w) => w.id))
  const oldRatings = new Map(proposed.utilityPoints.map((u) => [u.id, u.oldRating]))
  const backsplashes = merged.backsplashes.filter((b) => walls.has(b.wallId))
  const next: Plan = {
    ...merged,
    openings: merged.openings.filter((o) => walls.has(o.wallId)),
    backsplashes: keptApart({ ...merged, backsplashes }, proposed),
    utilityPoints: merged.utilityPoints
      .map(linkedWithin(merged))
      .map((u) => withOldRating(u, oldRatings.has(u.id) ? oldRatings.get(u.id) : u.oldRating)),
  }
  const moved = startMoved(next)
  return refit(measuredFrom(next, (wallId) => -moved(wallId)), own)
}

function untouched(...entries: [before: Entry, proposed: Entry]) {
  const [before, proposed] = entries.map((e) => (e.kind === 'door' ? (asUsed(e as Door) as Entry) : e))
  return [...new Set([...Object.keys(before), ...Object.keys(proposed)])].every((f) => f === 'oldRating' || same(proposed[f], before[f]))
}

function mergeFields(before: Entry, after: Entry, proposed: Entry): Entry {
  const fields = new Set([...Object.keys(before), ...Object.keys(after), ...Object.keys(proposed)])
  const merged = [...fields].map((f) => [f, same(proposed[f], before[f]) ? after[f] : proposed[f]])
  return Object.fromEntries(merged.filter(([, v]) => v !== undefined)) as Entry
}

// Where a Wall is and its Length go together: see `correctedWall`.
function mergeWall(before: Entry, after: Entry, proposed: Entry): Entry {
  const merged = mergeFields(before, after, proposed)
  if (['start', 'length', 'angle', 'thickness', 'startMovedBy'].every((f) => same(before[f], proposed[f]))) return merged
  return { ...merged, ...correctedWall(...([before, after, proposed] as unknown as [Wall, Wall, Wall])) }
}

const ZERO: Point = { x: 0, y: 0 }
const shiftBetween = (from: Point = ZERO, to: Point = ZERO): Point => ({ x: to.x - from.x, y: to.y - from.y })

// A Countertop's outline is two fields, its shape and its position (how far it was dragged): each follows the Correction
// if the Proposed Plan left it untouched. In its old shape, its corners tell whether it was moved, even if that was
// before drags were recorded; reshaped, only `movedBy` can. Every corner shifts by one offset, so Sides keep their lengths.
function mergeCountertop(before: Entry, after: Entry, proposed: Entry): Entry {
  const [b, a, p] = [before, after, proposed] as unknown as Countertop[]
  const placed = shiftBetween(b.points[0], p.points[0])
  const reshaped = b.points.length !== p.points.length || b.points.some((q, i) => !same(shiftBetween(q, p.points[i]), placed))
  const moved = !same(reshaped ? shiftBetween(b.movedBy, p.movedBy) : placed, ZERO)
  const corrected = shiftBetween(b.movedBy, a.movedBy) // how far the Correction dragged it
  let by = ZERO
  if (reshaped && !moved) by = corrected // its own shape, at the corrected position
  if (!reshaped && moved) by = shiftBetween(corrected, placed) // the corrected shape, where it was put
  const points = (reshaped ? p : a).points.map((q) => ({ x: q.x + by.x, y: q.y + by.y }))
  // Key order is kept: `changeSnapshots` compares Plan Elements as JSON.
  const merged = { ...mergeFields(before, after, proposed), points, movedBy: (moved ? p : a).movedBy }
  return Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined)) as Entry
}

// Why a Plan Element can't be restored to the Proposed Plan, if it can't: only one on the Existing Plan that the
// Proposed Plan removed (not replaced) can be, and an Opening or a Backsplash only once its Wall is back. Spaces are not Plan Elements.
export function restoreRefusal(doc: ProjectDocument, id: string): string | undefined {
  const proposed = proposedPlan(doc)
  const key = PLAN_KEYS.find((k) => k !== 'spaces' && doc.existingPlan[k].some((e) => e.id === id))
  const there = (e: { id: string; replaces?: string }) => e.id === id || e.replaces === id
  if (!key || PLAN_KEYS.some((k) => (proposed[k] as Entry[]).some(there))) return 'Only a Plan Element removed from the Proposed Plan can be restored'
  const b = asOnProposed(doc.existingPlan, proposed).backsplashes.find((b) => b.id === id)
  const on = b ?? doc.existingPlan.openings.find((o) => o.id === id)
  if (on && !proposed.walls.some((w) => w.id === on.wallId)) return 'Restore its Wall first'
  if (b) {
    const back = refitBacksplashes({ ...proposed, backsplashes: [b] })[0]
    if (overlapsAnother(proposed, back)) return 'Another Backsplash is in its place'
  }
  return undefined
}

// Puts a Plan Element removed from the Proposed Plan back as it stands on the Existing Plan, cancelling its Remove.
// A Wall brings back its missing Openings and Backsplashes; what the removal knocked loose and is otherwise untouched since (a box
// left free-standing) is reconnected as the Existing Plan has it. A Utility Point is linked to it again in its old place in the order,
// unless it was linked to nothing else it still serves and has been edited since. One restored itself serves the replacement of any replaced.
export function restoreElement(doc: ProjectDocument, id: string): ProjectDocument {
  if (restoreRefusal(doc, id)) return doc
  const was = asOnProposed(doc.existingPlan, proposedPlan(doc))
  return editPlan(doc, 'proposed', (plan) => {
    const missing = (e: { id: string }) => !(PLAN_KEYS.some((k) => (plan[k] as Entry[]).some((x) => x.id === e.id)))
    const back = Object.fromEntries(
      PLAN_KEYS.map((k) => [k, [...plan[k], ...(was[k] as Entry[]).filter((e) => missing(e) && (e.id === id || (ON_WALL.includes(k) && e.wallId === id)))]]),
    ) as unknown as Plan
    // `b` as the Existing Plan has it, if the removal of its Wall left it free-standing and nothing else changed it; it keeps the notes, cutout, Hookups and doors it has now.
    const rehang = <B extends Cabinet | Appliance>(olds: B[]) => (b: B): B => {
      const old = olds.find((x) => x.id === b.id)
      if (old?.wall?.wallId !== id) return b
      const free = asPlaced(freeStanding(old))
      if (!same(asPlaced(b), hasSettled(b, b.position, old.position) ? { ...free, position: b.position } : free)) return b
      return { ...asPlaced(old), ...('notes' in b && { notes: b.notes }), ...('cutout' in b && { cutout: b.cutout }), ...('hookups' in b && { hookups: b.hookups }), ...('doors' in b && { doors: b.doors }) }
    }
    const originals = new Map(servedElements(back).map((b) => [b.id, b.replaces ?? b.id]))
    const replacements = new Map([...originals].map(([now, original]) => [original, now]))
    const relink = (u: UtilityPoint): UtilityPoint => {
      if (u.id === id) return relinked(u, (ids) => ids.map((s) => replacements.get(s) ?? s))
      const old = was.utilityPoints.find((o) => o.id === u.id)
      const links = old?.servedIds ?? []
      if (!old || !links.includes(id) || u.servedIds?.includes(id)) return u
      const now = (u.servedIds ?? []).map((s) => originals.get(s))
      const at = Math.max(...links.slice(0, links.indexOf(id)).map((s) => now.indexOf(s)), -1) + 1 // after those linked before it
      if (!now.some((s) => s && links.includes(s)) && !untouched({ ...old, servedIds: undefined }, { ...u, servedIds: undefined })) return u
      return relinked(u, (ids) => ids.toSpliced(at, 0, id))
    }
    return refit({
      ...back,
      cabinets: back.cabinets.map(rehang(was.cabinets)),
      appliances: back.appliances.map(rehang(was.appliances)),
      utilityPoints: back.utilityPoints.map(relink).map(linkedWithin(back)), // a restored one may have Served Elements still removed
    })
  })
}

const REPLACEABLE =['openings', 'cabinets', 'appliances', 'fixtures', 'countertops', 'backsplashes', 'flooring', 'utilityPoints'] as const

// Swaps a Plan Element for a new one (`newId`) in the same role, e.g. a new fridge model: it starts as a copy, in the
// same place but without its notes or cutout, carrying a "replaced by" link (`replaces`) back to the original, and takes over its
// Utility Points.
// Replacing a replacement keeps the link to the original. Walls are removed or modified, never replaced.
export function replaceElement(plan: Plan, id: string, newId: string): Plan {
  const key = REPLACEABLE.find((k) => plan[k].some((e) => e.id === id))
  if (!key) return plan
  const swap = (e: Entry) => (e.id === id ? { ...withoutNotesOrCutout(e), id: newId, replaces: e.replaces ?? id } : e)
  const next = { ...plan, [key]: (plan[key] as Entry[]).map(swap) } as Plan
  return { ...next, utilityPoints: next.utilityPoints.map((u) => relinked(u, (ids) => ids.map((s) => (s === id ? newId : s)))) }
}

// Where a Wall dragged by so much lands, and the guide to what it is level with, if that is why.
export const draggedWall = (plan: Plan, w: Wall, by: Point) => landWall(plan.walls.filter((o) => o.id !== w.id), w, { x: w.start.x + by.x, y: w.start.y + by.y })

// Moves any Plan Element by `by`, keeping it within the placement rules for its kind. The Plan is left as it was for an
// End Panel or a Backsplash with no room there, or an Opening that doesn't slide.
export function moveElement(plan: Plan, id: string, by: Point): Plan {
  const opening = plan.openings.find((o) => o.id === id)
  if (opening) {
    const w = plan.walls.find((w) => w.id === opening.wallId)!
    const centre = wallPoint(w, opening.offset + opening.width / 2)
    const along = wallFrame(w, { x: centre.x + by.x, y: centre.y + by.y }).along
    const offset = fitOffset(plan, w, along, opening.width)
    return offset === opening.offset ? plan : patch(plan, 'openings', id, (o) => ({ ...o, offset }))
  }
  if (plan.backsplashes.some((b) => b.id === id)) return slideBacksplash(plan, id, by).plan
  const wall = plan.walls.find((w) => w.id === id)
  if (wall) return updateWall(plan, id, { start: draggedWall(plan, wall, by).start })
  if (plan.countertops.some((t) => t.id === id)) {
    // One offset for every corner: snapping each would change the length of a typed Side.
    const d = snapPoint(by)
    const add = (q: Point) => ({ x: q.x + d.x, y: q.y + d.y })
    const drag = ({ movedBy: was = { x: 0, y: 0 }, ...t }: Countertop): Countertop => {
      const movedBy = add(was)
      return { ...t, points: t.points.map(add), ...((movedBy.x || movedBy.y) && { movedBy }) }
    }
    return patch(plan, 'countertops', id, drag)
  }
  for (const key of ['flooring', 'spaces'] as const) {
    if (!plan[key].some((a) => a.id === id)) continue
    const shift = (q: Point) => snapPoint({ x: q.x + by.x, y: q.y + by.y })
    return patch(plan, key, id, (a) => ({ ...a, points: a.points.map(shift) }))
  }
  if (plan.utilityPoints.some((u) => u.id === id))
    return patch(plan, 'utilityPoints', id, (u) => ({ ...u, position: snapPoint({ x: u.position.x + by.x, y: u.position.y + by.y }) }))
  if (plan.cabinets.some((c) => c.id === id && c.path)) { // by whole inches from where it is, so its points stay on the corners' fractions
    const d = snapPoint(by)
    return patch(plan, 'cabinets', id, (c) => ({ ...c, position: { x: c.position.x + d.x, y: c.position.y + d.y } }))
  }
  return updateBox(plan, id, (b) => settle(plan, placeBox(plan, b, { x: b.position.x + by.x, y: b.position.y + by.y })))
}

// The centre nearest 0 where something `width` wide, 0 being where the original is centred, touches one of the `taken`
// stretches without overlapping any or leaving `span`; the right-hand one of two as near. `slack` forgives rounding.
function nearestFree(width: number, taken: Pair[], [start, end]: Pair, slack = 0): number | undefined {
  const free = (at: number) => {
    const [from, to] = [at - width / 2 + slack, at + width / 2 - slack]
    return from >= start && to <= end && taken.every(([lo, hi]) => to <= lo || from >= hi)
  }
  const touching = taken.flatMap(([lo, hi]) => [hi + width / 2, lo - width / 2]).map((at) => Math.round(at * 2) / 2) // to 1/32", so rounding can't favour one side
  return touching.filter(free).sort((a, b) => Math.abs(a) - Math.abs(b) || b - a)[0]
}

// The stretch of b's line (along its width, from its centre) where a convex outline reaches as deep as b does, if any.
function stretchTaken(b: Box, outline: Point[]): Pair[] {
  const local = outline.map((p) => frame(b.position, b.angle, p)).map(({ along, across }) => ({ x: along, y: across }))
  const deep = Math.max(b.depth / 2 - EPS, 0) // what only touches b's front or back takes nothing
  const xs = clip(local, [-Infinity, Infinity], [-deep, deep]).map((p) => p.x)
  return xs.length ? [[Math.min(...xs), Math.max(...xs)]] : []
}

// Whether `o` keeps a duplicate of `b` out of the spot it stands in. Sinks, faucets and cooktops sit in Cabinets and
// Countertops, so only each other: a faucet stands at its sink, so it only keeps out faucets. So do moldings, which lie on Cabinets.
function keepsOut(b: Box, o: Box): boolean {
  const inCounter = IN_COUNTER.includes(b.kind)
  if (inCounter !== IN_COUNTER.includes(o.kind) || isMolding(b.kind) !== isMolding(o.kind)) return false
  if (inCounter) return (b.kind === 'faucet') === (o.kind === 'faucet')
  return heightsOverlap(o, b)
}

// The least box round a molding, along its longest line.
function boxRound(m: Cabinet): Cabinet {
  const angle = angleOf(longestLine(m))
  const local = moldingOutline(m).map((p) => frame(m.position, angle, p))
  const span = (vs: number[]) => [(Math.min(...vs) + Math.max(...vs)) / 2, Math.max(...vs) - Math.min(...vs)]
  const [[along, width], [across, depth]] = [span(local.map((p) => p.along)), span(local.map((p) => p.across))]
  return { ...m, angle, width, depth, position: unframe(m.position, angle, along, across) }
}

function duplicateBox(plan: Plan, b: Box, newId: string): Box | undefined {
  const { replaces: _, name: __, notes: _notes, finishedLeft: _left, finishedRight: _right, ...copy } = b as Cabinet
  const wall = 'wall' in b ? b.wall : undefined
  const on = wall && plan.walls.find((w) => w.id === wall.wallId)
  const boxes: Box[] = [...plan.cabinets, ...plan.appliances, ...plan.fixtures]
  const spot = isMolding(b.kind) ? boxRound(b as Cabinet) : b
  const taken = boxes.filter((o) => keepsOut(b, o)).flatMap((o) => convexParts(o).flatMap((part) => stretchTaken(spot, part)))
  // The Walls across its line end it on either side, so the copy never lands in one or in the next room.
  const crossing = outlinesBut(plan, on?.id).flatMap((points) => stretchTaken(spot, points))
  let from = Math.max(-Infinity, ...crossing.map(([, hi]) => hi).filter((hi) => hi < 0))
  let to = Math.min(Infinity, ...crossing.map(([lo]) => lo).filter((lo) => lo > 0))
  if (on && wall) {
    // Its width runs along the Wall on one side of it, and against it on the other.
    const { start, end } = clearSpan(plan, on)
    from = Math.max(from, wall.side > 0 ? start - wall.along : wall.along - end)
    to = Math.min(to, wall.side > 0 ? end - wall.along : wall.along - start)
  }
  const at = nearestFree(spot.width, taken, [from, to], 1)
  if (at === undefined) return undefined
  if (on && wall) return attachTo(plan, { ...copy, id: newId } as Cabinet, on, wall.along + wall.side * at, wall.side)
  const p = unframe(b.position, spot.angle, at, 0)
  return { ...copy, id: newId, position: { x: Math.round(p.x), y: Math.round(p.y) } } as Box
}

// Further along the same Wall, or back along it: an Opening has no front to tell its right from.
function duplicateOpening(plan: Plan, o: Opening, newId: string): Opening | undefined {
  const { replaces: _, ...copy } = o
  const { start, end } = clearSpan(plan, plan.walls.find((w) => w.id === o.wallId)!)
  const middle = o.offset + o.width / 2
  const taken = plan.openings.filter((n) => n.wallId === o.wallId).map((n): Pair => [n.offset - middle, n.offset + n.width - middle])
  const at = nearestFree(o.width, taken, [start - middle, end - middle])
  return at === undefined ? undefined : { ...copy, id: newId, offset: o.offset + at }
}

const POINT_STEP = 6 * INCH
// The first step to the right with no Utility Point within half a step.
function duplicateUtilityPoint(plan: Plan, u: UtilityPoint, newId: string): UtilityPoint {
  const { replaces: _, servedIds: __, ...copy } = u
  const position = { ...u.position }
  do position.x += POINT_STEP
  while (plan.utilityPoints.some((o) => distance(o.position, position) < POINT_STEP / 2))
  return { ...copy, id: newId, position }
}

// Adds a copy of a Cabinet, Appliance, Fixture, Opening or Utility Point beside it: on its right (a box's, as seen from
// in front of it), or else its left, or else in the nearest free spot along the same line; a Utility Point's only ever
// to the right. It has no name, notes or Finished Sides, replaces nothing, and neither serves nor is served by anything. With no room, or for any
// other id, the Plan is left as it was.
export function duplicateElement(plan: Plan, id: string, newId: string): Plan {
  for (const group of ['cabinets', 'appliances', 'fixtures'] as const) {
    const b = plan[group].find((b) => b.id === id)
    const copy = b && duplicateBox(plan, b, newId)
    if (copy) return { ...plan, [group]: [...plan[group], copy] }
  }
  const o = plan.openings.find((o) => o.id === id)
  const opening = o && duplicateOpening(plan, o, newId)
  if (opening) return { ...plan, openings: [...plan.openings, opening] }
  const u = plan.utilityPoints.find((u) => u.id === id)
  return u ? { ...plan, utilityPoints: [...plan.utilityPoints, duplicateUtilityPoint(plan, u, newId)] } : plan
}

// A moved or turned Served Element takes with it the Utility Points linked to it first: by the same offset, and turned about
// its centre as it turns. (Cabinets are never Served Elements, so the lookup simply finds nothing for one.)
function carryUtilityPoints(before: Plan, after: Plan, id: string): Plan {
  const from = servedElements(before).find((b) => b.id === id)
  const to = servedElements(after).find((b) => b.id === id)
  if (!from || !to) return after
  const carried = after.utilityPoints.map((u) => {
    if (u.servedIds?.[0] !== id) return u
    const { along, across } = frame(from.position, 0, u.position)
    return { ...u, position: snapPoint(unframe(to.position, to.angle - from.angle, along, across)) }
  })
  return { ...after, utilityPoints: carried }
}

// Applies `change` to the Cabinet, Appliance or Fixture with this id; an unknown id, or no box from `change`, leaves the Plan as it was.
function updateBox(plan: Plan, id: string, change: (b: Box) => Box | undefined): Plan {
  for (const group of ['cabinets', 'appliances', 'fixtures'] as const) {
    const list: Box[] = plan[group]
    const was = list.find((b) => b.id === id)
    if (!was) continue
    const changed = change(was)
    return changed ? carryUtilityPoints(plan, { ...plan, [group]: list.map((b) => (b === was ? changed : b)) }, id) : plan
  }
  return plan
}

const isHeight = (v: number) => Number.isFinite(v) && v >= 0

// Backsplashes

const BACKSPLASH = { width: 30 * INCH, height: 18 * INCH }
const endOf = (b: Backsplash) => b.offset + b.width
const sameFace = (a: Backsplash, b: Backsplash) => a.wallId === b.wallId && a.side === b.side
// The other Backsplashes on its side of its Wall at any of its heights: those it can't be slid past.
const beside = (plan: Plan, b: Backsplash) => plan.backsplashes.filter((o) => o.id !== b.id && sameFace(o, b) && heightsOverlap(o, b))
const overlapsAnother = (plan: Plan, b: Backsplash) => beside(plan, b).some((o) => o.offset < endOf(b) && b.offset < endOf(o))

// Backsplashes within their Walls' clear spans, each moved no further than it has to be: back from the end along with those before it, then on
// from the start along with those after it. Where a side of a Wall has too little room for that, all on it are narrowed alike.
// ponytail: that narrows one at another height too, which might have fitted; narrow only those in each other's way if it matters.
function refitBacksplashes(plan: Plan): Backsplash[] {
  const inOrder = plan.backsplashes.toSorted((a, b) => a.offset - b.offset)
  const spanOf = (b: Backsplash) => {
    const { start, end } = clearSpan(plan, plan.walls.find((w) => w.id === b.wallId)!)
    return { start, end: Math.max(end, start + 1) }
  }
  const back = new Map<string, number>()
  for (const b of inOrder.toReversed()) {
    const after = beside(plan, b).filter((o) => o.offset >= endOf(b))
    back.set(b.id, Math.min(b.offset, spanOf(b).end - b.width, ...after.map((o) => back.get(o.id)! - b.width)))
  }
  const on = new Map<string, number>()
  for (const b of inOrder) {
    const before = beside(plan, b).filter((o) => endOf(o) <= b.offset)
    on.set(b.id, Math.max(back.get(b.id)!, spanOf(b).start, ...before.map((o) => on.get(o.id)! + o.width)))
  }
  return plan.backsplashes.map((b) => {
    const { start, end } = spanOf(b)
    const face = plan.backsplashes.filter((o) => sameFace(o, b))
    if (face.every((o) => on.get(o.id)! + o.width <= end)) return { ...b, offset: on.get(b.id)! }
    const first = Math.min(...face.map((o) => back.get(o.id)!))
    const [from, to] = [back.get(b.id)!, back.get(b.id)! + b.width].map((v) => start + Math.round(((v - first) * (end - start)) / (end - first)))
    return { ...b, offset: from, width: Math.max(1, to - from) }
  })
}

// A corrected Proposed Plan's Backsplashes with none that the Correction laid over another: such a one stays as `proposed` has it, or off the Plan if it is new.
function keptApart(corrected: Plan, proposed: Plan): Backsplash[] {
  const asProposed = (b: Backsplash) => proposed.backsplashes.find((o) => o.id === b.id)
  const laidOver = corrected.backsplashes.filter((b) => !same(b, asProposed(b)) && overlapsAnother(corrected, b))
  const b = laidOver.find((b) => !asProposed(b)) ?? laidOver.find((b) => asProposed(b)!.wallId === b.wallId)
  if (!b) return corrected.backsplashes
  return keptApart({ ...corrected, backsplashes: corrected.backsplashes.flatMap((o) => (o === b ? (asProposed(b) ?? []) : o)) }, proposed)
}

// Where along a side of a Wall the Countertop there runs, `along` being in it: told just off the face, as one may stop a little short of it.
function countertopRun(plan: Plan, w: Wall, side: 1 | -1, along: number): { run: Pair; height: number } | undefined {
  const off = w.thickness / 2 + 2 * INCH
  for (const { points, height } of plan.countertops) {
    const local = points.map((p) => wallFrame(w, p)).map((p) => ({ along: p.along, off: side * p.across - off }))
    const cuts = local.flatMap((a, i) => {
      const b = local[(i + 1) % local.length]
      return a.off < 0 !== b.off < 0 ? [a.along + ((b.along - a.along) * a.off) / (a.off - b.off)] : []
    }).sort((a, b) => a - b)
    for (let i = 0; i < cuts.length; i += 2) if (cuts[i] <= along && along <= cuts[i + 1]) return { run: [Math.round(cuts[i]), Math.round(cuts[i + 1])], height }
  }
  return undefined
}

// Puts a Backsplash on the side of a Wall that `at` is on: along the whole of a Countertop there, standing on it, or else 30" wide and
// 36" off the floor. Where others are in the way it takes the free room nearest `at`; with none, or no Wall in reach, the Plan is left as it was.
export function placeBacksplash(plan: Plan, id: string, at: Point): Plan {
  const w = nearestWall(plan, at)
  if (!w) return plan
  const { along, across } = wallFrame(w, at)
  const side = across < 0 ? -1 : 1
  const { start, end } = clearSpan(plan, w)
  const top = countertopRun(plan, w, side, along)
  const offset = fitOffset(plan, w, along, Math.min(BACKSPLASH.width, end - start))
  const [from, to] = (top?.run ?? [offset, offset + BACKSPLASH.width]).map((v) => clamp(v, start, end))
  const b: Backsplash = { id, wallId: w.id, side, offset: from, width: to - from, elevation: top?.height ?? COUNTER_HEIGHT, height: BACKSPLASH.height }
  const taken = beside(plan, b)
  const edges = [from, ...taken.map(endOf)].filter((v) => v >= from)
  const free = edges.map((lo): Pair => [lo, Math.min(to, ...taken.filter((o) => endOf(o) > lo).map((o) => Math.max(lo, o.offset)))]).filter(([lo, hi]) => hi - lo >= INCH)
  if (!free.length) return plan
  const away = ([lo, hi]: Pair) => Math.abs(along - clamp(along, lo, hi))
  const [lo, hi] = free.reduce((a, b) => (away(b) < away(a) ? b : a))
  return { ...plan, backsplashes: [...plan.backsplashes, { ...b, offset: lo, width: hi - lo }] }
}

export type BacksplashSize = Partial<Pick<Backsplash, 'offset' | 'width' | 'elevation' | 'height'>>

// The Plan with a Backsplash's place or size typed, or why it is refused.
export function setBacksplash(plan: Plan, id: string, size: BacksplashSize): { plan: Plan; refused?: string } {
  const was = plan.backsplashes.find((b) => b.id === id)
  if (!was) return { plan }
  const b = { ...was, ...size }
  if (![b.offset, b.elevation].every(isHeight) || ![b.width, b.height].every(isPositive)) return { plan }
  const { start, end } = clearSpan(plan, plan.walls.find((w) => w.id === b.wallId)!)
  if (b.offset < start || endOf(b) > end) return { plan, refused: `A Backsplash must stay within its Wall, from ${formatLength(start)} to ${formatLength(end)} along it.` }
  if (overlapsAnother(plan, b)) return { plan, refused: 'That would overlap another Backsplash on this side of the Wall.' }
  return { plan: patch(plan, 'backsplashes', id, () => b) }
}

// The Plan with a Backsplash slid along its Wall by 1/16" steps, as far as the Wall goes, or why it is refused.
export function slideBacksplash(plan: Plan, id: string, by: Point): { plan: Plan; refused?: string } {
  const b = plan.backsplashes.find((b) => b.id === id)
  const w = b && plan.walls.find((w) => w.id === b.wallId)
  if (!w) return { plan }
  const { start, end } = clearSpan(plan, w)
  const offset = clamp(b.offset + Math.round(frame(ZERO, w.angle, by).along), start, end - b.width)
  return offset === b.offset ? { plan } : setBacksplash(plan, id, { offset })
}

export const BACKSPLASH_DRAWN = 2 * INCH
// The strip a Backsplash is drawn as, along the face of its Wall; how thick it is means nothing.
export const backsplashOutline = (w: Wall, b: Backsplash): Point[] =>
  CORNERS.map(([i, j]) => wallPoint(w, i < 0 ? b.offset : endOf(b), b.side * (w.thickness / 2 + (j < 0 ? 0 : BACKSPLASH_DRAWN))))
const stripOf = (plan: Plan, b: Backsplash) => backsplashOutline(plan.walls.find((w) => w.id === b.wallId)!, b)

export type BoxSize = Partial<Pick<Box, 'width' | 'depth' | 'height' | 'elevation' | 'angle'>>

// Typed sizes are applied, then the placement rule re-runs so an attached Cabinet stays against its Wall's face
// (and keeps its Wall's angle: an attached Cabinet turns only with its Wall). An End Panel's new width keeps it touching
// the neighbour it covers; a greater one is refused where there is no room for it.
export function setBoxSize(plan: Plan, id: string, size: BoxSize): Plan {
  const { width = 1, depth = 1, height = 1, elevation = 0, angle = 0 } = size
  if (![width, depth, height].every(isPositive) || !isHeight(elevation) || !Number.isFinite(angle)) return plan
  if (size.angle !== undefined) size = { ...size, angle: nearestAngle(angle) }
  return updateBox(plan, id, (b) => {
    const placed = placeBox(plan, { ...b, ...size } as Box, b.position, 'exact')
    if (!isEndPanel(b.kind) || placed.width === b.width) return placed
    return settle(plan, placed) ?? (placed.width < b.width ? onItsWall(plan, placed as Cabinet) : undefined)
  })
}

// A finish, inside finish, name, Cabinet Code or notes are trimmed; a blank one clears it.
function setBoxText(plan: Plan, id: string, key: 'finish' | 'insideFinish' | 'name' | 'code' | 'notes', text: string): Plan {
  return updateBox(plan, id, (b) => ({ ...b, [key]: text.trim() || undefined }))
}
export const setBoxFinish = (plan: Plan, id: string, finish: string) => setBoxText(plan, id, 'finish', finish)
export const setInsideFinish = (plan: Plan, id: string, finish: string) => setBoxText(plan, id, 'insideFinish', finish)
export const setBoxName = (plan: Plan, id: string, name: string) => setBoxText(plan, id, 'name', name)
export const setBoxCode = (plan: Plan, id: string, code: string) => setBoxText(plan, id, 'code', code)
export const setBoxNotes = (plan: Plan, id: string, notes: string) => setBoxText(plan, id, 'notes', notes)

// Marks a Cabinet's left or right side as finished, or takes that back.
export const setFinishedSide = (plan: Plan, id: string, side: 'finishedLeft' | 'finishedRight', finished: boolean) =>
  updateBox(plan, id, (b) => ({ ...b, [side]: finished || undefined }))

// Hookups with only those there are; undefined if none.
function tidyHookups(all: Hookups): Hookups | undefined {
  const kept = (['volts', 'amps', ...SERVICES] as const).filter((k) => all[k]).map((k) => [k, all[k]])
  return kept.length ? Object.fromEntries(kept) : undefined
}

// Sets all the Hookups of an Appliance or Fixture; those not given are cleared. Volts and amps are positive.
export function setHookups(plan: Plan, id: string, hookups: Hookups): Plan {
  if (!servedElements(plan).some((b) => b.id === id) || [hookups.volts, hookups.amps].some((v) => v !== undefined && !isPositive(v))) return plan
  return updateBox(plan, id, (b) => ({ ...b, hookups: tidyHookups(hookups) }) as Box)
}

// Sets the cutout of an item that has one; the lengths not given are cleared.
export function setCutout(plan: Plan, id: string, cutout: Cutout): Plan {
  const given = CUTOUT_LENGTHS.filter((k) => cutout[k] !== undefined).map((k) => [k, cutout[k]!] as const)
  if (!given.every(([, v]) => isPositive(v))) return plan
  return updateBox(plan, id, (b) => (CUTOUT_KINDS.includes(b.kind) ? ({ ...b, cutout: given.length ? Object.fromEntries(given) : undefined } as Box) : undefined))
}

// Sets how a fridge's or microwave's doors are hinged; `undefined` for the usual ones.
export const setApplianceDoors = (plan: Plan, id: string, doors: ApplianceDoors | undefined): Plan =>
  updateBox(plan, id, (b) => (doors ? DOOR_CHOICES[b.kind]?.includes(doors) : DOOR_CHOICES[b.kind]) ? ({ ...b, doors } as Box) : undefined)

// What each kind usually takes, to fill in and then correct: only typical, never assumed. A faucet has none, as the sink's cover its water.
const ELECTRIC_OR_GAS = [{ fuel: 'electric', hookups: { volts: 240, amps: 40 } }, { fuel: 'gas', hookups: { volts: 120, amps: 15, gas: true } }] as const
export const USUAL_HOOKUPS: Partial<Record<BoxKind, readonly { fuel?: string; hookups: Hookups }[]>> = {
  range: ELECTRIC_OR_GAS,
  cooktop: ELECTRIC_OR_GAS,
  'wall-oven': [{ hookups: { volts: 240, amps: 30 } }],
  fridge: [{ hookups: { volts: 120, amps: 15, 'water-supply': true } }],
  dishwasher: [{ hookups: { volts: 120, amps: 15, 'water-supply': true, drain: true } }],
  microwave: [{ hookups: { volts: 120, amps: 20 } }],
  hood: [{ hookups: { volts: 120, amps: 15, 'exhaust-vent': true } }],
  sink: [{ hookups: { 'water-supply': true, drain: true } }],
}

export type OpeningSize = Partial<Pick<Opening, 'width' | 'height' | 'sillHeight'>>

// A new width keeps the Opening centred where it was; it must still fit within its Wall.
export function setOpeningSize(plan: Plan, id: string, size: OpeningSize): Plan {
  const o = plan.openings.find((o) => o.id === id)
  const w = o && plan.walls.find((w) => w.id === o.wallId)
  if (!o || !w) return plan
  const { width = o.width, height = o.height, sillHeight = o.sillHeight } = size
  const span = clearSpan(plan, w)
  if (!isPositive(width) || width > span.end - span.start || !isPositive(height) || !isHeight(sillHeight)) return plan
  const offset = fitOffset(plan, w, o.offset + o.width / 2, width)
  return patch(plan, 'openings', id, (x) => ({ ...x, width, height, sillHeight, offset }))
}

// The Plan with an Opening's start along its Wall typed, or why it is refused. It may overlap another, as one dragged may.
export function setOpeningOffset(plan: Plan, id: string, offset: number): { plan: Plan; refused?: string } {
  const o = plan.openings.find((o) => o.id === id)
  if (!o) return { plan }
  const { start, end } = clearSpan(plan, plan.walls.find((w) => w.id === o.wallId)!)
  const last = end - o.width
  if (!(offset >= start && offset <= last)) return { plan, refused: `An Opening must stay within its Wall: this one can start from ${formatLength(start)} to ${formatLength(last)} along it.` }
  return { plan: patch(plan, 'openings', id, (x) => ({ ...x, offset })) }
}

const flipped = ({ hinge, side }: DoorDirection): DoorDirection => ({ hinge: hinge === 'start' ? 'end' : 'start', side: side === 1 ? -1 : 1 })

function updateDoor(plan: Plan, id: string, change: (d: Door) => Door): Plan {
  return plan.openings.some((o) => o.id === id && o.kind === 'door') ? patch(plan, 'openings', id, (o) => change(o as Door)) : plan
}

export const setDoorType = (plan: Plan, id: string, doorType: DoorType) => updateDoor(plan, id, (d) => ({ ...d, doorType }))

// Hangs a door from the other end of its Opening, or opens it to the other side of its Wall, if its type can be.
export function flipDoor(plan: Plan, id: string, which: keyof DoorDirection): Plan {
  const door = plan.openings.find((o) => o.id === id)
  return door?.kind === 'door' && DOOR_TYPES[door.doorType][which] ? updateDoor(plan, id, (d) => ({ ...d, [which]: flipped(d)[which] })) : plan
}

// What stops a sliding door short of its own width of clear Wall on the side it slides to: the end of the Wall or another
// Opening, whichever is nearer, and how far it is from the door. Only a warning: nothing is refused.
// ponytail: a Wall that meets this one part way along isn't noticed; look for those here if it matters.
export function slideBlockedBy(plan: Plan, id: string): { by: 'wall' | OpeningKind; distance: number } | undefined {
  const door = plan.openings.find((o) => o.id === id)
  const w = door && plan.walls.find((w) => w.id === door.wallId)
  if (!w || door.kind !== 'door' || !DOOR_TYPES[door.doorType].slides) return undefined
  const toStart = door.hinge === 'start'
  const edge = toStart ? door.offset : door.offset + door.width
  const span = clearSpan(plan, w)
  const blocks = [
    { by: 'wall' as const, distance: toStart ? edge - span.start : span.end - edge },
    ...plan.openings
      .filter((o) => o.id !== id && o.wallId === w.id && (toStart ? o.offset < edge : o.offset + o.width > edge))
      .map((o) => ({ by: o.kind, distance: Math.max(0, toStart ? edge - (o.offset + o.width) : o.offset - edge) })),
  ]
  const nearest = blocks.reduce((a, b) => (b.distance < a.distance ? b : a))
  return nearest.distance < door.width ? nearest : undefined
}

// Shoelace area; positive when the corners run clockwise on screen.
export const signedArea = (pts: Point[]) => pts.reduce((sum, p, i) => { const q = pts[(i + 1) % pts.length]; return sum + p.x * q.y - q.x * p.y }, 0) / 2

// The corners of an area, each rounded, or null when they don't enclose one.
function area(points: Point[], round = snapPoint): Point[] | null {
  const pts = points.map(round)
  return pts.length >= 3 && signedArea(pts) !== 0 ? pts : null
}

// Ray casting; a point exactly on an edge may fall either way.
export function inside(pts: Point[], p: Point): boolean {
  let hit = false
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i]
    const b = pts[j]
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) hit = !hit
  }
  return hit
}

const CARRIES_COUNTERTOP: CabinetKind[] = ['base-cabinet', 'base-end-panel', 'island']

// The Base Cabinets, Base end panels and Islands whose centre a Countertop covers.
export function cabinetsUnder(plan: Plan, countertopId: string): Cabinet[] {
  const t = plan.countertops.find((t) => t.id === countertopId)
  return t ? plan.cabinets.filter((c) => CARRIES_COUNTERTOP.includes(c.kind) && inside(t.points, c.position)) : []
}

export const COUNTER_HEIGHT = 36 * INCH

// What a Countertop's corners snap to: what it can lie on.
export const UNDER_COUNTER: BoxKind[] = [...CARRIES_COUNTERTOP, 'dishwasher']
const underCounter = (plan: Plan): Box[] => [...plan.cabinets, ...plan.appliances].filter((b) => UNDER_COUNTER.includes(b.kind))

export const wholePoint = (p: Point): Point => ({ x: Math.round(p.x) || 0, y: Math.round(p.y) || 0 })

// How far a Countertop reaches past what it covers, until the Owner-Builder says otherwise.
const DEFAULT_OVERHANG = 1.5 * INCH
export const projectOverhang = (doc: ProjectDocument) => doc.overhang ?? DEFAULT_OVERHANG

// Sets the Project's Overhang, for the Countertop corners placed from then on; a negative one is refused.
export function setOverhang(doc: ProjectDocument, overhang: number): ProjectDocument {
  return Number.isInteger(overhang) && overhang >= 0 ? { ...doc, overhang } : doc
}

// What stands at counter height, so an Overhang can run into it; everything else hangs above the counter or sits in it.
const AT_COUNTER: BoxKind[] = [...UNDER_COUNTER, 'tall-cabinet', 'tall-end-panel', 'refrigerator-end-panel', 'range', 'fridge', 'wall-oven']

export type Pair = [number, number]
// The four corners of a box, as signs: -1 or 1 along its width, then -1 (back) or 1 (front) across its depth.
export const CORNERS: Pair[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
export const boxCorner = (b: Pick<Box, 'position' | 'angle' | 'width' | 'depth'>, [i, j]: Pair, past = { end: 0, face: 0 }) =>
  unframe(b.position, b.angle, i * (b.width / 2 + past.end), j * (b.depth / 2 + past.face))
export const wallCorners = (w: Wall) => CORNERS.map(([i, j]) => wallPoint(w, i < 0 ? 0 : w.length, (j * w.thickness) / 2))

// The part of a convex outline within x `x0`..`x1` and y `y0`..`y1`; empty if none is.
export function clip(pts: Point[], [x0, x1]: Pair, [y0, y1]: Pair): Point[] {
  return clipTo(pts, [(p) => p.x - x0, (p) => x1 - p.x, (p) => p.y - y0, (p) => y1 - p.y])
}

// The part of a convex outline on the inner side of every one of these lines, each given as how far inside it a point is.
export function clipTo(pts: Point[], within: ((p: Point) => number)[]): Point[] {
  return within.reduce(
    (poly, inside) =>
      poly.flatMap((p, i) => {
        const q = poly[(i + 1) % poly.length]
        const [a, b] = [inside(p), inside(q)]
        const crossing = a < 0 !== b < 0 ? [{ x: p.x + ((q.x - p.x) * a) / (a - b), y: p.y + ((q.y - p.y) * a) / (a - b) }] : []
        return a < 0 ? crossing : [p, ...crossing]
      }),
    pts,
  )
}

export const EPS = 2 // what only touches, to within rounding, is not run into
// The distances out from an edge at which something is in its Overhang; none when there is no Overhang.
const inOverhang = (overhang: number): Pair => {
  const touching = overhang ? Math.min(EPS, overhang / 2) : EPS
  return [touching, overhang - touching]
}

// The outlines of what an Overhang can run into, other than the box `but`.
const inTheWay = (plan: Plan, but?: Box): Point[][] => [
  ...wallOutlines(plan),
  ...[...plan.cabinets, ...plan.appliances].filter((o) => o.id !== but?.id && AT_COUNTER.includes(o.kind)).map((o) => CORNERS.map((c) => boxCorner(o, c))),
]

// Where a Countertop's corner goes at one of a box's corners: an Overhang past each of the two edges meeting there, but
// flush with one whose Overhang would run into something. What blocks only part of an edge counts at the corner it is
// nearer, or at both if it is midway or within an Overhang of each.
function overhangingCorner(plan: Plan, b: Box, corner: Pair, overhang: number): Point {
  const strip = inOverhang(overhang)
  // Everything in the way, measured outward from this corner: x past the box's end, y past its front or back.
  const [i, j] = corner
  const obstacles = inTheWay(plan, b).map((pts) =>
    pts.map((p) => {
      const { along, across } = frame(b.position, b.angle, p)
      return { x: i * along - b.width / 2, y: j * across - b.depth / 2 }
    }),
  )
  // `hit`: how far back along the edge from this corner something in its Overhang lies.
  const blocks = (hit: number[], length: number) => {
    const [near, far] = [Math.min(...hit), length - Math.max(...hit)]
    return hit.length > 0 && (near <= far + EPS || near < overhang)
  }
  const end = obstacles.some((o) => blocks(clip(o, strip, [EPS - b.depth, -EPS]).map((p) => -p.y), b.depth))
  const face = obstacles.some( // the front or back, whichever meets this corner
    (o) => blocks(clip(o, [EPS - b.width, -EPS], strip).map((p) => -p.x), b.width),
  )
  // Something off the corner itself, clear of both edges, is in the way only of overhanging both.
  const diagonal = !end && !face && obstacles.some((o) => clip(o, strip, strip).length)
  return boxCorner(b, corner, { end: end || diagonal ? 0 : overhang, face: face || diagonal ? 0 : overhang })
}

// The inside corner in reach of `at` where the fronts of two boxes at a right angle meet, an Overhang out from both, with
// the `angle` of one. A front may stop up to SNAP_REACH short of the other's line: a filler, or the fraction of an inch
// between boxes placed to the inch on two Walls. There is none where something stands in the way of the Overhangs.
function insideCorner(plan: Plan, at: Point, overhang: number): { point: Point; angle: number } | undefined {
  const boxes = underCounter(plan)
  // Where b's front line crosses a's front, `along` a from its middle, and which `way` along a b faces; null if a's front
  // does not run on that way from the crossing.
  const crossing = (a: Box, b: Box) => {
    const way = Math.sin(((a.angle - b.angle) * Math.PI) / 180)
    if (Math.abs(way) < 1 - 1e-6) return null // not at a right angle, to within a tenth of a degree
    const { along } = frame(a.position, a.angle, unframe(b.position, b.angle, 0, b.depth / 2))
    const past = Math.sign(way) * along
    return past < a.width / 2 - EPS && past >= -a.width / 2 - SNAP_REACH - EPS ? { along, way: Math.sign(way) } : null
  }
  const found = boxes.flatMap((a, i) =>
    boxes.slice(i + 1).flatMap((b) => {
      const c = crossing(a, b)
      if (!c || !crossing(b, a)) return []
      const out = (by: number) => unframe(a.position, a.angle, c.along + c.way * by, a.depth / 2 + by)
      const point = out(overhang)
      const away = Math.min(distance(point, at), distance(out(0), at))
      if (away > SNAP_REACH) return []
      const blocked = inTheWay(plan).some((pts) => {
        const local = pts.map((p) => frame(out(0), a.angle, p)).map(({ along, across }) => ({ x: c.way * along, y: across }))
        return clip(local, inOverhang(overhang), inOverhang(overhang)).length > 0
      })
      return blocked ? [] : [{ point, angle: a.angle, away }]
    }),
  )
  return found.length ? found.reduce((a, b) => (b.away < a.away ? b : a)) : undefined
}

// Where a Countertop corner placed at `at` lands: at an inside corner in reach, or else at the nearest corner of a Base
// Cabinet, Base end panel, Island or dishwasher, with its Overhang, if that corner or where it overhangs is within SNAP_REACH; it has
// that box's `angle`. Otherwise on the nearest inch, with none. Boxes sharing that corner may be blocked differently:
// it is the one `at` is in or nearest. Where a Base end panel that ends a run meets the box before it is no corner to land
// on while the panel's far one, where the run ends, is in reach.
export function countertopCorner(plan: Plan, at: Point, overhang = DEFAULT_OVERHANG): { point: Point; angle?: number } {
  const inner = insideCorner(plan, at, overhang)
  if (inner) return { point: wholePoint(inner.point), angle: inner.angle }
  const near = underCounter(plan)
    .flatMap((b) => {
      const outside = offBox(b, at)
      return CORNERS.map((c) => ({ c, corner: boxCorner(b, c) }))
        .filter(({ corner }) => distance(corner, at) <= SNAP_REACH + 2 * overhang) // none further off can be in reach
        .map(({ c, corner }) => {
          const point = overhangingCorner(plan, b, c, overhang)
          return { box: b, end: c[0], face: c[1], corner, point, angle: b.angle, outside, away: Math.min(distance(point, at), distance(corner, at)) }
        })
    })
    .filter((c) => c.away <= SNAP_REACH)
  const joint = (c: (typeof near)[number]) => near.some((o) => o.box !== c.box && touches(o.corner, c.corner))
  const runsOn = (c: (typeof near)[number]) => // to the free end of a panel that meets another box at this corner
    joint(c) && near.some((p) => isEndPanel(p.box.kind) && touches(p.corner, c.corner) && near.some((far) => far.box === p.box && far.face === p.face && far.end !== p.end && !joint(far)))
  const corners = near.filter((c) => !runsOn(c))
  if (!corners.length) return { point: snapPoint(at) }
  const nearest = corners.reduce((a, b) => (b.away < a.away ? b : a))
  const { point, angle } = corners.filter((c) => touches(c.corner, nearest.corner)).reduce((a, b) => (b.outside < a.outside ? b : a))
  return { point: wholePoint(point), angle }
}

// The corners of a Countertop dragged from `from` to `to`, both snapped; the other two follow from the rectangle. It lies
// along the box `from` snapped to, or else square to the screen.
export function countertopRectangle(plan: Plan, from: Point, to: Point, overhang = DEFAULT_OVERHANG): Point[] {
  const { point: a, angle = 0 } = countertopCorner(plan, from, overhang)
  const c = countertopCorner(plan, to, overhang).point
  const turned = angle % 90 // a box turned a quarter has its sides along the same lines
  const { along, across } = frame(a, turned, c)
  return [a, unframe(a, turned, along, 0), c, unframe(a, turned, 0, across)].map(wholePoint)
}

// A Countertop is one continuous run; it must span at least one Cabinet. Its corners are kept as placed, to 1/16": a
// snapped one may be off the inch.
export function drawCountertop(plan: Plan, id: string, points: Point[]): Plan {
  const pts = area(points, wholePoint)
  if (!pts) return plan
  const next = { ...plan, countertops: [...plan.countertops, { id, points: pts, height: COUNTER_HEIGHT }] }
  return cabinetsUnder(next, id).length ? next : plan
}

// The length of each Side of an area: Side i runs from corner i to the next, the last closing back to the first.
export const sideLengths = (points: Point[]) => points.map((p, i) => Math.round(distance(p, points[(i + 1) % points.length])))

// Orientation of c from the line a→b: >0 clockwise on screen, 0 in line.
const turn = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
// Whether c, in line with a→b, lies between a and b.
const between = (a: Point, b: Point, c: Point) => Math.min(a.x, b.x) <= c.x && c.x <= Math.max(a.x, b.x) && Math.min(a.y, b.y) <= c.y && c.y <= Math.max(a.y, b.y)
// Whether the straight runs a-b and c-d meet, touching included.
function meet(a: Point, b: Point, c: Point, d: Point): boolean {
  const [t1, t2, t3, t4] = [turn(a, b, c), turn(a, b, d), turn(c, d, a), turn(c, d, b)]
  if (Math.sign(t1) * Math.sign(t2) < 0 && Math.sign(t3) * Math.sign(t4) < 0) return true
  return (t1 === 0 && between(a, b, c)) || (t2 === 0 && between(a, b, d)) || (t3 === 0 && between(c, d, a)) || (t4 === 0 && between(c, d, b))
}

// An outline that neither crosses nor touches itself: no Side of no length, none doubling back over the one before,
// and no two Sides that don't share a corner meeting.
function simple(pts: Point[]): boolean {
  const n = pts.length
  const side = (i: number) => [pts[i % n], pts[(i + 1) % n]] as const
  for (let i = 0; i < n; i++) {
    const [a, b] = side(i)
    const [, c] = side(i + 1)
    if (touches(a, b)) return false
    if (turn(a, b, c) === 0 && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) return false // folds back
    for (let j = i + 2; j < n; j++) if ((j + 1) % n !== i && meet(a, b, ...side(j))) return false
  }
  return true
}

// Side `side` of Countertop `id` at `length`, every other Side keeping its length: the Side's far corner slides along it, the
// corner after that swings to where the next two Sides still reach (of the two such spots, the one nearer where it
// was), and every other corner stays put; the angles give way. The edited plan, or why it is refused.
function sideEdit(plan: Plan, id: string, side: number, length: number): { plan: Plan; refused?: string } {
  const pts = plan.countertops.find((t) => t.id === id)?.points
  if (!pts || !isPositive(length) || !(side >= 0 && side < pts.length)) return { plan }
  const n = pts.length
  const [far, swung, fixed] = [1, 2, 3].map((k) => (side + k) % n)
  const a = pts[side]
  const u = { x: (pts[far].x - a.x) / distance(a, pts[far]), y: (pts[far].y - a.y) / distance(a, pts[far]) }
  const [r1, r2] = [distance(pts[far], pts[swung]), distance(pts[swung], pts[fixed])] // the next two Sides
  const reach = (l: number) => distance({ x: a.x + l * u.x, y: a.y + l * u.y }, pts[fixed])
  if (reach(length) > r1 + r2 + 1e-9 || reach(length) < Math.abs(r1 - r2) - 1e-9) {
    const limit = reachLimit(a, u, pts[fixed], [r1 + r2, Math.abs(r1 - r2)], length)
    return limit < length
      ? { plan, refused: `Side ${side + 1} can be at most ${formatLength(Math.floor(limit))} while the other Sides keep their lengths.` }
      : { plan, refused: `Side ${side + 1} must be at least ${formatLength(Math.ceil(limit))} while the other Sides keep their lengths.` }
  }
  const b = { x: Math.round(a.x + length * u.x) || 0, y: Math.round(a.y + length * u.y) || 0 }
  const c = swingTo(b, r1, pts[fixed], r2, pts[swung])
  const moved = pts.map((p, i) => (i === far ? b : i === swung ? c : p))
  if (!simple(moved)) return { plan, refused: `That length would make the Countertop's outline cross itself.` }
  const next = patch(plan, 'countertops', id, (t) => ({ ...t, points: moved }))
  return cabinetsUnder(next, id).length ? { plan: next } : { plan, refused: 'A Countertop must cover a Base Cabinet, Base end panel or Island.' }
}

// The corner `r1` from `b` and `r2` from `c`, the meeting point nearer `was`, rounded to the whole 1/16" (of the four
// round about it) that keeps both lengths truest.
function swingTo(b: Point, r1: number, c: Point, r2: number, was: Point): Point {
  const d = distance(b, c)
  const along = (d * d + r1 * r1 - r2 * r2) / (2 * d)
  const off = Math.sqrt(Math.max(0, r1 * r1 - along * along))
  const [ex, ey] = [(c.x - b.x) / d, (c.y - b.y) / d]
  const [p, q] = [1, -1].map((s) => ({ x: b.x + along * ex - s * off * ey, y: b.y + along * ey + s * off * ex }))
  const at = distance(p, was) <= distance(q, was) ? p : q
  const error = (r: Point) => Math.abs(distance(b, r) - r1) + Math.abs(distance(r, c) - r2)
  const rounds = [Math.floor, Math.ceil].flatMap((fx) => [Math.floor, Math.ceil].map((fy) => ({ x: fx(at.x) || 0, y: fy(at.y) || 0 })))
  return rounds.reduce((best, r) => (error(r) < error(best) ? r : best))
}

// The Side length nearest `length` at which the corner `l` along `u` from `a` stands exactly one of `spans` from `c`:
// where the next two Sides stop reaching.
function reachLimit(a: Point, u: Point, c: Point, spans: number[], length: number): number {
  const w = { x: c.x - a.x, y: c.y - a.y }
  const t = w.x * u.x + w.y * u.y
  const h2 = w.x * w.x + w.y * w.y - t * t
  const roots = spans.flatMap((r) => (r * r >= h2 ? [t - Math.sqrt(r * r - h2), t + Math.sqrt(r * r - h2)] : [])).filter((l) => l > 0)
  return roots.reduce((best, l) => (Math.abs(l - length) < Math.abs(best - length) ? l : best))
}

export const setSideLength = (plan: Plan, id: string, side: number, length: number): Plan => sideEdit(plan, id, side, length).plan
export const sideLengthRefusal = (plan: Plan, id: string, side: number, length: number) => sideEdit(plan, id, side, length).refused

// An area's text (a Flooring material, a Space name) is trimmed and never blank.
const label = (text: string) => text.trim() || null

export function drawFlooring(plan: Plan, id: string, points: Point[], material: string): Plan {
  const pts = area(points)
  const m = label(material)
  return pts && m ? { ...plan, flooring: [...plan.flooring, { id, points: pts, material: m }] } : plan
}

export function setFlooringMaterial(plan: Plan, id: string, material: string): Plan {
  const m = label(material)
  return m ? patch(plan, 'flooring', id, (f) => ({ ...f, material: m })) : plan
}

export function drawSpace(plan: Plan, id: string, points: Point[], name: string): Plan {
  const pts = area(points)
  const n = label(name)
  return pts && n ? { ...plan, spaces: [...plan.spaces, { id, points: pts, name: n }] } : plan
}

export function setSpaceName(plan: Plan, id: string, name: string): Plan {
  const n = label(name)
  return n ? patch(plan, 'spaces', id, (s) => ({ ...s, name: n })) : plan
}

// Sets a Space's Ceiling Height; `undefined` clears it.
export function setCeilingHeight(plan: Plan, id: string, height: number | undefined): Plan {
  if (height !== undefined && !isPositive(height)) return plan
  return patch(plan, 'spaces', id, (s) => ({ ...s, ceilingHeight: height }))
}

// Area-weighted centroid. ponytail: can fall outside a strongly L- or U-shaped area; use a pole of inaccessibility then.
export function centroid(pts: Point[]): Point {
  const a = signedArea(pts)
  let x = 0
  let y = 0
  pts.forEach((p, i) => {
    const q = pts[(i + 1) % pts.length]
    const cross = p.x * q.y - q.x * p.y
    x += (p.x + q.x) * cross
    y += (p.y + q.y) * cross
  })
  return { x: x / (6 * a), y: y / (6 * a) }
}

// The longest line of a molding, through the middle of its thickness, and the middle of that.
export const longestLine = (m: Cabinet) => pathLines(moldingRun(m, 0.5), m.closed).reduce((a, b) => (distance(...b) > distance(...a) ? b : a))
const moldingMiddle = (m: Cabinet): Point => {
  const [a, b] = longestLine(m)
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

// Points to look up an element's Space by, best first. A Wall sits on the boundary between Spaces, so it (and its
// Openings) are looked up just off each face instead of on its centreline; a Backsplash, just off its own. ponytail: a Wall between two Spaces takes
// the one off its clockwise face; it belongs to both, so give it both if Change grouping by Space needs that.
// A Countertop goes by the Cabinets it spans, since the middle of an L-shaped run can lie outside it.
export function referencePoints(plan: Plan, id: string): Point[] {
  const offFaces = (w: Wall, along: number) => [1, -1].map((side) => wallPoint(w, along, side * (w.thickness / 2 + INCH)))
  const wall = plan.walls.find((w) => w.id === id)
  if (wall) return offFaces(wall, wall.length / 2)
  const o = plan.openings.find((o) => o.id === id)
  if (o) return offFaces(plan.walls.find((w) => w.id === o.wallId)!, o.offset + o.width / 2)
  const b = plan.backsplashes.find((b) => b.id === id)
  if (b) {
    const w = plan.walls.find((w) => w.id === b.wallId)!
    return [wallPoint(w, b.offset + b.width / 2, b.side * (w.thickness / 2 + INCH))]
  }
  const box: Box | undefined = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].find((b) => b.id === id)
  if (box) return [isMolding(box.kind) ? moldingMiddle(box as Cabinet) : box.position]
  const u = plan.utilityPoints.find((u) => u.id === id)
  if (u) return [u.position]
  const a = [...plan.countertops, ...plan.flooring].find((a) => a.id === id)
  return a ? [...cabinetsUnder(plan, id).map((c) => c.position), centroid(a.points)] : []
}

// The center of a Cabinet, Appliance, Fixture, Backsplash or Countertop; for a Countertop whose middle is off it, as an L-shaped one's can be, that of a Cabinet it covers.
export function centerOf(plan: Plan, id: string): Point {
  const points = referencePoints(plan, id).reverse()
  const top = plan.countertops.find((t) => t.id === id)
  return (top && points.find((p) => inside(top.points, p))) ?? points[0]
}

const footprint = (b: Box) => (isMolding(b.kind) ? moldingOutline(b as Cabinet) : CORNERS.map((c) => boxCorner(b, c)))

// Where a press on a Plan Element at p lies on it: a Cabinet, Appliance, Fixture or Backsplash takes one a little outside it too, its
// outline and a thin one's grip being wider. A shade within its edges, as those of one it touches can be a rounding over them.
export function spotOn(plan: Plan, id: string, p: Point): Point {
  const strip = plan.backsplashes.find((b) => b.id === id)
  if (strip) {
    const w = plan.walls.find((w) => w.id === strip.wallId)!
    const [near, far] = [w.thickness / 2 + 2, w.thickness / 2 + BACKSPLASH_DRAWN - 2]
    const { along, across } = wallFrame(w, p)
    return wallPoint(w, clamp(along, strip.offset + 2, endOf(strip) - 2), strip.side * clamp(strip.side * across, near, far))
  }
  const b = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].find((b) => b.id === id)
  if (!b) return p
  if (isMolding(b.kind)) {
    if (inside(footprint(b), p)) return p
    const spots = pathLines(moldingRun(b as Cabinet, 0.5), (b as Cabinet).closed).map((l) => {
      const most = distance(...l)
      return unframe(l[0], angleOf(l), clamp(frame(l[0], angleOf(l), p).along, Math.min(2, most / 2), Math.max(most - 2, most / 2)), 0)
    })
    return spots.reduce((a, q) => (distance(q, p) < distance(a, p) ? q : a))
  }
  const { along, across } = frame(b.position, b.angle, p)
  const within = (v: number, size: number) => { const most = Math.max(0, size / 2 - 2); return clamp(v, -most, most) }
  return unframe(b.position, b.angle, within(along, b.width), within(across, b.depth))
}

const OUTLINE = 12 // how far a selected Countertop's outline reaches past its edge: half of that in index.css

export type Stackable = Box | Countertop | Backsplash
// The Cabinets, Appliances, Fixtures, Countertops and Backsplashes at p, from highest to lowest; a Countertop comes just above what it lies on.
export function stackedAt(plan: Plan, p: Point): Stackable[] {
  const boxes = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].filter((b) => inside(footprint(b), p))
  const nearEdge = (points: Point[]) => points.some((a, i) => {
    const b = points[(i + 1) % points.length]
    const { along, across } = frame(a, angleOf([a, b]), p)
    return Math.hypot(along - clamp(along, 0, distance(a, b)), across) <= OUTLINE
  })
  const countertops = plan.countertops.filter((t) => inside(t.points, p) || nearEdge(t.points))
  const backsplashes = plan.backsplashes.filter((b) => nearEdge(stripOf(plan, b)) || inside(stripOf(plan, b), p))
  const level = (e: Stackable) =>
    'elevation' in e ? e.elevation : Math.max(0, ...boxes.filter((b) => UNDER_COUNTER.includes(b.kind) && b.elevation < e.height).map((b) => b.elevation))
  // Of those at one height, a Countertop first, then the last in the plan's lists.
  return [...boxes, ...countertops, ...backsplashes].reverse().sort((a, b) => level(b) - level(a))
}

// The Space a point is in; where Spaces overlap, the smallest (a Pantry drawn inside the Kitchen) wins.
export function spaceAt(plan: Plan, p: Point): Space | undefined {
  const holding = plan.spaces.filter((s) => inside(s.points, p))
  return holding.length ? holding.reduce((a, b) => (Math.abs(signedArea(b.points)) < Math.abs(signedArea(a.points)) ? b : a)) : undefined
}

// The Space a Plan Element is in.
export function spaceOf(plan: Plan, id: string): Space | undefined {
  for (const p of referencePoints(plan, id)) {
    const space = spaceAt(plan, p)
    if (space) return space
  }
  return undefined
}

// How high off the floor a Plan Element's top is; undefined for a Countertop, Flooring or Wall, never checked against a ceiling.
function topOf(plan: Plan, id: string): number | undefined {
  const box = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].find((b) => b.id === id)
  if (box) return topOfBox(box)
  const o = plan.openings.find((o) => o.id === id)
  if (o) return o.sillHeight + o.height
  return plan.utilityPoints.find((u) => u.id === id)?.height
}

// A Plan Element whose top is above the ceiling of the Space it is in, if that is known. Only a warning: nothing is refused.
export function tooTall(plan: Plan, id: string): { top: number; space: string; ceiling: number } | undefined {
  const top = topOf(plan, id)
  const space = spaceOf(plan, id)
  if (top === undefined || space?.ceilingHeight === undefined || top <= space.ceilingHeight) return undefined
  return { top, space: space.name, ceiling: space.ceilingHeight }
}

// An Opening, or a Wall Cabinet or Wall end panel attached to a Wall, whose top is above a Wall with a height of its own; anything else
// may rise above a half wall. Only a warning, as `tooTall` is.
export function tooTallForWall(plan: Plan, id: string): { top: number; wallHeight: number } | undefined {
  const wallId = plan.openings.find((o) => o.id === id)?.wallId ?? plan.cabinets.find((c) => c.id === id && (c.kind === 'wall-cabinet' || c.kind === 'wall-end-panel'))?.wall?.wallId
  const wallHeight = plan.walls.find((w) => w.id === wallId)?.height
  const top = topOf(plan, id)
  return top === undefined || wallHeight === undefined || top <= wallHeight ? undefined : { top, wallHeight }
}

// A material is trimmed; a blank one clears it.
export function setCountertopMaterial(plan: Plan, id: string, material: string): Plan {
  return patch(plan, 'countertops', id, (t) => ({ ...t, material: material.trim() || undefined }))
}

export function setBacksplashMaterial(plan: Plan, id: string, material: string): Plan {
  return patch(plan, 'backsplashes', id, (b) => ({ ...b, material: material.trim() || undefined }))
}

export function setCountertopHeight(plan: Plan, id: string, height: number): Plan {
  return isPositive(height) ? patch(plan, 'countertops', id, (t) => ({ ...t, height })) : plan
}

// A Utility Point with its links changed; one with none left has no list at all, as if never linked.
function relinked(u: UtilityPoint, change: (ids: string[]) => string[]): UtilityPoint {
  const servedIds = change(u.servedIds ?? [])
  return { ...u, servedIds: servedIds.length ? servedIds : undefined }
}

// A Utility Point without its links to what isn't on `plan`.
function linkedWithin(plan: Plan) {
  const served = new Set(servedElements(plan).map((b) => b.id))
  return (u: UtilityPoint) => relinked(u, (ids) => ids.filter((s) => served.has(s)))
}

// Links a Utility Point to an Appliance or Fixture, after any it already serves, or takes that link away.
export function linkUtilityPoint(plan: Plan, id: string, servedId: string, linked = true): Plan {
  const u = plan.utilityPoints.find((u) => u.id === id)
  if (!u || !servedElements(plan).some((b) => b.id === servedId) || !!u.servedIds?.includes(servedId) === linked) return plan
  return patch(plan, 'utilityPoints', id, (u) => relinked(u, (ids) => (linked ? [...ids, servedId] : ids.filter((s) => s !== servedId))))
}

// Everything a Utility Point can serve.
export const servedElements = (plan: Plan): (Appliance | Fixture)[] => [...plan.appliances, ...plan.fixtures]

export const utilityPointsOf = (plan: Plan, servedId: string) => plan.utilityPoints.filter((u) => u.servedIds?.includes(servedId))

// A Utility Point with the text of its old Rating, unless it needs none: both volts and amps are known.
export const withOldRating = ({ oldRating: _, ...u }: UtilityPoint, oldRating?: string): UtilityPoint => ({
  ...u, ...(oldRating !== undefined && (u.volts === undefined || u.amps === undefined) && { oldRating }),
})

// What is known of an electrical point's circuit, e.g. "120 V 20 A" or "20 A"; undefined if nothing is.
export const circuitText = ({ volts, amps }: Pick<UtilityPoint, 'volts' | 'amps'>): string | undefined =>
  [volts && `${volts} V`, amps && `${amps} A`].filter(Boolean).join(' ') || undefined

export type UtilitySettings = { height?: number; volts?: number; amps?: number }

// Volts and amps are positive, and only for electrical points; one given as undefined is cleared.
export function setUtilityPoint(plan: Plan, id: string, { height, ...circuit }: UtilitySettings): Plan {
  const u = plan.utilityPoints.find((u) => u.id === id)
  if (!u || (height !== undefined && !isHeight(height))) return plan
  const given = Object.values(circuit)
  if (given.length && UTILITIES[u.kind].group !== 'electrical') return plan
  if (given.some((v) => v !== undefined && !(v > 0 && Number.isFinite(v)))) return plan
  return patch(plan, 'utilityPoints', id, () => withOldRating({ ...u, height: height ?? u.height, ...circuit }, u.oldRating))
}
