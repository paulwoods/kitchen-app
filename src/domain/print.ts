import { FOOT } from './length.ts'
import { openingWall } from './changes.ts'
import { areaLabels, corners, lettering } from './lettering.ts'
import { DOOR_TYPES, isMolding, moldingOutline, wallEnd, wallPoint, type Door, type Plan } from './project.ts'

// Architectural scales, largest first: a plan prints at the first that fits the page.
const SCALES = [
  { label: `1/2" = 1'-0"`, inchesPerFoot: 0.5 },
  { label: `1/4" = 1'-0"`, inchesPerFoot: 0.25 },
  { label: `1/8" = 1'-0"`, inchesPerFoot: 0.125 },
  { label: `1/16" = 1'-0"`, inchesPerFoot: 0.0625 },
]
// ponytail: Letter less 1/2" margins, the drawing's share of it (the title, scale line and legend take about 1.3" above
// it); take the paper size from the user if A4 or tabloid matter.
const PAGES = { landscape: { w: 10, h: 6 }, portrait: { w: 7.5, h: 8.5 } }
type Orientation = keyof typeof PAGES
const MARGIN = 0.5 // inches of paper round the plan, for the dimensions outside its Walls
// The 30' x 20' sheet an empty plan opens on, and prints.
export const HOME_VIEW = { x: 0, y: 0, w: 30 * FOOT, h: 20 * FOOT }

// The corners a door swings or slides out to, along its Opening and across its Wall. (A Barn door on its Wall's face is
// well within the margin.)
function doorReach({ doorType, hinge, side, width }: Door): [along: number, across: number][] {
  if (DOOR_TYPES[doorType].slides) return [[hinge === 'start' ? -width : 2 * width, 0]]
  const out = doorType === 'swing' ? [side * width] : doorType === 'saloon' ? [width / 2, -width / 2] : [(side * width) / 2]
  return out.flatMap((across) => [[0, across], [width, across]] as [number, number][])
}

// How far a plan reaches: the points of what is drawn on it, and the corners of its lettering. `marks` are the Change
// Plan's, which its lettering depends on.
function extent(plan: Plan, marks?: Map<string, string>) {
  // A Cabinet, Appliance or Fixture by the circle it turns in, whatever its angle (Openings sit in their Walls, but
  // a door swings out of one). A molding is too long for that: it goes by its outline.
  const boxes = [...plan.cabinets.filter((c) => !isMolding(c.kind)), ...plan.appliances, ...plan.fixtures].flatMap(({ position: { x, y }, width, depth }) => {
    const r = Math.hypot(width, depth) / 2
    return [{ x: x - r, y: y - r }, { x: x + r, y: y + r }]
  })
  const doors = plan.openings.flatMap((o) => {
    const w = openingWall(plan, o)
    return o.kind === 'door' && w ? doorReach(o).map(([along, across]) => wallPoint(w, o.offset + along, across)) : []
  })
  const points = [
    ...plan.walls.flatMap((w) => [w.start, wallEnd(w)]),
    ...[...plan.spaces, ...plan.flooring, ...plan.countertops].flatMap((a) => a.points),
    ...plan.utilityPoints.map((u) => u.position),
    ...boxes,
    ...plan.cabinets.filter((c) => isMolding(c.kind)).flatMap(moldingOutline),
    ...doors,
  ]
  return { points, text: lettering(plan, marks).flatMap(corners) }
}

const OPENING_MARGIN = 2 * FOOT
const MIN_OPENING = { w: 15 * FOOT, h: 10 * FOOT }
// The part of a plan its screen opens on, and Reset view goes back to: all of it, labels too, centered with a margin.
export function openingView(plan: Plan, marks?: Map<string, string>): typeof HOME_VIEW {
  const { points, text } = extent(plan, marks)
  if (!points.length) return HOME_VIEW
  const span = (values: number[], least: number) => {
    const [from, to] = [Math.min(...values), Math.max(...values)]
    const size = Math.max(to - from + 2 * OPENING_MARGIN, least)
    return [(from + to - size) / 2, size]
  }
  const all = [...points, ...text, ...areaLabels(plan).flatMap(corners)]
  const [x, w] = span(all.map((p) => p.x), MIN_OPENING.w)
  const [y, h] = span(all.map((p) => p.y), MIN_OPENING.h)
  return { x, y, w, h }
}

// The part of a plan to print, framed with a margin, the scale it prints at, its size on paper in inches, and which way
// the page turns: landscape, unless portrait prints the plan at a larger scale.
export function printLayout(plan: Plan, marks?: Map<string, string>) {
  const { points, text } = extent(plan, marks)
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  // Names may run into the margin, but not off the paper.
  const textXs = text.map((p) => p.x)
  const textYs = text.map((p) => p.y)
  // ponytail: a plan too big for 1/16" still prints at it and overflows the page; add smaller scales if one ever does.
  const layouts = SCALES.flatMap((scale) => (['landscape', 'portrait'] as const).map((orientation: Orientation) => {
    const m = (MARGIN / scale.inchesPerFoot) * FOOT
    const x = Math.min(Math.min(...xs) - m, ...textXs)
    const y = Math.min(Math.min(...ys) - m, ...textYs)
    const view = points.length ? { x, y, w: Math.max(Math.max(...xs) + m, ...textXs) - x, h: Math.max(Math.max(...ys) + m, ...textYs) - y } : HOME_VIEW
    return { view, scale, orientation, paper: { w: (view.w / FOOT) * scale.inchesPerFoot, h: (view.h / FOOT) * scale.inchesPerFoot } }
  }))
  const fits = (l: (typeof layouts)[number]) => l.paper.w <= PAGES[l.orientation].w && l.paper.h <= PAGES[l.orientation].h
  return layouts.find(fits) ?? layouts.findLast((l) => l.orientation === 'landscape')!
}

const CSS_PX_PER_INCH = 96
// Plan units per CSS pixel of a plan laid out for paper.
export const paperUnitsPerPixel = ({ view, paper }: ReturnType<typeof printLayout>) => view.w / (paper.w * CSS_PX_PER_INCH)
