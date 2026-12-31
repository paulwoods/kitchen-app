import { formatLength } from './length.ts'
import { boxCorner, boxName, CORNERS, frame, isEndPanel, isMolding, unframe, type Box, type Plan, type Point, type Space } from './project.ts'

// The names and widths written on a plan's Cabinets, Appliances and Fixtures: what each says and where it goes.

export const SIZE = 60 // the lettering's font size: `.lettering` in index.css
const AREA_SIZE = 106 // a Space's or Flooring's: `.area-label`
const LINE = 1.2 // a line's height, in ems
const ROW = SIZE * LINE
const GAP = 12 // between a front and the lettering on either side of it: half the front's own thickness
const JOINT = 1.5 // how far things that only touch can overlap, being placed to the nearest 1/16" of the screen's axes

// Plus Jakarta Sans' character widths, in hundredths of an em; any other character counts as a whole em.
const WIDTHS = new Map(
  Object.entries({
    17: ' ', 23: 'ijl', 25: "'", 26: 'I', 27: ',', 28: '!', 29: '.:·', 30: '()|', 31: ';', 32: '[]{}', 34: 'r', 35: '`', 37: '1', 38: 'J', 39: 'ft', 40: '"', 43: '/\\', 45: 'z', 48: '*°', 49: 'x', 50: '-?',
    51: 'Ts', 52: 'v', 53: 'L', 54: '7y', 55: 'k', 57: 'ahnu', 58: 'FZ', 60: '269X_c', 61: '+3<=>E^~', 62: '5Ye', 63: '48', 64: 'PR', 65: '$AKSV', 66: 'go', 67: 'bdpq', 69: 'B', 70: 'U', 73: '&0', 74: 'DHN',
    78: 'C', 79: '#', 80: 'w', 82: 'G', 84: 'M', 88: 'OQ', 91: 'm', 93: '@', 97: '%', 98: 'W',
  }).flatMap(([width, chars]) => [...chars].map((c) => [c, Number(width) / 100] as const)),
)
const WORD_SPACING = 0.08 // index.css adds this to every space
export const textWidth = (text: string, size: number) => [...text].reduce((sum, c) => sum + (WIDTHS.get(c) ?? 1) + (c === ' ' ? WORD_SPACING : 0), 0) * size

const [HEAD, HEAD_HALF, BESIDE] = [0.5, 0.13, 0.3] // an arrowhead's length and half its width, and the gap between a length's text and its line, in ems
const DIGIT_MIDDLE = 0.09 // how far the middle of the digits is over that of the text's line, in ems
// The paths that run from either side of a length's text to the ends of the `long` it measures, about the text's middle: the lines,
// the arrowheads, and a tick for each end. None if the text and both arrowheads don't fit.
export function dimensionPaths(long: number, text: string, size: number) {
  const [end, head, half, y] = [long / 2, HEAD * size, HEAD_HALF * size, -DIGIT_MIDDLE * size]
  const [from, to] = [textWidth(text, size) / 2 + BESIDE * size, end - head]
  if (from > to) return undefined
  return {
    lines: `M ${-to} ${y} H ${-from} M ${from} ${y} H ${to}`,
    heads: `M ${-end} ${y} l ${head} ${-half} v ${2 * half} Z M ${end} ${y} l ${-head} ${-half} v ${2 * half} Z`,
    ticks: `M ${-end} ${y - size / 3} v ${(size * 2) / 3} M ${end} ${y - size / 3} v ${(size * 2) / 3}`,
  }
}

// A rectangle about its middle, turned: a box's footprint, or the room a line of text takes.
type Rect = Pick<Box, 'position' | 'angle' | 'width' | 'depth'>
export const corners = (r: Rect): Point[] => CORNERS.map((c) => boxCorner(r, c))

// How far p is along `angle` from the plan's origin.
const along = (p: Point, angle: number) => frame({ x: 0, y: 0 }, angle, p).along
const reach = (r: Rect, angle: number) => Math.max(...corners(r).map((p) => along(p, angle)))

// Whether two rectangles share area: they do unless some side of one has the other wholly beyond it.
const overlap = (a: Rect, b: Rect) =>
  [a.angle, a.angle + 90, b.angle, b.angle + 90].every((t) => Math.min(reach(a, t), reach(b, t)) + Math.min(reach(a, t + 180), reach(b, t + 180)) > JOINT)

const within45 = (a: number, b: number) => Math.cos(((a - b) * Math.PI) / 180) > 0.7
const readable = (angle: number) => (angle > 90 && angle < 270 ? (angle + 180) % 360 : angle)

