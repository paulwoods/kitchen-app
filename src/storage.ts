import type { ProjectDocument } from './domain/project.ts'
import { checkProject } from './domain/projectFile.ts'

// Projects live on the server, in Postgres (ADR-0005), following room-layout's save queue. Saves go one at a time,
// each naming the version it started from; a failed save is retried until it lands, and a stale one stops saving until a reload.

// null while every edit is saved.
export type SaveTrouble = { message: string; reload: boolean } | null

let trouble: SaveTrouble = null
const listeners = new Set<() => void>()
export const saveTrouble = () => trouble
export function onSaveTrouble(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
function setTrouble(next: SaveTrouble) {
  trouble = next
  listeners.forEach((l) => l())
}

// The server's version of each Project this tab last loaded or saved; 0 for one not on the server yet.
const versions = new Map<string, number>()
// The latest unsaved state of each Project: null to delete it.
const pending = new Map<string, ProjectDocument | null>()
// Each duplicate not on the server yet, and the Project it is a copy of, whose Attachments are copied there as it is saved.
const copying = new Map<string, string>()
// What waits for a Project to be on the server.
const waiting = new Map<string, (() => void)[]>()

// Waits until a new Project is on the server, as until then it has no row for Attachments to belong to; or until saving stops
// for good. Whether it is there.
export async function whenSaved(id: string): Promise<boolean> {
  if (!versions.has(id) && pending.has(id) && !trouble?.reload) await new Promise<void>((done) => waiting.set(id, [...(waiting.get(id) ?? []), done]))
  return versions.has(id)
}
// Whether this tab knows of a Project with this id, even one whose delete hasn't reached the server.
export const isTaken = (id: string) => versions.has(id) || pending.has(id)

// Stored Projects get the defaults for fields added since they were saved.
export async function loadProjects(): Promise<ProjectDocument[]> {
  const response = await fetch('/api/projects')
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  const rows: { version: number; project: unknown }[] = await response.json()
  return rows.map(({ version, project }) => {
    const p = checkProject(project)
    versions.set(p.id, version)
    return p
  })
}

// `copyOf` is the Project this new one is a duplicate of.
export const saveProject = (p: ProjectDocument, copyOf?: string) => {
  pending.set(p.id, p)
  if (copyOf) copying.set(p.id, copyOf)
  flush()
}
export const deleteProject = (id: string) => {
  pending.delete(id) // so it goes last: after a duplicate just made of it, whose Attachments are copied from it
  pending.set(id, null)
  flush()
}

const RETRY = 3000 // ms
let flushing = false

async function flush() {
  if (flushing || trouble?.reload) return
  flushing = true
  while (pending.size) {
    const [id, project] = pending.entries().next().value!
    const version = versions.get(id) ?? 0
    const url = `/api/projects/${encodeURIComponent(id)}`
    let response: Response
    try {
      response = project
        ? await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, project, copyOf: copying.get(id) }) })
        : await fetch(`${url}?version=${version}`, { method: 'DELETE' })
    } catch {
      response = new Response(null, { status: 503 })
    }
    if (response.status === 409 || response.status === 400) {
      setTrouble({
        reload: true,
        message:
          response.status === 409
            ? 'Not saved: this Project was changed on another device. Reload to see the latest.'
            : `Not saved: the server refused this Project (${(await response.json().catch(() => ({}))).error ?? 'bad request'}). Reload to see what is saved.`,
      })
      for (const each of waiting.values()) each.forEach((done) => done()) // what they go on to do fails, and says so
      waiting.clear()
      break
    }
    if (!response.ok) {
      setTrouble({ reload: false, message: 'Not saved yet — retrying…' })
      await new Promise((r) => setTimeout(r, RETRY))
      continue
    }
    copying.delete(id)
    if (project) versions.set(id, (await response.json()).version)
    else versions.delete(id)
    waiting.get(id)?.forEach((done) => done())
    waiting.delete(id)
    // A newer edit made while this one was in flight stays pending for the next pass.
    if (pending.get(id) === project) pending.delete(id)
    if (!pending.size) setTrouble(null)
  }
  flushing = false
}
