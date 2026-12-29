import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createProject, renameProject } from './domain/project.ts'

// Each test gets a fresh storage module (its queue and versions are module state) and a fetch it answers by hand.
let calls: { method: string; url: string; body: { version: number; project: { name: string } } | undefined; answer: (r: Response) => void; fail: (e: Error) => void }[]
let storage: typeof import('./storage.ts')
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status })
const settle = () => vi.advanceTimersByTimeAsync(0)

beforeEach(async () => {
  calls = []
  vi.useFakeTimers()
  vi.stubGlobal('fetch', (url: string, init?: RequestInit) =>
    new Promise<Response>((answer, fail) =>
      calls.push({ method: init?.method ?? 'GET', url, body: init?.body ? JSON.parse(init.body as string) : undefined, answer, fail }),
    ),
  )
  vi.resetModules()
  storage = await import('./storage.ts')
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const p = createProject('p1', 'Kitchen')

describe('the save queue', () => {
  it('sends one save at a time, then only the latest state, naming the version the last one returned', async () => {
    storage.saveProject(p)
    storage.saveProject(renameProject(p, 'B'))
    storage.saveProject(renameProject(p, 'C'))
    expect(calls).toHaveLength(1)
    expect(calls[0].body).toMatchObject({ version: 0, project: { name: 'Kitchen' } })
    calls[0].answer(json(200, { version: 1 }))
    await settle()
    expect(calls).toHaveLength(2)
    expect(calls[1].body).toMatchObject({ version: 1, project: { name: 'C' } })
    calls[1].answer(json(200, { version: 2 }))
    await settle()
    expect(calls).toHaveLength(2)
    expect(storage.saveTrouble()).toBeNull()
  })

  it('retries a failed save every 3 seconds until it lands, then clears the trouble', async () => {
    storage.saveProject(p)
    calls[0].answer(json(500, {}))
    await settle()
    expect(storage.saveTrouble()).toEqual({ reload: false, message: 'Not saved yet — retrying…' })
    await vi.advanceTimersByTimeAsync(2999)
    expect(calls).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    calls[1].fail(new TypeError('Failed to fetch')) // a network failure retries the same way
    await vi.advanceTimersByTimeAsync(3000)
    expect(calls).toHaveLength(3)
    calls[2].answer(json(200, { version: 1 }))
    await settle()
    expect(storage.saveTrouble()).toBeNull()
  })

  it('saves a duplicate, naming the Project to copy the Attachments of, before that one is deleted', async () => {
    storage.saveProject(p)
    calls[0].answer(json(200, { version: 1 }))
    await settle()
    storage.saveProject(createProject('p2', 'Copy'), 'p1')
    storage.saveProject(renameProject(p, 'B'))
    storage.deleteProject('p1')
    calls[1].answer(json(500, {}))
    await vi.advanceTimersByTimeAsync(3000)
    expect(calls[2]).toMatchObject({ method: 'PUT', url: '/api/projects/p2', body: { version: 0, copyOf: 'p1' } })
    calls[2].answer(json(200, { version: 1 }))
    await settle()
    expect(calls[3]).toMatchObject({ method: 'DELETE', url: '/api/projects/p1?version=1' })
    calls[3].answer(new Response(null, { status: 204 }))
    await settle()
    storage.saveProject(createProject('p2', 'Edited'))
    expect(calls[4].body).not.toHaveProperty('copyOf')
  })

  it('counts the id of a Project as taken until its delete reaches the server', async () => {
    expect(storage.isTaken('p1')).toBe(false)
    storage.saveProject(p)
    expect(storage.isTaken('p1')).toBe(true)
    calls[0].answer(json(200, { version: 1 }))
    await settle()
    storage.deleteProject('p1')
    expect(storage.isTaken('p1')).toBe(true)
    calls[1].answer(new Response(null, { status: 204 }))
    await settle()
    expect(storage.isTaken('p1')).toBe(false)
  })

  it('has nothing wait for a first save that is refused', async () => {
    const saved = vi.fn()
    storage.saveProject(p)
    storage.whenSaved('p1').then(saved)
    calls[0].answer(json(400, { error: 'bad' }))
    await settle()
    expect(saved).toHaveBeenCalledTimes(1)
    storage.whenSaved('p1').then(saved)
    await settle()
    expect(saved).toHaveBeenCalledTimes(2)
  })

  it('has what needs a Project on the server wait for its first save, but no later one', async () => {
    const saved = vi.fn()
    storage.saveProject(p)
    storage.whenSaved('p1').then(saved)
    await settle()
    expect(saved).not.toHaveBeenCalled()
    calls[0].answer(json(200, { version: 1 }))
    await settle()
    expect(saved).toHaveBeenCalledTimes(1)
    storage.saveProject(renameProject(p, 'B'))
    storage.whenSaved('p1').then(saved)
    await settle()
    expect(saved).toHaveBeenCalledTimes(2)
  })

  it('a stale save asks for a reload and nothing more is sent, deletes included', async () => {
    storage.saveProject(p)
    calls[0].answer(json(409, { error: 'changed elsewhere' }))
    await settle()
    expect(storage.saveTrouble()).toMatchObject({ reload: true, message: expect.stringContaining('changed on another device') })
    storage.saveProject(renameProject(p, 'B'))
    storage.deleteProject('p1')
    await vi.advanceTimersByTimeAsync(10_000)
    expect(calls).toHaveLength(1)
  })

  it('a delete names the version and a refused one asks for a reload', async () => {
    storage.saveProject(p)
    calls[0].answer(json(200, { version: 3 }))
    await settle()
    storage.deleteProject('p1')
    expect(calls[1]).toMatchObject({ method: 'DELETE', url: '/api/projects/p1?version=3' })
    calls[1].answer(json(400, { error: 'bad request' }))
    await settle()
    expect(storage.saveTrouble()).toMatchObject({ reload: true, message: expect.stringContaining('refused this Project (bad request)') })
  })
})
