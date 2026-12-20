import { FOOT } from './length.ts'
import { wallEnd, type Plan } from './project.ts'

// Architectural scales, largest first: a plan prints at the first that fits the page.
const SCALES = [
  { label: `1/2" = 1'-0"`, inchesPerFoot: 0.5 },
  { label: `1/4" = 1'-0"`, inchesPerFoot: 0.25 },
  { label: `1/8" = 1'-0"`, inchesPerFoot: 0.125 },
  { label: `1/16" = 1'-0"`, inchesPerFoot: 0.0625 },
]
// ponytail: landscape Letter less 1/2" margins, the drawing's share of it; take the page size from the user if A4 or tabloid matter.
const PAGE = { w: 10, h: 6.5 }
const MARGIN = 0.5 // inches of paper round the plan, for the dimensions outside its Walls
// The 30' x 20' sheet the plan editor opens on, and an empty plan prints.
export const HOME_VIEW = { x: 0, y: 0, w: 30 * FOOT, h: 20 * FOOT }

// The part of a plan to print, framed with a margin, the scale it prints at and its size on paper, in inches.
export function printLayout(plan: Plan) {
  // A Cabinet, Appliance or Fixture by the circle it turns in, whatever its angle (Openings sit in their Walls).
  const boxes = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].flatMap(({ position: { x, y }, width, depth }) => {
    const r = Math.hypot(width, depth) / 2
    return [{ x: x - r, y: y - r }, { x: x + r, y: y + r }]
  })
  const points = [
    ...plan.walls.flatMap((w) => [w.start, wallEnd(w)]),
    ...[...plan.spaces, ...plan.flooring, ...plan.countertops].flatMap((a) => a.points),
    ...plan.utilityPoints.map((u) => u.position),
    ...boxes,
  ]
  const xs = points.map((p) => p.x)
  const ys = points.map((p) => p.y)
  // ponytail: a plan too big for 1/16" still prints at it and overflows the page; add smaller scales if one ever does.
  const layouts = SCALES.map((scale) => {
    const m = (MARGIN / scale.inchesPerFoot) * FOOT
    const x = Math.min(...xs) - m
    const y = Math.min(...ys) - m
    const view = points.length ? { x, y, w: Math.max(...xs) + m - x, h: Math.max(...ys) + m - y } : HOME_VIEW
    return { view, scale, paper: { w: (view.w / FOOT) * scale.inchesPerFoot, h: (view.h / FOOT) * scale.inchesPerFoot } }
  })
  return layouts.find((l) => l.paper.w <= PAGE.w && l.paper.h <= PAGE.h) ?? layouts.at(-1)!
}
