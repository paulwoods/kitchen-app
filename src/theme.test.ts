import { expect, it } from 'vitest'
import css from './index.css?raw'

const NAMED = `aliceblue antiquewhite aqua aquamarine azure beige bisque black blanchedalmond blue blueviolet brown burlywood
  cadetblue chartreuse chocolate coral cornflowerblue cornsilk crimson cyan darkblue darkcyan darkgoldenrod darkgray darkgreen
  darkgrey darkkhaki darkmagenta darkolivegreen darkorange darkorchid darkred darksalmon darkseagreen darkslateblue
  darkslategray darkslategrey darkturquoise darkviolet deeppink deepskyblue dimgray dimgrey dodgerblue firebrick floralwhite
  forestgreen fuchsia gainsboro ghostwhite gold goldenrod gray green greenyellow grey honeydew hotpink indianred indigo ivory
  khaki lavender lavenderblush lawngreen lemonchiffon lightblue lightcoral lightcyan lightgoldenrodyellow lightgray lightgreen
  lightgrey lightpink lightsalmon lightseagreen lightskyblue lightslategray lightslategrey lightsteelblue lightyellow lime
  limegreen linen magenta maroon mediumaquamarine mediumblue mediumorchid mediumpurple mediumseagreen mediumslateblue
  mediumspringgreen mediumturquoise mediumvioletred midnightblue mintcream mistyrose moccasin navajowhite navy oldlace olive
  olivedrab orange orangered orchid palegoldenrod palegreen paleturquoise palevioletred papayawhip peachpuff peru pink plum
  powderblue purple rebeccapurple red rosybrown royalblue saddlebrown salmon sandybrown seagreen seashell sienna silver skyblue
  slateblue slategray slategrey snow springgreen steelblue tan teal thistle tomato turquoise violet wheat white whitesmoke
  yellow yellowgreen`.split(/\s+/)
// The lookarounds keep a variable's name, such as --red, from reading as a colour.
const LITERAL = new RegExp(`#[0-9a-f]{3,8}\\b|(?<![\\w-])(?:(?:rgba?|hsla?|hwb|(?:ok)?lab|(?:ok)?lch|color)\\(|(?:${NAMED.join('|')})(?![\\w-]))`, 'i')

// Every declaration whose value holds a colour literal; a selector is never followed by ; or }.
const literals = (rules: string) => (rules.match(/[\w-]+\s*:[^;{}]*(?=[;}])/g) ?? []).filter((d) => LITERAL.test(d.slice(d.indexOf(':'))))

// The light definitions, the dark ones, then every other rule.
const [, definitions, dark, rules] = css.replace(/\/\*.*?\*\//gs, '').match(/:root \{(.*?)\}\s*@media screen \{\s*:root\[data-theme='dark'\] \{([^{}]*)\}\s*\}(.*)/s)!

it('names every colour as a variable, except the white sheet that print forces', () => {
  // Dark defines only variables, each one that light defines too.
  const names = (block: string) => [...block.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1])
  expect(names(dark).filter((n) => !n.startsWith('--') || !names(definitions).includes(n))).toEqual([])
  const [screen, print] = rules.split('@media print')
  expect(literals(definitions + '}')).toContain('--sheet: #fff')
  expect(literals(screen)).toEqual([])
  expect(literals(print)).toEqual(['--sheet: #fff'])
})

// Every variable's value in each theme.
const variables = (block: string): Record<string, string> => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]))
const lightValues = variables(definitions)
const darkValues = variables(definitions + dark)
const value = (name: string, from = darkValues): string => from[name].replace(/^var\(--(.*)\)$/, (_, other) => value(other, from))

type Colour = [r: number, g: number, b: number]
const over = (top: Colour, under: Colour, alpha: number) => top.map((v, i) => v * alpha + under[i] * (1 - alpha)) as Colour
const parse = (name: string, from = darkValues) => {
  const [, hex, alpha = 'ff'] = value(name, from).match(/^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/)!
  return { rgb: (hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g)!).map((c) => parseInt(c, 16)) as Colour, alpha: parseInt(alpha, 16) / 255 }
}
const linear = (c: Colour) => c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4)) as Colour
const luminance = (c: Colour) => linear(c).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0)
const contrast = (a: Colour, b: Colour) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
// Distance in OKLab, where equal steps look equally different: 0.02 is just visible, 0.1 is plainly another colour.
const difference = (a: string, b: string, from = darkValues) => {
  const lab = ([r, g, b]: Colour) => {
    const [l, m, s] = [0.4122 * r + 0.5363 * g + 0.0815 * b, 0.2119 * r + 0.6807 * g + 0.1074 * b, 0.0883 * r + 0.2817 * g + 0.63 * b].map(Math.cbrt)
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s]
  }
  const [p, q] = [a, b].map((name) => lab(linear(parse(name, from).rgb)))
  return Math.hypot(...p.map((v, i) => v - q[i]))
}

