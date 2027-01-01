import { INCH, formatLength } from './length.ts'
import { boxCorner, CORNERS, frame, isCasework, topOfBox, type Box, type Cabinet, type Plan } from './project.ts'

// One row of a Front as stored. The last has no height: it takes whatever is left, so rows always add up to the Cabinet's
// height, its toe kick included. `hinge` is only on a single door hinged on the right, as you stand facing it, `glass`
// only on glass doors, and `trays` only on doors with Roll-out Trays behind them: how many. Rows are compared as text, so their
// fields keep the order Postgres gives them: `stored` sees to it.
export type StoredRow = { kind: RowKind; glass?: true; hinge?: 'right'; trays?: number; height?: number }
export type FrontRow = StoredRow & { height: number }

export const ROW_KINDS = { drawer: 'Drawer', door: 'Single door', doors: 'Pair of doors', false: 'False front', shelf: 'Open shelf' } as const
export type RowKind = keyof typeof ROW_KINDS
export const isDoorRow = (kind: RowKind) => kind === 'door' || kind === 'doors'

// Whether a row can have so many Roll-out Trays, and whether a kind of Cabinet can have any.
export const isTrayCount = (v: unknown, kind: RowKind) => Number.isInteger(v) && (v as number) >= 0 && (v as number) <= 4 && isDoorRow(kind)
export const canHaveTrays = (kind: Cabinet['kind']) => isCasework(kind) && kind !== 'wall-cabinet'

const DRAWER = 6 * INCH
const TALL_SPLIT = 54 * INCH // off the floor
const SINGLE_DOOR = 24 * INCH // the widest
const SHELF = 12 * INCH // about how far apart
const LEAST = INCH // the lowest a row can be set, or show above the toe kick

// How high a Cabinet's toe kick is: only one standing on the floor has any.
export const toeKick = (c: Cabinet) => (c.kind !== 'wall-cabinet' && c.elevation === 0 ? Math.min(4 * INCH, c.height / 4) : 0)

const doorKind = (c: Cabinet) => (c.width > SINGLE_DOOR ? 'doors' : 'door')

// How high a Tall Cabinet's upper doors usually are; undefined if it doesn't reach past the split both ways.
function tallUpper(c: Cabinet): number | undefined {
  const upper = topOfBox(c) - TALL_SPLIT
  return c.kind === 'tall-cabinet' && upper > 0 && upper < c.height ? upper : undefined
}

// A 6" drawer over others that show as much as each other, to the quarter inch.
function drawers(c: Cabinet, count: number): StoredRow[] {
  const each = Math.max(0, Math.floor((c.height - toeKick(c) - DRAWER) / (count - 1) / 4) * 4)
  return [{ kind: 'drawer', height: DRAWER }, ...Array.from({ length: count - 2 }, (): StoredRow => ({ kind: 'drawer', height: each })), { kind: 'drawer' }]
}

export const FRONT_LAYOUTS = {
  'drawer-doors': { label: 'Drawer over doors', rows: (c) => [{ kind: 'drawer', height: DRAWER }, { kind: doorKind(c) }] },
  'drawer-rot-2': { label: 'Drawer + 2 ROT', rows: (c) => [{ kind: 'drawer', height: DRAWER }, { kind: doorKind(c), trays: 2 }] },
  doors: { label: 'Full-height doors', rows: (c) => [{ kind: doorKind(c) }] },
  'drawers-3': { label: '3 drawers', rows: (c) => drawers(c, 3) },
  'drawers-4': { label: '4 drawers', rows: (c) => drawers(c, 4) },
  'false-doors': { label: 'False front over doors', rows: (c) => [{ kind: 'false', height: DRAWER }, { kind: doorKind(c) }] },
  'upper-lower': { label: 'Upper and lower doors', rows: (c) => [{ kind: doorKind(c), height: tallUpper(c) ?? Math.floor(c.height / 2) }, { kind: doorKind(c) }] },
  glass: { label: 'Glass doors', rows: (c) => [{ kind: doorKind(c), glass: true }] },
  shelves: {
    label: 'Open shelves',
    rows: (c) => {
      const count = Math.max(2, Math.round(c.height / SHELF))
      return Array.from({ length: count }, (_, i): StoredRow => (i < count - 1 ? { kind: 'shelf', height: Math.floor(c.height / count) } : { kind: 'shelf' }))
    },
  },
} as const satisfies Record<string, { label: string; rows: (c: Cabinet) => StoredRow[] }>
export type FrontLayout = keyof typeof FRONT_LAYOUTS

