import { describe, expect, it } from 'vitest'
import { editPlan, createProject, deleteElement, drawCountertop, drawFlooring, drawWall, moveElement, placeElement, replaceElement, setBoxCode } from './project.ts'
import { deliveryWarnings, editPurchase, expectedDelivery, purchases } from './purchases.ts'
import { editTask } from './tasks.ts'

const IN = 16
const square = [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }, { x: 0, y: 120 * IN }]
// The Existing Plan: one Wall, a fridge and a sink with its drain.
let existing = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'd1', 'drain', { x: 60 * IN, y: 50 * IN }))
const listed = (doc: typeof existing) => purchases(doc).map((p) => `${p.changeId}: ${p.name} (${p.status})`)

describe('Purchases generated from Changes', () => {
  it('every buyable Plan Element added or replaced needs buying', () => {
    const doc = editPlan(existing, 'proposed', (d) => {
      let x = placeElement(d, 'c1', 'base-cabinet', { x: 20 * IN, y: 20 * IN })
      x = drawCountertop(x, 't1', square)
      x = drawFlooring(x, 'fl', square, 'Vinyl')
      return replaceElement(x, 'f1', 'f2')
    })
    expect(listed(doc)).toEqual(['add:c1: Base (needed)', 'replace:f1: Fridge (needed)', 'add:t1: Countertop (needed)', 'add:fl: Flooring (needed)'])
  })

  it('nothing to buy for a Remove, a Relocate, a Wall, an Opening or a Utility Point', () => {
    const doc = editPlan(existing, 'proposed', (d) => {
      let x = deleteElement(d, 'f1')
      x = moveElement(x, 's1', { x: 16 * IN, y: 0 })
      x = drawWall(x, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN })
      x = placeElement(x, 'win', 'window', { x: 60 * IN, y: 0 })
      return placeElement(x, 'o1', 'outlet', { x: 30 * IN, y: 30 * IN })
    })
    expect(listed(doc)).toEqual([])
  })
})

describe("the Owner-Builder's details of a Purchase", () => {
  const fridge = editPlan(existing, 'proposed', (d) => replaceElement(d, 'f1', 'f2'))

  it('are kept by its Change, however often the Purchases are worked out again', () => {
    const doc = editPurchase(fridge, 'replace:f1', { item: 'RF28', supplier: 'Best Buy', price: 189900, status: 'ordered', ordered: '2027-02-01', leadTime: 21 })
    const later = editPlan(doc, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }))
    expect(purchases(later)).toEqual([
      { changeId: 'replace:f1', name: 'Fridge', item: 'RF28', supplier: 'Best Buy', price: 189900, status: 'ordered', ordered: '2027-02-01', leadTime: 21, orderedFor: expect.any(String) },
    ])
    expect(purchases(editPurchase(later, 'replace:f1', { status: 'delivered', delivered: '2027-02-20' }))[0]).toMatchObject({ item: 'RF28', status: 'delivered', delivered: '2027-02-20' })
  })

  it('leave a Purchase that does not exist alone', () => {
    expect(editPurchase(fridge, 'add:nothing', { item: 'x' })).toBe(fridge)
  })
})

describe('the delivery warning', () => {
  // A new fridge: Remove Fridge (demo), then Install Fridge (install).
  const fridge = editPlan(existing, 'proposed', (d) => replaceElement(d, 'f1', 'f2'))
  const installOn = (doc: typeof fridge, start: string) => editTask(doc, 'replace:f1/Install Fridge', { start })
  const warned = (doc: typeof fridge) => [...deliveryWarnings(doc)].map(([id, p]) => `${id} < ${p.name}`)

  it('flags an install Task scheduled before its Purchase is expected', () => {
    const doc = editPurchase(installOn(fridge, '2027-02-10'), 'replace:f1', { expected: '2027-02-15' })
    expect(warned(doc)).toEqual(['replace:f1/Install Fridge < Fridge'])
    expect(warned(editPurchase(doc, 'replace:f1', { expected: '2027-02-10' }))).toEqual([])
  })

  it('works out the expected delivery from the order date and Lead Time when none is recorded', () => {
    const ordered = editPurchase(fridge, 'replace:f1', { ordered: '2027-02-01', leadTime: 21 }) // due 2027-02-22
    expect(warned(installOn(ordered, '2027-02-21'))).toEqual(['replace:f1/Install Fridge < Fridge'])
    expect(warned(installOn(ordered, '2027-02-22'))).toEqual([])
  })

  it('is silent once the Purchase is delivered, and for Tasks that install nothing', () => {
    const late = editPurchase(installOn(fridge, '2027-02-10'), 'replace:f1', { expected: '2027-02-15' })
    expect(warned(editPurchase(late, 'replace:f1', { status: 'delivered' }))).toEqual([])
    expect(warned(editTask(late, 'replace:f1/Remove Fridge', { start: '2027-01-01' }))).toEqual(['replace:f1/Install Fridge < Fridge'])
  })

  it('covers Flooring, installed in the finish Phase', () => {
    const floor = editPlan(existing, 'proposed', (d) => drawFlooring(d, 'fl', square, 'Vinyl'))
    const doc = editPurchase(editTask(floor, 'add:fl/Install Flooring', { start: '2027-03-01' }), 'add:fl', { expected: '2027-03-05' })
    expect(warned(doc)).toEqual(['add:fl/Install Flooring < Flooring'])
  })

  it('covers a Cabinet with a Cabinet Code, even once its install Task is moved to another Phase', () => {
    const coded = editPlan(existing, 'proposed', (d) => setBoxCode(placeElement(d, 'c1', 'base-cabinet', { x: 20 * IN, y: 20 * IN }), 'c1', 'B24'))
    const doc = editPurchase(editTask(coded, 'add:c1/Install Base', { phase: 'finish', start: '2027-03-01' }), 'add:c1', { expected: '2027-03-05' })
    expect(warned(doc)).toEqual(['add:c1/Install Base < Base B24'])
  })
})

describe('the expected delivery', () => {
  it('is unknown when a Lead Time runs past any real date', () => {
    expect(expectedDelivery({ changeId: 'x', name: 'Fridge', status: 'ordered', ordered: '2027-02-01', leadTime: 1e9 })).toBeUndefined()
  })
})
