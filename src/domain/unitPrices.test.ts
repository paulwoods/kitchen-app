import { describe, expect, it } from 'vitest'
import { budget, setAllowance, setContingency, type CostLine } from './budget.ts'
import { exportProject, importProject } from './projectFile.ts'
import { countertopCorner, createProject, deleteElement, drawCountertop, drawFlooring, editPlan, moveElement, placeElement, replaceElement, setCountertopMaterial, setFlooringMaterial, type Plan, type Point, type ProjectDocument } from './project.ts'
import { editPurchase, purchases } from './purchases.ts'
import { acceptQuote, addQuote, addSubcontractor } from './subcontractors.ts'
import { setUnitPrice, squareFeet, unitPriceRows } from './unitPrices.ts'

const inches = (...pts: [number, number][]): Point[] => pts.map(([x, y]) => ({ x: x * 16, y: y * 16 }))
const box = (x: number, y: number, w: number, h: number) => inches([x, y], [x + w, y], [x + w, y + h], [x, y + h])
// 240" by 25 1/2", its Overhang included: 42.5 sq ft.
const COUNTER = box(0, 0, 240, 25.5)
const counter = (plan: Plan, id: string, points = COUNTER, material = 'Quartz') =>
  setCountertopMaterial(drawCountertop(placeElement(plan, `under ${id}`, 'base-cabinet', { x: points[0].x + 20 * 16, y: points[0].y + 12 * 16 }), id, points), id, material)

const empty = createProject('p', 'k')
const proposed = (edit: (p: Plan) => Plan, doc = empty) => editPlan(doc, 'proposed', edit)
const quartz = setUnitPrice(proposed((p) => counter(p, 't1')), 'countertop', 'Quartz', 6500)
const T1 = 'add:t1'
const quantity = (doc: ProjectDocument, id: string) => purchases(doc).find((p) => p.id === id)?.quantity
const line = (expected: number, committed = 0): CostLine => ({ expected, committed, actual: 0, owed: committed })
const costOf = (doc: ProjectDocument, id = T1) => budget(doc).byChange.get(id)

describe('the area of an outline', () => {
  it('is an L-shaped one\'s whole area, whichever way round it was drawn, to the nearest 0.1 sq ft', () => {
    const l = inches([0, 0], [96, 0], [96, 25.5], [25.5, 25.5], [25.5, 85.5], [0, 85.5]) // 3978 sq in, 27.625 sq ft
    expect(squareFeet(l)).toBe(27.6)
    expect(squareFeet(l.toReversed())).toBe(27.6)
    expect(squareFeet(box(0, 0, 6, 6))).toBe(0.3) // 0.25
    expect(squareFeet(COUNTER)).toBe(42.5)
  })
})

