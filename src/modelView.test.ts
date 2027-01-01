import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { forgetModelView, keepModelView, readModelView } from './modelView.ts'

const FRESH = { appliances: true, lights: true, hideWalls: false }
const camera = { position: { x: 1.1, y: 2000.123456789, z: -3 }, target: { x: 0, y: 768, z: 1 / 3 } }
let stored: Map<string, string>
beforeEach(() => {
  stored = new Map()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
  })
})
afterEach(() => vi.unstubAllGlobals())

it('keeps the camera exactly, and the checkboxes, for each Project apart', () => {
  expect(readModelView('a')).toEqual(FRESH)
  keepModelView('a', { camera })
  keepModelView('a', { hideWalls: true })
  keepModelView('b', { lights: false })
  expect(readModelView('a')).toEqual({ ...FRESH, camera, hideWalls: true })
  expect(readModelView('b')).toEqual({ ...FRESH, lights: false })
})

it('forgets the camera and leaves the checkboxes, or forgets everything', () => {
  keepModelView('a', { camera, appliances: false })
  keepModelView('a', { camera: undefined })
  expect(readModelView('a')).toEqual({ ...FRESH, appliances: false })
  forgetModelView('a')
  expect(readModelView('a')).toEqual(FRESH)
})

it('passes over what it cannot use', () => {
  keepModelView('a', { camera })
  const [key] = stored.keys()
  for (const bad of ['', 'not JSON', 'null', '7', '[]', '{"camera":null}', '{"camera":{}}', '{"camera":{"position":{"x":1,"y":2,"z":3}}}',
    '{"camera":{"position":{"x":1,"y":2,"z":3},"target":{"x":1e999,"y":2,"z":3}}}', '{"camera":{"position":{"x":1,"y":"2","z":3},"target":{"x":1,"y":2,"z":3}}}', '{"appliances":"no","lights":0,"hideWalls":1}']) {
    stored.set(key, bad)
    expect(readModelView('a'), bad).toEqual(FRESH)
  }
  stored.set(key, '{"camera":{},"lights":false}')
  expect(readModelView('a')).toEqual({ ...FRESH, lights: false })
})

it('does without storage that is blocked', () => {
  const blocked = () => { throw new DOMException('Access is denied', 'SecurityError') }
  vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
  keepModelView('a', { camera })
  forgetModelView('a')
  expect(readModelView('a')).toEqual(FRESH)
})
