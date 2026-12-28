import { isDoorRow, ROW_KINDS, type RowKind } from './fronts.ts'
import { createProject, DOOR_DEFAULTS, DOOR_TYPES, type Plan, type ProjectDocument } from './project.ts'

// A Project document as a JSON file, for Export and Import; the server checks every saved Project with checkProject.

// A Project document as a JSON file's text.
export const exportProject = (p: ProjectDocument) => JSON.stringify(p, null, 2)

// The Project document in a JSON file's text; throws an Error to show the Owner-Builder if the file isn't one.
export function importProject(text: string): ProjectDocument {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This is not a JSON file.')
  }
  return checkProject(data, 'This file is not a Kitchen Remodel Project, or it is damaged.')
}

// The Project document itself, with defaults for fields added since it was saved, or throw `damaged`.
export function checkProject(v: unknown, damaged = 'This Project document is damaged.'): ProjectDocument {
  if (!isProject(v)) throw new Error(damaged)
  return { ...v, existingPlan: withDefaults(v.existingPlan), ...(v.proposedPlan && { proposedPlan: withDefaults(v.proposedPlan) }) }
}

// ponytail: no schema versions yet; fields added since a Plan was saved get their defaults here.
const EMPTY_PLAN = createProject('', '').existingPlan
const withDefaults = (p: Plan): Plan => {
  const plan = { ...EMPTY_PLAN, ...p }
  return {
    ...plan,
    walls: plan.walls.map((w) => ({ ...w, loadBearing: w.loadBearing ?? false })),
    openings: plan.openings.map((o) => (o.kind === 'door' ? { ...o, doorType: o.doorType ?? DOOR_DEFAULTS.doorType, hinge: o.hinge ?? DOOR_DEFAULTS.hinge, side: o.side ?? DOOR_DEFAULTS.side } : o)),
  }
}

// ponytail: checks the document's shape down to each list's items having an id, not every field of every item (only a
// door's and a Front's, which the drawing depends on); check deeper if damaged files ever get through.
type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isList = (v: unknown) => Array.isArray(v) && v.every((e) => isObject(e) && typeof e.id === 'string')
const optional = (v: unknown, ok: (v: unknown) => boolean) => v === undefined || ok(v)
const oneOf = (...all: unknown[]) => (v: unknown) => all.includes(v)
const isOpening = (o: Json) => o.kind !== 'door' || (optional(o.doorType, oneOf(...Object.keys(DOOR_TYPES))) && optional(o.hinge, oneOf('start', 'end')) && optional(o.side, oneOf(1, -1)))
const isRow = (r: unknown, i: number, all: unknown[]) =>
  isObject(r) && Object.hasOwn(ROW_KINDS, r.kind as string) &&
  optional(r.glass, (v) => v === true && isDoorRow(r.kind as RowKind)) && optional(r.hinge, (v) => v === 'right' && r.kind === 'door') &&
  (i === all.length - 1 ? r.height === undefined : Number.isInteger(r.height) && (r.height as number) >= 0)
const isCabinet = (c: Json) => optional(c.front, (f) => Array.isArray(f) && f.length > 0 && f.every(isRow))
const isPlan = (v: unknown) =>
  isObject(v) && Object.keys(EMPTY_PLAN).every((k) => optional(v[k], isList)) && optional(v.openings, (l) => (l as Json[]).every(isOpening)) && optional(v.cabinets, (l) => (l as Json[]).every(isCabinet))
const isProject = (v: unknown): v is ProjectDocument =>
  isObject(v) &&
  typeof v.id === 'string' && v.id !== '' &&
  typeof v.name === 'string' && v.name.trim() !== '' &&
  isPlan(v.existingPlan) && optional(v.proposedPlan, isPlan) &&
  ['subcontractors', 'quotes', 'permits', 'payments', 'cabinetLines'].every((k) => optional(v[k], isList)) &&
  ['taskOverrides', 'purchaseDetails', 'permitDecisions', 'allowances'].every((k) => optional(v[k], isObject)) &&
  optional(v.cabinetLineId, (id) => typeof id === 'string') &&
  optional(v.contingency, (n) => typeof n === 'number' && n >= 0) &&
  optional(v.overhang, (n) => Number.isInteger(n) && (n as number) >= 0)
