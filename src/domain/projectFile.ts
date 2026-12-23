import { createProject, type Plan, type ProjectDocument } from './project.ts'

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
  return { ...plan, walls: plan.walls.map((w) => ({ ...w, loadBearing: w.loadBearing ?? false })) }
}

// ponytail: checks the document's shape down to each list's items having an id, not every field of every item; check
// deeper if damaged files ever get through.
type Json = Record<string, unknown>
const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v)
const isList = (v: unknown) => Array.isArray(v) && v.every((e) => isObject(e) && typeof e.id === 'string')
const optional = (v: unknown, ok: (v: unknown) => boolean) => v === undefined || ok(v)
const isPlan = (v: unknown) => isObject(v) && Object.keys(EMPTY_PLAN).every((k) => optional(v[k], isList))
const isProject = (v: unknown): v is ProjectDocument =>
  isObject(v) &&
  typeof v.id === 'string' && v.id !== '' &&
  typeof v.name === 'string' && v.name.trim() !== '' &&
  isPlan(v.existingPlan) && optional(v.proposedPlan, isPlan) &&
  ['subcontractors', 'quotes', 'permits', 'payments'].every((k) => optional(v[k], isList)) &&
  ['taskOverrides', 'purchaseDetails', 'permitDecisions', 'allowances'].every((k) => optional(v[k], isObject)) &&
  optional(v.contingency, (n) => typeof n === 'number' && n >= 0) &&
  optional(v.overhang, (n) => Number.isInteger(n) && (n as number) >= 0)
