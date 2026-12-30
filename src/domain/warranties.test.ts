import { describe, expect, it } from 'vitest'
import { monthsAfter } from './dates.ts'
import { createProject, deleteElement, duplicateProject, editPlan, placeElement, type ProjectDocument } from './project.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'
import { editPurchase } from './purchases.ts'
import { acceptQuote, addQuote, addSubcontractor, withdrawQuote } from './subcontractors.ts'
import { addWarranty, deleteWarranty, editWarranty, isEnded, sortedWarranties, warranties, warrantyEnd, warrantyMark, warrantyStart, warrantyTargets, type Warranty } from './warranties.ts'

const FRIDGE = 'add:f'
let base = editPlan(createProject('p', 'k'), 'proposed', (p) => placeElement(p, 'f', 'fridge', { x: 640, y: 640 }))
base = addSubcontractor(base, { id: 'acme', name: 'Acme', contact: '', trades: ['appliance installer'] })
base = acceptQuote(addQuote(base, { id: 'q', subcontractorId: 'acme', price: 10000, taskIds: ['add:f/Install Fridge'] }), 'q')
const delivered = editPurchase(base, FRIDGE, { status: 'delivered', delivered: '2027-01-31' })

const YEAR: Warranty['length'] = { unit: 'years', count: 1 }
const onFridge = (w: Partial<Warranty> = {}): Warranty => ({ id: 'w', for: { purchaseId: FRIDGE }, name: 'Fridge', length: YEAR, ...w })
const onWork = (w: Partial<Warranty> = {}): Warranty => ({ id: 'v', for: { quoteId: 'q' }, name: 'Quote: Acme, $100.00', length: YEAR, ...w })
const add = (doc: ProjectDocument, ...all: Warranty[]) => all.reduce(addWarranty, doc)
const end = (doc: ProjectDocument, id = 'w') => warrantyEnd(doc, warranties(doc).find((w) => w.id === id)!)
const mark = (doc: ProjectDocument) => warrantyMark(doc, warranties(doc)[0])

it.each([
  ['2027-01-15', 12, '2028-01-15'],
  ['2027-01-31', 1, '2027-02-28'],
  ['2028-01-31', 1, '2028-02-29'],
  ['2027-08-31', 3, '2027-11-30'],
  ['2027-12-31', 2, '2028-02-29'],
  ['2028-02-29', 12, '2029-02-28'],
  ['2028-02-29', 48, '2032-02-29'],
  ['2027-02-28', 1, '2027-03-28'],
  ['0050-03-31', 1, '0050-04-30'],
  ['9999-06-01', 6, '9999-12-01'],
  ['9999-06-01', 7, undefined],
  ['2027-01-15', 1e300, undefined],
  ['12027-01-15', 1, undefined],
])('%s and %d months more is %s', (date, months, then) => {
  expect(monthsAfter(date, months)).toBe(then)
})

describe('when a Warranty starts and ends', () => {
  it('goes by the delivered date, and follows it', () => {
    const doc = add(delivered, onFridge({ length: { unit: 'months', count: 1 } }))
    expect(end(doc)).toBe('2027-02-28')
    expect(end(editPurchase(doc, FRIDGE, { delivered: '2027-03-10' }))).toBe('2027-04-10')
    expect(end(editPurchase(doc, FRIDGE, { delivered: undefined }))).toBeUndefined()
  })

  it('goes by a typed start instead, whatever the delivered date becomes, until that is cleared', () => {
    const doc = add(delivered, onFridge({ start: '2027-02-05' }))
    expect(end(editPurchase(doc, FRIDGE, { delivered: '2027-03-10' }))).toBe('2028-02-05')
    expect(end(editWarranty(doc, 'w', { start: undefined }))).toBe('2028-01-31')
  })

  it('has no start on a Quote until one is typed, and no end without one or for a lifetime', () => {
    const doc = add(delivered, onWork(), onFridge({ length: { unit: 'lifetime' } }))
    expect(warrantyStart(doc, warranties(doc)[0])).toBeUndefined()
    expect(end(doc, 'v')).toBeUndefined()
    expect(end(doc)).toBeUndefined()
    expect(end(editWarranty(doc, 'v', { start: '2027-05-01' }), 'v')).toBe('2028-05-01')
  })

  it('lets a Purchase have two that end on different dates', () => {
    const doc = add(delivered, onFridge(), onFridge({ id: 'compressor', length: { unit: 'years', count: 10 } }))
    expect([end(doc), end(doc, 'compressor')]).toEqual(['2028-01-31', '2037-01-31'])
  })

  it('has ended only once its last day has passed', () => {
    const doc = add(delivered, onFridge())
    expect(['2028-01-31', '2028-02-01'].map((today) => isEnded(doc, warranties(doc)[0], today))).toEqual([false, true])
  })
})

