import { clearanceWarnings, type ClearanceWarning } from './clearance.ts'
import { hookupWarnings, type HookupWarning } from './hookups.ts'
import { frontDifference, setFrontOf } from './fronts.ts'
import { formatLength } from './length.ts'
import { angleOf, asOnProposed, asUsed, comparable, BOXES, circuitText, DOOR_DEFAULTS, DOOR_TYPES, longestLine, moldingLines, PLAN_KEYS, proposedPlan, referencePoints, restoreElement, sideLengths, spaceOf, unframe, type Cabinet, type Countertop, type Door, type ElementKind, type Opening, type Pair, type Plan, type Point, type ProjectDocument, type UtilityPoint, type Wall } from './project.ts'
import { isRelocated } from './walls.ts'

export type ChangeKind = 'add' | 'remove' | 'relocate' | 'replace' | 'modify'
export type PlanElementKind = ElementKind | 'wall' | 'countertop' | 'backsplash' | 'flooring'
// What a Change is to: a Plan Element or, the one exception, the ceiling of the Space `elementId` names.
export type ChangedKind = PlanElementKind | 'ceiling'
// One property of a Modify, as stored: lengths are sixteenths of an inch; absent is undefined. A door's
// are told in words: its type by name, its direction as it looks on the plan, e.g. from "left" to "right"; so is a Front.
export type Difference = { property: string; before?: string | number | boolean; after?: string | number | boolean }
// `id` is stable across recomputation, so Tasks and Purchases can be keyed by it later. `space` names the Space it
// falls in: where a Remove stood in the Existing Plan, where any other Change stands in the Proposed Plan. A Replace
// names the new Plan Element and the one it `replaces`, and is keyed by the replaced one, so replacing the
// replacement keeps its id; a Modify lists its `differences`.
export type Change = {
  id: string
  kind: ChangeKind
  elementId: string
  elementKind: ChangedKind
  name?: string // the Plan Element's own name, if the Owner-Builder gave it one
  code?: string // a Cabinet's Cabinet Code, if typed
  space?: string
  replaces?: string
  differences?: Difference[]
}

// Whether a Change calls for a Purchase: an Add or Replace of a Cabinet, Countertop, Backsplash, Appliance, Fixture or Flooring.
export const isBought = (c: Change) => (c.kind === 'add' || c.kind === 'replace') && (c.elementKind in BOXES || ['countertop', 'backsplash', 'flooring'].includes(c.elementKind))

// Fields that place a Plan Element, link it or only label it (`name`, `code`, `notes`, `oldRating`) or say what it takes (`hookups`), what it fits into (`cutout`) or how its doors are hinged (`doors`), rather than describe it: they never make a Modify. ponytail: every
// other field is a property, so a new placing field added to a Plan Element must be listed here or it shows as a Modify.
const PLACING = new Set(['id', 'kind', 'position', 'angle', 'wall', 'start', 'wallId', 'offset', 'points', 'movedBy', 'servedIds', 'replaces', 'name', 'code', 'notes', 'oldRating', 'hookups', 'cutout', 'doors', 'startMovedBy'])

// Every Plan Element of a plan (Spaces are not Plan Elements), with `at`: whatever places it, so a difference is a
// Relocate (but for a Wall: see `isRelocated`); and its other fields, its properties, so a difference is a Modify. A Wall's length and an Opening's width
// are sizes, not positions: an Opening is placed by its centre. A Cabinet or Appliance against a Wall is placed by the
// middle of its back, so a deeper one is a Modify, not a Relocate. A Countertop's Side lengths are properties too, named
// "Side 1", "Side 2", …, so a resized one is a Modify; its `movedBy` tells whether it is a Relocate too.
// An electrical point's volts and amps are one property, its `circuit`, in words.
// A Backsplash's `stretch` of its Wall tells that: one with an end where it was, or within the other, was only resized.
type Located = { id: string; kind: PlanElementKind; at: string; movedBy?: string; stretch?: Pair; props: Record<string, unknown>; replaces?: string; name?: string; code?: string }
function elements(plan: Plan): Located[] {
  const el = (e: { id: string; replaces?: string; name?: string; code?: string } & object, kind: PlanElementKind, at: unknown): Located => ({
    id: e.id,
    kind,
    at: JSON.stringify(at),
    props: Object.fromEntries(Object.entries(e).filter(([k]) => !PLACING.has(k))),
    replaces: e.replaces,
    name: e.name,
    code: e.code,
  })
  const backOf = (b: (typeof plan.cabinets | typeof plan.appliances)[number]) => {
    if (!b.wall) return b.position
    const { x, y } = unframe(b.position, b.angle, 0, -b.depth / 2)
    return { x: Math.round(x), y: Math.round(y) }
  }
  return [
    ...plan.walls.map((w) => el(w, 'wall', [w.start, w.angle])),
    ...plan.openings.map((o) => el(o, o.kind, [o.wallId, o.offset + o.width / 2])),
    ...[...plan.cabinets, ...plan.appliances].map((b) => el(b, b.kind, [backOf(b), b.angle])),
    ...plan.fixtures.map((b) => el(b, b.kind, [b.position, b.angle])),
    ...plan.countertops.map((a) => ({ ...el(withSides(a), 'countertop', a.points), movedBy: JSON.stringify(a.movedBy) })),
    ...plan.backsplashes.map(({ side: _, ...b }) => ({ ...el(b, 'backsplash', b.offset), stretch: [b.offset, b.offset + b.width] as Pair })),
    ...plan.flooring.map((a) => el(a, 'flooring', a.points)),
    ...plan.utilityPoints.map((u) => el(withCircuitText(u), u.kind, u.position)),
  ]
}

