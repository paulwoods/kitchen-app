import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { importAttachments } from './attachmentStore.ts'
import { createProject } from './domain/project.ts'
import { saveProject } from './storage.ts'

// A server that has every Project saved to it, and answers each Attachment with what `answer` says.
let sent: { path: string; query: Record<string, string>; bytes: string }[]
let answer: (name: string) => Response | Promise<Response>
beforeEach(() => {
  sent = []
  answer = () => new Response('{}')
  vi.stubGlobal('fetch', async (address: string, init?: RequestInit) => {
    const url = new URL(address, 'http://x')
    if (!url.pathname.includes('/attachments')) return new Response('{"version":1}')
    if (init?.method !== 'PUT') return new Response('[]')
    const query = Object.fromEntries(url.searchParams)
    sent.push({ path: url.pathname, query, bytes: new TextDecoder().decode(init.body as Uint8Array) })
    return answer(query.name)
  })
})
afterEach(() => vi.unstubAllGlobals())

const file = (name: string, bytes = 'JVBERi0xLjQ=', size = 8) => ({ record: 'permit:pm', name, type: 'application/pdf', added: '2027-01-04T10:20:30.456Z', size, bytes })

it('adds the Attachments of a file one at a time, as they were, telling how far it is', async () => {
  saveProject(createProject('p1', 'Kitchen'))
  const steps: number[] = []
  expect(await importAttachments('p1', [file('a.pdf'), file('b.pdf')], (n) => steps.push(n, sent.length))).toEqual([])
  expect(steps).toEqual([1, 0, 2, 1])
  expect(sent.map((s) => [s.query, s.bytes])).toEqual(['a.pdf', 'b.pdf'].map((name) => [{ record: 'permit:pm', name, added: '2027-01-04T10:20:30.456Z' }, '%PDF-1.4']))
  expect(sent[0].path).toMatch(/^\/api\/projects\/p1\/attachments\/.+/)
  expect(sent[0].path).not.toBe(sent[1].path)
})

it('names each Attachment it could not add, and why, and adds the others', async () => {
  saveProject(createProject('p2', 'Kitchen'))
  answer = (name) => {
    if (name === 'big.pdf') return new Response('{"error":"it is over the limit of 10 MB"}', { status: 413 })
    if (name === 'lost.pdf') throw new TypeError('Failed to fetch')
    return new Response('{}')
  }
  expect(await importAttachments('p2', [file('torn.pdf', '%%%'), file('cut.pdf', 'JVBERi0x'), file('big.pdf'), file('lost.pdf'), file('good.pdf')], () => {})).toEqual([
    'torn.pdf (it is damaged)', 'cut.pdf (it is damaged)', 'big.pdf (it is over the limit of 10 MB)', 'lost.pdf (the server could not be reached, or did not take it)',
  ])
  expect(sent.map((s) => s.query.name)).toEqual(['big.pdf', 'lost.pdf', 'good.pdf'])
})

it('adds nothing to a Project that was not saved, as one on the server with its id is another', async () => {
  expect(await importAttachments('never-saved', [file('a.pdf')], () => {})).toEqual(['a.pdf (the Project was not saved)'])
  expect(sent).toEqual([])
})
