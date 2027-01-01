import { changes } from './changes.ts'
import { frontRows, shelvesText, traysText } from './fronts.ts'
import { INCH } from './length.ts'
import { BOXES, isCasework, isMolding, moldingLength, moldingLines, proposedPlan, type Cabinet, type CabinetKind, type ProjectDocument } from './project.ts'

// One company's cabinets in one style. `codes` is the SKU of each Cabinet, by Change id. `prices` is what each SKU costs,
// in cents, and `links` the address of the company's page for it (absent until the first is typed), so Cabinets with the
// same SKU share both. A SKU no Cabinet has any more keeps them, there again if it is typed again. `notSupplied` lists the
// Change ids of Cabinets it doesn't make. `stockLengths` is how long a piece of each molding's SKU is (absent until the first
// is typed), its price being for one piece.
export type LinePrice = { list?: number; sale?: number }
export type CabinetLine = { id: string; company: string; style: string; codes: Record<string, string>; prices: Record<string, LinePrice>; links?: Record<string, string>; stockLengths?: Record<string, number>; notSupplied: string[] }

// A Cabinet the Project needs to buy, by the Change that adds or replaces it; a `molding` by the stock length, its `width` its total length with miters. `behindDoors` is how many
// shelves and Roll-out Trays are set for it in all, in words.
export type CabinetRow = { changeId: string; elementId: string; name: string; code?: string; width: number; height: number; finish?: string; insideFinish?: string; finishedSides?: string; behindDoors?: string; notes?: string; molding?: true }

export const cabinetLines = (doc: ProjectDocument): CabinetLine[] => doc.cabinetLines ?? []

const kindName = (k: CabinetKind) => (k === 'island' || !isCasework(k) ? BOXES[k].label : `${BOXES[k].label} cabinet`)

// A Cabinet's Finished Sides, in words; undefined for neither.
const finishedSides = (c: Cabinet) => (c.finishedLeft ? (c.finishedRight ? 'Left and right' : 'Left') : c.finishedRight && 'Right')

// The Cabinets to price, in the order of their Purchases. Derived, never stored.
export function cabinetRows(doc: ProjectDocument): CabinetRow[] {
  const plan = proposedPlan(doc)
  const cabinets = new Map(plan.cabinets.map((c) => [c.id, c]))
  const behindDoors = (c: Cabinet) => {
    const total = (key: 'shelves' | 'trays') => frontRows(plan, c).reduce((sum, r) => sum + (r[key] ?? 0), 0)
    const [shelves, trays] = [total('shelves'), total('trays')]
    return [shelves && shelvesText(shelves), trays && traysText(trays)].filter(Boolean).join(', ') || undefined
  }
  return changes(doc).flatMap(({ id, kind, elementId }) => {
    const c = kind === 'add' || kind === 'replace' ? cabinets.get(elementId) : undefined
    return c ? [{ changeId: id, elementId, name: c.name ?? kindName(c.kind), code: c.code, width: isMolding(c.kind) ? moldingLength(c) : c.width, height: c.height, finish: c.finish, insideFinish: c.insideFinish, finishedSides: finishedSides(c), behindDoors: behindDoors(c), notes: c.notes, ...(isMolding(c.kind) && { molding: true as const }) }] : []
  })
}

// What a Cabinet costs in a Cabinet Line: nothing known until it has a SKU.
export const linePrice = (line: CabinetLine, changeId: string): LinePrice => line.prices[line.codes[changeId]] ?? {}

const updateLine = (doc: ProjectDocument, id: string, change: (l: CabinetLine) => CabinetLine): ProjectDocument =>
  ({ ...doc, cabinetLines: cabinetLines(doc).map((l) => (l.id === id ? change(l) : l)) })

export const addCabinetLine = (doc: ProjectDocument, line: Pick<CabinetLine, 'id' | 'company' | 'style'>): ProjectDocument =>
  ({ ...doc, cabinetLines: [...cabinetLines(doc), { ...line, codes: {}, prices: {}, notSupplied: [] }] })

