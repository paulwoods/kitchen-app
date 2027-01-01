import type { Attachment } from './attachments.ts'
import { canHaveTrays, isDoorRow, isShelfCount, isTrayCount, ROW_KINDS, type RowKind, type StoredRow } from './fronts.ts'
import { HAND_ADDED } from './tasks.ts'
import { withOwnLengths } from './ownLengths.ts'
import { isLength } from './warranties.ts'
import { createProject, CUTOUT_KINDS, CUTOUT_LENGTHS, DOOR_CHOICES, DOOR_DEFAULTS, DOOR_TYPES, isMolding, isPath, SERVICES, UTILITIES, withOldRating, type BoxKind, type Cabinet, type Plan, type Point, type ProjectDocument, type UtilityPoint } from './project.ts'

// A Project as a JSON file, for Export and Import; the server checks every saved Project with checkProject.

// An Attachment as it is in the file, its bytes as base64 text. It has no id there: it gets a new one when it is added again.
export type FileAttachment = Omit<Attachment, 'id'> & { bytes: string }

// A Project's JSON file: its Project document alone, or with its Attachments beside it.
export const exportProject = (project: ProjectDocument, attachments?: FileAttachment[]) => JSON.stringify(attachments ? { project, attachments } : project, null, 2)

// What is in a JSON file's text, with the names of any Attachments in it that are `damaged`; throws an Error to show the
// Owner-Builder if there is no Project in it.
export function importProject(text: string): { project: ProjectDocument; attachments: FileAttachment[]; damaged: string[] } {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This is not a JSON file.')
  }
  const both = isObject(data) && isObject(data.project) // a Project document has no `project` of its own
  const project = checkProject(both ? (data as Json).project : data, 'This file is not a Kitchen Remodel Project, or it is damaged.')
  const all = both ? [(data as Json).attachments].flat() : []
  return { project, attachments: all.filter(isFileAttachment), damaged: all.filter((a) => !isFileAttachment(a)).map((a) => (isObject(a) && isText(a.name) ? a.name : 'one with no name')) }
}

// The Project document itself, with defaults for fields added since it was saved, or throw `damaged`.
export function checkProject(v: unknown, damaged = 'This Project document is damaged.'): ProjectDocument {
  if (!isProject(v)) throw new Error(damaged)
  const existing = v.existingPlan.cabinets ?? []
  return withOwnLengths({
    ...v, existingPlan: withDefaults(v.existingPlan, existing), ...(v.proposedPlan && { proposedPlan: withDefaults(v.proposedPlan, existing) }),
    ...(v.taskOverrides && { taskOverrides: convertedIn(v.taskOverrides, 'doneFor', existing) }), ...(v.purchaseDetails && { purchaseDetails: convertedIn(v.purchaseDetails, 'orderedFor', existing) }),
  })
}

// A molding saved as one straight run about its `position`, with Returns at its ends, as the path it is now: where it was, and the
// same in every plan it is the same in, so this is no Change. Its line was half its depth from its `position`: of the depth it has in
// the `existing` plan if it stands in the same spot there, or one only made deeper would seem to have another shape too.
type OldMolding = Cabinet & { returnLeft?: number; returnRight?: number }
function withPath(c: Cabinet, existing: Cabinet[]): Cabinet {
  if (!isMolding(c.kind) || c.path) return c
  const { returnLeft, returnRight, ...m } = c as OldMolding
  const half = Math.max(1, m.width / 2) // 1/8" at the least, or it would be no line
  const { depth } = existing.find((e) => e.id === c.id && e.angle === c.angle && e.position.x === c.position.x && e.position.y === c.position.y) ?? m
  const front = (c.kind === 'crown-molding' ? -depth : depth) / 2 // the line of the fronts it was fitted to
  const end = (x: number, back = 0): Point[] => (back > 1 ? [{ x, y: front - back }, { x, y: front }] : [{ x, y: front }])
  const path = [...end(-half, returnLeft), ...end(half, returnRight).reverse()]
  return { ...m, width: 0, path: path.map(({ x, y }) => ({ x: Math.round(x) || 0, y: Math.round(y) || 0 })), roomSide: 1 }
}