const withCircuitText = ({ volts, amps, ...u }: UtilityPoint) => ({ ...u, circuit: circuitText({ volts, amps }) })

const SIDE = 'Side '
// A Countertop with its Side lengths as properties: "Side 1", "Side 2", ….
const withSides = (a: Countertop) => ({ ...a, ...Object.fromEntries(sideLengths(a.points).map((l, i) => [`${SIDE}${i + 1}`, l])) })

// A Side within 1/16" of its old length is unchanged: typing another Side rounds the corner it swings.
const sameSide = (p: string, a: unknown, b: unknown) => p.startsWith(SIDE) && typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= 1

function differences(before: Located, after: Located): Difference[] {
  const props = new Set([...Object.keys(before.props), ...Object.keys(after.props)])
  return [...props]
    .filter((p) => JSON.stringify(before.props[p]) !== JSON.stringify(after.props[p]) && !sameSide(p, before.props[p], after.props[p]))
    .map((property) => ({ property, before: before.props[property], after: after.props[property] }) as Difference)
}

// Which way on the plan `angle` runs, or the way back if `sign` is -1.
export function towards(angle: number, sign: number) {
  const rad = (angle * Math.PI) / 180
  const [x, y] = [sign * Math.cos(rad), sign * Math.sin(rad)]
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'bottom' : 'top'
}

// A door's type by name, and where on the plan its hinges and the side it opens to are, if its type has a use for them.
function doorWords(door: Door, wall: Wall): Record<string, string | undefined> {
  const type = DOOR_TYPES[door.doorType]
  return {
    doorType: type.label,
    hinge: type.hinge && towards(wall.angle, door.hinge === 'end' ? 1 : -1),
    side: type.side && towards(wall.angle + 90, door.side),
  }
}

// What a sliding door's directions are called instead.
const SLIDING: Record<string, string> = { hinge: 'slide', side: 'face' }

// A door's differences in words. Both plans' are told by its Wall on the Proposed Plan, so a turned Wall can't make a
// flip read as none. A direction counts only if both plans' types have a use for it.
function doorDifferences(diffs: Difference[], before: Plan, after: Plan, id: string): Difference[] {
  const [was, now] = [before, after].map((p) => p.openings.find((o) => o.id === id))
  if (was?.kind !== 'door' || now?.kind !== 'door') return diffs
  const wall = openingWall(after, now)!
  const [from, to] = [doorWords(was, wall), doorWords(now, wall)]
  return diffs.flatMap((d) => {
    if (!(d.property in to)) return [d]
    const [before, after] = [from[d.property], to[d.property]]
    const property = (DOOR_TYPES[now.doorType].slides && SLIDING[d.property]) || d.property
    return before && after ? [{ property, before, after }] : []
  })
}

// A molding's shape: its line lengths, or that they are the same though it isn't.
function shapeDifference(was: Cabinet, now: Cabinet): Difference[] {
  // A slanted line typed back to its old length can end 1/16" off, as can any point put back on a molding turned askew.
  const rounded = now.angle % 90 !== 0 || [was, now].some((m) => moldingLines(m).some((l) => l.slanted))
  const near = rounded && was.path!.length === now.path!.length && was.path!.every((p, i) => [p.x - now.path![i].x, p.y - now.path![i].y].every((v) => Math.abs(v) <= 1))
  if (near) return []
  const [before, after] = [was, now].map((m) => moldingLines(m).map((l) => formatLength(l.length)).join(' + '))
  return [{ property: 'shape', before, after: after === before ? `${after}, points moved` : after }]
}

