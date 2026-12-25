import { describe, expect, it } from 'vitest'
import { addCabinetLine, cabinetRows, chooseCabinetLine, lineTotals, setLinePrice, setSku, setStockLength, stockLength, stockPieces } from './cabinetLines.ts'
import { changes } from './changes.ts'
import { INCH } from './length.ts'
import { printLayout } from './print.ts'
import { exportProject, importProject } from './projectFile.ts'
import { editPurchase, purchases } from './purchases.ts'
import { tasks } from './tasks.ts'
import { cabinetCodeHint, createProject, deleteElement, drawWall, duplicateElement, editPlan, fitToCabinets, moveElement, placeElement, replaceElement, setBoxSize, setReturn, type CabinetKind, type Plan } from './project.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
// A Wall along the top; its face is at y = 2 1/4", so a 12" deep Wall Cabinet's front is at 14 1/4".
const room = drawWall(createProject('p', 'k').existingPlan, 'w', at(0, 0), at(200, 0))
const get = (p: Plan, id: string) => p.cabinets.find((b) => b.id === id)!
// Where a molding is, in inches: its two ends along the Wall, its back and front out from it, and its bottom and top.
const lies = (p: Plan, id: string) => {
  const b = get(p, id)
  const around = (c: number, size: number) => [(c - size / 2) / INCH, (c + size / 2) / INCH]
  return [...around(b.position.x, b.width), ...around(b.position.y, b.depth), b.elevation / INCH, (b.elevation + b.height) / INCH]
}
const add = (p: Plan, id: string, kind: CabinetKind, x: number, y = 8) => placeElement(p, id, kind, at(x, y))
// Wall Cabinets from 25" to 85", with an End Panel at the right end, up to 85 3/4"; their tops are at 84".
const row = add(add(add(room, 'a', 'wall-cabinet', 40), 'b', 'wall-cabinet', 70), 'e', 'wall-end-panel', 86)