// A figure in a Rating, with its unit if volts or amps come right after it.
const RATING_FIGURE = /(\d+(?:\.\d+)?|(?<![a-z\d])\.\d+)(?:[\s-]*(v(?:olts?|ac|dc)?|a(?:mp(?:ere)?s?)?)(?![a-z]))?/gi
// What a figure with neither can still plainly be, as in "60Hz" or "2-pole": of something else.
const OTHER_UNIT = /^[\s-]*(hz|p|ph|w|kw|watts?|poles?|phase|wires?|awg|ga|gauge|gang|prongs?|outlets?)\b/i
// Units that come before their figures, as in "Volts: 120 Amps: 20".
const UNIT_FIRST = /^\D*\b(v|volts?|amps?|amperes?)\W*\d|^\W*a\W*\d|(v|volts?|a|amps?|amperes?)\s*[:=]\s*\d/i
// The volts and amps in a Rating. One is undefined, never a guess, if it isn't there or could be more than one figure, as in "120/240 V"
// or "15 A or 20", and both are if the units may come first.
function readRating(text: string): { volts?: number; amps?: number } {
  const all = [...text.matchAll(RATING_FIGURE)].map((m) => {
    const end = m.index + m[0].length
    const unit = m[2]?.[0].toLowerCase()
    return { value: Number(m[1]), unit, start: m.index, end, bare: !unit && !OTHER_UNIT.test(text.slice(end)) }
  })
  const between = (i: number) => text.slice(all[i]?.end, all[i + 1]?.start).trim()
  const joined = (i: number) => /^([-–—/.,;&+x×]|or|to|and)$/i.test(between(i))
  if (UNIT_FIRST.test(text) || all.some((f, i) => f.unit && all[i + 1]?.bare && !between(i) && !joined(i + 1))) return {}
  const read = (unit: string) => {
    const found = all.flatMap((f, i) => (f.unit !== unit ? [] : [(all[i - 1]?.bare && joined(i - 1)) || (all[i + 1]?.bare && joined(i)) ? NaN : f.value]))
    return new Set(found).size === 1 && found[0] > 0 ? found[0] : undefined
  }
  return { volts: read('v'), amps: read('a') }
}

// A Utility Point saved with a Rating, text such as "120 V 20 A", with the volts and amps that can be read from it, and the text itself
// if either can't. The same text gives the same figures in every plan, so this is no Change.
function withCircuit(u: UtilityPoint & { rating?: string }): UtilityPoint {
  if (typeof u.rating !== 'string') return u
  const { rating, ...rest } = u
  const { volts, amps } = readRating(rating)
  return withOldRating({ ...rest, ...(volts && { volts }), ...(amps && { amps }) }, rating)
}

// A Utility Point saved when it could serve only one item, with that link as the first of its list.
function withServedList({ servedId, ...u }: UtilityPoint & { servedId?: string }): UtilityPoint {
  return servedId === undefined ? u : { ...u, servedIds: [servedId] }
}

// The same for what a molding or Utility Point was when it was ordered or its work done (see `changeSnapshots`), or it would look altered since.
function convertedIn<R extends Record<string, object | null>>(records: R, field: 'doneFor' | 'orderedFor', existing: Cabinet[]): R {
  const convert = (snapshot: unknown) => {
    try {
      const [kind, e] = JSON.parse(snapshot as string)
      if (e?.kind && isMolding(e.kind)) return JSON.stringify([kind, withPath(e, existing)])
      if (e?.kind in UTILITIES) return JSON.stringify([kind, { ...withServedList(withCircuit(e)), oldRating: undefined }])
      return snapshot
    } catch {
      return snapshot // none, or not one this app recorded
    }
  }
  return Object.fromEntries(Object.entries(records).map(([id, r]) => [id, r && field in r ? { ...r, [field]: convert((r as Json)[field]) } : r])) as R
}

// ponytail: no schema versions yet; fields added since a Plan was saved get their defaults here.
const EMPTY_PLAN = createProject('', '').existingPlan
const withDefaults = (p: Plan, existing: Cabinet[]): Plan => {
  const plan = { ...EMPTY_PLAN, ...p }
  return {
    ...plan,
    cabinets: plan.cabinets.map((c) => withPath(c, existing)),
    utilityPoints: plan.utilityPoints.map((u) => withServedList(withCircuit(u))),
    walls: plan.walls.map((w) => ({ ...w, loadBearing: w.loadBearing ?? false })),
    openings: plan.openings.map((o) => (o.kind === 'door' ? { ...o, doorType: o.doorType ?? DOOR_DEFAULTS.doorType, hinge: o.hinge ?? DOOR_DEFAULTS.hinge, side: o.side ?? DOOR_DEFAULTS.side } : o)),
  }
}