// Sets the SKU of a Cabinet; a blank one clears it.
export function setSku(doc: ProjectDocument, lineId: string, changeId: string, sku = ''): ProjectDocument {
  return updateLine(doc, lineId, (l) => {
    const { [changeId]: _, ...codes } = l.codes
    return { ...l, codes: sku.trim() ? { ...codes, [changeId]: sku.trim() } : codes }
  })
}

// Prices the SKU a Cabinet has, so every Cabinet with that SKU; refused while it has none.
export function setLinePrice(doc: ProjectDocument, lineId: string, changeId: string, price: LinePrice): ProjectDocument {
  const sku = cabinetLines(doc).find((l) => l.id === lineId)?.codes[changeId]
  return sku ? updateLine(doc, lineId, (l) => ({ ...l, prices: { ...l.prices, [sku]: { ...l.prices[sku], ...price } } })) : doc
}

// In browsers and Node alike, but not in the language's own types, which are all the domain is given.
declare const URL: { new (address: string): { protocol: string; href: string }; canParse(address: string): boolean }

// An address as a link may have it: `http` or `https` only, so never `javascript:`.
export function webAddress(address: unknown): string | undefined {
  const url = typeof address === 'string' && URL.canParse(address) && new URL(address)
  return url && ['http:', 'https:'].includes(url.protocol) ? url.href : undefined
}