describe('what a Warranty can be added for', () => {
  const offered = (doc: ProjectDocument) => { const t = warrantyTargets(doc); return [t.purchases.map((p) => p.id), t.quotes.map((q) => q.id)] }

  it('is every Purchase but a returned one, and accepted Quotes only', () => {
    expect(offered(base)).toEqual([[FRIDGE], ['q']])
    const neither = withdrawQuote(editPurchase(base, FRIDGE, { status: 'returned' }), 'q')
    expect(offered(neither)).toEqual([[], []])
    expect(add(neither, onFridge(), onWork())).toBe(neither)
  })

  it('needs a length that is a whole number, 1 or more', () => {
    for (const count of [0, -1, 1.5, NaN]) {
      expect(add(base, onFridge({ length: { unit: 'years', count } }))).toBe(base)
      const doc = add(base, onFridge())
      expect(editWarranty(doc, 'w', { length: { unit: 'months', count } })).toBe(doc)
    }
  })
})

describe("a Warranty's mark", () => {
  it('comes and goes with the return of its Purchase', () => {
    const doc = add(delivered, onFridge())
    expect(mark(doc)).toBeUndefined()
    const returned = editPurchase(doc, FRIDGE, { status: 'returned' })
    expect(mark(returned)).toBe('returned')
    expect(mark(editPurchase(returned, FRIDGE, { status: 'delivered' }))).toBeUndefined()
  })

  it('comes and goes with the acceptance of its Quote', () => {
    const doc = add(base, onWork())
    expect(mark(doc)).toBeUndefined()
    expect(mark(withdrawQuote(doc, 'q'))).toBe('not accepted')
    expect(mark(acceptQuote(withdrawQuote(doc, 'q'), 'q'))).toBeUndefined()
    expect(mark({ ...doc, quotes: [] })).toBe('gone')
  })

  it('says when its Purchase is gone, though not while one ordered for a Change since undone is still listed', () => {
    const gone = (doc: ProjectDocument) => editPlan(doc, 'proposed', (p) => deleteElement(p, 'f'))
    expect(mark(gone(add(base, onFridge())))).toBe('gone')
    const ordered = gone(add(delivered, onFridge()))
    expect(mark(ordered)).toBeUndefined()
    const returned = editPurchase(ordered, FRIDGE, { status: 'returned' })
    expect(mark(returned)).toBe('gone')
    expect(warranties(returned)[0].name).toBe('Fridge')
    expect(end(returned)).toBe('2028-01-31')
  })
})

it('is listed soonest to end first, then for a lifetime, then not started, then ended and marked ones', () => {
  const started = (id: string, start: string, more: Partial<Warranty> = {}) => onWork({ id, start, ...more })
  const doc = editPurchase(add(delivered,
    onFridge({ id: 'marked' }), onWork({ id: 'unstarted' }), started('ended', '2020-01-01'), started('lifetime', '2027-01-01', { length: { unit: 'lifetime' } }),
    started('endless', '9999-01-01'), started('later', '2027-06-01'), started('sooner', '2027-03-01')), FRIDGE, { status: 'returned' })
  expect(sortedWarranties(doc, '2027-04-01').map((w) => w.id)).toEqual(['sooner', 'later', 'endless', 'lifetime', 'unstarted', 'ended', 'marked'])
})

it('is edited field by field, and stays until it is deleted', () => {
  const doc = editWarranty(add(delivered, onFridge({ terms: 'Parts only' })), 'w', { givenBy: 'Samsung' })
  expect(warranties(doc)).toEqual([onFridge({ terms: 'Parts only', givenBy: 'Samsung' })])
  expect(editWarranty(doc, 'x', { terms: '' })).toBe(doc)
  expect(deleteWarranty(doc, 'x')).toBe(doc)
  expect(warranties(deleteWarranty(doc, 'w'))).toEqual([])
})

describe('in a Project file', () => {
  const doc = add(delivered, onFridge({ start: '2027-02-01', givenBy: 'Samsung', terms: 'Parts' }), onWork({ length: { unit: 'lifetime' } }))

  it('survives export, import and duplicating, and is not needed', () => {
    expect(importProject(exportProject(doc)).project).toEqual(doc)
    expect(duplicateProject(doc, 'p2', 'Copy').warranties).toEqual(doc.warranties)
    expect(importProject(exportProject(delivered)).project).not.toHaveProperty('warranties')
  })

  it.each([
    { for: undefined }, { for: {} }, { for: { purchaseId: 7 } }, { for: { purchaseId: 'a', quoteId: 'q' } }, { name: 7 }, { id: 7 }, { start: 7 }, { start: '' }, { start: 'soon' }, { givenBy: {} }, { terms: [] },
    { length: undefined }, { length: 'lifetime' }, { length: { unit: 'days', count: 3 } }, { length: { unit: 'years' } }, { length: { unit: 'years', count: 0 } }, { length: { unit: 'years', count: 1.5 } }, { length: { unit: 'years', count: '1' } }, { length: { unit: 'lifetime', count: 2 } },
  ])('is refused if it is damaged: %j', (wrong) => {
    expect(() => checkProject({ ...doc, warranties: [{ ...onFridge(), ...wrong }] })).toThrow('damaged')
  })
})