// ponytail: checks the document's shape down to each list's items having an id, not every field of every item (only a
// door's, a Backsplash's, a Front's, a molding's path and a Utility Point's links, which the drawing depends on, Hookups, which warnings do, a cutout, an Appliance's doors, and a Warranty's); check deeper if damaged files ever get through.
type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== ''
const isFileAttachment = (v: unknown): v is FileAttachment => isObject(v) && isText(v.record) && isText(v.name) && isText(v.added) && !Number.isNaN(Date.parse(v.added)) && typeof v.size === 'number' && typeof v.bytes === 'string'
const isList = (v: unknown) => Array.isArray(v) && v.every((e) => isObject(e) && typeof e.id === 'string')
const optional = (v: unknown, ok: (v: unknown) => boolean) => v === undefined || ok(v)
const oneOf = (...all: unknown[]) => (v: unknown) => all.includes(v)
const isOpening = (o: Json) => o.kind !== 'door' || (optional(o.doorType, oneOf(...Object.keys(DOOR_TYPES))) && optional(o.hinge, oneOf('start', 'end')) && optional(o.side, oneOf(1, -1)))
const isRow = (r: unknown, i: number, all: unknown[]) =>
  isObject(r) && Object.hasOwn(ROW_KINDS, r.kind as string) &&
  optional(r.glass, (v) => v === true && isDoorRow(r.kind as RowKind)) && optional(r.hinge, (v) => v === 'right' && r.kind === 'door') && optional(r.trays, (v) => isTrayCount(v, r.kind as RowKind)) &&
  optional(r.shelves, (v) => isShelfCount(v, r as StoredRow)) &&
  (i === all.length - 1 ? r.height === undefined : Number.isInteger(r.height) && (r.height as number) >= 0)
const isMoldingPath = ({ path, closed, roomSide }: Json) =>
  Array.isArray(path) && path.every((p) => isObject(p) && Number.isInteger(p.x) && Number.isInteger(p.y)) && optional(closed, (v) => v === true) && isPath(path, !!closed) && oneOf(1, -1)(roomSide)
const isCabinet = (c: Json) => (c.path === undefined || (isMolding(c.kind as BoxKind) && isMoldingPath(c))) && optional(c.front, (f) => Array.isArray(f) && f.length > 0 && f.every(isRow) && (canHaveTrays(c.kind as Cabinet['kind']) || f.every((r) => r.trays === undefined)))
const isSize = (v: unknown, least = 0) => typeof v === 'number' && Number.isFinite(v) && v >= least
const isBacksplash = (b: Json, walls: unknown) =>
  Array.isArray(walls) && walls.some((w) => w.id === b.wallId) && oneOf(1, -1)(b.side) && isSize(b.offset) && isSize(b.elevation) && isSize(b.width, 1) && isSize(b.height, 1) && optional(b.material, (m) => typeof m === 'string')
const hasValidHookups = ({ hookups }: Json) =>
  optional(hookups, (h) => isObject(h) && [h.volts, h.amps].every((v) => optional(v, (n) => isSize(n) && n !== 0)) && SERVICES.every((s) => optional(h[s], (v) => v === true)))
const hasValidCutout = ({ kind, cutout }: Json) =>
  optional(cutout, (c) => isObject(c) && CUTOUT_KINDS.includes(kind as BoxKind) && CUTOUT_LENGTHS.every((k) => optional(c[k], (n) => isSize(n, 1))))
const hasValidDoors = ({ kind, doors }: Json) => optional(doors, oneOf(...(DOOR_CHOICES[kind as BoxKind] ?? [])))
const isPlan = (v: unknown) =>
  isObject(v) && Object.keys(EMPTY_PLAN).every((k) => optional(v[k], isList)) && optional(v.openings, (l) => (l as Json[]).every(isOpening)) && optional(v.cabinets, (l) => (l as Json[]).every(isCabinet)) &&
  [v.appliances, v.fixtures].every((l) => optional(l, (l) => (l as Json[]).every((b) => hasValidHookups(b) && hasValidCutout(b) && hasValidDoors(b)))) &&
  optional(v.backsplashes, (l) => (l as Json[]).every((b) => isBacksplash(b, v.walls))) &&
  optional(v.utilityPoints, (l) => (l as Json[]).every((u) => optional(u.servedIds, (ids) => Array.isArray(ids) && ids.every(isText))))