// The Front Layouts a Cabinet is offered: the one with Roll-out Trays only if it is a Base Cabinet or an Island.
export const frontLayoutsFor = ({ kind }: Cabinet) =>
  (Object.keys(FRONT_LAYOUTS) as FrontLayout[]).filter((k) => k !== 'drawer-rot-2' || kind === 'base-cabinet' || kind === 'island')

// Rows as they are stored: nothing a row's kind has no use for, and no height on the last.
const stored = (rows: StoredRow[]): StoredRow[] =>
  rows.map(({ kind, glass, hinge, trays, height }, i) => ({
    kind,
    ...(glass && isDoorRow(kind) && { glass }),
    ...(hinge && kind === 'door' && { hinge }),
    ...(trays && isDoorRow(kind) && { trays }),
    ...(i < rows.length - 1 && { height }),
  }))
const sameRows = (a: StoredRow[], b: StoredRow[]) => JSON.stringify(stored(a)) === JSON.stringify(stored(b))

// The Front of a Cabinet until one is set: the usual one for its kind and width, and for a sink or cooktop over it.
function usualRows(plan: Plan, c: Cabinet): StoredRow[] {
  if (c.kind === 'wall-cabinet') return FRONT_LAYOUTS.doors.rows(c)
  if (c.kind === 'tall-cabinet') return FRONT_LAYOUTS[tallUpper(c) ? 'upper-lower' : 'doors'].rows(c)
  const layout = FRONT_LAYOUTS[isUnder(plan, c, ['sink', 'cooktop']) ? 'false-doors' : 'drawer-doors'].rows(c)
  return c.height > DRAWER ? layout : [layout[0]]
}

// A Cabinet's Front, from top to bottom. Rows set when the Cabinet was taller are all made lower alike, so that the last
// still shows. End Panels and Moldings have none.
export function frontRows(plan: Plan, c: Cabinet): FrontRow[] {
  if (!isCasework(c.kind)) return []
  const rows = c.front ?? usualRows(plan, c)
  const heights = rows.slice(0, -1).map((r) => r.height!)
  const sum = heights.reduce((a, b) => a + b, 0)
  const room = c.height - (c.front ? lowestLast(c, rows.length) : 0)
  const fitted = sum > room ? heights.map((h) => Math.floor((h * room) / sum)) : heights
  const last = c.height - fitted.reduce((a, b) => a + b, 0)
  return rows.map((r, i) => ({ ...r, height: fitted[i] ?? last }))
}
const lowestLast = (c: Cabinet, count: number) => Math.min(toeKick(c) + LEAST, c.height / count)

// The Front Layout a Cabinet's Front is as filled in from, if any.
export const frontLayout = (plan: Plan, c: Cabinet) => layoutOf(c, frontRows(plan, c))
const layoutOf = (c: Cabinet, rows: StoredRow[]) => frontLayoutsFor(c).find((k) => sameRows(FRONT_LAYOUTS[k].rows(c), rows))

// Sets a Cabinet's Front; `undefined` for the usual one. One set to what the usual one is now is kept as set, so a sink put
// over the Cabinet later doesn't alter it.
function setFront(plan: Plan, id: string, change: (rows: FrontRow[], c: Cabinet) => StoredRow[] | undefined): Plan {
  const c = plan.cabinets.find((c) => c.id === id)
  if (!c || !isCasework(c.kind)) return plan
  const before = frontRows(plan, c)
  const rows = change(before, c)
  if (rows === before) return plan
  const front = rows && stored(rows)
  return { ...plan, cabinets: plan.cabinets.map((o) => (o === c ? { ...c, front } : o)) }
}

export const setFrontLayout = (plan: Plan, id: string, layout: FrontLayout | undefined): Plan =>
  setFront(plan, id, (rows, c) => (!layout ? undefined : frontLayoutsFor(c).includes(layout) ? FRONT_LAYOUTS[layout].rows(c) : rows))

