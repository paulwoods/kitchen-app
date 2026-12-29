import { useEffect, useSyncExternalStore } from 'react'
import type { Attachment } from './domain/attachments.ts'
import type { FileAttachment } from './domain/projectFile.ts'
import { newId } from './id.ts'
import { Refusal, toUpload } from './photo.ts'
import { whenSaved } from './storage.ts'

// The Attachments of each Project, as the server has them (ADR-0006). They are no part of the Project document, so Undo
// never touches them. They are kept here, not in a screen, so that uploads go on when another screen is opened.

// A file on its way to the server; with an `error`, one that isn't. `retry`: it may work if tried again.
export type Upload = { id: string; record: string; file: File; error?: string; retry?: boolean }
// `list` is missing until it is loaded, and `trouble` says why it couldn't be.
type Held = { list?: Attachment[]; trouble?: string; uploads: Upload[] }

const NONE: Held = { uploads: [] }
const held = new Map<string, Held>()
const listeners = new Set<() => void>()
const of = (project: string) => held.get(project) ?? NONE
function set(project: string, change: Partial<Held>) {
  held.set(project, { ...of(project), ...change })
  listeners.forEach((l) => l())
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

const address = (project: string, id?: string) => `/api/projects/${encodeURIComponent(project)}/attachments${id ? `/${encodeURIComponent(id)}` : ''}`
export const attachmentAddress = (project: string, a: Attachment) => address(project, a.id)

export async function fetchAttachments(project: string): Promise<Attachment[]> {
  await whenSaved(project)
  const response = await fetch(address(project))
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  return response.json()
}

// Drops what is held of a deleted Project, as an Import may bring it back under the same id.
export function forgetAttachments(project: string) {
  held.delete(project)
  listeners.forEach((l) => l())
}

let edits = 0 // made on the server from here
const loading = new Set<string>()
export async function loadAttachments(project: string) {
  if (loading.has(project)) return // each button on a screen asks
  loading.add(project)
  try {
    let [before, list]: [number, Attachment[]] = [edits, await fetchAttachments(project)]
    while (before !== edits) [before, list] = [edits, await fetchAttachments(project)] // one landed meanwhile, so this may be from before it
    set(project, { list, trouble: undefined })
  } catch (e) {
    set(project, { trouble: `Could not load the Attachments: ${e instanceof Error ? e.message : e}.` })
  }
  loading.delete(project)
}

// A Project's Attachments and uploads, loaded again as each screen opens.
export function useAttachments(project: string): Held {
  useEffect(() => {
    loadAttachments(project)
  }, [project])
  return useSyncExternalStore(subscribe, () => of(project))
}

// Files are read and sent one at a time, as each is held in memory whole here and on the server.
let queue = Promise.resolve()
export function addAttachments(project: string, record: string, files: File[]) {
  const uploads = files.map((file): Upload => ({ id: newId(), record, file }))
  set(project, { uploads: [...of(project).uploads, ...uploads] })
  for (const u of uploads) queue = queue.then(() => upload(project, u))
}
export function retryUpload(project: string, { id, record, file }: Upload) {
  const again: Upload = { id, record, file }
  set(project, { uploads: of(project).uploads.map((u) => (u.id === id ? again : u)) })
  queue = queue.then(() => upload(project, again))
}
export const dismissUpload = (project: string, id: string) => set(project, { uploads: of(project).uploads.filter((u) => u.id !== id) })

const why = (e: unknown) => (e instanceof Refusal ? e.message : 'the server could not be reached, or did not take it')

// Adds an Attachment on the server and to the list here. One with no `added` is added now.
async function put(project: string, id: string, about: { record: string; name: string; added?: string }, body: BodyInit) {
  const response = await fetch(`${address(project, id)}?${new URLSearchParams(about)}`, { method: 'PUT', body })
  if (response.status === 413 || response.status === 415) throw new Refusal((await response.json()).error)
  if (!response.ok) throw new Error(`the server answered ${response.status}`)
  const added: Attachment = await response.json()
  edits++
  const { list } = of(project)
  if (list) set(project, { list: [...list.filter((a) => a.id !== id), added] })
  else loadAttachments(project)
}

// Whether any are still on their way to a Project, and a wait until none are.
export const isAdding = (project: string) => of(project).uploads.some((u) => !u.error)
export const whenAdded = () => queue

async function upload(project: string, { id, record, file }: Upload) {
  try {
    const body = await toUpload(file)
    await whenSaved(project)
    await put(project, id, { record, name: file.name.trim() || 'Untitled' }, body)
    dismissUpload(project, id)
  } catch (e) {
    const error = { error: why(e), retry: !(e instanceof Refusal) }
    set(project, { uploads: of(project).uploads.map((u) => (u.id === id ? { ...u, ...error } : u)) })
  }
}

// Adds the Attachments of an imported file to its Project, once that is saved, and returns each it couldn't, with why.
// `onStep` is told the number of each as it starts.
export function importAttachments(project: string, attachments: FileAttachment[], onStep: (n: number) => void): Promise<string[]> {
  const missing: string[] = []
  attachments.forEach(({ record, name, added, size, bytes }, i) => {
    queue = queue.then(async () => {
      onStep(i + 1)
      try {
        // One on the server with its id is another, saved from elsewhere.
        if (!(await whenSaved(project))) throw new Refusal('the Project was not saved')
        await put(project, newId(), { record, name, added }, fromBase64(bytes, size))
      } catch (e) {
        missing.push(`${name} (${why(e)})`)
      }
    })
  })
  return queue.then(() => missing)
}

function fromBase64(text: string, size: number) {
  let bytes: Uint8Array<ArrayBuffer> | undefined
  try {
    bytes = Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
  } catch {
    // not base64
  }
  if (bytes?.length !== size) throw new Refusal('it is damaged')
  return bytes
}

// The Attachments `all` of a Project with their bytes, for its export.
export async function readAttachments(project: string, all: Attachment[], onStep: (n: number) => void, signal: AbortSignal): Promise<FileAttachment[]> {
  const read: FileAttachment[] = []
  for (const a of all) {
    onStep(read.length + 1)
    const response = await fetch(attachmentAddress(project, a), { signal })
    if (!response.ok) throw new Error(`the server answered ${response.status}`)
    read.push({ record: a.record, name: a.name, type: a.type, added: a.added, size: a.size, bytes: await toBase64(await response.blob()) })
  }
  return read
}

const toBase64 = (blob: Blob) =>
  new Promise<string>((done, fail) => {
    const reader = new FileReader()
    reader.onload = () => done((reader.result as string).split(',')[1] ?? '')
    reader.onerror = () => fail(reader.error)
    reader.readAsDataURL(blob)
  })

const rename = (project: string, id: string, from: string, to: string) =>
  set(project, { list: of(project).list?.map((a) => (a.id === id && a.name === from ? { ...a, name: to } : a)) })
// Whether it was renamed: if not, the old name is put back, unless there is a newer one. One at a time, so the last one typed is the last one saved.
let renames = Promise.resolve(true)
export function renameAttachment(project: string, a: Attachment, name: string): Promise<boolean> {
  rename(project, a.id, a.name, name)
  return (renames = renames.then(async () => {
    const response = await fetch(address(project, a.id), { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }).catch(() => undefined)
    if (response?.ok) edits++
    else rename(project, a.id, name, a.name)
    return !!response?.ok
  }))
}

// Whether it was deleted, which is for good.
export async function deleteAttachment(project: string, id: string): Promise<boolean> {
  const response = await fetch(address(project, id), { method: 'DELETE' }).catch(() => undefined)
  if (!response?.ok) return false
  edits++
  set(project, { list: of(project).list?.filter((a) => a.id !== id) })
  return true
}
