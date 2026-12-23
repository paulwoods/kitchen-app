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

it('names every colour as a variable, except the white sheet that print forces', () => {
  // The light definitions, then the dark ones: only variables, each one that light defines too.
  const [, definitions, dark, rules] = css.replace(/\/\*.*?\*\//gs, '').match(/:root \{(.*?)\}\s*@media screen \{\s*:root\[data-theme='dark'\] \{([^{}]*)\}\s*\}(.*)/s)!
  const names = (block: string) => [...block.matchAll(/([\w-]+)\s*:/g)].map((m) => m[1])
  expect(names(dark).filter((n) => !n.startsWith('--') || !names(definitions).includes(n))).toEqual([])
  const [screen, print] = rules.split('@media print')
  expect(literals(definitions + '}')).toContain('--sheet: #fff')
  expect(literals(screen)).toEqual([])
  expect(literals(print)).toEqual(['--sheet: #fff'])
})
