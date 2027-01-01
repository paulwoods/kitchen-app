import { describe, expect, it } from 'vitest'
import { affectedPurchases } from './affected.ts'
import { budget } from './budget.ts'
import { addCabinetLine, cabinetRows, cabinetLines, chooseCabinetLine, chosenLine, deleteCabinetLine, linePrice, lineTotals, renameCabinetLine, setSku, setLinePrice, setNotSupplied, setSkuLink, skuLink } from './cabinetLines.ts'
import { changes } from './changes.ts'
import { setFrontLayout, setFrontRow } from './fronts.ts'
import { createProject, deleteElement, duplicateProject, editPlan, moveElement, placeElement, replaceElement, setBoxCode, setBoxFinish, setBoxName, setBoxNotes } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { editPurchase, purchases } from './purchases.ts'
import { acceptQuote, addQuote, addSubcontractor } from './subcontractors.ts'

const IN = 16
const at = (x: number) => ({ x: x * IN, y: 60 * IN })
// Existing: Cabinets b1 (to be replaced), b2 (moved) and b3 (removed). Proposed: b1 replaced, and three added.
let doc = editPlan(createProject('p', 'k'), 'existing', (p) => ['b1', 'b2', 'b3'].reduce((q, id, i) => placeElement(q, id, 'base-cabinet', at(30 * i)), p))
doc = editPlan(doc, 'proposed', (p) => {
  let x = deleteElement(moveElement(replaceElement(p, 'b1', 'new'), 'b2', { x: 0, y: 48 * IN }), 'b3')
  x = placeElement(placeElement(placeElement(x, 'u1', 'wall-cabinet', at(100)), 'u2', 'wall-cabinet', at(140)), 't1', 'tall-cabinet', at(180))
  x = placeElement(x, 'f1', 'fridge', at(220))
  return setBoxFinish(setBoxName(setBoxCode(x, 't1', 'U2484'), 't1', 'Pantry'), 't1', 'navy blue')
})
doc = addCabinetLine(doc, { id: 'hh', company: 'RTA', style: 'Haven Harbor' })
doc = addCabinetLine(doc, { id: 'co', company: 'Cabinets.com', style: 'Colonial' })
const line = (d: typeof doc, id = 'hh') => cabinetLines(d).find((l) => l.id === id)!

describe('the Cabinets to price', () => {
  it('are those added or replaced, by name or kind, with their code, size, Finish and Notes', () => {
    const noted = editPlan(doc, 'proposed', (p) => setBoxNotes(setBoxNotes(p, 'new', 'level the floor'), 'b2', 'kept, so not listed'))
    expect(cabinetRows(noted)).toEqual([
      { changeId: 'replace:b1', elementId: 'new', name: 'Base cabinet', code: undefined, width: 24 * IN, height: 34.5 * IN, finish: undefined, notes: 'level the floor' },
      { changeId: 'add:u1', elementId: 'u1', name: 'Wall cabinet', code: undefined, width: 30 * IN, height: 30 * IN, finish: undefined },
      { changeId: 'add:u2', elementId: 'u2', name: 'Wall cabinet', code: undefined, width: 30 * IN, height: 30 * IN, finish: undefined },
      { changeId: 'add:t1', elementId: 't1', name: 'Pantry', code: 'U2484', width: 24 * IN, height: 84 * IN, finish: 'navy blue' },
    ])
  })
})

it('a Cabinet to price tells how many shelves and Roll-out Trays are set behind its doors in all, and nothing if none', () => {
  const inside = (d: typeof doc) => cabinetRows(d).map((r) => r.behindDoors)
  expect(inside(doc)).toEqual([undefined, undefined, undefined, undefined])
  const set = editPlan(doc, 'proposed', (p) => setFrontRow(setFrontRow(setFrontLayout(p, 'new', 'drawer-rot-2'), 't1', 0, { trays: 1 }), 't1', 1, { trays: 4 }))
  expect(inside(set)).toEqual(['2 roll-out trays', undefined, undefined, '5 roll-out trays'])
  expect(inside(editPlan(set, 'proposed', (p) => setFrontRow(p, 't1', 1, { trays: 0 })))[3]).toBe('1 roll-out tray')
  const pantry = editPlan(set, 'proposed', (p) => setFrontRow(setFrontRow(setFrontLayout(p, 't1', 'pantry'), 'u1', 0, { shelves: 1 }), 'u2', 0, { shelves: 0 }))
  expect(inside(pantry)).toEqual(['2 roll-out trays', '1 shelf', undefined, '3 shelves, 4 roll-out trays'])
  expect(inside(editPlan(pantry, 'proposed', (p) => setFrontRow(setFrontRow(p, 't1', 1, { trays: 0 }), 't1', 1, { shelves: 2 })))[3]).toBe('5 shelves')
})