// What was made of a Task may say what it is about, and which links to other Tasks were added or removed; a Punch Item is only ever added by hand, in the finish Phase, and open or done.
const isTask = ([id, t]: [string, unknown]) =>
  !isObject(t) ||
  (optional(t.about, (all) => Array.isArray(all) && all.every((e) => typeof e === 'string')) &&
    optional(t.waits, (w) => isObject(w) && Object.values(w).every((v) => typeof v === 'boolean')) &&
    optional(t.punch, (v) => v === true && id.startsWith(HAND_ADDED) && t.phase === 'finish' && t.start === undefined && optional(t.end, isText) && optional(t.status, oneOf('not started', 'done'))))
// Its length and start, as when it ends is worked out from them, and what it is for. A date field takes years of up to six digits.
const isWarranty = (w: Json) =>
  isObject(w.for) && Object.keys(w.for).length === 1 && isText(w.for.purchaseId ?? w.for.quoteId) && typeof w.name === 'string' && isLength(w.length) &&
  optional(w.start, (d) => typeof d === 'string' && /^\d{4,6}-\d\d-\d\d$/.test(d)) && [w.givenBy, w.terms].every((v) => optional(v, (t) => typeof t === 'string'))
// A Measurement's ends and how far its tape is off its line, which the drawing depends on.
const isIndex = (v: unknown) => Number.isInteger(v) && (v as number) >= 0
const isItemRef = (v: unknown) => isObject(v) && isText(v.id) && optional(v.of, isText)
const isEdgeRef = (v: unknown) => isObject(v) && isItemRef(v.on) && isIndex(v.edge)
const isEnd = (v: unknown) =>
  isObject(v) && (
    v.at !== undefined ? isObject(v.at) && [v.at.x, v.at.y].every((n) => Number.isFinite(n))
    : v.crossing !== undefined ? Array.isArray(v.crossing) && v.crossing.length === 2 && v.crossing.every(isEdgeRef)
    : v.corner !== undefined ? isItemRef(v.on) && isIndex(v.corner)
    : isEdgeRef(v) && (isSize(v.off) || oneOf('middle', 'square')(v.off)) && optional(v.far, (f) => f === true))
const isPlanPage = oneOf('existing', 'proposed', 'change-plan')
const isMeasurement = (m: Json) => isPlanPage(m.page) && isEnd(m.from) && isEnd(m.to) && optional(m.offset, Number.isFinite)
// Where a length was moved to, which the drawing depends on too.
const isMovedLength = (m: unknown) => isObject(m) && isPlanPage(m.page) && isItemRef(m.on) && oneOf(1, -1)(m.side) && Number.isFinite(m.off)
const isProject = (v: unknown): v is ProjectDocument =>
  isObject(v) &&
  typeof v.id === 'string' && v.id !== '' &&
  typeof v.name === 'string' && v.name.trim() !== '' &&
  isPlan(v.existingPlan) && optional(v.proposedPlan, isPlan) &&
  ['subcontractors', 'quotes', 'permits', 'payments', 'cabinetLines'].every((k) => optional(v[k], isList)) &&
  ['taskOverrides', 'purchaseDetails', 'permitDecisions', 'allowances'].every((k) => optional(v[k], isObject)) &&
  Object.entries(v.taskOverrides ?? {}).every(isTask) &&
  optional(v.unitPrices, (prices) => isObject(prices) && Object.values(prices).every((n) => typeof n === 'number' && n >= 0)) &&
  optional(v.acceptedClearances, (accepted) => isObject(accepted) && Object.values(accepted).every((n) => typeof n === 'number' || (Array.isArray(n) && n.length === 2 && n.every((l) => typeof l === 'number')))) &&
  optional(v.acceptedHookups, (accepted) => isObject(accepted) && Object.values(accepted).every((s) => typeof s === 'string')) &&
  optional(v.selections, (all) => isList(all) && (all as Json[]).every((s) => optional(s.changeId, (id) => typeof id === 'string') && typeof s.name === 'string' && isList(s.options) && optional(s.allowance, (n) => typeof n === 'number' && n >= 0))) &&
  optional(v.warranties, (all) => isList(all) && (all as Json[]).every(isWarranty)) &&
  optional(v.measurements, (all) => isList(all) && (all as Json[]).every(isMeasurement)) &&
  optional(v.measurementsHidden, (pages) => Array.isArray(pages) && pages.every(isPlanPage)) &&
  optional(v.movedLengths, (all) => Array.isArray(all) && all.every(isMovedLength)) &&
  optional(v.cabinetLineId, (id) => typeof id === 'string') &&
  optional(v.contingency, (n) => typeof n === 'number' && n >= 0) &&
  optional(v.ownLengths, (o) => o === true) &&
  optional(v.overhang, (n) => Number.isInteger(n) && (n as number) >= 0)