// The plan's colours in dark mode, checked as they are drawn: through every wash and fade, on everything beneath them.
// What each plan colour is for, and what can be drawn beneath and over it. A colour used for both text and lines is held
// to text's contrast, except --select: its text is haloed in the sheet.
const FLOORS = ['sheet', 'plan-space-fill', 'plan-flooring-fill'] // the bare sheet, and what is washed over it
const BOXES = ['plan-cabinet-fill', 'plan-appliance-fill', 'plan-fixture-fill', 'plan-backsplash-fill']
const UTILITIES = ['plan-utility-fill', 'plan-utility-linked-fill']
const CHANGE_KINDS = ['add', 'remove', 'relocate', 'replace', 'modify']
const DRAWN: { names: string[]; least: number; on: string[]; under?: string; ghost?: true }[] = [
  { names: ['plan-dim', 'plan-label', 'plan-area-label'], least: 4.5, on: BOXES, under: 'plan-countertop-fill', ghost: true },
  { names: ['plan-space'], least: 4.5, on: [], under: 'plan-flooring-fill' },
  { names: ['plan-plumbing', 'plan-electrical', 'plan-gas', 'plan-hvac'], least: 4.5, on: UTILITIES, ghost: true },
  { names: ['plan-stroke', 'plan-load-bearing', ...CHANGE_KINDS], least: 3, on: [...BOXES, ...UTILITIES], under: 'plan-countertop-fill', ghost: true },
  { names: ['select', 'plan-cabinet', 'plan-appliance', 'plan-fixture', 'plan-countertop', 'plan-backsplash', 'plan-flooring', 'plan-corner'], least: 3, on: [...BOXES, ...UTILITIES], under: 'plan-countertop-fill' },
  { names: ['warn-fg'], least: 3, on: [...BOXES, ...UTILITIES, 'warn-bg'], under: 'plan-countertop-fill' }, // a Clearance Warning's marker
]
const OTHER = ['plan-hole', 'plan-countertop-fill', 'plan-countertop-line', 'grid-line', 'select-soft', 'warn-bg', 'tape', 'tape-ink']

it('gives every colour the plan draws with a contrast to meet', () => {
  // Only drawings are stroked and filled, so these are all the plan's colours. --change stands for each Change Kind.
  const drawn = new Set([...rules.matchAll(/(?:stroke|fill|--change):\s*var\(--([\w-]+)\)/g)].map((m) => m[1]).filter((n) => n !== 'change'))
  expect([...drawn].sort()).toEqual([...DRAWN.flatMap((d) => d.names), ...FLOORS, ...BOXES, ...UTILITIES, ...OTHER].sort())
  expect(Object.keys(darkValues).filter((n) => n.startsWith('plan-') && !drawn.has(n))).toEqual(['plan-ghost-opacity'])
})

it('tells the hole of an Oven opening from the Cabinet round it, by its fill or its outline', () => {
  for (const from of [lightValues, darkValues]) {
    const [hole, outline, fill] = ['plan-hole', 'plan-cabinet', 'plan-cabinet-fill'].map((name) => parse(name, from).rgb)
    expect(luminance(hole)).toBeLessThan(luminance(fill))
    expect(Math.max(contrast(hole, fill), contrast(hole, outline))).toBeGreaterThanOrEqual(4.5)
  }
})

it('draws a Measurement in the same black on yellow in both themes', () => {
  for (const name of ['tape', 'tape-ink']) expect(value(name)).toBe(value(name, lightValues))
  expect(contrast(parse('tape').rgb, parse('tape-ink').rgb)).toBeGreaterThanOrEqual(4.5)
})

const sheet = parse('sheet').rgb
const wash = (name: string, from = darkValues) => (under: Colour) => {
  const { rgb, alpha } = parse(name, from)
  return over(rgb, under, alpha * Number(rules.match(new RegExp(`fill: var\\(--${name}\\); fill-opacity: ([\\d.]+)`))![1]))
}
// Every floor a plan can have: the bare sheet, and each wash alone and together.
const floorsOf = (from = darkValues) => {
  const [bare, space, flooring] = [parse('sheet', from).rgb, wash('plan-space-fill', from), wash('plan-flooring-fill', from)]
  return [bare, space(bare), flooring(bare), flooring(space(bare))]
}

it('reads on the dark sheet: lines at 3:1 or more, text at 4.5:1', () => {
  expect(luminance(sheet)).toBeLessThan(0.02)
  const floors = floorsOf()
  const failures: string[] = []
  for (const { names, least, on, under, ghost } of DRAWN)
    for (const name of names) {
      const ratios = floors.flatMap((floor) => [floor, ...on.map((fill) => parse(fill).rgb)].flatMap((ground) =>
        [1, ...(ghost ? [Number(value('plan-ghost-opacity'))] : [])].flatMap((opacity) =>
          [(c: Colour) => c, ...(under ? [wash(under)] : [])].map((cover) =>
            contrast(cover(over(parse(name).rgb, floor, opacity)), cover(over(ground, floor, opacity)))))))
      if (Math.min(...ratios) < least) failures.push(`${name} ${Math.min(...ratios).toFixed(2)}`)
    }
  expect(contrast(parse('select').rgb, sheet), 'Side numbers').toBeGreaterThanOrEqual(4.5)
  expect(contrast(parse('select-soft').rgb, sheet), "a selected Opening's gap").toBeGreaterThanOrEqual(3)
  expect(failures).toEqual([])
})