describe('the quantity cost of a Purchase', () => {
  it('is of an L-shaped Countertop as drawn, its Overhang included', () => {
    const doc = proposed((p) => {
      const run = [[12, 12, 0], [36, 12, 0], [60, 12, 0], [12, 36, 270], [12, 60, 270]] // along the top, and down the left facing right
      const [base] = placeElement(p, 'c', 'base-cabinet', { x: 0, y: 0 }).cabinets
      const under = { ...p, cabinets: run.map(([x, y, angle], i) => ({ ...base, id: `c${i}`, position: { x: x * 16, y: y * 16 }, angle })) }
      const l = inches([0, 0], [72, 0], [72, 24], [24, 24], [24, 72], [0, 72]).map((at) => countertopCorner(under, at).point)
      return setCountertopMaterial(drawCountertop(under, 't1', l), 't1', 'Quartz')
    }, setUnitPrice(empty, 'countertop', 'Quartz', 6500))
    // The Cabinets cover 20 sq ft; with 1 1/2" all round, 75 x 27 + 27 x 48 = 3321 sq in.
    expect(quantity(doc, T1)).toMatchObject({ squareFeet: 23.1, cost: 150150 })
  })

  it('is its area times the Unit Price of its material, to the cent, and is not a price', () => {
    expect(quantity(quartz, T1)).toEqual({ squareFeet: 42.5, unitPrice: 6500, cost: 276250 })
    expect(purchases(quartz).find((p) => p.id === T1)).not.toHaveProperty('price')
    expect(quantity(setUnitPrice(quartz, 'countertop', 'Quartz', 333), T1)?.cost).toBe(14153) // 14152.5
  })

  it('goes by the material whatever its capitals and spaces, a Countertop\'s apart from a Flooring\'s', () => {
    const doc = proposed((p) => drawFlooring(counter(counter(p, 't2', box(0, 60, 120, 24), 'quartz '), 't3', box(0, 120, 120, 24), 'White  Oak'), 'f1', box(0, 0, 120, 120), 'quartz'), quartz)
    expect(quantity(doc, 'add:t2')?.unitPrice).toBe(6500)
    expect(quantity(doc, 'add:f1')).toBeUndefined()
    expect(quantity(setUnitPrice(doc, 'countertop', ' white oak', 4000), 'add:t3')?.unitPrice).toBe(4000)
    expect(quantity(setUnitPrice(doc, 'flooring', 'QUARTZ', 1000), 'add:f1')?.cost).toBe(100000)
  })

  it('counts each Flooring once, in full, whatever stands on it or overlaps it', () => {
    const doc = proposed((p) => drawFlooring(drawFlooring(counter(p, 't1'), 'f1', box(0, 0, 240, 120), 'Vinyl'), 'f2', box(0, 0, 120, 120), 'vinyl'))
    expect(quantity(setUnitPrice(doc, 'flooring', 'Vinyl', 100), 'add:f1')?.squareFeet).toBe(200)
    expect(unitPriceRows(doc).find((r) => r.kind === 'flooring')).toMatchObject({ material: 'Vinyl', squareFeet: 300 })
  })

  it('is for an Add or a Replace only, and never for a Purchase whose Change is gone', () => {
    const existing = setUnitPrice(editPlan(empty, 'existing', (p) => drawFlooring(counter(p, 'old'), 'floor', box(0, 0, 240, 120), 'Vinyl')), 'countertop', 'Quartz', 6500)
    expect(quantity(proposed((p) => replaceElement(p, 'old', 'new'), existing), 'replace:old')?.cost).toBe(276250)
    const kept = [
      proposed((p) => setCountertopMaterial(p, 'old', 'Granite'), existing), proposed((p) => moveElement(p, 'old', { x: 0, y: 160 }), existing),
      proposed((p) => deleteElement(p, 'old'), existing), proposed((p) => setFlooringMaterial(p, 'floor', 'Tile'), existing),
    ]
    for (const doc of kept) {
      expect(purchases(doc)).toEqual([])
      expect(unitPriceRows(doc)).toEqual([])
      expect(budget(doc).total).toEqual(line(0))
    }
    const gone = proposed((p) => deleteElement(p, 't1'), editPurchase(quartz, T1, { status: 'ordered' }))
    expect(purchases(gone).find((p) => p.id === T1)).toMatchObject({ orphaned: true })
    expect(quantity(gone, T1)).toBeUndefined()
  })
})

