import { describe, expect, it } from 'vitest'
import { affectedPurchase } from '../wording.ts'
import { comingUp } from '../overview.ts'
import { needsAttention } from './attention.ts'
import { addPayment, budget, setContingency, type CostLine } from './budget.ts'
import { changes } from './changes.ts'
import { comparison } from './comparison.ts'
import { createProject, duplicateProject } from './project.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'
import { editPurchase, purchases } from './purchases.ts'
import { addOption, addOwnSelection, chooseOption, decideBy, deleteSelection, editOption, selections, setNeededBy, setSelectionAllowance } from './selections.ts'
import { acceptQuote, addQuote, addSubcontractor, withdrawQuote } from './subcontractors.ts'
import { addTask, editTask } from './tasks.ts'

// A Selection tied to no Change, with a Purchase of its own.
const HARDWARE = 'selection:s'
const kitchen = createProject('p', 'k')
const start = addOwnSelection(kitchen, 's', ' Cabinet hardware ')
let open = setSelectionAllowance(start, 's', 40000)
open = editOption(addOption(open, 's', 'pulls', 'Bar pulls'), 's', 'pulls', { maker: 'Amerock', price: 35000, leadTime: 10 })
open = addOption(open, 's', 'knobs', 'Knobs') // no price yet
const chosen = chooseOption(open, 's', 'pulls')
const line = (expected: number, committed = 0, actual = 0): CostLine => ({ expected, committed, actual, owed: committed - actual })
const pay = (doc: typeof kitchen) => addPayment(doc, { id: 'pay', date: '2027-01-05', amount: 10000, payee: 'Amerock', for: { purchaseId: HARDWARE } })
const quoted = (doc: typeof kitchen) => addQuote(addTask(addSubcontractor(doc, { id: 'ann', name: 'Ann', contact: '', trades: ['cabinet installer'] }), 't', { name: 'Fit pulls', trade: 'cabinet installer', phase: 'install' }), { id: 'q', subcontractorId: 'ann', price: 50000, taskIds: ['manual:t'] })

describe('a Selection tied to no Change', () => {
  it('has one Purchase from the start, needed, and makes no Change', () => {
    expect(purchases(start)).toEqual([{ id: HARDWARE, name: 'Cabinet hardware', status: 'needed' }])
    expect(changes(start)).toEqual([])
    expect(addOwnSelection(kitchen, 's', '  ')).toBe(kitchen)
  })

  it('prices its Purchase and the Budget, tied to no Change, by the option chosen, frozen once ordered', () => {
    expect(purchases(chosen)).toMatchObject([{ item: 'Bar pulls', supplier: 'Amerock', price: 35000, leadTime: 10 }])
    expect(budget(chosen).unlinked).toEqual(line(35000, 35000))
    expect(budget(chosen).total).toEqual(line(35000, 35000))
    const ordered = editPurchase(chosen, HARDWARE, { status: 'ordered' })
    expect(purchases(chooseOption(ordered, 's', 'knobs'))).toEqual(purchases(ordered))
    expect(needsAttention(ordered)).toEqual([])
  })

  it('is needed only by the date typed on it, never by a Task', () => {
    const doc = editTask(quoted(open), 'manual:t', { start: '2027-03-01' })
    expect(decideBy(doc, selections(doc)[0])).toEqual({ leadTime: 10 })
    const dated = setNeededBy(doc, 's', '2027-03-30')
    expect(decideBy(dated, selections(dated)[0]).date).toBe('2027-03-20')
    const names = (d: typeof doc, today: string) => comingUp(d, today).filter((l) => l.screen === 'selections').map((l) => `${l.name}: ${l.text} ${l.date}`)
    expect(names(dated, '2027-03-06')).toEqual(['Cabinet hardware: Decide by 2027-03-20'])
    expect(names(dated, '2027-03-21')).toEqual(['Cabinet hardware: Overdue: decide by 2027-03-20'])
    expect(names(dated, '2027-03-05')).toEqual([])
    expect(names(chooseOption(dated, 's', 'pulls'), '2027-03-06')).toEqual([])
    expect(names(editPurchase(dated, HARDWARE, { status: 'ordered' }), '2027-03-06')).toEqual([])
  })
})

