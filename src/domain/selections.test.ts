import { describe, expect, it } from 'vitest'
import { needsAttention } from './attention.ts'
import { budget, setAllowance } from './budget.ts'
import { changes } from './changes.ts'
import { createProject, deleteElement, drawCountertop, drawFlooring, drawMolding, drawWall, duplicateProject, editPlan, placeElement, replaceElement, type ElementKind } from './project.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'
import { deliveryWarnings, editPurchase, purchases } from './purchases.ts'
import { addOption, addSelection, chooseOption, decideBy, deleteOption, deleteSelection, editOption, overriddenPrice, purchasesToSelect, selectionName, selections, setNeededBy } from './selections.ts'
import { editTask } from './tasks.ts'
import { setUnitPrice } from './unitPrices.ts'

const IN = 16
const square = [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }, { x: 0, y: 120 * IN }]
const FAUCET = 'add:t'
const place = (doc: ReturnType<typeof createProject>, id: string, kind: ElementKind) => editPlan(doc, 'proposed', (p) => placeElement(p, id, kind, { x: 40 * IN, y: 40 * IN }))
const kitchen = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN }), 'b1', 'base-cabinet', { x: 20 * IN, y: 20 * IN }))
const start = place(kitchen, 't', 'faucet')

// A faucet's Selection with three options; `trinsic` is chosen in `chosen`.
let open = addSelection(start, 's', FAUCET)
open = editOption(addOption(open, 's', 'trinsic', 'Trinsic'), 's', 'trinsic', { maker: 'Delta', link: 'delta.example/trinsic', price: 32000, leadTime: 5 })
open = editOption(addOption(open, 's', 'arbor', 'Arbor'), 's', 'arbor', { maker: 'Moen', price: 45000, leadTime: 42, notes: 'touchless' })
open = editOption(addOption(open, 's', 'simplice', 'Simplice'), 's', 'simplice', { leadTime: 14 })
const chosen = chooseOption(open, 's', 'trinsic')
const selection = (doc: typeof start) => selections(doc)[0]
const faucet = (doc: typeof start) => purchases(doc).find((p) => p.changeId === FAUCET)
const expected = (doc: typeof start) => budget(doc).total.expected

describe('what can have a Selection', () => {
  it('is the Purchase of an added or replaced Countertop, Appliance, Fixture or Flooring, one each', () => {
    const doc = editPlan(start, 'proposed', (p) => replaceElement(drawFlooring(drawCountertop(p, 'c', square), 'fl', square, 'Vinyl'), 'f1', 'f2'))
    const ids = ['replace:f1', FAUCET, 'add:c', 'add:fl']
    expect(purchasesToSelect(doc).map((c) => c.id)).toEqual(ids)
    const all = ids.reduce((d, id) => addSelection(d, `s ${id}`, id), doc)
    expect(selections(all).map((s) => selectionName(all, s))).toEqual(['Fridge', 'Faucet', 'Countertop', 'Flooring'])
    expect(purchasesToSelect(all)).toEqual([])
    expect(addSelection(all, 'again', FAUCET)).toBe(all)
  })

  it.each<ElementKind>(['base-cabinet', 'base-end-panel', 'outlet'])('is never a %s', (kind) => {
    const doc = place(kitchen, 'x', kind)
    expect(purchasesToSelect(doc)).toEqual([])
    expect(addSelection(doc, 's', 'add:x')).toBe(doc)
  })

  it('is never a molding', () => {
    const doc = editPlan(kitchen, 'proposed', (p) => drawMolding(p, 'm', 'crown-molding', [{ x: 0, y: 0 }, { x: 60 * IN, y: 0 }]))
    expect(changes(doc).map((c) => c.id)).toContain('add:m')
    expect(addSelection(doc, 's', 'add:m')).toBe(doc)
  })

  it('is never a Cabinet, even in a Project file that gives it one', () => {
    const doc = { ...place(kitchen, 'x', 'base-cabinet'), selections: [{ id: 's', changeId: 'add:x', name: 'Base cabinet', options: [{ id: 'o', name: 'X', price: 777 }], chosenId: 'o' }] }
    expect(purchases(doc)[0].price).toBeUndefined()
    expect(expected(doc)).toBe(0)
  })

  it('is the same Purchase again when the same thing is replaced again', () => {
    const replaced = (doc: typeof start, id: string) => editPlan(doc, 'proposed', (p) => replaceElement(p, 'f1', id))
    const doc = chooseOption(addOption(addSelection(replaced(kitchen, 'f2'), 's', 'replace:f1'), 's', 'o', 'RF28'), 's', 'o')
    const again = replaced({ ...doc, proposedPlan: kitchen.proposedPlan }, 'f3')
    expect(purchases(again)).toMatchObject([{ changeId: 'replace:f1', item: 'RF28' }])
  })

  it('is never a Remove, or a Change that is not there', () => {
    const doc = editPlan(kitchen, 'proposed', (p) => deleteElement(p, 'f1'))
    expect(addSelection(doc, 's', 'remove:f1')).toBe(doc)
    expect(addSelection(doc, 's', 'add:nothing')).toBe(doc)
  })
})

