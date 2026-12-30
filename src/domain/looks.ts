// What things look like in the 3D Model: a color and a material from the common words in a Finish or material.

export type Material = 'paint' | 'wood' | 'butcher-block' | 'planks' | 'granite' | 'marble' | 'quartz' | 'stone' | 'tile' | 'metal' | 'chrome'

export const STANDARD = {
  cabinet: '#ebe8df', // off-white
  appliance: '#c3c7cc', // stainless, as Fixtures are
  countertop: '#dedbd4', // light stone
  backsplash: '#cdd9d6', // pale gray-green, to stand out on a Wall
  flooring: '#dcc29a', // light oak
  floor: '#cfccc6', // a Space with no Flooring
} as const

// What each kind of item is made of when its words don't say.
const USUAL = { cabinet: 'paint', appliance: 'metal', countertop: 'quartz', backsplash: 'paint', flooring: 'planks' } as const satisfies Partial<Record<keyof typeof STANDARD, Material>>

// Each word, or words alike, with its color, and its material if that is not the one of its list; the first found of a list
// wins, so what holds another word stands before it.
type Looks = [words: string, color: string, material?: Material][]
const WOODS: Looks = [
  ['butcher[- ]block', '#c99a62', 'butcher-block'], ['oak', '#c9a16b'], ['maple', '#e0c08f'], ['walnut', '#6b4a34'], ['cherry', '#9a4f33'], ['hickory', '#b98a5a'],
  ['birch', '#e3cba0'], ['ash(?! gr[ae]y)', '#d8c3a0'], ['pine', '#dcb478'], ['mahogany', '#7a3b2a'], ['bamboo', '#d9b978'], ['teak', '#a9713f'], ['alder', '#c08a5c'], ['beech', '#d9b48a'],
]
const COLORS: Looks = [
  ['off[- ]?white|cream|ivory|alabaster', '#f0ebdc'], ['white', '#f7f7f5'], ['navy', '#24365a'], ['charcoal', '#43474d'], ['gr[ae]y', '#9a9da1'], ['sage', '#9caf94'], ['green', '#4d7358'],
  ['teal', '#2f7577'], ['blue', '#5579a6'], ['black', '#242424'], ['espresso', '#3d2a22'], ['brown', '#77543c'], ['beige|tan|taupe|almond', '#cdbda3'], ['yellow', '#e3c25a'],
  ['red', '#a5342e'], ['orange', '#d07c3a'], ['pink', '#dba9ae'], ['purple', '#6f5a8c'],
]
const METALS: Looks = [
  ['stainless|steel(?! gr[ae]y| blue)', STANDARD.appliance], ['chrome', '#d5d9dd', 'chrome'], ['nickel', '#b8b3a8'], ['brass|gold', '#b9964f'], ['bronze', '#6a5038'], ['copper', '#b87450'], ['iron', '#3c3d40'],
]
const STONE: Looks = [
  ['quartz', '#e6e3dc', 'quartz'], ['quartzite', '#d9d3c8', 'marble'], ['marble', '#eeeef0', 'marble'], ['granite', '#85807b', 'granite'], ['soapstone', '#4f5657', 'stone'], ['slate(?! gr[ae]y| blue)', '#5b6168', 'stone'], ['travertine|limestone', '#d5c6aa', 'stone'],
  ['concrete', '#a8a7a3', 'stone'], ['terracotta', '#b8694a', 'tile'], ['tile|porcelain|ceramic', '#d8d5cf', 'tile'],
]
// Looked for after all of the others, whatever the order of those, so that any of them wins.
const NATURAL: Looks = [['natural(?! stone)', '#d6b88c']] // light wood, a little paler than oak

const find = (looks: Looks, text: string) => looks.find(([words]) => new RegExp(`\\b(${words})\\b`, 'i').test(text))

// The lists in the order they are looked through: "White oak" is oak, but "Oak, painted white" is white, and so is "White quartz".
const isPainted = (text: string) => /\b(paint|lacquer|enamel)/i.test(text)
const inOrder = (text: string) => [...(isPainted(text) ? [COLORS, METALS, STONE, WOODS] : [WOODS, COLORS, METALS, STONE]), NATURAL]

// The first word found, with the list it is in.
function firstFound(text = '') {
  for (const looks of inOrder(text)) {
    const found = find(looks, text)
    if (found) return { looks, words: found[0], color: found[1], material: found[2] }
  }
}

export const lookColor = (text: string | undefined, standard: string): string => firstFound(text)?.color ?? standard

// Goes by the word that gave the color. If that names only a color, it is of paint, or of a stone named anywhere, as in "Black granite", or of
// a metal named straight after it, as in "Black stainless": elsewhere a metal is only the trim, as in "White, brass knobs".
export function lookMaterial(text: string | undefined, kind: keyof typeof USUAL): Material {
  const first = firstFound(text)
  if (!text || !first) return USUAL[kind]
  if (first.looks === COLORS && isPainted(text)) return 'paint'
  if (first.looks === WOODS || first.looks === NATURAL) return kind === 'flooring' ? 'planks' : (first.material ?? 'wood')
  if (first.looks === METALS) return first.material ?? 'metal'
  if (first.looks === STONE) return first.material!
  const metal = METALS.find(([words]) => new RegExp(`\\b(${first.words})\\s+(${words})\\b`, 'i').test(text))
  return find(STONE, text)?.[2] ?? (metal ? (metal[2] ?? 'metal') : USUAL[kind])
}

// Whether a color, as "#rrggbb", is too dark for dark details to show on.
export const isDark = (color: string, below = 96) => [1, 3, 5].reduce((sum, i) => sum + parseInt(color.slice(i, i + 2), 16), 0) / 3 < below
