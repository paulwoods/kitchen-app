// What things look like in the 3D Model: a color from the common words in a Finish or material.

export const STANDARD = {
  cabinet: '#ebe8df', // off-white
  appliance: '#c3c7cc', // stainless, as Fixtures are
  countertop: '#dedbd4', // light stone
  flooring: '#dcc29a', // light oak
  floor: '#cfccc6', // a Space with no Flooring
} as const

// Each word, or words alike, with its color; the first found of a list wins, so what holds another word stands before it.
type Looks = [words: string, color: string][]
const WOODS: Looks = [
  ['butcher[- ]block', '#c99a62'], ['oak', '#c9a16b'], ['maple', '#e0c08f'], ['walnut', '#6b4a34'], ['cherry', '#9a4f33'], ['hickory', '#b98a5a'],
  ['birch', '#e3cba0'], ['ash(?! gr[ae]y)', '#d8c3a0'], ['pine', '#dcb478'], ['mahogany', '#7a3b2a'], ['bamboo', '#d9b978'], ['teak', '#a9713f'], ['alder', '#c08a5c'], ['beech', '#d9b48a'],
]
const COLORS: Looks = [
  ['off[- ]?white|cream|ivory|alabaster', '#f0ebdc'], ['white', '#f7f7f5'], ['navy', '#24365a'], ['charcoal', '#43474d'], ['gr[ae]y', '#9a9da1'], ['sage', '#9caf94'], ['green', '#4d7358'],
  ['teal', '#2f7577'], ['blue', '#5579a6'], ['black', '#242424'], ['espresso', '#3d2a22'], ['brown', '#77543c'], ['beige|tan|taupe|almond', '#cdbda3'], ['yellow', '#e3c25a'],
  ['red', '#a5342e'], ['orange', '#d07c3a'], ['pink', '#dba9ae'], ['purple', '#6f5a8c'],
]
const METALS_AND_STONE: Looks = [
  ['stainless|steel', STANDARD.appliance], ['chrome', '#d5d9dd'], ['nickel', '#b8b3a8'], ['brass|gold', '#b9964f'], ['bronze', '#6a5038'], ['copper', '#b87450'], ['iron', '#3c3d40'],
  ['quartz', '#e6e3dc'], ['quartzite', '#d9d3c8'], ['marble', '#eeeef0'], ['granite', '#85807b'], ['soapstone', '#4f5657'], ['slate', '#5b6168'], ['travertine|limestone', '#d5c6aa'],
  ['concrete', '#a8a7a3'], ['terracotta', '#b8694a'], ['tile|porcelain|ceramic', '#d8d5cf'],
]
// Looked for after all of the others, whatever the order of those, so that any of them wins.
const NATURAL: Looks = [['natural(?! stone)', '#d6b88c']] // light wood, a little paler than oak

const find = (looks: Looks, text: string) => looks.find(([words]) => new RegExp(`\\b(${words})\\b`, 'i').test(text))?.[1]

// "White oak" is oak, but "Oak, painted white" is white, and so is "White quartz".
export function lookColor(text: string | undefined, standard: string): string {
  if (!text) return standard
  const order = /\b(paint|lacquer|enamel)/i.test(text) ? [COLORS, METALS_AND_STONE, WOODS] : [WOODS, COLORS, METALS_AND_STONE]
  return [...order, NATURAL].reduce<string | undefined>((found, looks) => found ?? find(looks, text), undefined) ?? standard
}

// Whether a color, as "#rrggbb", is too dark for dark details to show on.
export const isDark = (color: string) => [1, 3, 5].reduce((sum, i) => sum + parseInt(color.slice(i, i + 2), 16), 0) / 3 < 96