// A Cabinet's differences, its Front's and a molding's in words, and only if it isn't what it was. Which way a molding's room side
// is on the plan is told by its longest line on the Proposed Plan.
function cabinetDifferences(diffs: Difference[], before: Plan, after: Plan, id: string): Difference[] {
  const [was, now] = [before, after].map((p) => p.cabinets.find((c) => c.id === id))
  if (!was || !now) return diffs
  return diffs.flatMap((d) => {
    if (d.property === 'path' && was.path && now.path) return shapeDifference(was, now)
    if (d.property === 'roomSide' && was.path && now.path) {
      const [before, after] = [was, now].map((m) => towards(angleOf(longestLine(now)) + 90, m.roomSide!))
      return [{ property: 'roomSide', before, after }]
    }
    if (d.property !== 'front') return [d]
    const words = frontDifference(before, was, after, now)
    return words ? [{ property: 'front', ...words }] : []
  })
}

// A Space whose Ceiling Height differs is a Modify, in that Space itself, only when both plans give one: until it is
// measured it is unknown. Nothing else about a Space is ever a Change.
const ceilingChanges = (before: Plan, after: Plan): Change[] =>
  before.spaces.flatMap(({ id, ceilingHeight: was }) => {
    const space = after.spaces.find((s) => s.id === id)
    const now = space?.ceilingHeight
    if (!space || was === undefined || now === undefined || was === now) return []
    return [{ id: `modify:${id}`, kind: 'modify', elementId: id, elementKind: 'ceiling', space: space.name, differences: [{ property: 'ceilingHeight', before: was, after: now }] }]
  })

// Whether of two stretches of one Wall, of different lengths, one lies within the other: resized from either end, not slid.
function onlyStretched(was?: Pair, now?: Pair): boolean {
  if (!was || !now) return false
  const [short, long] = [was, now].sort((a, b) => a[1] - a[0] - (b[1] - b[0]))
  return short[1] - short[0] < long[1] - long[0] && short[0] >= long[0] && short[1] <= long[1]
}

// The Changes from the Existing Plan to the Proposed Plan, matched by Plan Element id (ADR-0001). Derived, never stored.
// A new Plan Element that replaces one gone from the Proposed Plan is a Replace, standing in for that Remove and Add.
export function changes(doc: ProjectDocument): Change[] {
  const proposed = proposedPlan(doc)
  const before = elements(comparable(doc.existingPlan, doc.existingPlan))
  const after = new Map(elements(comparable(doc.existingPlan, proposed)).map((e) => [e.id, e]))
  const inBefore = new Set(before.map((e) => e.id))
  const isReplace = (e: Located) => !!e.replaces && inBefore.has(e.replaces) && !after.has(e.replaces)
  const replaced = new Set([...after.values()].filter(isReplace).map((e) => e.replaces))
  const change = (kind: ChangeKind, e: Located, extra: Partial<Change> = {}): Change => {
    const space = spaceOf(kind === 'remove' ? doc.existingPlan : proposed, e.id)?.name
    const { name, code } = kind === 'remove' ? e : (after.get(e.id) ?? e)
    return { id: `${kind}:${extra.replaces ?? e.id}`, kind, elementId: e.id, elementKind: e.kind, ...(name && { name }), ...(code && { code }), ...(space && { space }), ...extra }
  }
  return [
    ...before.flatMap((e) => {
      const now = after.get(e.id)
      if (!now) return replaced.has(e.id) ? [] : [change('remove', e)]
      const diffs = cabinetDifferences(doorDifferences(differences(e, now), doc.existingPlan, proposed, e.id), doc.existingPlan, proposed, e.id)
      // A resized Countertop's corners move with its Sides: it is also a Relocate only if it was dragged.
      const resized = diffs.some((d) => d.property.startsWith(SIDE))
      const [wall, wallNow] = [doc.existingPlan, proposed].map((p) => p.walls.find((w) => w.id === e.id))
      const relocated = wall && wallNow ? isRelocated(wall, wallNow) : now.at !== e.at && (!resized || now.movedBy !== e.movedBy) && !onlyStretched(e.stretch, now.stretch)
      return [...(relocated ? [change('relocate', e)] : []), ...(diffs.length ? [change('modify', e, { differences: diffs })] : [])]
    }),
    ...[...after.values()]
      .filter((e) => !inBefore.has(e.id))
      .map((e) => (isReplace(e) ? change('replace', e, { replaces: e.replaces }) : change('add', e))),
    ...ceilingChanges(doc.existingPlan, proposed),
  ]
}

