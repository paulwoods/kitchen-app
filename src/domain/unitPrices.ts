import { changes, type Change } from './changes.ts'
import { proposedPlan, signedArea, type Backsplash, type Plan, type Point, type ProjectDocument } from './project.ts'

// What Countertops, Backsplashes and Flooring cost by the square foot: their areas on the Proposed Plan, times a Unit Price for each
// material.

// What a Unit Price is for: each kind's are apart, even for materials of the same name.
export type PricedKind = 'countertop' | 'backsplash' | 'flooring'
// In cents per square foot, keyed `<kind>:<material>`. One whose material is out of use is kept for when it is back.
export type UnitPrices = Record<string, number>
// What an area comes to: `squareFeet` times `unitPrice` is `cost`, both in cents.
export type QuantityCost = { squareFeet: number; unitPrice: number; cost: number }

// Materials are the same whatever their capitals and extra spaces.
const materialKey = (material: string) => material.trim().replace(/\s+/g, ' ').toLowerCase()
const priceKey = (kind: PricedKind, material: string) => `${kind}:${materialKey(material)}`

const SIXTEENTHS_PER_FOOT = 12 * 16
const toTenth = (v: number) => Math.round(v * 10) / 10

// The whole area an outline encloses, to the nearest 0.1 sq ft.
export const squareFeet = (points: Point[]) => toTenth(Math.abs(signedArea(points)) / SIXTEENTHS_PER_FOOT ** 2)

// The area of a Backsplash, less what the Openings in its Wall cover of it, to the nearest 0.1 sq ft.
export function backsplashSquareFeet(plan: Plan, b: Backsplash): number {
  const [right, top] = [b.offset + b.width, b.elevation + b.height]
  const holes = plan.openings.filter((o) => o.wallId === b.wallId)
    .map((o) => ({ x0: Math.max(o.offset, b.offset), x1: Math.min(o.offset + o.width, right), y0: Math.max(o.sillHeight, b.elevation), y1: Math.min(o.sillHeight + o.height, top) }))
    .filter((h) => h.x0 < h.x1 && h.y0 < h.y1)
  // Cut at every edge of a hole, each piece is wholly in one or in none: Openings can overlap.
  const cuts = (all: number[]) => all.sort((a, c) => a - c).slice(1).map((v, i): [number, number] => [all[i], v])
  const [columns, rows] = [cuts([b.offset, right, ...holes.flatMap((h) => [h.x0, h.x1])]), cuts([b.elevation, top, ...holes.flatMap((h) => [h.y0, h.y1])])]
  const covered = columns.flatMap(([x0, x1]) => rows.filter(([y0, y1]) => !holes.some((h) => h.x0 <= x0 && x1 <= h.x1 && h.y0 <= y0 && y1 <= h.y1)).map(([y0, y1]) => (x1 - x0) * (y1 - y0)))
  return toTenth(covered.reduce((a, c) => a + c, 0) / SIXTEENTHS_PER_FOOT ** 2)
}

// The Countertop, Backsplash or Flooring a Change buys, if it does: only an Add or a Replace.
function areaBought(doc: ProjectDocument, c: Change): { kind: PricedKind; material: string; squareFeet: number } | undefined {
  if (c.kind !== 'add' && c.kind !== 'replace') return undefined
  const plan = proposedPlan(doc)
  if (c.elementKind === 'backsplash') {
    const b = plan.backsplashes.find((b) => b.id === c.elementId)!
    return { kind: c.elementKind, material: (b.material ?? '').trim(), squareFeet: backsplashSquareFeet(plan, b) }
  }
  if (c.elementKind !== 'countertop' && c.elementKind !== 'flooring') return undefined
  const { points, material = '' } = (c.elementKind === 'countertop' ? plan.countertops : plan.flooring).find((a) => a.id === c.elementId)!
  return { kind: c.elementKind, material: material.trim(), squareFeet: squareFeet(points) }
}

// What a Change's area comes to, if it buys one whose material has a Unit Price.
export function quantityCostOf(doc: ProjectDocument, c: Change): QuantityCost | undefined {
  const area = areaBought(doc, c)
  const unitPrice = area && doc.unitPrices?.[priceKey(area.kind, area.material)]
  // In whole tenths of a square foot, so that the cost is of exactly the area shown.
  return unitPrice === undefined ? undefined : { squareFeet: area!.squareFeet, unitPrice, cost: Math.round((Math.round(area!.squareFeet * 10) * unitPrice) / 10) }
}

// A material being bought, as first spelled, with the area of it in all and its Unit Price, if set. Those with no
// material share a row without one.
export type UnitPriceRow = { kind: PricedKind; material?: string; squareFeet: number; unitPrice?: number }
export function unitPriceRows(doc: ProjectDocument): UnitPriceRow[] {
  const rows = new Map<string, UnitPriceRow>()
  for (const c of changes(doc)) {
    const area = areaBought(doc, c)
    if (!area) continue
    const key = priceKey(area.kind, area.material)
    const unitPrice = doc.unitPrices?.[key]
    const row = rows.get(key) ?? { kind: area.kind, ...(area.material && { material: area.material }), squareFeet: 0, ...(unitPrice !== undefined && { unitPrice }) }
    rows.set(key, { ...row, squareFeet: toTenth(row.squareFeet + area.squareFeet) })
  }
  return [...rows.values()]
}

// Sets a material's Unit Price in cents (`undefined` clears it); a negative one, or one for no material, is refused.
export function setUnitPrice(doc: ProjectDocument, kind: PricedKind, material: string, cents: number | undefined): ProjectDocument {
  if (!materialKey(material) || (cents !== undefined && !(Number.isFinite(cents) && cents >= 0))) return doc
  const unitPrices = { ...doc.unitPrices }
  if (cents === undefined) delete unitPrices[priceKey(kind, material)]
  else unitPrices[priceKey(kind, material)] = cents
  return { ...doc, unitPrices }
}