describe('a molding dropped on a row of Cabinets', () => {
  it('fits the whole row, End Panels included: a riser flush with the fronts, a crown out from them', () => {
    expect(lies(add(row, 'm', 'riser-molding', 30), 'm')).toEqual([25, 85.75, 13.5, 14.25, 84, 87])
    expect(lies(add(row, 'm', 'crown-molding', 30), 'm')).toEqual([25, 85.75, 14.25, 17.25, 84, 87])
    expect(lies(add(row, 'm', 'crown-molding', 30, 16), 'm')).toEqual([25, 85.75, 14.25, 17.25, 84, 87]) // just off the fronts
  })

  it('stops at a gap, even for a filler, at a deeper Cabinet and at a taller one', () => {
    const ends = (p: Plan) => lies(add(p, 'm', 'riser-molding', 30), 'm').slice(0, 2)
    const next = (kind: CabinetKind, size: Parameters<typeof setBoxSize>[2] = {}, x = 101) => ends(setBoxSize(add(row, 'n', kind, x), 'n', size))
    expect(next('wall-cabinet')).toEqual([25, 115.75])
    expect(next('wall-cabinet', { depth: 15 * INCH })).toEqual([25, 85.75])
    expect(next('wall-cabinet', { height: 36 * INCH })).toEqual([25, 85.75])
    expect(next('tall-cabinet')).toEqual([25, 85.75])
    expect(ends(moveElement(add(room, 'a', 'wall-cabinet', 40), 'a', at(0, 0)))).toEqual([25, 55])
    const gap = setBoxSize(add(add(room, 'a', 'wall-cabinet', 40), 'b', 'wall-cabinet', 70), 'b', { width: 29 * INCH }) // 1/2" short at each end
    expect(ends(gap)).toEqual([25, 55])
  })

  it('fits a row of Tall Cabinets, but none of Base Cabinets, Islands or End Panels alone', () => {
    expect(lies(add(add(room, 't', 'tall-cabinet', 40), 'm', 'riser-molding', 40, 20), 'm')).toEqual([28, 52, 25.5, 26.25, 84, 87])
    for (const kind of ['base-cabinet', 'island', 'tall-end-panel'] as const) {
      expect(lies(add(add(room, 'c', kind, 80, 20), 'm', 'riser-molding', 80, 20), 'm').slice(0, 2), kind).toEqual([32, 128])
    }
  })

  it('fits a row facing any way', () => {
    const slanted = drawWall(createProject('p', 'k').existingPlan, 'w', at(0, 0), at(100, 100))
    const p = ['a', 'b', 'c'].reduce((p, id, i) => placeElement(p, id, 'wall-cabinet', at(20 + 22 * i, 30 + 22 * i)), slanted)
    const m = get(placeElement(p, 'm', 'crown-molding', get(p, 'b').position), 'm')
    expect(m.angle).toBe(get(p, 'b').angle)
    expect(m.width).toBe(90 * INCH)
  })

  it('is as long as its Cabinets together, not 1/16" over from their rounded places, which could take another stock length', () => {
    for (let angle = 0; angle < 360; angle++) {
      const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
      const cabinets = [-1, 0, 1].map((i) => ({ ...get(row, 'a'), id: `c${i}`, wall: undefined, angle, width: 32 * INCH, position: { x: Math.round(i * 32 * INCH * cos), y: Math.round(i * 32 * INCH * sin) } }))
      expect(get(placeElement({ ...room, walls: [], cabinets }, 'm', 'riser-molding', at(0, 0)), 'm').width, `${angle}°`).toBe(96 * INCH)
    }
  })

  it('stacks a crown on the riser of the row, but a riser added later does not raise it', () => {
    const riser = setBoxSize(add(row, 'r', 'riser-molding', 30), 'r', { height: 5 * INCH })
    expect(lies(add(riser, 'm', 'crown-molding', 30), 'm')).toEqual([25, 85.75, 14.25, 17.25, 89, 92])
    const later = add(add(row, 'm', 'crown-molding', 30), 'r', 'riser-molding', 30)
    expect(get(later, 'm').elevation).toBe(84 * INCH)
    expect(get(later, 'r').elevation).toBe(84 * INCH)
    expect(get(fitToCabinets(later, 'm'), 'm').elevation).toBe(87 * INCH)
  })

  it('stacks a crown on a riser left running past the end of its row', () => {
    const three = add(add(add(room, 'a', 'wall-cabinet', 40), 'b', 'wall-cabinet', 70), 'c', 'wall-cabinet', 100)
    const cut = deleteElement(deleteElement(add(three, 'r', 'riser-molding', 70), 'b'), 'c')
    expect(get(add(cut, 'm', 'crown-molding', 40), 'm').elevation).toBe(87 * INCH)
  })

  it('is left alone by the riser of another row', () => {
    const other = add(add(row, 'n', 'wall-cabinet', 150), 'r', 'riser-molding', 150)
    expect(get(add(other, 'm', 'crown-molding', 30), 'm').elevation).toBe(84 * INCH)
  })
})

