import { createProject, type ProjectDocument } from './domain/project.ts'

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
export const loadProjects = () =>
  run<ProjectDocument[]>('readonly', (s) => s.getAll()).then((ps) =>
    ps.map((p) => {
      const plan = { ...EMPTY_PLAN, ...p.existingPlan }
      return { ...p, existingPlan: { ...plan, walls: plan.walls.map((w) => ({ ...w, loadBearing: w.loadBearing ?? false })) } }
    }),
  )
export const saveProject = (p: ProjectDocument) => run('readwrite', (s) => s.put(p))