it("keeps a ghost's outline at 3:1 or more in light mode, on every floor and fill with no Countertop over it", () => {
  const opacity = Number(value('plan-ghost-opacity', lightValues))
  const floors = floorsOf(lightValues)
  const fills = [...BOXES, ...UTILITIES].map((fill) => parse(fill, lightValues).rgb)
  for (const name of ['remove', 'relocate', 'replace']) {
    const drawn = (under: Colour) => over(parse(name, lightValues).rgb, under, opacity)
    // On a floor or another item's fill, then on the ghost's own fill, which fades with it.
    const ratios = [...floors, ...fills].map((ground) => contrast(drawn(ground), ground))
    for (const floor of floors) for (const fill of fills) ratios.push(contrast(drawn(floor), over(fill, floor, opacity)))
    expect(Math.min(...ratios), name).toBeGreaterThanOrEqual(3)
  }
})

it('keeps the grid visible but fainter than any line that carries meaning', () => {
  expect(contrast(parse('grid-line').rgb, sheet)).toBeGreaterThan(1.2)
  expect(contrast(parse('grid-line').rgb, sheet)).toBeLessThan(2)
})

it("keeps a Countertop's diagonal lines visible, but faint enough that a box's label reads where one crosses it", () => {
  const fill = wash('plan-countertop-fill')
  const line = parse('plan-countertop-line')
  const crossed = (under: Colour) => over(line.rgb, fill(under), line.alpha)
  for (const box of BOXES) {
    const ground = parse(box).rgb
    expect(contrast(crossed(ground), fill(ground)), box).toBeGreaterThan(1.2)
    for (const label of ['plan-dim', 'plan-label', 'plan-area-label']) expect(contrast(crossed(parse(label).rgb), crossed(ground)), `${label} on ${box}`).toBeGreaterThanOrEqual(4.5)
  }
})

it('draws a load-bearing Wall brighter than any other line, and clearly brighter than an ordinary Wall', () => {
  const bearing = luminance(parse('plan-load-bearing').rgb)
  for (const name of DRAWN.flatMap((d) => d.names).filter((n) => n !== 'plan-load-bearing')) expect(luminance(parse(name).rgb), name).toBeLessThan(bearing)
  expect(contrast(parse('plan-load-bearing').rgb, parse('plan-stroke').rgb)).toBeGreaterThan(1.66) // #000 on #333, as in light mode
})

it('tells the Change Kinds from each other, and a selection from what it marks', () => {
  const marked = DRAWN.flatMap((d) => d.names).filter((n) => n.startsWith('plan-'))
  const pairs = [
    ...CHANGE_KINDS.flatMap((a, i) => CHANGE_KINDS.slice(i + 1).map((b) => [a, b])),
    ...marked.map((n) => ['select', n]),
    ['select-soft', 'plan-stroke'], ['select-soft', 'plan-load-bearing'], // an Opening's gap, against its marks and Wall
    ['modify', 'plan-countertop'], // the lit Side
  ]
  expect(pairs.filter(([a, b]) => difference(a, b) < 0.1).map((p) => p.join(' / '))).toEqual([])
})

for (const [theme, from] of Object.entries({ light: lightValues, dark: darkValues }))
  it(`reads in the lists and controls in ${theme} mode, and never draws a Relocate as a selection`, () => {
    const text: [string, string[]][] = [
      ['ink', ['pad', 'surface', 'surface-hover', 'ok-bg', 'warn-bg', 'danger-bg', 'accent-soft']],
      ['ink-soft', ['pad', 'surface', 'surface-hover']],
      ['ink-muted', ['pad', 'surface']],
      ['placeholder', ['surface']],
      ['accent', ['surface', 'accent-soft']],
      ['accent-strong', ['surface']],
      ['on-solid', ['main', 'main-strong', 'red']],
      ['red', ['surface', 'surface-hover', 'danger-bg', 'warn-bg']],
      ['warn-fg', ['surface', 'warn-bg']],
      ...CHANGE_KINDS.filter((kind) => kind !== 'modify').map((kind): [string, string[]] => [kind, ['surface', 'sheet']]), // the Changes list too, where a Modify is in --warn-fg
    ]
    const failures = text.flatMap(([name, grounds]) => grounds.map((ground) => ({ pair: `${name} on ${ground}`, ratio: contrast(parse(name, from).rgb, parse(ground, from).rgb) }))).filter((c) => c.ratio < 4.5)
    expect(failures).toEqual([])
    for (const name of ['select', 'select-soft']) expect(contrast(parse(name, from).rgb, parse('sheet', from).rgb), name).toBeGreaterThanOrEqual(3)
    expect(contrast(parse('plan-stroke', from).rgb, parse('select-soft', from).rgb), "a window's mark in a selected Opening").toBeGreaterThan(2)
    expect(difference('relocate', 'select', from)).toBeGreaterThan(0.1)
  })