describe('a molding', () => {
  it('away from any row lands where clicked, 96 inches long and off the Wall', () => {
    const p = add(row, 'm', 'crown-molding', 120, 40)
    expect(get(p, 'm')).toMatchObject({ position: at(120, 40), width: 96 * INCH, depth: 3 * INCH, height: 3 * INCH })
    expect(get(add(room, 'm', 'riser-molding', 60), 'm')).toMatchObject({ position: at(60, 8), width: 96 * INCH, depth: 12, height: 3 * INCH })
    expect(get(add(room, 'm', 'riser-molding', 60), 'm').wall).toBeUndefined()
  })

  it('stays put when its Cabinets move, until it is fitted again, keeping its own height and thickness', () => {
    let p = add(row, 'm', 'riser-molding', 30)
    p = setBoxSize(p, 'm', { height: 4 * INCH, depth: INCH })
    const before = get(p, 'm')
    p = setBoxSize(deleteElement(p, 'b'), 'a', { height: 36 * INCH })
    expect(get(p, 'm')).toEqual(before)
    p = fitToCabinets(moveElement(p, 'm', at(-10, 30)), 'm')
    expect(lies(p, 'm')).toEqual([25, 55, 13.25, 14.25, 90, 94])
    expect(fitToCabinets(p, 'm')).toBe(p) // nothing to change
    expect(fitToCabinets(p, 'a')).toBe(p)
    const alone = add(room, 'm', 'riser-molding', 60)
    expect(fitToCabinets(alone, 'm')).toBe(alone)
  })

  it('never draws a Cabinet or Appliance to it, nor keeps out its Duplicate', () => {
    const m = setBoxSize(add(room, 'm', 'riser-molding', 60, 30), 'm', { elevation: 0 })
    for (const kind of ['island', 'cooktop'] as const) expect([...placeElement(m, 'c', kind, at(133, 30)).cabinets, ...placeElement(m, 'c', kind, at(133, 30)).appliances].find((b) => b.id === 'c')!.position).toEqual(at(133, 30))
    const beside = setBoxSize(placeElement(room, 'i', 'island', at(60, 60)), 'i', {})
    const copied = duplicateElement(setBoxSize(add(beside, 'm', 'riser-molding', 110, 60), 'm', { elevation: 0 }), 'i', 'j')
    expect(get(copied, 'j').position).toEqual(at(108, 60))
  })

  it('has returns, blank for none, which a Duplicate keeps', () => {
    let p = add(room, 'm', 'crown-molding', 60, 40)
    p = setReturn(setReturn(p, 'm', 'returnLeft', 12 * INCH), 'm', 'returnRight', 6 * INCH)
    const copy = get(duplicateElement(p, 'm', 'n'), 'n')
    expect(copy).toMatchObject({ returnLeft: 12 * INCH, returnRight: 6 * INCH, position: at(156, 40) })
    expect(get(setReturn(p, 'm', 'returnLeft', undefined), 'm').returnLeft).toBeUndefined()
    expect(setReturn(p, 'm', 'returnLeft', -1)).toBe(p)
  })
})

