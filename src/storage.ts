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
// Each duplicate whose Attachments are not copied yet, and the Project to copy them from.
const copying = new Map<string, string>()
// What waits for a Project to be on the server.
const waiting = new Map<string, (() => void)[]>()

// Waits until a new Project is on the server, with its Attachments if it is a duplicate: until then it has no row for them to belong to.
export const whenSaved = (id: string) =>
  (versions.has(id) || !pending.has(id)) && !copying.has(id) ? Promise.resolve() : new Promise<void>((done) => waiting.set(id, [...(waiting.get(id) ?? []), done]))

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
    const from = copying.get(id)
    let response: Response
    try {
      response = project
        ? await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ version, project }) })
        : await fetch(`${url}?version=${version}`, { method: 'DELETE' })
      // Before the next in the queue, which may delete the Project they are copied from. If it fails, both requests are made again.
      if (project && response.ok) {
        versions.set(id, (await response.json()).version)
        if (from) response = await fetch(`${url}/attachments?${new URLSearchParams({ from })}`, { method: 'POST' })
      }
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
      break
    }
    if (!response.ok) {
      setTrouble({ reload: false, message: 'Not saved yet — retrying…' })
      await new Promise((r) => setTimeout(r, RETRY))
      continue
    }
    copying.delete(id)
    if (!project) versions.delete(id)
    waiting.get(id)?.forEach((done) => done())
    waiting.delete(id)
    // A newer edit made while this one was in flight stays pending for the next pass.
    if (pending.get(id) === project) pending.delete(id)
    if (!pending.size) setTrouble(null)
  }
  flushing = false
}