describe('the prices of a Cabinet Line', () => {
  const coded = setSku(setSku(doc, 'hh', 'add:u1', ' HH-W3030 '), 'hh', 'add:u2', 'HH-W3030')

  it('are shared by the Cabinets with the same SKU, in that Cabinet Line only', () => {
    let d = setLinePrice(coded, 'hh', 'add:u1', { list: 36960, sale: 23654 })
    d = setSku(d, 'co', 'add:u1', 'HH-W3030')
    expect(linePrice(line(d), 'add:u2')).toEqual({ list: 36960, sale: 23654 })
    expect(linePrice(line(d, 'co'), 'add:u1')).toEqual({})
    expect(linePrice(line(setLinePrice(d, 'hh', 'add:u2', { sale: undefined })), 'add:u1')).toEqual({ list: 36960, sale: undefined })
  })

  it('need a SKU', () => {
    expect(setLinePrice(doc, 'hh', 'add:u1', { list: 100 })).toBe(doc)
    expect(linePrice(line(doc), 'add:u1')).toEqual({})
  })
})

describe('the link of a SKU', () => {
  const PAGE = 'https://rta.example/hh-w3030?size=30#photos'
  const coded = setSku(setSku(doc, 'hh', 'add:u1', 'HH-W3030'), 'hh', 'add:u2', 'HH-W3030')
  const linked = setSkuLink(coded, 'hh', 'add:u1', PAGE)
  const link = (d: typeof doc, changeId = 'add:u1', id = 'hh') => skuLink(line(d, id), changeId)

  it('is shared by the Cabinets with that SKU, in that Cabinet Line only, and is there again with the SKU', () => {
    expect(link(coded)).toBeUndefined()
    expect(link(linked, 'add:u2')).toBe(PAGE)
    expect(link(setSku(linked, 'co', 'add:u1', 'HH-W3030'), 'add:u1', 'co')).toBeUndefined()
    const other = setSku(linked, 'hh', 'add:u1', 'HH-W3636')
    expect(link(other)).toBeUndefined()
    expect(link(setSku(other, 'hh', 'add:u1', 'HH-W3030'))).toBe(PAGE)
  })

  it('needs a SKU, is cleared by a blank, and is kept but not shown while not supplied', () => {
    expect(setSkuLink(doc, 'hh', 'add:u1', PAGE)).toBe(doc)
    expect(setSkuLink(linked, 'hh', 'add:u1', PAGE.replace('https://', ''))).toBe(linked) // no change, so nothing to undo
    expect(setSkuLink(coded, 'hh', 'add:u1', ' ')).toBe(coded)
    expect(link(setSkuLink(linked, 'hh', 'add:u2', ' '))).toBeUndefined()
    const none = setNotSupplied(linked, 'hh', 'add:u1', true)
    expect(link(none)).toBeUndefined()
    expect(link(setNotSupplied(none, 'hh', 'add:u1', false))).toBe(PAGE)
  })

  it.each([
    [' rta.example/w ', 'https://rta.example/w'], ['rta.example:8080/w', 'https://rta.example:8080/w'], ['HTTP://rta.example/w', 'http://rta.example/w'], ['http://localhost/w', 'http://localhost/w'],
  ])('takes %j as %s', (typed, saved) => expect(link(setSkuLink(linked, 'hh', 'add:u1', typed))).toBe(saved))

  it.each(['javascript:alert(1)', 'java\tscript:alert(1)', 'javascript:1', 'data:text/html,hi', 'ftp://rta.example', 'file:///etc/hosts', 'mailto:a@rta.example', 'a.b@rta.example', 'HH-W3030', 'not a page.', 'https://'])('refuses %j and keeps the saved one', (typed) =>
    expect(setSkuLink(linked, 'hh', 'add:u1', typed)).toBe(linked))

  it('survives a Project file, whose other addresses are never links', () => {
    expect(link(importProject(exportProject(linked)).project)).toBe(PAGE)
    for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,hi', 'rta.example/w', '', 7, null, {}]) {
      const file = JSON.stringify({ ...linked, cabinetLines: [{ ...line(linked), links: { 'HH-W3030': bad } }] })
      expect(link(importProject(file).project), String(bad)).toBeUndefined()
    }
  })

  it('never makes a Change or a warning', () => {
    const ordered = editPurchase(chooseCabinetLine(coded, 'hh'), 'add:u1', { status: 'ordered' })
    const later = setSkuLink(ordered, 'hh', 'add:u1', PAGE)
    expect(changes(later)).toEqual(changes(ordered))
    expect(affectedPurchases(later)).toEqual(affectedPurchases(ordered))
    const butLinks = (x: typeof doc) => purchases(x).map((p) => ({ ...p, link: undefined }))
    expect(butLinks(later)).toEqual(butLinks(ordered))
  })
})