// The same for one typed, which gets `https://` if it has no scheme but does look like a site: "rta.com", "rta.com:8080/w".
export function typedAddress(text: string): string | undefined {
  const typed = text.trim()
  if (/^[a-z][a-z\d+.-]*:(?!\d+([/?#]|$))/i.test(typed)) return webAddress(typed)
  return /^[^/?#@]*\.[^/?#@]*([/?#]|$)/.test(typed) ? webAddress(`https://${typed}`) : undefined
}

// The address of the company's page for a Cabinet's SKU, if there is one to open.
export const skuLink = (line: CabinetLine, changeId: string): string | undefined =>
  line.notSupplied.includes(changeId) ? undefined : webAddress(line.links?.[line.codes[changeId]])

// Links the SKU a Cabinet has, so every Cabinet with that SKU; a blank address clears it. Refused while it has no SKU, and
// for anything but a web address.
export function setSkuLink(doc: ProjectDocument, lineId: string, changeId: string, typed = ''): ProjectDocument {
  const sku = cabinetLines(doc).find((l) => l.id === lineId)?.codes[changeId]
  const address = typedAddress(typed)
  if (!sku || (typed.trim() && !address)) return doc
  if (cabinetLines(doc).find((l) => l.id === lineId)?.links?.[sku] === address) return doc
  return updateLine(doc, lineId, (l) => {
    const { [sku]: _, ...links } = l.links ?? {}
    return { ...l, links: address ? { ...links, [sku]: address } : links }
  })
}

// Marks a Cabinet as one the company doesn't make, or takes that back. Its SKU is kept for then.
export function setNotSupplied(doc: ProjectDocument, lineId: string, changeId: string, notSupplied: boolean): ProjectDocument {
  return updateLine(doc, lineId, (l) => ({ ...l, notSupplied: [...l.notSupplied.filter((id) => id !== changeId), ...(notSupplied ? [changeId] : [])] }))
}

const DEFAULT_STOCK_LENGTH = 96 * INCH
// The Stock Length of a molding's SKU in a Cabinet Line.
export const stockLength = (line: CabinetLine, changeId: string): number => line.stockLengths?.[line.codes[changeId]] ?? DEFAULT_STOCK_LENGTH

// Sets the Stock Length of the SKU a molding has, so of every molding with that SKU; refused while it has no SKU.
export function setStockLength(doc: ProjectDocument, lineId: string, changeId: string, length: number): ProjectDocument {
  const sku = cabinetLines(doc).find((l) => l.id === lineId)?.codes[changeId]
  return sku && length > 0 ? updateLine(doc, lineId, (l) => ({ ...l, stockLengths: { ...l.stockLengths, [sku]: length } })) : doc
}

// The fewest Stock Lengths that `lines` can be cut from. A line that fits is cut in one piece, and offcuts are used for the others;
// one longer than the Stock Length is joined, of whole lengths and a piece cut like any other.
function fewestPieces(lines: number[], stock: number): number {
  const parts = lines.map((l) => l % stock).filter((l) => l > 0).sort((a, b) => b - a)
  const whole = lines.reduce((sum, l) => sum + Math.floor(l / stock), 0)
  // The first of `parts` goes on each different offcut in `left` in turn, or on a new length; `best` is the fewest found so far.
  // ponytail: past 12 pieces each goes on the first offcut that takes it, which may count one too many; search on if that matters.
  const pack = ([part, ...rest]: number[], left: number[], best: number): number => {
    if (left.length >= best) return best
    if (part === undefined) return left.length
    const fits = [...new Set(left.filter((l) => l >= part))]
    const tries = [...fits.map((l) => left.with(left.indexOf(l), l - part)), [...left, stock - part]]
    return (parts.length > 12 ? tries.slice(0, 1) : tries).reduce((least, next) => pack(rest, next, least), best)
  }
  return whole + pack(parts, [], Infinity)
}

// How many to buy of the SKU a Cabinet has: one, or for a molding the Stock Lengths its lines are cut from, miters included.
// Offcuts are not shared between moldings, nor is anything added for saw cuts.
export function stockPieces(doc: ProjectDocument, line: CabinetLine, changeId: string): number {
  const c = proposedPlan(doc).cabinets.find((c) => changeId === `add:${c.id}` || changeId === `replace:${c.replaces}`)
  return c && isMolding(c.kind) ? fewestPieces(moldingLines(c).map((l) => l.cut - (l.slanted ? 1 : 0)), stockLength(line, changeId)) : 1
}

// What a Cabinet would cost to buy, however many of its SKU that takes: at its sale price, or else its list price. Unknown
// if not supplied or not priced.
export function priceToPay(doc: ProjectDocument, line: CabinetLine, changeId: string): number | undefined {
  const { list, sale } = linePrice(line, changeId)
  const price = sale ?? list
  return line.notSupplied.includes(changeId) || price === undefined ? undefined : price * stockPieces(doc, line, changeId)
}

// What all the Cabinets come to, and how many of them that leaves out. One with only a sale price counts at it in
// `list` too, so both totals cover the same Cabinets.
export function lineTotals(doc: ProjectDocument, line: CabinetLine): { list: number; toPay: number; unpriced: number; notSupplied: number } {
  const totals = { list: 0, toPay: 0, unpriced: 0, notSupplied: 0 }
  for (const { changeId } of cabinetRows(doc)) {
    const price = priceToPay(doc, line, changeId)
    const { list } = linePrice(line, changeId)
    if (line.notSupplied.includes(changeId)) totals.notSupplied++
    else if (price === undefined) totals.unpriced++
    else {
      totals.toPay += price
      totals.list += list === undefined ? price : list * stockPieces(doc, line, changeId)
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

// What the chosen Cabinet Line, or the chosen option of a Selection, says of a Purchase.
export type FromLine = { item?: string; supplier?: string; price?: number; link?: string; leadTime?: number }
// What the chosen Cabinet Line says of a Cabinet's Purchase; nothing if it doesn't supply it or gives it no SKU yet.
export function fromChosenLine(doc: ProjectDocument, changeId: string): FromLine | undefined {
  const line = chosenLine(doc)
  if (!line?.codes[changeId] || line.notSupplied.includes(changeId)) return undefined
  return { item: line.codes[changeId], supplier: cabinetLineName(line), price: priceToPay(doc, line, changeId), link: skuLink(line, changeId) }
}