// What the Change Plan draws: the Proposed Plan with, still where each stood in the Existing Plan, every Plan
// Element gone from it as a ghost (its id kept; a relocated one is a second ghost named `<id>@was`); `marks`, the
// classes to draw each id with (its Change Kinds, and `ghost`); and an arrow per Relocate. Derived, never stored.
export const WAS = '@was'
// The Wall an Opening is drawn in, or a Backsplash on: a ghost's is its Wall's own ghost, if that Wall moved too.
export const openingWall = (plan: Plan, o: Pick<Opening, 'id' | 'wallId'>) =>
  (o.id.endsWith(WAS) ? plan.walls.find((w) => w.id === o.wallId + WAS) : undefined) ?? plan.walls.find((w) => w.id === o.wallId)
export type Arrow = { id: string; from: Point; to: Point }
export type PlanWarning = ClearanceWarning | HookupWarning
export type DrawnPlan = { plan: Plan; marks: Map<string, string>; arrows: Arrow[]; warnings: PlanWarning[]; preview?: { ids: Set<string>; hung: Wall[] } } // `preview`: ghosts that only show what pointing at a Remove is about, and the Walls they are on that aren't drawn

export function changePlan(doc: ProjectDocument): DrawnPlan {
  const proposed = proposedPlan(doc)
  const was = doc.existingPlan
  const all = changes(doc)
  const relocated = new Set(all.filter((c) => c.kind === 'relocate').map((c) => c.elementId))
  const marks = new Map<string, string>()
  // ponytail: a ghost keeps its old placing and knows nothing of the Proposed Plan: a ghost Wall has no Openings,
  // and a ghost Opening is drawn on its Wall's ghost (`openingWall`), which a removed
  // Wall keeps as its own id; draw the Existing Plan's own Openings there if that misleads.
  // The Proposed Plan's Plan Elements, then its ghosts.
  const withGhosts = <T extends { id: string }>(before: T[], now: T[]): T[] => [
    ...now,
    ...before.flatMap((e) => {
      const kept = now.some((n) => n.id === e.id)
      return kept && !relocated.has(e.id) ? [] : [{ ...e, id: kept ? e.id + WAS : e.id }]
    }).map((e) => ((marks.set(e.id, 'ghost'), e))),
  ]
  // What was on a Wall is measured from where that starts now, unless it is drawn on the Wall's own ghost.
  const onWalls = asOnProposed(was, proposed)
  const ghostOf = (k: 'openings' | 'backsplashes') => was[k].map((e, i) => (relocated.has(e.wallId) && proposed[k].some((n) => n.id === e.id) ? e : onWalls[k][i]))
  const before = { ...was, openings: ghostOf('openings'), backsplashes: ghostOf('backsplashes') }
  const drawn = PLAN_KEYS.filter((k) => k !== 'spaces').map((k) => [k, withGhosts<{ id: string }>(before[k], proposed[k])])
  const plan: Plan = { ...proposed, ...Object.fromEntries(drawn) }
  // A Countertop or Flooring anchors at its middle: `referencePoints` lists the Cabinets under it first, for
  // looking up its Space, and a Countertop can move while they stay.
  const anchor = (plan: Plan, id: string) => referencePoints(plan, id).at(-1)
  const arrows = all.flatMap((c): Arrow[] => {
    if (c.kind !== 'relocate') return []
    const from = anchor(was, c.elementId)
    const to = anchor(proposed, c.elementId)
    return from && to && (from.x !== to.x || from.y !== to.y) ? [{ id: c.elementId, from, to }] : []
  })
  for (const c of all) {
    for (const id of [c.elementId, ...(c.replaces ? [c.replaces] : []), ...(c.kind === 'relocate' ? [c.elementId + WAS] : [])]) marks.set(id, `${c.kind} ${marks.get(id) ?? ''}`.trim())
  }
  return { plan, marks, arrows, warnings: [] }
}