// Changes one row, `hinge: undefined` hinging it on the left. A height that doesn't leave the last row room to show is
// refused, as are Roll-out Trays it can't have.
export const setFrontRow = (plan: Plan, id: string, index: number, change: Partial<StoredRow>): Plan =>
  setFront(plan, id, (rows, c) => {
    const next = rows.map((r, i) => (i === index ? { ...r, ...change } : r))
    if (change.trays !== undefined && !(canHaveTrays(c.kind) && isTrayCount(change.trays, next[index].kind))) return rows
    if (change.height === undefined) return next
    const sum = next.slice(0, -1).reduce((a, r) => a + r.height, 0)
    return Number.isInteger(change.height) && change.height >= LEAST && sum <= c.height - lowestLast(c, rows.length) ? next : rows
  })

// Adds a row at the bottom, like the one there now and out of half its height, if both would still show.
export const addFrontRow = (plan: Plan, id: string): Plan =>
  setFront(plan, id, (rows, c) => {
    const last = rows.at(-1)!
    const half = Math.floor(last.height / 2)
    return half >= LEAST && last.height - half >= toeKick(c) + LEAST ? [...rows.slice(0, -1), { ...last, height: half }, last] : rows
  })

export const removeFrontRow = (plan: Plan, id: string, index: number): Plan =>
  setFront(plan, id, (rows) => (rows.length > 1 ? rows.filter((_, i) => i !== index) : rows))

// How many Roll-out Trays, in words.
export const traysText = (count: number) => `${count} roll-out tray${count === 1 ? '' : 's'}`

function rowWords({ kind, glass, hinge, trays, height }: StoredRow): string {
  const name = { drawer: 'drawer', false: 'false front', shelf: 'open shelf', door: `single ${glass ? 'glass ' : ''}door hinged ${hinge ?? 'left'}`, doors: `pair of ${glass ? 'glass ' : ''}doors` }[kind]
  const row = trays ? `${name} with ${traysText(trays)}` : name
  return height === undefined ? row : `${formatLength(height)} ${row}`
}

// A Cabinet's Front in words: its Front Layout, such as "3 drawers", or else row by row.
export function frontWords(plan: Plan, c: Cabinet, byRow = false): string {
  const rows = frontRows(plan, c)
  const layout = byRow ? undefined : layoutOf(c, rows)
  if (!layout) return stored(rows).map(rowWords).join(', ')
  const { label } = FRONT_LAYOUTS[layout]
  return label[0].toLowerCase() + label.slice(1) // ROT keeps its capitals
}

// A Cabinet's Front as set, if that isn't what it would be anyway: what tells whether work done or ordered for it still fits.
export function setFrontOf(plan: Plan, c: Cabinet): StoredRow[] | undefined {
  const rows = frontRows(plan, c)
  return c.front && !sameRows(rows, usualRows(plan, c)) ? stored(rows) : undefined
}

// What a Front changed from and to on a kept Cabinet, in words; undefined if it is what it was: as on the Existing Plan, or
// for one never set there, as it would still be on the Proposed Plan.
export function frontDifference(before: Plan, was: Cabinet, after: Plan, now: Cabinet): { before: string; after: string } | undefined {
  if (sameRows(frontRows(before, was), frontRows(after, now)) || (!was.front && !setFrontOf(after, now))) return undefined
  const words = (byRow?: boolean) => ({ before: frontWords(before, was, byRow), after: frontWords(after, now, byRow) })
  const short = words()
  return short.before === short.after ? words(true) : short
}

export const isUnder = (plan: Plan, c: Cabinet, kinds: Box['kind'][]) => itemsOver(plan, c, kinds).length > 0

// Which of these are over a Cabinet, or another box, at whatever height: by more than 3" each way, as one over the Cabinet beside it may reach a little past;
// or half of one too small for that, as a faucet is.
export function itemsOver(plan: Plan, c: Box, kinds: Box['kind'][]): Box[] {
  return [...plan.appliances, ...plan.fixtures].filter((b) => kinds.includes(b.kind)).filter((b) => {
    const corners = CORNERS.map((k) => frame(c.position, c.angle, boxCorner(b, k)))
    const shared = (values: number[], size: number) => {
      const [from, to] = [Math.min(...values), Math.max(...values)]
      return Math.min(size / 2, to) - Math.max(-size / 2, from) > Math.min(3 * INCH, size / 2, (to - from) / 2 - 1) // less 1/16" for rounding
    }
    return shared(corners.map((q) => q.along), c.width) && shared(corners.map((q) => q.across), c.depth)
  })
}