describe('its Allowance', () => {
  it('counts as expected, with Contingency, until its Purchase has a price, and again if that goes away', () => {
    expect(budget(setContingency(open, 10)).unlinked).toEqual(line(44000))
    expect(budget(chooseOption(open, 's', 'knobs')).total).toEqual(line(40000))
    expect(budget(chosen).total).toEqual(line(35000, 35000))
    expect(budget(chooseOption(chosen, 's', undefined)).total).toEqual(line(40000))
    expect(budget(editPurchase(open, HARDWARE, { price: 0 })).total).toEqual(line(0))
  })

  it('is replaced when an accepted Quote covers its Purchase', () => {
    const covered = editPurchase(quoted(open), HARDWARE, { quoteId: 'q' })
    expect(budget(covered).total).toEqual(line(40000))
    expect(budget(acceptQuote(covered, 'q')).total).toEqual(line(50000, 50000))
    expect(budget(withdrawQuote(acceptQuote(covered, 'q'), 'q')).total).toEqual(line(40000))
    expect(budget(acceptQuote(quoted(open), 'q')).total).toEqual(line(90000, 50000)) // a Quote that doesn't cover it
  })

  it('can be cleared, and is refused if negative or if its Purchase is for a Change', () => {
    expect(budget(setSelectionAllowance(open, 's', undefined)).total).toEqual(line(0))
    expect(setSelectionAllowance(open, 's', -1)).toBe(open)
    const linked = { ...kitchen, selections: [{ id: 'c', changeId: 'add:f1', name: 'Fridge', options: [] }] }
    expect(setSelectionAllowance(linked, 'c', 100)).toBe(linked)
  })
})

describe('deleting it', () => {
  it('takes a needed Purchase, and what was typed on it, but keeps its Payments', () => {
    const doc = deleteSelection(pay(editPurchase(chosen, HARDWARE, { price: 34000 })), 's')
    expect(purchases(doc)).toEqual([])
    expect(doc.purchaseDetails).toEqual({})
    expect(budget(doc).total).toEqual(line(0, 0, 10000))
    expect(needsAttention(doc)).toEqual([])
  })

  it.each(['ordered', 'delivered'] as const)('keeps one %s under its name, flagged, until it is returned', (status) => {
    const doc = deleteSelection(pay(editPurchase(chosen, HARDWARE, { status })), 's')
    expect(purchases(doc)).toMatchObject([{ id: HARDWARE, name: 'Cabinet hardware', item: 'Bar pulls', price: 35000, status, orphaned: true }])
    expect(budget(doc).unlinked).toEqual(line(35000, 35000, 10000))
    expect(needsAttention(doc)).toEqual([{ serious: true, on: 'purchase', id: HARDWARE, why: 'affected' }])
    expect(affectedPurchase(purchases(doc)[0])).toBe('Its Selection was deleted since it was ordered: cancel or return it?')
    const returned = editPurchase(doc, HARDWARE, { status: 'returned' })
    expect(purchases(returned)).toEqual([])
    expect(budget(returned).total).toEqual(line(0, 0, 10000))
  })
})

describe('in a saved Project', () => {
  it('survives a file and a duplicate, and counts in a Comparison', () => {
    const doc = editPurchase(chosen, HARDWARE, { status: 'ordered' })
    expect(purchases(importProject(exportProject(doc)).project)).toEqual(purchases(doc))
    expect(purchases(duplicateProject(doc, 'p2', 'Copy'))).toEqual(purchases(doc))
    expect(comparison(kitchen, doc)).toMatchObject({ difference: 35000, rows: [{ difference: 35000 }] })
  })

  it('is refused with an Allowance that is no amount', () => {
    for (const allowance of ['400', -1, null]) expect(() => checkProject({ ...open, selections: [{ ...open.selections![0], allowance }] })).toThrow('damaged')
  })
})