describe('buying moldings', () => {
  // Added: a 96" riser, and a 100" crown with 12" Returns, and a Wall Cabinet.
  let doc = editPlan(createProject('p', 'k'), 'proposed', (p) => {
    let q = placeElement(placeElement(p, 'r', 'riser-molding', at(60, 60)), 'c', 'crown-molding', at(60, 100))
    q = setBoxSize(q, 'c', { width: 100 * INCH })
    q = setReturn(setReturn(q, 'c', 'returnLeft', 12 * INCH), 'c', 'returnRight', 12 * INCH)
    return placeElement(q, 'w', 'wall-cabinet', at(200, 100))
  })
  doc = addCabinetLine(doc, { id: 'l', company: 'Acme', style: 'Oak' })
  for (const [id, sku, list] of [['r', 'RM', 1000], ['c', 'CM', 2000], ['w', 'W3030', 5000]] as const) {
    doc = setLinePrice(setSku(doc, 'l', `add:${id}`, sku), 'l', `add:${id}`, { list, sale: list / 2 })
  }
  const line = (d: typeof doc) => d.cabinetLines![0]
  const pieces = (d: typeof doc, id: string) => stockPieces(d, line(d), `add:${id}`)

  it('counts whole stock lengths for the length and Returns of each, 96 inches until told otherwise', () => {
    expect(stockLength(line(doc), 'add:r')).toBe(96 * INCH)
    expect([pieces(doc, 'r'), pieces(doc, 'c'), pieces(doc, 'w')]).toEqual([1, 2, 1])
    const resized = (width: number) => pieces(editPlan(doc, 'proposed', (p) => setBoxSize(p, 'r', { width })), 'r')
    expect([resized(96 * INCH + 1), resized(192 * INCH), resized(1)]).toEqual([2, 2, 1])
    expect(pieces(setStockLength(doc, 'l', 'add:c', 40 * INCH), 'c')).toBe(4) // 124" of 40"
  })

  it('shares a stock length among moldings with the same SKU, in that Cabinet Line only', () => {
    let d = addCabinetLine(setSku(doc, 'l', 'add:r', 'CM'), { id: 'o', company: 'Other', style: 'Oak' })
    d = setStockLength(setSku(d, 'o', 'add:r', 'CM'), 'l', 'add:c', 48 * INCH)
    expect(d.cabinetLines!.map((l) => stockLength(l, 'add:r'))).toEqual([48 * INCH, 96 * INCH])
    expect(setStockLength(doc, 'l', 'add:r', 0)).toBe(doc)
    expect(setStockLength(d, 'o', 'add:c', 48 * INCH)).toBe(d) // it has no SKU there
  })

  it('multiplies totals and the Purchase price by the count, but never a price typed by hand', () => {
    expect(lineTotals(doc, line(doc))).toMatchObject({ list: 1000 + 2 * 2000 + 5000, toPay: 500 + 2 * 1000 + 2500 })
    const chosen = chooseCabinetLine(doc, 'l')
    const price = (d: typeof doc) => purchases(d).find((p) => p.changeId === 'add:c')!.price
    expect(price(chosen)).toBe(2000)
    expect(price(editPurchase(chosen, 'add:c', { price: 1500 }))).toBe(1500)
  })

  it('are Cabinets of their own to buy and install, with no suggested code', () => {
    expect(cabinetRows(doc).map((r) => [r.name, r.width / INCH, r.finishedSides])).toEqual([['Riser molding', 96, undefined], ['Crown molding', 100, undefined], ['Wall cabinet', 30, undefined]])
    expect(purchases(doc).map((p) => p.name)).toEqual(['Riser molding', 'Crown molding', 'Wall'])
    expect(tasks(doc).map((t) => t.name)).toContain('Install Crown molding')
    expect(cabinetCodeHint(doc.proposedPlan!.cabinets[0])).toBeUndefined()
  })

  it('counts a molding that replaces another', () => {
    const existing = editPlan(doc, 'existing', () => doc.proposedPlan!)
    const d = setSku(editPlan(existing, 'proposed', (p) => replaceElement(p, 'c', 'c2')), 'l', 'replace:c', 'CM')
    expect(stockPieces(d, line(d), 'replace:c')).toBe(2)
  })

  it('makes a changed Return a Modify, and opens Project files with or without Returns and stock lengths', () => {
    const kept = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(p, 'm', 'crown-molding', at(60, 60)))
    const changed = editPlan(kept, 'proposed', (p) => setReturn(p, 'm', 'returnLeft', 6 * INCH))
    expect(changes(changed)).toMatchObject([{ kind: 'modify', differences: [{ property: 'returnLeft', before: undefined, after: 6 * INCH }] }])
    expect(changes(editPlan(changed, 'proposed', (p) => setReturn(p, 'm', 'returnLeft', undefined)))).toEqual([])
    for (const d of [doc, setStockLength(doc, 'l', 'add:c', 40 * INCH)]) expect(importProject(exportProject(d))).toEqual(d)
  })
})

it('prints a long molding no further out than it reaches, Returns included', () => {
  const p = setReturn(add(room, 'm', 'crown-molding', 100, 20), 'm', 'returnLeft', 30 * INCH) // runs back past the Wall, to y = -11 1/2"
  const alone = printLayout(room).view
  const { view } = printLayout(p)
  expect((view.y - alone.y) / INCH).toBe(-11.5)
  expect(view.w).toBe(alone.w)
})