describe('the options of a Selection', () => {
  it('need a name, and a price, Lead Time and link that make sense', () => {
    expect(addOption(open, 's', 'x', '  ')).toBe(open)
    for (const edit of [{ name: ' ' }, { price: -1 }, { price: NaN }, { leadTime: -1 }, { leadTime: 1.5 }, { link: 'javascript:alert(1)' }]) expect(editOption(open, 's', 'arbor', edit)).toBe(open)
    expect(selection(open).options[0].link).toBe('https://delta.example/trinsic')
    expect(selection(editOption(open, 's', 'trinsic', { link: '', price: undefined })).options[0]).toEqual({ id: 'trinsic', name: 'Trinsic', maker: 'Delta', leadTime: 5 })
  })

  it('have at most one chosen, or none', () => {
    expect(selection(chooseOption(chosen, 's', 'arbor')).chosenId).toBe('arbor')
    expect(faucet(chooseOption(chosen, 's', undefined))?.price).toBeUndefined()
    expect(chooseOption(chosen, 's', 'nothing')).toBe(chosen)
    expect(faucet(deleteOption(chosen, 's', 'trinsic'))?.price).toBeUndefined()
    expect(faucet(deleteOption(chosen, 's', 'arbor'))?.price).toBe(32000)
  })

  it('never change a plan when chosen', () => {
    expect(chosen.proposedPlan).toBe(start.proposedPlan)
    expect(changes(chosen)).toEqual(changes(start))
  })
})

describe('the Purchase of a Selection', () => {
  it('takes what the chosen option says, and so does the Budget, following another choice', () => {
    expect(faucet(open)).toEqual({ changeId: FAUCET, name: 'Faucet', status: 'needed' })
    expect(faucet(chosen)).toMatchObject({ item: 'Trinsic', supplier: 'Delta', price: 32000, link: 'https://delta.example/trinsic', leadTime: 5 })
    expect(expected(chosen)).toBe(32000)
    const other = chooseOption(chosen, 's', 'arbor')
    expect(faucet(other)).toMatchObject({ item: 'Arbor', supplier: 'Moen', price: 45000, leadTime: 42 })
    expect(expected(other)).toBe(45000)
  })

  it('keeps what it was ordered with, Lead Time included, whatever is chosen, edited or deleted later', () => {
    const ordered = editPurchase(chosen, FAUCET, { status: 'ordered', ordered: '2027-03-01' })
    const was = faucet(ordered)
    expect(was).toMatchObject({ item: 'Trinsic', price: 32000, leadTime: 5 })
    for (const later of [chooseOption(ordered, 's', 'arbor'), editOption(ordered, 's', 'trinsic', { price: 1, leadTime: 99 }), deleteSelection(ordered, 's')]) {
      expect(faucet(later)).toEqual(was)
      expect(expected(later)).toBe(32000)
    }
    expect(faucet(editPurchase(chooseOption(ordered, 's', 'arbor'), FAUCET, { status: 'needed' }))).toMatchObject({ item: 'Arbor', price: 45000 })
  })

  it('counts the Lead Time of its option in the delivery warning', () => {
    const doc = editTask(editPurchase(chosen, FAUCET, { status: 'ordered', ordered: '2027-03-01' }), `${FAUCET}/Install Faucet`, { start: '2027-03-05' })
    expect([...deliveryWarnings(doc).keys()]).toEqual([`${FAUCET}/Install Faucet`])
  })

  it('goes by what is typed on it, which the Selection can tell', () => {
    const typed = editPurchase(chosen, FAUCET, { price: 30000, leadTime: 9 })
    expect(faucet(typed)).toMatchObject({ item: 'Trinsic', price: 30000, leadTime: 9 })
    expect(expected(typed)).toBe(30000)
    expect(overriddenPrice(typed, selection(typed))).toBe(30000)
    expect(overriddenPrice(chosen, selection(chosen))).toBeUndefined()
    const unchosen = chooseOption(typed, 's', undefined)
    expect(overriddenPrice(unchosen, selection(unchosen))).toBeUndefined()
    expect(faucet(editPurchase(chosen, FAUCET, { item: 'Other' }))?.link).toBeUndefined() // the link is the option's, not the typed item's
  })

  it('leaves an Allowance or a quantity cost counting until there is a price', () => {
    const unpriced = chooseOption(setAllowance(open, FAUCET, 20000), 's', 'simplice')
    expect(expected(unpriced)).toBe(20000)
    expect(expected(chooseOption(unpriced, 's', 'arbor'))).toBe(45000)
    let floor = setUnitPrice(editPlan(kitchen, 'proposed', (p) => drawFlooring(p, 'fl', square, 'Vinyl')), 'flooring', 'Vinyl', 500)
    floor = chooseOption(addOption(addSelection(floor, 's', 'add:fl'), 's', 'v', 'Vinyl plank'), 's', 'v')
    expect(expected(floor)).toBe(50000) // 100 sq ft
    expect(expected(editOption(floor, 's', 'v', { price: 61000 }))).toBe(61000)
  })

  it('stays when its Selection is deleted, without the values of the option', () => {
    expect(faucet(deleteSelection(chosen, 's'))).toEqual(faucet(start))
  })
})