describe('the quantity cost in the Budget', () => {
  it('is Expected, with Contingency on top, and never Committed or owed, even once ordered', () => {
    for (const status of ['needed', 'ordered'] as const) {
      const doc = editPurchase(quartz, T1, { status })
      expect(costOf(doc)).toEqual(line(276250))
      expect(budget(doc).notPriced).not.toContain(T1)
      expect(budget(setContingency(doc, 10)).total).toEqual(line(303875))
    }
  })

  it('gives way to a typed price, 0 included, and stands in for the Allowance, which is kept', () => {
    const doc = setAllowance(quartz, T1, 100000)
    expect(costOf(doc)).toEqual(line(276250))
    expect(costOf(setUnitPrice(doc, 'countertop', 'Quartz', undefined))).toEqual(line(100000))
    const typed = editPurchase(doc, T1, { price: 250000 })
    expect(costOf(typed)).toEqual(line(250000, 250000))
    expect(budget(setUnitPrice(quartz, 'countertop', 'Quartz', undefined)).notPriced).toContain(T1)
    expect(quantity(typed, T1)).toBeUndefined()
    expect(costOf(editPurchase(doc, T1, { price: 0 }))).toEqual(line(0))
    expect(budget(typed).quantities.size).toBe(0)
  })

  it('counts beside an accepted Quote, unless that Quote is marked as covering the Purchase', () => {
    const sub = addSubcontractor(setAllowance(quartz, T1, 100000), { id: 's', name: 'S', contact: '', trades: ['countertop fabricator'] })
    const offered = addQuote(sub, { id: 'q', subcontractorId: 's', price: 50000, taskIds: ['add:t1/Install Countertop'] })
    const accepted = acceptQuote(offered, 'q')
    expect(costOf(accepted)).toEqual(line(326250, 50000))
    expect(budget(accepted).quantities.get(T1)?.cost).toBe(276250)
    expect(costOf(editPurchase(offered, T1, { quoteId: 'q' }))).toEqual(line(276250)) // not accepted yet
    const covered = editPurchase(accepted, T1, { quoteId: 'q' })
    expect(costOf(covered)).toEqual(line(50000, 50000))
    expect(budget(covered).quantities.size).toBe(0)
  })

  it('keeps the Allowance out when the covering Quote is for other Tasks', () => {
    let doc = proposed((p) => drawFlooring(p, 'f1', box(0, 0, 120, 120), 'Vinyl'), setAllowance(quartz, T1, 100000))
    doc = addSubcontractor(doc, { id: 's', name: 'S', contact: '', trades: ['flooring'] })
    doc = acceptQuote(addQuote(doc, { id: 'q', subcontractorId: 's', price: 50000, taskIds: ['add:f1/Install Flooring'] }), 'q')
    expect(costOf(editPurchase(doc, T1, { quoteId: 'q' }))).toEqual(line(0))
  })
})

describe('the Unit Prices', () => {
  it('list one row per material being bought, and Countertops with none as such', () => {
    const doc = proposed((p) => counter(counter(p, 't2', box(0, 60, 120, 24), ' QUARTZ'), 't3', box(0, 120, 120, 24), ''), quartz)
    expect(unitPriceRows(doc)).toEqual([
      { kind: 'countertop', material: 'Quartz', squareFeet: 62.5, unitPrice: 6500 },
      { kind: 'countertop', squareFeet: 20 },
    ])
  })

  it('are kept while their material is out of use', () => {
    const granite = proposed((p) => setCountertopMaterial(p, 't1', 'Granite'), quartz)
    expect(unitPriceRows(granite)).toEqual([{ kind: 'countertop', material: 'Granite', squareFeet: 42.5 }])
    expect(quantity(proposed((p) => setCountertopMaterial(p, 't1', 'quartz'), granite), T1)?.cost).toBe(276250)
  })

  it('refuse a negative price and no material', () => {
    expect(setUnitPrice(quartz, 'countertop', 'Quartz', -1)).toBe(quartz)
    expect(setUnitPrice(quartz, 'countertop', 'Quartz', NaN)).toBe(quartz)
    expect(setUnitPrice(quartz, 'countertop', '  ', 100)).toBe(quartz)
  })

  it('survive a Project file, which is refused if they are damaged; one without them still opens', () => {
    expect(importProject(exportProject(quartz)).project).toEqual(quartz)
    expect(importProject(exportProject(empty)).project).not.toHaveProperty('unitPrices')
    for (const unitPrices of [[], 65, { 'countertop:quartz': '65' }, { 'countertop:quartz': -1 }]) expect(() => importProject(JSON.stringify({ ...quartz, unitPrices }))).toThrow('damaged')
  })
})
