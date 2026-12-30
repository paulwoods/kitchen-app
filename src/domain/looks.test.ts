import { describe, expect, it } from 'vitest'
import { lookColor, lookMaterial, STANDARD } from './looks.ts'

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

describe('the material of a Finish or material', () => {
  const kinds = ['cabinet', 'appliance', 'countertop', 'flooring'] as const
  const each = (words?: string) => kinds.map((kind) => lookMaterial(words, kind))
  const usual = ['paint', 'metal', 'quartz', 'planks']

  it('comes from the same words as the color', () => {
    expect(lookMaterial('White oak', 'cabinet')).toBe('wood')
    expect(lookMaterial('Oak, painted white', 'cabinet')).toBe('paint')
    expect(lookMaterial('Black granite', 'countertop')).toBe('granite')
    expect(lookMaterial('Unpainted oak', 'cabinet')).toBe('wood')
    expect(lookMaterial('Oak and brass', 'cabinet')).toBe('wood')
    expect(lookMaterial('White lacquer on steel', 'appliance')).toBe('paint')
  })

  it.each([
    ['Butcher block', 'butcher-block'], ['Natural', 'wood'], ['Granite', 'granite'], ['White marble', 'marble'], ['Quartzite', 'marble'], ['White quartz', 'quartz'],
    ['Soapstone', 'stone'], ['Concrete', 'stone'], ['Tile', 'tile'], ['White porcelain', 'tile'], ['Ceramic', 'tile'], ['Terracotta', 'tile'],
    ['Stainless steel', 'metal'], ['Black stainless', 'metal'], ['Brass', 'metal'], ['Chrome', 'chrome'],
  ])('is known for %s', (words, material) => expect(lookMaterial(words, 'countertop')).toBe(material))

  it('is planks for wood and vinyl Flooring', () => {
    for (const words of ['Walnut', 'White oak', 'Natural', 'Butcher block', 'Vinyl', 'Gray vinyl']) expect(lookMaterial(words, 'flooring')).toBe('planks')
    expect(lookMaterial('Porcelain tile', 'flooring')).toBe('tile')
  })

  it('is the usual one for the kind of item when blank, unknown, or only a color', () => {
    for (const words of [undefined, '', '  ', 'Haven Harbor', 'soaked', 'Navy', 'white', 'Ash gray', 'Slate gray', 'Steel blue', 'Natural stone', 'Natural white']) expect(each(words)).toEqual(usual)
  })

  it('is not that of a metal that only trims it', () => {
    for (const words of ['White, brass knobs', 'Navy blue with gold hardware']) expect(lookMaterial(words, 'cabinet')).toBe('paint')
    expect(lookMaterial('White quartz with gold veins', 'countertop')).toBe('quartz')
    expect(lookMaterial('White marble, gold veining', 'countertop')).toBe('marble')
    expect(lookMaterial('White tile, steel trim', 'flooring')).toBe('tile')
    expect(lookMaterial('Brushed black stainless steel', 'cabinet')).toBe('metal')
  })

  it('is paint wherever the words say paint and its color', () => {
    expect(each('Painted navy blue')).toEqual(['paint', 'paint', 'paint', 'paint'])
    expect(each('Painted')).toEqual(usual) // its color is the usual one too
    expect(each('Painted oak')).toEqual(['wood', 'wood', 'wood', 'planks']) // as its color is that of oak
  })
})
