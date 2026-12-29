import { changes, type Change } from './changes.ts'
import { proposedPlan, signedArea, type Point, type ProjectDocument } from './project.ts'

// What Countertops and Flooring cost by the square foot: their areas on the Proposed Plan, times a Unit Price for each
// material.

// What a Unit Price is for: a Countertop's and a Flooring's are apart, even for materials of the same name.
export type PricedKind = 'countertop' | 'flooring'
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

// The Countertop or Flooring a Change buys, if it does: only an Add or a Replace.
function areaBought(doc: ProjectDocument, c: Change): { kind: PricedKind; material: string; squareFeet: number } | undefined {
  if ((c.kind !== 'add' && c.kind !== 'replace') || (c.elementKind !== 'countertop' && c.elementKind !== 'flooring')) return undefined
  const plan = proposedPlan(doc)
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
