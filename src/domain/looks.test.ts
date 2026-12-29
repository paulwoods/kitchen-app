import { describe, expect, it } from 'vitest'
import { lookColor, STANDARD } from './looks.ts'

const look = (words?: string) => lookColor(words, 'standard')

describe('the color of a Finish or material', () => {
  it('comes from the common words in it, whatever their case', () => {
    expect(look('navy')).not.toBe('standard')
    expect(look('Painted navy blue')).toBe(look('navy'))
    expect(look('Painted navy blue')).not.toBe(look('blue'))
    expect(look('Grey')).toBe(look('gray'))
    expect(look('Stainless steel')).toBe(look('stainless'))
    expect(look('Butcher block')).not.toBe('standard')
  })

  it('is different for each', () => {
    const words = ['white', 'navy', 'gray', 'green', 'black', 'blue', 'oak', 'maple', 'walnut', 'cherry', 'stainless', 'brass', 'quartz', 'marble', 'granite', 'butcher block']
    expect(new Set(words.map(look)).size).toBe(words.length)
  })

  it('goes by the wood in "White oak" and "Black walnut", unless it is painted', () => {
    expect(look('White oak')).toBe(look('oak'))
    expect(look('black walnut')).toBe(look('walnut'))
    expect(look('Oak, painted white')).toBe(look('white'))
    expect(look('Navy paint over maple')).toBe(look('navy'))
    expect(look('White lacquer on maple')).toBe(look('white'))
    expect(look('Unpainted oak')).toBe(look('oak'))
    expect(look('Ash gray')).toBe(look('gray'))
    expect(look('Butcher-block')).toBe(look('butcher block'))
  })

  it("goes by a stone's own color when it says one", () => {
    expect(look('Black granite')).toBe(look('black'))
    expect(look('White quartz')).toBe(look('white'))
  })

  it('is light wood for "Natural", unless a more specific word is there', () => {
    for (const words of ['Natural', 'natural', 'NATURAL', 'Natural finish']) expect(look(words)).toBe('#d6b88c')
    expect(look('Natural oak')).toBe(look('oak'))
    expect(look('Natural walnut')).toBe(look('walnut'))
    expect(look('Natural white')).toBe(look('white'))
    expect(look('Natural stone, granite')).toBe(look('granite'))
    expect(look('Natural stone')).toBe('standard')
    expect(look('Naturally')).toBe('standard')
  })

  it('is the standard one when blank or unknown, and for a word that only holds another', () => {
    for (const words of [undefined, '', '  ', 'Haven Harbor', 'blackberry', 'soaked']) expect(look(words)).toBe('standard')
    expect(lookColor(undefined, STANDARD.cabinet)).toBe(STANDARD.cabinet)
  })
})
