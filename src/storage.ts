import { createProject, type Plan, type ProjectDocument } from './domain/project.ts'

// Storage adapter: Project documents in IndexedDB (ADR-0002). One object store, keyed by Project id.
const STORE = 'projects'

let db: Promise<IDBDatabase> | undefined
function open(): Promise<IDBDatabase> {
  db ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('kitchen-app', 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  db.catch(() => (db = undefined)) // allow a retry after a failed open
  return db
}

// Resolves only once the transaction has committed, so aborts (e.g. quota exceeded) are reported.
async function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const tx = (await open()).transaction(STORE, mode)
  const req = op(tx.objectStore(STORE))
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req.result)
    tx.onabort = tx.onerror = () => reject(tx.error ?? req.error)
  })
}

// ponytail: no schema versions yet; fields added since a Plan was saved get their defaults here.
const EMPTY_PLAN = createProject('', '').existingPlan
const withDefaults = (p: Plan): Plan => {
  const plan = { ...EMPTY_PLAN, ...p }
  return { ...plan, walls: plan.walls.map((w) => ({ ...w, loadBearing: w.loadBearing ?? false })) }
}
const normalize = (p: ProjectDocument): ProjectDocument => ({ ...p, existingPlan: withDefaults(p.existingPlan), ...(p.proposedPlan && { proposedPlan: withDefaults(p.proposedPlan) }) })
export const loadProjects = () => run<ProjectDocument[]>('readonly', (s) => s.getAll()).then((ps) => ps.map(normalize))
export const saveProject = (p: ProjectDocument) => run('readwrite', (s) => s.put(p))
export const deleteProject = (id: string) => run('readwrite', (s) => s.delete(id))

// A Project document as a JSON file's text.
export const exportProject = (p: ProjectDocument) => JSON.stringify(p, null, 2)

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
  optional(v.contingency, (n) => typeof n === 'number' && n >= 0)

// The Project document in a JSON file's text; throws an Error to show the Owner-Builder if the file isn't one.
export function importProject(text: string): ProjectDocument {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error('This is not a JSON file.')
  }
  if (!isProject(data)) throw new Error('This file is not a Kitchen Remodel Project, or it is damaged.')
  return normalize(data)
}
