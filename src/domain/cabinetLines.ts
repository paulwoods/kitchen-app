import { changes } from './changes.ts'
import { BOXES, proposedPlan, type Cabinet, type CabinetKind, type ProjectDocument } from './project.ts'

// One company's cabinets in one style. `codes` is that company's own code for each Cabinet, by Change id, and `prices`
// what each of its codes costs, in cents, so Cabinets with the same code share a price. A code no Cabinet has any more
// keeps its price, there again if it is typed again. `notSupplied` lists the Change ids of Cabinets it doesn't make.
export type LinePrice = { list?: number; sale?: number }
export type CabinetLine = { id: string; company: string; style: string; codes: Record<string, string>; prices: Record<string, LinePrice>; notSupplied: string[] }

// A Cabinet the Project needs to buy, by the Change that adds or replaces it.
export type CabinetRow = { changeId: string; elementId: string; name: string; code?: string; width: number; height: number; finish?: string; finishedSides?: string; notes?: string }

export const cabinetLines = (doc: ProjectDocument): CabinetLine[] => doc.cabinetLines ?? []

const kindName = (k: CabinetKind) => (k === 'island' ? BOXES[k].label : `${BOXES[k].label} cabinet`)

// Which of a Cabinet's sides are finished, in words; undefined for neither.
const finishedSides = (c: Cabinet) => (c.finishedLeft ? (c.finishedRight ? 'Left and right' : 'Left') : c.finishedRight && 'Right')

// The Cabinets to price, in the order of their Purchases. Derived, never stored.
export function cabinetRows(doc: ProjectDocument): CabinetRow[] {
  const cabinets = new Map(proposedPlan(doc).cabinets.map((c) => [c.id, c]))
  return changes(doc).flatMap(({ id, kind, elementId }) => {
    const c = kind === 'add' || kind === 'replace' ? cabinets.get(elementId) : undefined
    return c ? [{ changeId: id, elementId, name: c.name ?? kindName(c.kind), code: c.code, width: c.width, height: c.height, finish: c.finish, finishedSides: finishedSides(c), notes: c.notes }] : []
  })
}

// What a Cabinet costs in a Cabinet Line: nothing known until it has a company code.
export const linePrice = (line: CabinetLine, changeId: string): LinePrice => line.prices[line.codes[changeId]] ?? {}

const updateLine = (doc: ProjectDocument, id: string, change: (l: CabinetLine) => CabinetLine): ProjectDocument =>
  ({ ...doc, cabinetLines: cabinetLines(doc).map((l) => (l.id === id ? change(l) : l)) })

export const addCabinetLine = (doc: ProjectDocument, line: Pick<CabinetLine, 'id' | 'company' | 'style'>): ProjectDocument =>
  ({ ...doc, cabinetLines: [...cabinetLines(doc), { ...line, codes: {}, prices: {}, notSupplied: [] }] })

// Sets the company's code for a Cabinet; a blank one clears it.
export function setCompanyCode(doc: ProjectDocument, lineId: string, changeId: string, code = ''): ProjectDocument {
  return updateLine(doc, lineId, (l) => {
    const { [changeId]: _, ...codes } = l.codes
    return { ...l, codes: code.trim() ? { ...codes, [changeId]: code.trim() } : codes }
  })
}

// Prices the company code a Cabinet has, so every Cabinet with that code; refused while it has none.
export function setLinePrice(doc: ProjectDocument, lineId: string, changeId: string, price: LinePrice): ProjectDocument {
  const code = cabinetLines(doc).find((l) => l.id === lineId)?.codes[changeId]
  return code ? updateLine(doc, lineId, (l) => ({ ...l, prices: { ...l.prices, [code]: { ...l.prices[code], ...price } } })) : doc
}

// Marks a Cabinet as one the company doesn't make, or takes that back. Its company code is kept for then.
export function setNotSupplied(doc: ProjectDocument, lineId: string, changeId: string, notSupplied: boolean): ProjectDocument {
  return updateLine(doc, lineId, (l) => ({ ...l, notSupplied: [...l.notSupplied.filter((id) => id !== changeId), ...(notSupplied ? [changeId] : [])] }))
}

// What a Cabinet would cost to buy: its sale price, or else its list price. Unknown if not supplied or not priced.
export function priceToPay(line: CabinetLine, changeId: string): number | undefined {
  const { list, sale } = linePrice(line, changeId)
  return line.notSupplied.includes(changeId) ? undefined : (sale ?? list)
}

// What all the Cabinets come to, and how many of them that leaves out. One with only a sale price counts at it in
// `list` too, so both totals cover the same Cabinets.
export function lineTotals(doc: ProjectDocument, line: CabinetLine): { list: number; toPay: number; unpriced: number; notSupplied: number } {
  const totals = { list: 0, toPay: 0, unpriced: 0, notSupplied: 0 }
  for (const { changeId } of cabinetRows(doc)) {
    const price = priceToPay(line, changeId)
    if (line.notSupplied.includes(changeId)) totals.notSupplied++
    else if (price === undefined) totals.unpriced++
    else {
      totals.toPay += price
      totals.list += linePrice(line, changeId).list ?? price
    }
  }
  return totals
}

// Renames the company or the style; a blank one is refused.
export function renameCabinetLine(doc: ProjectDocument, id: string, names: { company?: string; style?: string }): ProjectDocument {
  const trimmed = Object.fromEntries(Object.entries(names).map(([k, v]) => [k, v.trim()]))
  return Object.values(trimmed).every(Boolean) ? updateLine(doc, id, (l) => ({ ...l, ...trimmed })) : doc
}

// The one Cabinet Line chosen for the whole kitchen, if any.
export const chosenLine = (doc: ProjectDocument) => cabinetLines(doc).find((l) => l.id === doc.cabinetLineId)

// Chooses a Cabinet Line in place of any other, or none; one that isn't there is refused.
export const chooseCabinetLine = (doc: ProjectDocument, id: string | undefined): ProjectDocument =>
  id === undefined || cabinetLines(doc).some((l) => l.id === id) ? { ...doc, cabinetLineId: id } : doc

export const deleteCabinetLine = (doc: ProjectDocument, id: string): ProjectDocument =>
  ({ ...doc, cabinetLines: cabinetLines(doc).filter((l) => l.id !== id), cabinetLineId: doc.cabinetLineId === id ? undefined : doc.cabinetLineId })

export const cabinetLineName = (l: CabinetLine) => `${l.company}, ${l.style}`

// What the chosen Cabinet Line says of a Cabinet's Purchase; nothing if it doesn't supply it or gives it no company code yet.
export type FromLine = { item?: string; supplier?: string; price?: number }
export function fromChosenLine(doc: ProjectDocument, changeId: string): FromLine | undefined {
  const line = chosenLine(doc)
  if (!line?.codes[changeId] || line.notSupplied.includes(changeId)) return undefined
  return { item: line.codes[changeId], supplier: cabinetLineName(line), price: priceToPay(line, changeId) }
}
