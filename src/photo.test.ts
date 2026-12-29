import { expect, it } from 'vitest'
import { shrunk } from './photo.ts'

it('shrinks a photo to 2,560 pixels on its long side, and never enlarges one', () => {
  expect(shrunk(5120, 2880)).toEqual([2560, 1440])
  expect(shrunk(3024, 4032)).toEqual([1920, 2560])
  expect(shrunk(2560, 1000)).toEqual([2560, 1000])
  expect(shrunk(800, 600)).toEqual([800, 600])
  expect(shrunk(100_000, 1)).toEqual([2560, 1])
})