describe('the totals of a Cabinet Line', () => {
  // Two at $369.60, on sale at $236.54; one at $1,314.32 with no sale; one not filled in.
  let d = setSku(setSku(setSku(doc, 'hh', 'add:u1', 'W'), 'hh', 'add:u2', 'W'), 'hh', 'add:t1', 'T')
  d = setLinePrice(setLinePrice(d, 'hh', 'add:u1', { list: 36960, sale: 23654 }), 'hh', 'add:t1', { list: 131432 })

  it('use the sale price, or else the list price, and count what is not priced', () => {
    expect(lineTotals(d, line(d))).toEqual({ list: 205352, toPay: 178740, unpriced: 1, notSupplied: 0 })
    expect(lineTotals(d, line(d, 'co'))).toEqual({ list: 0, toPay: 0, unpriced: 4, notSupplied: 0 })
  })

  it('count a price of $0, and a sale price with no list price in both', () => {
    const free = setLinePrice(setLinePrice(d, 'hh', 'add:u1', { sale: 0 }), 'hh', 'add:t1', { list: undefined, sale: 100 })
    expect(lineTotals(free, line(free))).toEqual({ list: 74020, toPay: 100, unpriced: 1, notSupplied: 0 })
  })

  it('leave out a Cabinet not supplied, whose SKU is there again when that is unticked', () => {
    const none = setNotSupplied(setNotSupplied(d, 'hh', 'add:t1', true), 'hh', 'replace:b1', true)
    expect(lineTotals(none, line(none))).toEqual({ list: 73920, toPay: 47308, unpriced: 0, notSupplied: 2 })
    expect(lineTotals(d, line(setNotSupplied(setNotSupplied(none, 'hh', 'add:t1', false), 'hh', 'replace:b1', false)))).toEqual(lineTotals(d, line(d)))
  })
})

describe('the Cabinet Lines of a Project', () => {
  it('are renamed, never to a blank company or style', () => {
    expect(line(renameCabinetLine(doc, 'hh', { style: ' Harbor ' }))).toMatchObject({ company: 'RTA', style: 'Harbor' })
    expect(renameCabinetLine(doc, 'hh', { company: ' ' })).toBe(doc)
  })

  it('have at most one chosen, and none once it is un-chosen or deleted', () => {
    const chosen = chooseCabinetLine(chooseCabinetLine(doc, 'hh'), 'co')
    expect(chosenLine(chosen)?.id).toBe('co')
    expect(chosenLine(chooseCabinetLine(chosen, undefined))).toBeUndefined()
    expect(chosenLine(deleteCabinetLine(chosen, 'co'))).toBeUndefined()
    expect(chosenLine(deleteCabinetLine(chosen, 'hh'))?.id).toBe('co')
    expect(chooseCabinetLine(doc, 'nothing')).toBe(doc)
  })

  it('survive a Project file and a duplicate, and a damaged list is refused', () => {
    const chosen = chooseCabinetLine(doc, 'hh')
    expect(importProject(exportProject(chosen)).project).toEqual(chosen)
    expect(chosenLine(duplicateProject(chosen, 'p2', 'copy'))).toEqual(line(chosen))
    expect(() => importProject(JSON.stringify({ ...chosen, cabinetLines: {} }))).toThrow('damaged')
  })
})

