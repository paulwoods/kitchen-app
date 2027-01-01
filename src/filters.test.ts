import { describe, expect, it } from 'vitest'
import { addPayment, setAllowance } from './domain/budget.ts'
import { addCabinetLine, setSku } from './domain/cabinetLines.ts'
import { addPermit, decidePermit, recordInspection } from './domain/permits.ts'
import { createProject, deleteElement, drawWall, editPlan, placeElement, setBoxFinish, setBoxNotes, setFinishedSide, setInsideFinish } from './domain/project.ts'
import { editPurchase } from './domain/purchases.ts'
import { addQuote, addSubcontractor } from './domain/subcontractors.ts'
import { addTask, editTask } from './domain/tasks.ts'
import { addWarranty } from './domain/warranties.ts'
import { LISTS, matches, readFilters, writeFilters, type FilteredScreen } from './filters.ts'

const IN = 16
// A Wall comes out; a fridge and a base cabinet go in. Ann is the plumber and electrician, Bob the drywaller.
let doc = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }))
doc = editPlan(doc, 'proposed', (p) => placeElement(placeElement(deleteElement(p, 'w1'), 'f1', 'fridge', { x: 40 * IN, y: 40 * IN }), 'c1', 'base-cabinet', { x: 100 * IN, y: 40 * IN }))
doc = addSubcontractor(doc, { id: 'ann', name: 'Ann Lee', contact: 'ann@example.com', trades: ['plumber', 'electrician'] })
doc = addSubcontractor(doc, { id: 'bob', name: 'Bob', contact: '555-0100', trades: ['drywall'] })
doc = editTask(doc, 'remove:w1/Close up', { subcontractorId: 'bob', status: 'blocked' })
doc = addTask(doc, 'bin', { name: 'Order dumpster', trade: 'electrician', phase: 'planning' })
doc = editPurchase(doc, 'add:f1', { item: 'RF28', supplier: 'Appliance Barn', status: 'ordered' })

const found = (screen: FilteredScreen, search: string, d = doc) => LISTS[screen].rows(d).filter((r) => matches(r, readFilters(search, LISTS[screen].choices(d)))).map((r) => r.id)

