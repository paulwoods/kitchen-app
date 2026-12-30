import { describe, expect, it } from 'vitest'
import { addPayment, budget, setAllowance, setContingency, type CostLine } from './budget.ts'
import { addPermit } from './permits.ts'
import { editPlan, createProject, deleteElement, drawWall, moveElement, placeElement, replaceElement } from './project.ts'
import { editPurchase } from './purchases.ts'
import { acceptQuote, addQuote, addSubcontractor } from './subcontractors.ts'
import { addTask } from './tasks.ts'

const IN = 16
// Three Changes: the sink moves (plumber rough-in, Inspection, finish), the fridge is replaced (a Purchase) and the
// Wall comes out.
let existing = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
existing = editPlan(existing, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 100 * IN }))
const plan = addSubcontractor(
  editPlan(existing, 'proposed', (d) => deleteElement(replaceElement(moveElement(d, 's1', { x: 18 * IN, y: 0 }), 'f1', 'f2'), 'w1')),
  { id: 'acme', name: 'Acme', contact: '', trades: ['plumber', 'demo'] },
)
const [SINK, FRIDGE, WALL] = ['relocate:s1', 'replace:f1', 'remove:w1']
const PLUMBING = ['relocate:s1/Plumber rough-in', 'relocate:s1/Inspection', 'relocate:s1/Plumber finish']
const allowed = setAllowance(setAllowance(setAllowance(plan, SINK, 100000), FRIDGE, 200000), WALL, 50000)
const line = (expected: number, committed = 0, actual = 0): CostLine => ({ expected, committed, actual, owed: committed - actual })

describe('the Budget', () => {
  it('starts out as the Allowances, plus Contingency, per Change and overall', () => {
    const doc = setContingency(allowed, 10)
    expect(budget(doc).byChange).toEqual(new Map([[SINK, line(110000)], [FRIDGE, line(220000)], [WALL, line(55000)]]))
    expect(budget(doc).total).toEqual(line(385000))
  })

  it('an Allowance is superseded by an accepted Quote or a Purchase price, not by a Quote still on offer', () => {
    let doc = addQuote(allowed, { id: 'q1', subcontractorId: 'acme', price: 150000, taskIds: PLUMBING })
    expect(budget(doc).byChange.get(SINK)).toEqual(line(100000))
    doc = editPurchase(acceptQuote(doc, 'q1'), FRIDGE, { price: 189900 })
    expect(budget(doc).byChange).toEqual(new Map([[SINK, line(150000, 150000)], [FRIDGE, line(189900, 189900)], [WALL, line(50000)]]))
  })

  it('a Purchase covered by an accepted Quote is left out, so it is not counted twice', () => {
    const quoted = addQuote(plan, { id: 'q2', subcontractorId: 'acme', price: 210000, taskIds: ['replace:f1/Install Fridge'] })
    const covered = editPurchase(quoted, FRIDGE, { price: 189900, quoteId: 'q2' })
    expect(budget(covered).byChange.get(FRIDGE)).toEqual(line(189900, 189900)) // the Quote isn't accepted yet
    expect(budget(acceptQuote(covered, 'q2')).byChange.get(FRIDGE)).toEqual(line(210000, 210000))
  })

  it('a Quote or Permit over several Changes is shared among them, and Payments follow what they pay for', () => {
    let doc = addQuote(plan, { id: 'q3', subcontractorId: 'acme', price: 100000, taskIds: [...PLUMBING, 'remove:w1/Remove Wall'] })
    doc = addPermit(acceptQuote(doc, 'q3'), { id: 'pm', type: 'building', fee: 30001, changeIds: [SINK, WALL] })
    doc = editPurchase(doc, FRIDGE, { price: 50000 })
    doc = [
      { id: 'pay1', date: '2027-01-05', amount: 40000, payee: 'Acme', for: { quoteId: 'q3' } }, // a deposit
      { id: 'pay2', date: '2027-01-06', amount: 30001, payee: 'City', for: { permitId: 'pm' } },
      { id: 'pay3', date: '2027-01-07', amount: 50000, payee: 'Best Buy', for: { purchaseId: FRIDGE } },
    ].reduce(addPayment, doc)
    expect(budget(doc).byChange).toEqual(new Map([
      [SINK, line(75000 + 15001, 75000 + 15001, 30000 + 15001)], // three of the Quote's four Tasks
      [FRIDGE, line(50000, 50000, 50000)],
      [WALL, line(25000 + 15000, 25000 + 15000, 10000 + 15000)],
    ]))
    expect(budget(doc).total).toEqual(line(180001, 180001, 120001))
  })

  it('a Quote for a Task tied to no Change, or a Permit covering none, still counts overall', () => {
    let doc = addTask(plan, 't', { name: 'Haul away', trade: 'demo', phase: 'demo' })
    doc = acceptQuote(addQuote(doc, { id: 'q4', subcontractorId: 'acme', price: 20000, taskIds: ['manual:t'] }), 'q4')
    doc = setContingency(addPermit(doc, { id: 'pm', type: 'building', fee: 10000, changeIds: [] }), 50)
    expect(budget(doc).unlinked).toEqual(line(45000, 30000))
    expect(budget(doc).total).toEqual(line(45000, 30000))
  })

  it('says which Changes are not priced: those with no accepted Quote, price or Allowance', () => {
    const notPriced = (doc: typeof plan) => budget(doc).notPriced
    expect(notPriced(plan)).toEqual([WALL, SINK, FRIDGE])
    expect(notPriced(allowed)).toEqual([])
    // free is priced
    expect(notPriced(setAllowance(plan, WALL, 0))).toEqual([SINK, FRIDGE])
    expect(notPriced(editPurchase(plan, FRIDGE, { price: 0 }))).toEqual([WALL, SINK])
    // a Permit fee alone is not a price
    expect(notPriced(addPermit(plan, { id: 'pm', type: 'plumbing', fee: 10000, changeIds: [SINK] }))).toEqual([WALL, SINK, FRIDGE])
    // a Quote prices the Changes of its Tasks once accepted, and the Purchase its price includes
    const quote = addQuote(plan, { id: 'q', subcontractorId: 'acme', price: 90000, taskIds: [PLUMBING[0]] })
    expect(notPriced(quote)).toEqual([WALL, SINK, FRIDGE])
    expect(notPriced(acceptQuote(quote, 'q'))).toEqual([WALL, FRIDGE])
    expect(notPriced(editPurchase(quote, FRIDGE, { quoteId: 'q' }))).toEqual([WALL, SINK, FRIDGE])
    expect(notPriced(acceptQuote(editPurchase(quote, FRIDGE, { quoteId: 'q' }), 'q'))).toEqual([WALL])
  })

  it('refuses a negative Allowance or Contingency, an Allowance for no Change and a Payment for nothing recorded', () => {
    expect(setAllowance(plan, SINK, -1)).toBe(plan)
    expect(setAllowance(plan, 'add:nothing', 100)).toBe(plan)
    expect(setContingency(plan, -5)).toBe(plan)
    expect(addPayment(plan, { id: 'x', date: '2027-01-01', amount: 100, payee: '', for: { quoteId: 'nope' } })).toBe(plan)
    expect(addPayment(plan, { id: 'x', date: '2027-01-01', amount: -1, payee: '', for: { purchaseId: FRIDGE } })).toBe(plan)
  })
})