describe('the decide-by date', () => {
  const installOn = (doc: typeof start, date?: string) => editTask(doc, `${FAUCET}/Install Faucet`, { start: date })

  it('is the start of the install Task less the longest Lead Time', () => {
    const doc = installOn(open, '2027-03-30')
    expect(decideBy(doc, selection(doc))).toEqual({ needed: '2027-03-30', leadTime: 42, date: '2027-02-16' })
  })

  it('goes by the needed-by date typed instead, until it is cleared', () => {
    const doc = setNeededBy(installOn(open, '2027-05-30'), 's', '2027-03-30')
    expect(decideBy(doc, selection(doc)).date).toBe('2027-02-16')
    const cleared = setNeededBy(doc, 's', undefined)
    expect(decideBy(cleared, selection(cleared)).date).toBe('2027-04-18')
  })

  it('is none without a needed-by date, or a Lead Time on any option', () => {
    expect(decideBy(open, selection(open))).toEqual({ leadTime: 42 })
    const doc = setNeededBy(addOption(addSelection(start, 's', FAUCET), 's', 'x', 'X'), 's', '2027-03-30')
    expect(decideBy(doc, selection(doc))).toEqual({ needed: '2027-03-30' })
  })

  it('goes by the earliest Task that installs it, and by no other', () => {
    let doc = installOn(open, '2027-03-30')
    doc = editTask(doc, `${FAUCET}/Plumber rough-in`, { start: '2027-01-01' })
    expect(decideBy(doc, selection(doc)).needed).toBe('2027-03-30')
    doc = editTask(doc, `${FAUCET}/Plumber finish`, { phase: 'install', start: '2027-03-20' })
    expect(decideBy(doc, selection(doc)).needed).toBe('2027-03-20')
  })

  it('is none past any date the calendar can hold', () => {
    const doc = editOption(setNeededBy(open, 's', '2027-03-30'), 's', 'arbor', { leadTime: 1_000_000 })
    expect(decideBy(doc, selection(doc)).date).toBeUndefined()
  })
})

describe('a Selection whose Change is gone', () => {
  const gone = editPlan(chosen, 'proposed', (p) => deleteElement(p, 't'))

  it('is kept by name, adds nothing to the Budget, and works again when the Change is back', () => {
    expect(selections(gone)).toEqual(selections(chosen))
    expect(selectionName(gone, selection(gone))).toBe('Faucet')
    expect(purchases(gone)).toEqual([])
    expect(expected(gone)).toBe(0)
    const back = place(gone, 't', 'faucet')
    expect(faucet(back)?.price).toBe(32000)
    expect(deleteSelection(gone, 's').selections).toEqual([])
  })
})

describe('in a saved Project', () => {
  it('Selections survive a file and a duplicate, and a Project without them still loads', () => {
    expect(importProject(exportProject(chosen))).toEqual(chosen)
    expect(duplicateProject(chosen, 'p2', 'Copy').selections).toEqual(chosen.selections)
    expect(checkProject(start)).not.toHaveProperty('selections')
  })

  it('damaged ones are refused', () => {
    for (const selections of [{}, [{ id: 's' }], [{ id: 's', changeId: FAUCET, options: [] }], [{ id: 's', changeId: FAUCET, name: 'Faucet', options: [{}] }], [{ id: 's', changeId: 1, name: 'Faucet', options: [] }]]) expect(() => checkProject({ ...start, selections })).toThrow('damaged')
  })

  it('a link that is no web address is not used', () => {
    const doc = { ...chosen, selections: [{ ...selection(chosen), options: [{ id: 'trinsic', name: 'Trinsic', link: 'javascript:alert(1)' }] }] }
    expect(faucet(doc)?.link).toBeUndefined()
  })
})

it('is never in Needs attention', () => {
  const walled = editPlan(open, 'proposed', (p) => drawWall(p, 'w', { x: 0, y: 800 * IN }, { x: 80 * IN, y: 800 * IN }))
  const overdue = setNeededBy(walled, 's', '2020-01-01')
  expect(needsAttention(overdue)).toEqual(needsAttention(editPlan(start, 'proposed', () => overdue.proposedPlan!)))
})
