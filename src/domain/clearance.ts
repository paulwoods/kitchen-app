import { INCH } from './length.ts'
import { boxCorner, clamp, clip, CORNERS, frame, proposedPlan, unframe, type Box, type Point, type ProjectDocument } from './project.ts'

// Each rule's guideline, from the NKBA Kitchen Planning Guidelines; exactly at it is no warning.
export const GUIDELINES = { 'dishwasher-sink': 36 * INCH }

// Two items of the Proposed Plan too close, too far apart or in each other's way: the `rule`, the items' `ids`, the
// `measurement` to the nearest 1/16", and where its marker goes. `id`, its rule and items, tells it from every other.
export type ClearanceWarning = { id: string; rule: keyof typeof GUIDELINES; ids: [string, string]; measurement: number; at: Point }

// The shortest straight line between two boxes' footprints: its length, 0 if they overlap, and its middle. Where there
// are many, as between parallel sides, it is the middle one.
function shortestLine(a: Box, b: Box): { length: number; middle: Point } {
  // From each corner of either to the nearest point of the other.
  const lines = [[a, b], [b, a]].flatMap(([from, to]) => CORNERS.map((c) => {
    const p = boxCorner(from, c)
    const { along, across } = frame(to.position, to.angle, p)
    const q = unframe(to.position, to.angle, clamp(along, -to.width / 2, to.width / 2), clamp(across, -to.depth / 2, to.depth / 2))
    return { length: Math.hypot(p.x - q.x, p.y - q.y), middle: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } }
  }))
  // Two that cross can have no corner in each other.
  const inA = CORNERS.map((c) => frame(a.position, a.angle, boxCorner(b, c))).map(({ along, across }) => ({ x: along, y: across }))
  const crossing = clip(inA, [-a.width / 2, a.width / 2], [-a.depth / 2, a.depth / 2]).length > 0
  const least = Math.min(...lines.map((l) => l.length))
  const shortest = lines.filter((l) => l.length <= least + 0.5)
  const mid = (axis: 'x' | 'y') => {
    const all = shortest.map((l) => l.middle[axis])
    return Math.round((Math.min(...all) + Math.max(...all)) / 2) || 0 // || 0 turns -0 into 0
  }
  return { length: crossing ? 0 : Math.round(least), middle: { x: mid('x'), y: mid('y') } }
}

// A dishwasher too far from the sink nearest it.
function dishwasherWarnings(doc: ProjectDocument): ClearanceWarning[] {
  const { appliances, fixtures } = proposedPlan(doc)
  const sinks = fixtures.filter((f) => f.kind === 'sink')
  return appliances.filter((a) => a.kind === 'dishwasher').flatMap((dishwasher): ClearanceWarning[] => {
    const [nearest] = sinks.map((sink) => ({ sink, ...shortestLine(dishwasher, sink) })).sort((a, b) => a.length - b.length)
    if (!nearest || nearest.length <= GUIDELINES['dishwasher-sink']) return []
    return [{ id: `dishwasher-sink:${dishwasher.id},${nearest.sink.id}`, rule: 'dishwasher-sink', ids: [dishwasher.id, nearest.sink.id], measurement: nearest.length, at: nearest.middle }]
  })
}

// Every Clearance Warning on the Proposed Plan, accepted or not. Worked out from it, never stored, and nothing is refused.
const allWarnings = (doc: ProjectDocument): ClearanceWarning[] => dishwasherWarnings(doc)
// One is accepted at its measurement: at any other it is a warning again.
const isAccepted = (doc: ProjectDocument, w: ClearanceWarning) => doc.acceptedClearances?.[w.id] === w.measurement

// Those that show on the plan and the Overview, then those the Owner-Builder accepted.
export const clearanceWarnings = (doc: ProjectDocument) => allWarnings(doc).filter((w) => !isAccepted(doc, w))
export const acceptedClearances = (doc: ProjectDocument) => allWarnings(doc).filter((w) => isAccepted(doc, w))

// Accepts a Clearance Warning as it now measures, or takes that back; one the plan doesn't have is left alone.
export function acceptClearance(doc: ProjectDocument, id: string, accept: boolean): ProjectDocument {
  const warning = allWarnings(doc).find((w) => w.id === id)
  if (!warning) return doc
  const accepted = { ...doc.acceptedClearances }
  if (accept) accepted[id] = warning.measurement
  else delete accepted[id]
  return { ...doc, acceptedClearances: accepted }
}