// Where a Space's or Flooring's label goes.
export const areaMiddle = (points: Point[]): Point => ({ x: points.reduce((s, q) => s + q.x, 0) / points.length, y: points.reduce((s, q) => s + q.y, 0) / points.length })
export const ceilingText = ({ ceilingHeight }: Space) => (ceilingHeight === undefined ? undefined : `Ceiling ${formatLength(ceilingHeight)}`)
// The room those labels take, as AreaShape draws them; 6% over, as a Space's is bolder.
export function areaLabels(plan: Plan): (Rect & { id: string })[] {
  const line = ({ id, points }: { id: string; points: Point[] }, text: string, down = 0) => {
    const { x, y } = areaMiddle(points)
    return { id, position: { x, y: y + down * AREA_SIZE }, angle: 0, width: textWidth(text, AREA_SIZE) * 1.06, depth: AREA_SIZE * LINE }
  }
  return [
    ...plan.flooring.map((f) => line(f, f.material)),
    ...plan.spaces.flatMap((s) => {
      const ceiling = ceilingText(s)
      return ceiling ? [line(s, s.name, -2.3), line(s, ceiling, -1.1)] : [line(s, s.name)]
    }),
  ]
}

// One line of text, centred at `position`, and the room it takes. `id` is its item's. A width inside its item `measures` that much; one after a name doesn't.
export type Lettering = Rect & { id: string; text: string; measures?: number }

// Every item but an End Panel or molding has its name in front of it, and its width just inside its front or, if it stands
// over another, after its name, unless the bottom items under it say the same. The names of a stack go from the lowest item,
// nearest the front, out; each then moves out a row at a time until it is clear of all other lettering but Wall dimensions.
// On the Change Plan, whose `marks` tell its ghosts, current items are lettered as if there were none. A ghost goes beyond
// every current item it overlaps, at whatever height.
export function lettering(plan: Plan, marks: Map<string, string> = new Map()): Lettering[] {
  const isGhost = ({ id }: { id: string }) => marks.get(id)?.split(' ').includes('ghost') ?? false
  // Current ones, then ghosts, each lowest first. Items at one height go by id, a replacement by that of what it replaced: no edit changes that, while a restored one has a new place in the plan's list.
  const key = (b: Box) => b.replaces ?? b.id
  const items: Box[] = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].filter((b) => !isEndPanel(b.kind) && !isMolding(b.kind)).sort((a, b) => Number(isGhost(a)) - Number(isGhost(b)) || a.elevation - b.elevation || (key(a) < key(b) ? -1 : 1))
  const under = new Map(items.map((b, i) => [b, items.slice(0, i).filter((o) => overlap(o, b))]))
  const text = (b: Box, facing: number, out: number, says: string): Lettering => ({
    id: b.id, text: says, position: unframe(b.position, facing, 0, out), angle: readable(facing), width: textWidth(says, SIZE), depth: ROW,
  })
  const widths = items
    .filter((b) => !under.get(b)!.length && b.kind !== 'faucet')
    .map((b) => ({ ...text(b, b.angle, Math.max(0, b.depth / 2 - GAP - ROW / 2), formatLength(b.width)), measures: b.width }))
  const taken = [...areaLabels(plan), ...widths]
  const names = new Map<Box, { name: Lettering; facing: number }>()
  for (const b of items) {
    const below = under.get(b)!
    const current = below.filter((o) => !isGhost(o))
    const bottom = (current.length ? current : below).filter((o) => !under.get(o)!.some((u) => isGhost(u) === isGhost(o)))
    const sameWidth = bottom.length > 0 && bottom.every((o) => o.width === b.width)
    const showsWidth = b.kind === 'faucet' || (below.length > 0 && !sameWidth)
    const says = showsWidth ? `${boxName(b)} ${formatLength(b.width)}` : boxName(b)
    // a Faucet has no front of its own, nor does the one that replaced it
    const facing = b.kind === 'faucet' ? (below.findLast((o) => o.elevation <= b.elevation && o.kind !== 'faucet') ?? b).angle : b.angle
    const front = facing + 90
    const starts = [b, ...below.filter((o) => within45(o.angle, facing))].map((o) => reach(o, front) + GAP)
    const past = below.map((o) => names.get(o)!).filter((n) => within45(n.facing, facing)).map((n) => reach(n.name, front))
    let out = Math.max(...starts, ...past) + ROW / 2 - along(b.position, front)
    let name = text(b, facing, out, says)
    while (taken.some((t) => (isGhost(b) || !isGhost(t)) && overlap(t, name))) name = text(b, facing, (out += ROW), says)
    names.set(b, { name, facing })
    taken.push(name)
  }
  return [...widths, ...[...names.values()].map((n) => n.name)]
}
