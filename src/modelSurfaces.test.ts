import { BoxGeometry, Vector3 } from 'three'
import { expect, it } from 'vitest'
import { layPattern, surface, surroundings } from './modelSurfaces.ts'

const UP = new Vector3(0, 1, 0)

it('lays a pattern at its real size, whatever the size of the item, with its grain the way asked for', () => {
  for (const size of [new Vector3(192, 480, 12), new Vector3(576, 480, 12)]) {
    const geometry = new BoxGeometry(1, 1, 1).toNonIndexed()
    layPattern(geometry, UP, size)
    const [at, uv, normal] = ['position', 'uv', 'normal'].map((name) => geometry.getAttribute(name))
    const front = Array.from({ length: at.count }, (_, i) => i).filter((i) => normal.getZ(i) > 0.9)
    const span = (values: number[]) => Math.max(...values) - Math.min(...values)
    expect(span(front.map((i) => uv.getX(i)))).toBeCloseTo(size.x, 3) // across the grain
    expect(span(front.map((i) => uv.getY(i)))).toBeCloseTo(size.y, 3) // and along it
  }
})

it('makes the same pattern every time, and none for paint', () => {
  const around = surroundings()
  const pattern = () => (surface('quartz', '#e6e3dc', around).map!.image as { data: Uint8Array }).data
  expect(pattern()).toEqual(pattern())
  expect(new Set(pattern()).size).toBeGreaterThan(4)
  expect(surface('paint', '#223154', around).map).toBeNull()
})