// What each plan's screen draws; only the Change Plan has marks and arrows, and only the Proposed Plan Clearance and Hookup Warnings.
export type PlanScreen = 'existing' | 'proposed' | 'change-plan'
export const drawnPlan = (doc: ProjectDocument, screen: PlanScreen): DrawnPlan =>
  screen === 'change-plan' ? changePlan(doc) : { plan: screen === 'proposed' ? proposedPlan(doc) : doc.existingPlan, marks: new Map(), arrows: [], warnings: screen === 'proposed' ? [...clearanceWarnings(doc), ...hookupWarnings(doc)] : [] }

// What a Remove is about: the ids of what restoring it brings back, and a plan that has those where Restore puts them. An Opening or
// Backsplash whose Wall is removed too is alone, where it would be once that Wall is back; one that can't be restored, as on the Change Plan.
type BroughtBack = { plan: Plan; ids: Set<string> }
export function broughtBack(doc: ProjectDocument, id: string): BroughtBack {
  const idsOf = (plan: Plan) => PLAN_KEYS.flatMap((k) => (k === 'spaces' ? [] : plan[k].map((e) => e.id)))
  const proposed = proposedPlan(doc)
  const wallId = [...doc.existingPlan.openings, ...doc.existingPlan.backsplashes].find((e) => e.id === id)?.wallId
  const wallGone = wallId !== undefined && !proposed.walls.some((w) => w.id === wallId)
  const back = restoreElement(doc, wallGone ? wallId : id)
  if (back === doc) return { plan: changePlan(doc).plan, ids: new Set([id]) }
  const plan = proposedPlan(back)
  const there = new Set(idsOf(proposed))
  return { plan, ids: new Set(wallGone ? [id] : idsOf(plan).filter((e) => !there.has(e))) }
}

// A drawing with that on it too, as ghosts.
export function withPreview(drawing: DrawnPlan, { plan: from, ids }: BroughtBack): DrawnPlan {
  const drawn = PLAN_KEYS.filter((k) => k !== 'spaces').map((k) => [k, [...drawing.plan[k], ...from[k].filter((e) => ids.has(e.id))]])
  const plan: Plan = { ...drawing.plan, ...Object.fromEntries(drawn) }
  return {
    ...drawing,
    plan,
    marks: new Map([...drawing.marks, ...[...ids].map((id) => [id, 'remove ghost'] as const)]),
    preview: { ids, hung: from.walls.filter((w) => !plan.walls.some((o) => o.id === w.id)) },
  }
}

const doorBuilt = (door: Door) => {
  const used = asUsed(door)
  return Object.fromEntries((Object.keys(DOOR_DEFAULTS) as (keyof typeof DOOR_DEFAULTS)[]).map((k) => [k, used[k] === DOOR_DEFAULTS[k] ? undefined : used[k]]))
}

// What each Change comes to as it stands, keyed by Change id: its kind and its Plan Element, as the Proposed Plan has
// it (a Remove's as the Existing Plan had it), or only the new height of a ceiling. Work done or ordered for a Change keeps this, so a later edit that
// alters the Change shows.
export function changeSnapshots(doc: ProjectDocument): Map<string, string> {
  const find = (plan: Plan, id: string) =>
    Object.entries(plan).flatMap(([k, list]) => (k === 'spaces' ? [] : (list as { id: string; name?: string }[]))).find((e) => e.id === id)
  // A rename or a note alters nothing done or ordered (a new Cabinet Code does: it may be another Cabinet); nor does a Countertop's `movedBy`, whose corners say where it is, or a Wall's `startMovedBy`, or what that does to the measurements of what is on it (`comparable`). A door's
  // type and direction are left out while they are the default, as in what was recorded before doors had any, or unused.
  // A Front is left out while it is the usual one, and the text of an old Rating, the Hookups, the cutout and an Appliance's doors always.
  const asBuilt = (plan: Plan, e?: { id: string; name?: string; kind?: string }) =>
    e && { ...e, name: undefined, notes: undefined, movedBy: undefined, startMovedBy: undefined, oldRating: undefined, hookups: undefined, cutout: undefined, doors: undefined, ...('front' in e && { front: setFrontOf(plan, e as Cabinet) }), ...(e.kind === 'door' && doorBuilt(e as Door)) }
  const now = (c: Change) => {
    const plan = comparable(doc.existingPlan, c.kind === 'remove' ? doc.existingPlan : proposedPlan(doc))
    return c.elementKind === 'ceiling' ? c.differences?.[0].after : asBuilt(plan, find(plan, c.elementId))
  }
  return new Map(changes(doc).map((c) => [c.id, JSON.stringify([c.kind, now(c)])]))
}
