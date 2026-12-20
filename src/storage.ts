import type { ProjectDocument } from './domain/project.ts'
import { checkProject } from './domain/projectFile.ts'

// Projects live on the server, in Postgres (ADR-0005). Each save names the version it started from.
// ponytail: a failed save only rejects; retry and conflict handling come later (#40).

// The server's version of each Project this tab last loaded or saved; 0 for one not on the server yet.
const versions = new Map<string, number>()

async function ok(response: Response) {
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  return response
}

// Stored Projects get the defaults for fields added since they were saved.
export async function loadProjects(): Promise<ProjectDocument[]> {
  const rows: { version: number; project: unknown }[] = await (await ok(await fetch('/api/projects'))).json()
  return rows.map(({ version, project }) => {
    const p = checkProject(project)
    versions.set(p.id, version)
    return p
  })
}

// Saves and deletes go one at a time, so each names the version the one before it returned.
let queue: Promise<unknown> = Promise.resolve()
const enqueue = <T>(op: () => Promise<T>): Promise<T> => {
  const next = queue.catch(() => {}).then(op)
  queue = next
  return next
}

export const saveProject = (p: ProjectDocument) =>
  enqueue(async () => {
    const response = await ok(await fetch(`/api/projects/${encodeURIComponent(p.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version: versions.get(p.id) ?? 0, project: p }),
    }))
    versions.set(p.id, (await response.json()).version)
  })

export const deleteProject = (id: string) =>
  enqueue(async () => {
    await ok(await fetch(`/api/projects/${encodeURIComponent(id)}?version=${versions.get(id) ?? 0}`, { method: 'DELETE' }))
    versions.delete(id)
  })
