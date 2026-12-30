import { describe, expect, it } from 'vitest'
import { createProject, deleteElement, drawSpace, drawWall, editPlan, placeElement, restoreElement, setBoxName, type ProjectDocument } from './domain/project.ts'
import { addQuote, addSubcontractor } from './domain/subcontractors.ts'
import { editPurchase } from './domain/purchases.ts'
import { addWarranty, deleteWarranty, warranties, type Warranty } from './domain/warranties.ts'
import { addPunchItem, editTask, punchList, tasks } from './domain/tasks.ts'
import { LISTS, matches } from './filters.ts'
import { aboutNames, attachmentRecords, attachmentRows, planNames, stillOwes, warrantyEndText, warrantyGiver, warrantyName, warrantyOffers } from './wording.ts'

const IN = 16
const at = (x: number, y: number) => ({ x: x * IN, y: y * IN })
// A Kitchen, 120" square, with a Wall along its top, two Cabinets of a kind and two outlets, one of them outside it.
let doc = editPlan(createProject('p', 'k'), 'existing', (p) => drawSpace(drawWall(p, 'w', at(0, 0), at(120, 0)), 'k', [at(0, 0), at(120, 0), at(120, 120), at(0, 120)], 'Kitchen'))
doc = editPlan(doc, 'existing', (p) => ['c1', 'c2'].reduce((q, id, i) => placeElement(q, id, 'base-cabinet', at(30 + i * 40, 60)), p))
doc = editPlan(doc, 'existing', (p) => placeElement(placeElement(placeElement(p, 'o1', 'outlet', at(60, 90)), 'o2', 'outlet', at(300, 300)), 's', 'sink', at(60, 100)))
doc = addPunchItem(doc, 'a', { name: 'Caulk', trade: 'plumber', about: ['s', 'w', 'k'] })
const about = (d: ProjectDocument) => aboutNames(planNames(d), punchList(tasks(d))[0].about)

describe('what a Punch Item is about', () => {
  it('names every Plan Element and Space so that each can be told apart', () => {
    const named = editPlan(doc, 'existing', (p) => setBoxName(p, 's', 'Prep sink'))
    expect([...planNames(named)]).toEqual([
      ['k', 'Kitchen'], ['c1', 'Base Cabinet 24" (Kitchen) #1'], ['c2', 'Base Cabinet 24" (Kitchen) #2'], ['s', 'Prep sink (Kitchen)'], ['w', 'Wall 120" (Kitchen)'],
      ['o1', 'Outlet (Kitchen)'], ['o2', 'Outlet'],
    ])
  })

  it('leaves out what is no longer on the Proposed Plan until it is back, and keeps it through an edit meanwhile', () => {
    expect(about(doc)).toEqual(['Kitchen', 'Sink (Kitchen)', 'Wall 120" (Kitchen)'])
    const gone = editTask(editPlan(doc, 'proposed', (p) => deleteElement(p, 's')), 'manual:a', { end: '2027-02-01' })
    expect(about(gone)).toEqual(['Kitchen', 'Wall 120" (Kitchen)'])
    expect(about(restoreElement(gone, 's'))).toEqual(about(doc))
  })

  it('can be searched for', () => {
    const found = (q: string) => LISTS.tasks.rows(doc).filter((r) => matches(r, { q })).map((r) => r.id)
    expect(found('sink')).toEqual(['manual:a'])
    expect(found('outlet')).toEqual([])
  })
})

it('calls a Punch Item by that name where its Attachments are listed', () => {
  expect(attachmentRecords(doc).get('task:a')).toBe('Punch Item: Caulk')
})

it('says how many open Punch Items a Subcontractor still owes', () => {
  let d = addSubcontractor(doc, { id: 'ace', name: 'Ace Cabinets', contact: '', trades: ['plumber'] })
  d = addQuote(d, { id: 'q', subcontractorId: 'ace', price: 100, taskIds: ['manual:a'] })
  expect(stillOwes(d, 'ace')).toBeUndefined() // assigned to nobody
  d = editTask(d, 'manual:a', { subcontractorId: 'ace' })
  expect(stillOwes(d, 'ace')).toBe('Ace Cabinets still owes 1 Punch Item.')
  d = addPunchItem(d, 'b', { name: 'Filler', trade: 'plumber', subcontractorId: 'ace' })
  expect(stillOwes(d, 'ace')).toBe('Ace Cabinets still owes 2 Punch Items.')
  expect(stillOwes(editTask(editTask(d, 'manual:a', { status: 'done' }), 'manual:b', { status: 'done' }), 'ace')).toBeUndefined()
  expect(stillOwes(d)).toBeUndefined()
})

describe('a Warranty', () => {
  const fridge = editPlan(createProject('p', 'k'), 'proposed', (p) => placeElement(p, 'f', 'fridge', { x: 640, y: 640 }))
  const add = (w: Partial<Warranty> = {}) => addWarranty(editPurchase(fridge, 'add:f', { item: 'RF28', supplier: 'Barn', status: 'ordered' }), { id: 'w', for: { purchaseId: 'add:f' }, name: 'Fridge (old)', length: { unit: 'years', count: 1 }, ...w })
  const said = (d: ProjectDocument) => warrantyName(d, warranties(d)[0])

  it('goes by the name its Purchase has now, or the one stored once its Change is gone', () => {
    const doc = add()
    expect(said(doc)).toBe('Fridge (RF28)')
    expect(warrantyGiver(doc, warranties(doc)[0])).toBe('Barn')
    expect(said(editPlan(doc, 'proposed', (p) => deleteElement(p, 'f')))).toBe('Fridge (old)')
  })

  it("is offered under its Item once, for a Purchase whose Change is gone", () => {
    const gone = editPlan(add(), 'proposed', (p) => deleteElement(p, 'f'))
    expect([...warrantyOffers(gone).values()].map((o) => o.name)).toEqual(['RF28'])
  })

  it('names its Attachments, which stay when it is deleted', () => {
    const file = [{ id: 'a', record: 'warranty:w', name: 'card.pdf', type: 'application/pdf', added: '', size: 1 }]
    expect(attachmentRows(add(), file)).toMatchObject([{ to: 'Warranty: Fridge (RF28), 1 year', gone: false }])
    expect(attachmentRows(deleteWarranty(add(), 'w'), file)).toMatchObject([{ to: 'Its Warranty is gone.', gone: true }])
  })

  it.each([
    [{}, 'Not started'], [{ start: '2027-01-31' }, '2028-01-31'], [{ start: '2027-01-31', length: { unit: 'lifetime' } }, 'Lifetime'], [{ start: '9999-01-31' }, 'After the year 9999'],
  ] as [Partial<Warranty>, string][])('with %j ends: %s', (w, text) => {
    const doc = add(w)
    expect(warrantyEndText(doc, warranties(doc)[0])).toBe(text)
  })
})