describe('Purchases with a chosen Cabinet Line', () => {
  let d = setLinePrice(setSku(doc, 'hh', 'add:u1', 'HH-W'), 'hh', 'add:u1', { list: 36960, sale: 23654 })
  d = setLinePrice(setSku(d, 'co', 'add:u1', 'CO-W'), 'co', 'add:u1', { list: 50000 })
  d = chooseCabinetLine(d, 'hh')
  const bought = (x: typeof doc, id = 'add:u1') => {
    const { item, supplier, price } = purchases(x).find((p) => p.id === id)!
    return [item, supplier, price]
  }
  const HH = ['HH-W', 'RTA, Haven Harbor', 23654]
  const CO = ['CO-W', 'Cabinets.com, Colonial', 50000]

  it('take its code, company, style and price, and follow it', () => {
    expect(bought(d)).toEqual(HH)
    expect(bought(setLinePrice(d, 'hh', 'add:u1', { sale: undefined }))).toEqual(['HH-W', 'RTA, Haven Harbor', 36960])
    expect(bought(chooseCabinetLine(d, 'co'))).toEqual(CO)
    expect(bought(chooseCabinetLine(d, undefined))).toEqual([undefined, undefined, undefined])
  })

  it('take nothing for a Cabinet not supplied or with no SKU, or for anything but a Cabinet', () => {
    expect(bought(setNotSupplied(d, 'hh', 'add:u1', true))).toEqual([undefined, undefined, undefined])
    expect(bought(d, 'add:u2')).toEqual([undefined, undefined, undefined])
    expect(bought(d, 'add:f1')).toEqual([undefined, undefined, undefined])
  })

  it('keep what the Owner-Builder typed, until it is cleared', () => {
    const typed = editPurchase(d, 'add:u1', { price: 100 })
    expect(bought(typed)).toEqual(['HH-W', 'RTA, Haven Harbor', 100])
    expect(bought(editPurchase(typed, 'add:u1', { price: undefined }))).toEqual(HH)
  })

  it('stay as they were once ordered, and follow again once needed', () => {
    const ordered = editPurchase(d, 'add:u1', { status: 'ordered' })
    for (const later of [chooseCabinetLine(ordered, 'co'), chooseCabinetLine(ordered, undefined), deleteCabinetLine(ordered, 'hh'), setLinePrice(ordered, 'hh', 'add:u1', { sale: 1 }), setNotSupplied(ordered, 'hh', 'add:u1', true)]) {
      expect(bought(later)).toEqual(HH)
      expect(bought(editPurchase(later, 'add:u1', { status: 'delivered' }))).toEqual(HH)
      const returned = editPurchase(later, 'add:u1', { status: 'returned' })
      expect(bought(returned)).toEqual(HH)
      expect(bought(editPurchase(returned, 'add:u1', { status: 'delivered' }))).toEqual(HH) // Returned was a slip
    }
    expect(bought(editPurchase(chooseCabinetLine(ordered, 'co'), 'add:u1', { status: 'needed' }))).toEqual(CO)
  })

  it('take nothing from a Cabinet Line chosen after they were ordered', () => {
    const ordered = editPurchase(chooseCabinetLine(d, undefined), 'add:u1', { status: 'ordered', item: 'Mine' })
    expect(bought(chooseCabinetLine(ordered, 'hh'))).toEqual(['Mine', undefined, undefined])
  })

  it('keep their values when their Cabinet is gone after ordering', () => {
    const gone = editPlan(editPurchase(d, 'add:u1', { status: 'ordered' }), 'proposed', (p) => deleteElement(p, 'u1'))
    expect(purchases(gone).find((p) => p.orphaned)).toMatchObject({ name: 'HH-W', price: 23654 })
  })

  describe('and its link', () => {
    const PAGE = 'https://rta.example/hh-w'
    const linked = setSkuLink(d, 'hh', 'add:u1', PAGE)
    const link = (x: typeof doc) => purchases(x).find((p) => p.id === 'add:u1')?.link

    it('follow the chosen Cabinet Line until ordered', () => {
      expect(link(d)).toBeUndefined()
      expect(link(linked)).toBe(PAGE)
      expect(link(setSkuLink(linked, 'hh', 'add:u1', 'http://rta.example/new'))).toBe('http://rta.example/new')
      expect(link(setSkuLink(linked, 'hh', 'add:u1', ''))).toBeUndefined()
      expect(link(chooseCabinetLine(linked, 'co'))).toBeUndefined()
      expect(link(chooseCabinetLine(setSkuLink(linked, 'co', 'add:u1', 'co.example/w'), 'co'))).toBe('https://co.example/w')
      expect(link(chooseCabinetLine(linked, undefined))).toBeUndefined()
      expect(link(setNotSupplied(linked, 'hh', 'add:u1', true))).toBeUndefined()
    })

    it('are not there for an Item the Owner-Builder typed, until it is cleared, ordered or not', () => {
      for (const x of [linked, editPurchase(linked, 'add:u1', { status: 'ordered' })]) {
        const typed = editPurchase(x, 'add:u1', { item: 'Mine' })
        expect(link(typed)).toBeUndefined()
        expect(link(editPurchase(typed, 'add:u1', { item: undefined }))).toBe(PAGE)
        expect(link(editPurchase(x, 'add:u1', { price: 100 }))).toBe(PAGE)
      }
    })

    it('stay as they were ordered, even once the Cabinet is gone', () => {
      const ordered = editPurchase(linked, 'add:u1', { status: 'ordered' })
      const gone = editPlan(ordered, 'proposed', (p) => deleteElement(p, 'u1'))
      for (const later of [setSkuLink(ordered, 'hh', 'add:u1', 'rta.example/new'), setSkuLink(ordered, 'hh', 'add:u1', ''), setSku(ordered, 'hh', 'add:u1', 'OTHER'), chooseCabinetLine(ordered, 'co'), chooseCabinetLine(ordered, undefined), deleteCabinetLine(ordered, 'hh'), gone]) {
        expect(link(later)).toBe(PAGE)
        expect(link(editPurchase(later, 'add:u1', { status: 'delivered' }))).toBe(PAGE)
      }
      expect(link(editPurchase(chooseCabinetLine(ordered, 'co'), 'add:u1', { status: 'needed' }))).toBeUndefined()
    })

    it('are not there for one ordered before links were kept, which gets no warning', () => {
      const old = editPurchase(d, 'add:u1', { status: 'ordered' })
      const later = importProject(exportProject(setSkuLink(old, 'hh', 'add:u1', PAGE))).project
      expect(link(later)).toBeUndefined()
      expect(bought(later)).toEqual(HH)
      expect(affectedPurchases(later).size).toBe(0)
    })

    it('are web addresses only, whatever a Project file says', () => {
      const ordered = editPurchase(linked, 'add:u1', { status: 'ordered' })
      const details = ordered.purchaseDetails!['add:u1']
      for (const bad of ['javascript:alert(1)', 'data:text/html,hi', 'rta.example/w', 7, null, {}])
        for (const tampered of [{ ...details, orderedFrom: { ...details.orderedFrom, link: bad } }, { ...details, orderedFrom: undefined, link: bad }])
          expect(link(importProject(JSON.stringify({ ...ordered, purchaseDetails: { 'add:u1': tampered } })).project), String(bad)).toBeUndefined()
    })
  })

  it('are counted in the Budget in place of an Allowance, unless an accepted Quote covers them', () => {
    const allowed = { ...d, allowances: { 'add:u1': 70000, 'add:u2': 80000 } } // u2 has no price yet
    expect(budget(allowed).total).toMatchObject({ expected: 103654, committed: 23654 })
    let covered = addSubcontractor(d, { id: 's', name: 'Sam', contact: '', trades: ['cabinet installer'] })
    covered = addQuote(covered, { id: 'q', subcontractorId: 's', price: 90000, taskIds: ['add:u1/Install Wall'] })
    covered = editPurchase(acceptQuote(covered, 'q'), 'add:u1', { quoteId: 'q' })
    expect(budget(covered).total.committed).toBe(90000)
  })
})
