import { describe, expect, it } from 'vitest'
import { formatLength, parseLength } from './length.ts'

// Lengths are whole sixteenths of an inch.
describe('parseLength', () => {
  it.each([
    [`10' 4 1/2"`, 1992],
    [`124.5"`, 1992],
    [`124 1/2`, 1992],
    [`10'`, 1920],
    [`3/16"`, 3],
    [`2' 0"`, 384],
    [`36`, 576],
  ])('parses %s', (input, sixteenths) => {
    expect(parseLength(input)).toBe(sixteenths)
  })

  it.each([``, `abc`, `10' x"`, `-5"`, `1/0"`, `0`, `"`, `'`, `1/64"`, '9'.repeat(400)])('rejects %s', (input) => {
    expect(parseLength(input)).toBeNull()
  })
})

describe('formatLength shows inches to 1/16", like a tape measure', () => {
  it.each([
    [1992, `124 1/2"`],
    [1920, `120"`],
    [3, `3/16"`],
    [588, `36 3/4"`],
    [0, `0"`],
  ])('formats %i as %s', (sixteenths, text) => {
    expect(formatLength(sixteenths)).toBe(text)
  })
})

describe('parsing heights off the floor', () => {
  it('accepts zero when asked to', () => {
    expect(parseLength('0', 0)).toBe(0)
    expect(parseLength('0"', 0)).toBe(0)
    expect(parseLength('0')).toBeNull()
  })

  it('never reads a blank as a zero height', () => {
    expect(parseLength('', 0)).toBeNull()
    expect(parseLength('"', 0)).toBeNull()
  })
})