describe('matching', () => {
  it('lists everything with nothing set', () => {
    expect(found('tasks', '')).toHaveLength(LISTS.tasks.rows(doc).length)
    expect(found('tasks', '?q=+')).toHaveLength(LISTS.tasks.rows(doc).length)
  })

  it('finds a Task by its name in any case, and by its Phase, Trade, Subcontractor, status and warnings', () => {
    for (const q of ['CLOSE', 'close-up', 'drywall', 'bob', 'blocked']) expect(found('tasks', `?q=${q}`), q).toEqual(['remove:w1/Close up'])
    const early = editTask(editTask(doc, 'remove:w1/Remove Wall', { start: '2027-03-10' }), 'remove:w1/Finish', { start: '2027-03-01' })
    expect(found('tasks', '?q=starts+before', early)).toEqual(['remove:w1/Finish'])
  })

  it('needs every word typed, wherever in the row each one is', () => {
    expect(found('tasks', '?q=bob+close')).toEqual(['remove:w1/Close up'])
    expect(found('tasks', '?q=bob+dumpster')).toEqual([])
  })

  it('combines the search with every filter', () => {
    expect(found('tasks', '?trade=drywall&status=blocked&subcontractor=bob&attention=yes&q=close')).toEqual(['remove:w1/Close up'])
    expect(found('tasks', '?trade=drywall&status=done')).toEqual([])
    expect(found('tasks', '?trade=electrician')).toEqual(['manual:bin'])
    expect(found('tasks', '?attention=yes')).toEqual(['remove:w1/Close up'])
  })

  it('finds a Purchase by its item and supplier, status, and whether it needs attention', () => {
    for (const search of ['?q=rf28', '?q=barn', '?status=ordered']) expect(found('purchases', search), search).toEqual(['add:f1'])
    expect(found('purchases', '?attention=yes')).toEqual([])
    const gone = editPlan(doc, 'proposed', (p) => deleteElement(p, 'f1'))
    expect(found('purchases', '?attention=yes', gone)).toEqual(['add:f1'])
    const quoted = editPurchase(addQuote(doc, { id: 'q', subcontractorId: 'ann', price: 100, taskIds: ['manual:bin'] }), 'add:c1', { quoteId: 'q' })
    expect(found('purchases', '?q=ann', quoted)).toEqual(['add:c1'])
  })

  it('finds a Warranty by what it is for, who gives it, its terms and its marks', () => {
    const w = { id: 'w', for: { purchaseId: 'add:f1' }, name: 'Fridge', length: { unit: 'years' as const, count: 1 }, start: '2020-01-01', terms: 'Parts only' }
    const covered = addWarranty(addWarranty(doc, w), { ...w, id: 'c', for: { purchaseId: 'add:c1' }, name: 'Base', start: undefined, givenBy: 'Kraft', terms: undefined })
    for (const q of ['fridge', 'rf28', 'barn', 'parts', 'ended']) expect(found('warranties', `?q=${q}`, covered), q).toEqual(['w'])
    expect(found('warranties', '?q=kraft', covered)).toEqual(['c'])
    expect(found('warranties', '?q=returned', editPurchase(covered, 'add:f1', { status: 'returned' }))).toEqual(['w'])
  })

  it('finds a Subcontractor by contact, and by any of their Trades', () => {
    expect(found('subcontractors', '?q=example.com')).toEqual(['ann'])
    expect(found('subcontractors', '?trade=electrician')).toEqual(['ann'])
  })

  it('finds a Permit and a suggestion alike, by type and by what they say', () => {
    let d = decidePermit(doc, 'remove:w1', 'dismissed')
    d = addPermit(addPermit(d, { id: 'b', type: 'building', number: 'B-17', changeIds: ['remove:w1'] }), { id: 'e', type: 'electrical', changeIds: [] })
    d = recordInspection(d, 'e', 'final', { result: 'failed', notes: 'No GFCI' })
    expect(found('permits', '?type=building', d)).toEqual(['remove:w1', 'b'])
    expect(found('permits', '?q=dismissed', d)).toEqual(['remove:w1'])
    expect(found('permits', '?q=remove+wall', d)).toEqual(['remove:w1', 'b'])
    expect(found('permits', '?q=gfci', d)).toEqual(['e'])
    expect(found('permits', '?q=not+scheduled', d)).toEqual(['b', 'e'])
  })

  it('finds a Cabinet by its Finish on the Proposed Plan', () => {
    const d = editPlan(doc, 'proposed', (p) => setBoxFinish(p, 'c1', 'Navy blue'))
    expect(found('cabinets', '?q=navy', d)).toEqual(['add:c1'])
    expect(found('cabinets', '?q=navy')).toEqual([])
  })

  it('finds a Cabinet by its Inside finish', () => {
    const d = editPlan(doc, 'proposed', (p) => setInsideFinish(p, 'c1', 'Maple'))
    expect(found('cabinets', '?q=maple', d)).toEqual(['add:c1'])
  })

  it('finds a Cabinet by its Finished Sides', () => {
    const d = editPlan(doc, 'proposed', (p) => setFinishedSide(setFinishedSide(p, 'c1', 'finishedLeft', true), 'c1', 'finishedRight', true))
    expect(found('cabinets', '?q=left+and+right', d)).toEqual(['add:c1'])
    expect(found('cabinets', '?q=right')).toEqual([])
  })

  it('finds a Cabinet by its Notes, on any of their lines', () => {
    const d = editPlan(doc, 'proposed', (p) => setBoxNotes(p, 'c1', 'filler strip\nask about soft-close'))
    expect(found('cabinets', '?q=soft-close+filler', d)).toEqual(['add:c1'])
    expect(found('cabinets', '?q=soft-close')).toEqual([])
  })

  it('finds a Cabinet by a SKU, and a line of the Budget or a Payment by its name or payee', () => {
    const d = setSku(addCabinetLine(doc, { id: 'l', company: 'RTA', style: 'Shaker' }), 'l', 'add:c1', 'HH-B24')
    expect(found('cabinets', '?q=hh-b24', d)).toEqual(['add:c1'])
    expect(found('cabinets', '?q=fridge', d)).toEqual([])
    const paid = addPayment(setAllowance(doc, 'remove:w1', 100), { id: 'pay', date: '2027-01-02', amount: 500, payee: 'Joe', for: { purchaseId: 'add:f1' } })
    expect(found('budget', '?q=joe', paid)).toEqual(['pay'])
    expect(found('budget', '?q=fridge', paid)).toEqual(['add:f1', 'pay'])
  })
})

describe('the address', () => {
  const choices = LISTS.tasks.choices(doc)
  it('reads back what it wrote', () => {
    const query = { q: 'a & b', trade: 'cabinet installer', attention: 'yes' }
    expect(readFilters(writeFilters(query), choices)).toEqual(query)
    expect(writeFilters({ trade: 'electrician' })).toBe('?trade=electrician')
    expect(writeFilters({ q: '', trade: '' })).toBe('')
  })
  it('ignores a value or a filter the list does not have', () => {
    expect(readFilters('?trade=wizard&status=done&subcontractor=nobody&attention=no&type=building&x=%', choices)).toEqual({ status: 'done' })
  })
})
