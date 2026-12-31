import { drawnPlan, openingWall, type DrawnPlan, type PlanScreen } from './changes.ts'
import { formatLength, INCH } from './length.ts'
import { lettering, type Lettering } from './lettering.ts'
import { itemOf, measurable, type ItemRef } from './measurements.ts'
import { frame, snap, unframe, wallHeightText, wallPoint, type Plan, type Point, type ProjectDocument, type Wall } from './project.ts'

// The lengths displayed on a plan's Walls, Openings, Cabinets, Appliances and Fixtures, and where the Owner-Builder has moved them.

// Where a length was moved to on one plan page: `off` that far out from one face of its item, the front of a Cabinet, Appliance or
// Fixture being `side` 1. Inside one of those, it is that far in from the front, as less than 0. One in its usual place has none.
type Place = { side: 1 | -1; off: number }
export type MovedLength = Place & { page: PlanScreen; on: ItemRef }

// A length as it is displayed, `id` being its item's as drawn: along `angle` through the item's `middle`, which is `depth` deep. How far
// across that it usually is depends, for one `beside` a Wall, on how many plan units a screen pixel is.
export type DisplayedLength = { id: string; text: string; middle: Point; angle: number; long: number; depth: number; beside: boolean; usual: (upp: number) => number }
// One that was moved, and how far across it is now.
export type DrawnLength = DisplayedLength & { across: number }

export const BESIDE = 12 // how far a length is off its Wall's face, in screen pixels
export const wallLengthText = (w: Wall) => `${formatLength(w.length)}${w.height === undefined ? '' : ` · ${wallHeightText(w.height)} high`}`

// Every length a plan displays, but for the widths that come after a name. `written` is the plan's lettering.
export function displayedLengths(plan: Plan, written: Lettering[]): DisplayedLength[] {
  const boxes = new Map([...plan.cabinets, ...plan.appliances, ...plan.fixtures].map((b) => [b.id, b]))
  const beside = (w: Wall, id: string, text: string, from: number, long: number, side: 1 | -1): DisplayedLength =>
    ({ id, text, middle: wallPoint(w, from + long / 2), angle: w.angle, long, depth: w.thickness, beside: true, usual: (upp) => side * (w.thickness / 2 + BESIDE * upp) })
  return [
    ...plan.walls.map((w) => beside(w, w.id, wallLengthText(w), 0, w.length, -1)),
    ...plan.openings.flatMap((o) => {
      const w = openingWall(plan, o)
      return w ? [beside(w, o.id, formatLength(o.width), o.offset, o.width, 1)] : []
    }),
    ...written.flatMap(({ id, text, position, measures }) => {
      if (measures === undefined) return []
      const { position: middle, angle, depth } = boxes.get(id)!
      const { across } = frame(middle, angle, position)
      return [{ id, text, middle, angle, long: measures, depth, beside: false, usual: () => across }]
    }),
  ]
}

const acrossAt = ({ depth }: DisplayedLength, { side, off }: Place) => side * (depth / 2 + Math.max(off, -depth)) // one inside stays so in a shallower item
// The place nearest to so far across, in whole inches from the face; never within a Wall.
function placeAt({ depth, beside }: DisplayedLength, across: number): Place {
  const side = across > (beside ? 0 : -depth / 2) ? 1 : -1
  const least = beside || side < 0 ? 0 : -Math.floor(depth / INCH) * INCH
  return { side, off: Math.max(snap(side * across - depth / 2), least) }
}
export const lengthAt = ({ middle, angle }: DisplayedLength, across: number, along = 0) => unframe(middle, angle, along, across)

// Where each length moved on a page is now, found as a Measurement's end is. One not displayed is kept but left out.
export function movedLengths(doc: ProjectDocument, page: PlanScreen, { plan, marks }: Pick<DrawnPlan, 'plan' | 'marks'> = drawnPlan(doc, page)): DrawnLength[] {
  const moved = (doc.movedLengths ?? []).filter((m) => m.page === page)
  if (!moved.length) return []
  const items = measurable({ plan, marks })
  const placed = moved.map((m) => ({ m, item: itemOf(items, m.on)?.ref }))
  return displayedLengths(plan, lettering(plan, marks)).flatMap((l) => {
    // An item and its ghost have one each, which can come to the same item: then its own kind's goes first.
    const its = placed.filter(({ item }) => item?.id === l.id)
    const place = its.find(({ m, item }) => !m.on.of === !item!.of) ?? its[0]
    return place ? [{ ...l, across: acrossAt(l, place.m) }] : []
  })
}

// The length of the item drawn as `id` dragged by a pointer that went `from` one point `to` another: square to its side only, in whole
// inches from the item, and back to its usual place within `reach`.
export function dragLength(doc: ProjectDocument, page: PlanScreen, id: string, from: Point, to: Point, upp: number, reach: number): ProjectDocument {
  const { plan, marks } = drawnPlan(doc, page)
  const length = displayedLengths(plan, lettering(plan, marks)).find((l) => l.id === id)
  if (!length) return doc
  const usual = length.usual(upp)
  const was = movedLengths(doc, page, { plan, marks }).find((l) => l.id === id)?.across
  const pulled = (was ?? usual) + frame(from, length.angle, to).across
  const place = placeAt(length, pulled)
  const isBack = Math.abs(pulled - usual) <= reach || Math.abs(acrossAt(length, place) - usual) < 0.01 // zoomed in, it can round to its usual place from beyond reach
  const old = was === undefined ? undefined : placeAt(length, was)
  if (old ? old.side === place.side && old.off === place.off : isBack) return doc // one that is not moved stays, even within reach
  const items = measurable({ plan, marks })
  const { movedLengths: all = [], ...rest } = doc
  const others = all.filter((m) => m.page !== page || itemOf(items, m.on)?.ref.id !== id)
  const next = isBack ? others : [...others, { page, on: items.find((i) => i.ref.id === id)!.ref, ...place }]
  return next.length ? { ...rest, movedLengths: next } : rest
}

// How far moved lengths reach: their ends.
export const lengthReach = (moved: DrawnLength[]): Point[] => moved.flatMap((l) => [-1, 1].map((end) => lengthAt(l, l.across, (end * l.long) / 2)))
