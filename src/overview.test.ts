import { describe, expect, it } from 'vitest'
import { addPayment } from './domain/budget.ts'
import { acceptClearance, clearanceWarnings } from './domain/clearance.ts'
import { addPermit, decidePermit, recordInspection } from './domain/permits.ts'
import { createProject, deleteElement, drawWall, editPlan, moveElement, placeElement, setApplianceDoors, setBoxCode, setBoxName, setBoxSize, setHookups, type ElementKind, type Plan } from './domain/project.ts'
import { editPurchase } from './domain/purchases.ts'
import { addOption, addSelection, chooseOption, editOption, setNeededBy } from './domain/selections.ts'
import { acceptQuote, addQuote, addSubcontractor, withdrawQuote } from './domain/subcontractors.ts'
import { INSPECTIONS, addPunchItem, addTask, deleteTask, editTask, inspectionTaskId, type TaskOverride } from './domain/tasks.ts'
import { addWarranty, deleteWarranty, editWarranty, type Warranty } from './domain/warranties.ts'
import { attentionLines, comingUp, counts, startHereStartsOpen } from './overview.ts'
import { acceptedNote, clearanceNote } from './wording.ts'

const IN = 16
// The Proposed Plan removes a Wall and adds a fridge, accepted with no counter near it.
let start = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }))
start = editPlan(start, 'proposed', (p) => placeElement(deleteElement(p, 'w'), 'f', 'fridge', { x: 40 * IN, y: 40 * IN }))
start = acceptClearance(start, 'landing-area:f', true)
const decided = decidePermit(start, 'remove:w', 'dismissed')
const [INSTALL, REMOVE, CLOSE_UP] = ['add:f/Install Fridge', 'remove:w/Remove Wall', 'remove:w/Close up']
const permitted = addPermit(decided, { id: 'pm', type: 'building', number: 'B-17', changeIds: ['remove:w'] })

describe('Start here', () => {
  const undone = (doc: typeof start) => editPlan(doc, 'proposed', () => doc.existingPlan)
  const same = undone(start)
  // A Permit alone, without the Tasks of its Inspections.
  const permit = INSPECTIONS.reduce((doc, kind) => deleteTask(doc, inspectionTaskId('pm', kind)), addPermit(same, { id: 'pm', type: 'building', changeIds: [] }))
  const sub = addSubcontractor(same, { id: 'acme', name: 'Acme', contact: '', trades: ['painter'] })
  const paid = addPayment(permit, { id: 'pay', date: '2027-01-02', amount: 100, payee: '', for: { permitId: 'pm' } })

  it('starts open for a new Project, and one with only an Existing Plan', () => {
    expect(startHereStartsOpen(createProject('p', 'k'))).toBe(true)
    expect(startHereStartsOpen(editPlan(createProject('p', 'k'), 'existing', () => start.existingPlan))).toBe(true)
  })

  it.each([
    ['a Change', start],
    ['a Task added by hand', addTask(same, 't', { name: 'Paint', trade: 'painter', phase: 'finish' })],
    ['a finished Task whose Change is undone', undone(editTask(start, INSTALL, { status: 'done' }))],
    ['a Purchase ordered for a Change since undone', undone(editPurchase(start, 'add:f', { status: 'ordered' }))],
    ['a Quote', addQuote(sub, { id: 'q', subcontractorId: 'acme', price: 10000, taskIds: [INSTALL] })],
    ['a Permit', permit],
    ['a Payment', { ...same, payments: paid.payments }],
    ['a Warranty', { ...same, warranties: [{ id: 'w', for: { purchaseId: 'add:f' }, name: 'Fridge', length: { unit: 'lifetime' as const } }] }],
  ])('starts closed with %s alone', (_, doc) => {
    expect(startHereStartsOpen(doc)).toBe(false)
  })

  it('starts open again once every Change is undone, whatever was noted that does not count', () => {
    expect(startHereStartsOpen(same)).toBe(true)
    expect(startHereStartsOpen(undone(editPurchase(start, 'add:f', { supplier: 'Barn' })))).toBe(true) // never ordered
    expect(startHereStartsOpen(undone(decided))).toBe(true)
    expect(startHereStartsOpen(sub)).toBe(true)
  })
})

describe('each line of Needs attention', () => {
  it('is none for a Project with nothing wrong', () => {
    expect(attentionLines(decided)).toEqual([])
  })

  it('says what an edit made wrong as its own screen does, and links there', () => {
    let doc = addSubcontractor(decided, { id: 'acme', name: 'Acme', contact: '', trades: ['appliance installer'] })
    doc = acceptQuote(addQuote(doc, { id: 'q', subcontractorId: 'acme', price: 10000, taskIds: [INSTALL] }), 'q')
    doc = editPurchase(editTask(doc, INSTALL, { status: 'done' }), 'add:f', { status: 'ordered' })
    const moved = editPlan(doc, 'proposed', (p) => moveElement(p, 'f', { x: 24 * IN, y: 0 }))
    expect(attentionLines(moved)).toEqual([
      { serious: true, name: 'Install Fridge', text: 'Done, but its Change has changed since: this work may be wrong now.', screen: 'tasks', search: '?attention=yes' },
      { serious: true, name: 'Quote: Acme, $100.00', text: 'Covers done work the Proposed Plan has since changed: renegotiate?', screen: 'subcontractors', search: '' },
      { serious: true, name: 'Fridge', text: 'Its Change has changed since it was ordered: cancel or return it?', screen: 'purchases', search: '?attention=yes' },
    ])
    const gone = editPlan(doc, 'proposed', (p) => deleteElement(p, 'f'))
    expect(attentionLines(gone).filter((l) => l.screen === 'tasks').map((l) => l.text)).toEqual([
      'Done, but its Change has gone since: this work may be wrong now.', 'Orphaned: its Change is gone.',
    ])
  })

  it('sends a failed Inspection to its Permit, where its result is recorded, even once its Task is deleted', () => {
    const failed = recordInspection(permitted, 'pm', 'rough-in', { result: 'failed', notes: 'No GFCI' })
    const line = { serious: true, name: 'Building Permit B-17, Rough-in', text: 'Failed: No GFCI', screen: 'permits', search: '?type=building' }
    expect(attentionLines(failed)).toEqual([line])
    expect(attentionLines(deleteTask(failed, inspectionTaskId('pm', 'rough-in')))).toEqual([line])
  })

  it('gives every reason a Task is too early, on one line', () => {
    const doc = editTask(editTask(permitted, REMOVE, { start: '2027-03-10' }), CLOSE_UP, { start: '2027-03-01' })
    expect(attentionLines(doc)).toEqual([{
      serious: false, name: 'Close up', screen: 'tasks', search: '?attention=yes',
      text: 'Starts before Remove Wall starts, which it waits on. Starts before the rough-in inspection of its Building Permit has passed.',
    }])
  })

  it('names the item of a Hookup Warning, what it takes and what is linked, and links to the Proposed Plan', () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => setHookups(placeElement(p, 'r', 'range', { x: 0, y: 0 }), 'r', { gas: true }))
    expect(attentionLines(doc).filter((l) => l.name !== 'Too little landing area')).toEqual([{ serious: false, name: 'Hookup not provided', text: 'Range takes gas, but no Utility Point is linked to it.', screen: 'proposed', search: '' }])
  })

  it('names both items of a Clearance Warning, the distance and the guideline, and links to the Proposed Plan', () => {
    const far = (sinks: number[]) => editPlan(decided, 'proposed', (p) => sinks.reduce((q, x, i) => placeElement(q, `s${i}`, 'sink', { x: x * IN, y: 400 * IN }), placeElement(p, 'dw', 'dishwasher', { x: 0, y: 400 * IN })))
    const said = (doc: typeof decided) => attentionLines(doc).filter((l) => l.screen === 'proposed' && l.name !== 'Too little landing area')
    expect(said(far([60]))).toEqual([])
    expect(said(far([69]))).toEqual([{ serious: false, name: 'Dishwasher too far from sink', text: 'Dishwasher is 40 1/2" from Sink, the nearest. The guideline is 36" at most.', screen: 'proposed', search: '' }])
    expect(said(far([200, 69]))[0].text).toBe('Dishwasher is 40 1/2" from Sink 2, the nearest. The guideline is 36" at most.')
  })

  it('says how far an open door reaches into something, or two into each other', () => {
    const facing = (kind: ElementKind, y: number) => {
      const doc = editPlan(decided, 'proposed', (p) => setBoxSize(placeElement(placeElement(p, 'a', 'dishwasher', { x: 0, y: 400 * IN }), 'b', kind, { x: 0, y: y * IN }), 'b', { angle: 180 }))
      return attentionLines(doc).filter((l) => l.name === 'Door conflict').map((l) => l.text)
    }
    expect(facing('fridge', 450)).toEqual(['Dishwasher, open, reaches 4" into Fridge 2. The guideline is that an open door hits no Cabinet, Appliance or other door.'])
    expect(facing('dishwasher', 468)).toEqual(['Dishwasher 1 and Dishwasher 2, both open, overlap by 10". The guideline is that an open door hits no Cabinet, Appliance or other door.'])
  })

  it('says how much room there is to stand beside a dishwasher', () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => setBoxSize(placeElement(placeElement(p, 'dw', 'dishwasher', { x: 0, y: 0 }), 'r', 'range', { x: 31 * IN, y: 27 * IN }), 'r', { angle: 90 }))
    const [warning] = clearanceWarnings(doc)
    expect(clearanceNote(doc.existingPlan, warning)).toEqual({ name: 'Too little room beside dishwasher', text: 'There is 6" to stand between Dishwasher and Range. The guideline is 21" at least.' })
    expect(acceptedNote(doc.existingPlan, warning)).toBe('Accepted: too little room beside dishwasher, 6"')
  })

  it('says how much of a range is under a window', () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(placeElement(drawWall(p, 'w', { x: 0, y: 0 }, { x: 200 * IN, y: 0 }), 'win', 'window', { x: 60 * IN, y: 0 }), 'r', 'range', { x: 78 * IN, y: 14 * IN }))
    const [warning] = clearanceWarnings(doc)
    expect(clearanceNote(doc.existingPlan, warning)).toEqual({ name: 'Range or cooktop under a window', text: 'Range has 15" of its width under Window. The guideline is that none of it is.' })
    expect(acceptedNote(doc.existingPlan, warning)).toBe('Accepted: range or cooktop under a window, 15"')
  })

  it('says how much counter is beside a range, on each side, and how much it needs', () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', (p) => setBoxSize(placeElement(placeElement(p, 'r', 'range', { x: 0, y: 0 }), 'c', 'base-cabinet', { x: -24 * IN, y: 0 }), 'c', { width: 18 * IN }))
    const [warning] = clearanceWarnings(doc)
    expect(clearanceNote(doc.existingPlan, warning)).toEqual({ name: 'Too little landing area', text: 'Range: 18" of counter on the left and 0" on the right; it needs 15" on one side and 12" on the other.' })
    expect(acceptedNote(doc.existingPlan, warning)).toBe('Accepted: too little landing area, 18" on the left and 0" on the right')
  })

  it('says how much counter is beside a fridge, microwave or wall oven, and where it could be', () => {
    const said = (kind: ElementKind, doors?: 'left') => {
      const doc = editPlan(createProject('p', 'k'), 'existing', (p) => {
        // A 30" item with 6" of counter on its right, where placing one would snap elsewhere.
        const placed = setBoxSize(placeElement(setBoxSize(placeElement(p, 'a', kind, { x: 0, y: 0 }), 'a', { width: 30 * IN }), 'c', 'base-cabinet', { x: 60 * IN, y: 0 }), 'c', { width: 6 * IN })
        const beside = { ...placed, cabinets: placed.cabinets.map((c) => ({ ...c, position: { x: 18 * IN, y: 0 } })) }
        return doors ? setApplianceDoors(beside, 'a', doors) : beside
      })
      const warning = clearanceWarnings(doc).find((w) => w.id === 'landing-area:a')!
      const { name, text } = clearanceNote(doc.existingPlan, warning)
      expect(name).toBe('Too little landing area')
      return [text, acceptedNote(doc.existingPlan, warning)]
    }
    expect(said('fridge', 'left')).toEqual(['Fridge: 6" of counter beside its handle; it needs 15" there or across from it.', 'Accepted: too little landing area, 6" beside its handle'])
    expect(said('fridge')).toEqual(['Fridge: 6" of counter beside it; it needs 15" on one side or across from it.', 'Accepted: too little landing area, 6" beside it'])
    expect(said('microwave')).toEqual(['Microwave: 6" of counter beside its handle; it needs 15" there or above or below it.', 'Accepted: too little landing area, 6" beside its handle'])
    expect(said('wall-oven')[0]).toBe('Wall oven: 6" of counter beside it; it needs 15" on one side, across from it, or above or below it.')
  })

  it('says how a work aisle too narrow was measured, naming a Cabinet by its name, code or kind', () => {
    const facing = (kind: ElementKind, edit = (p: Plan) => p) => {
      const doc = editPlan(decided, 'proposed', (p) => edit(setBoxSize(placeElement(placeElement(p, 'a', 'range', { x: 0, y: 400 * IN }), 'b', kind, { x: 0, y: 460 * IN }), 'b', { angle: 180 })))
      return attentionLines(doc).filter((l) => l.name === 'Work aisle too narrow').map((l) => `${l.name}: ${l.text}`)
    }
    expect(facing('tall-cabinet')).toEqual(['Work aisle too narrow: Range and Tall Cabinet are 35" apart between fronts. The guideline is 42" at least.'])
    expect(facing('base-cabinet', (p) => setBoxCode(p, 'b', 'B24'))).toEqual(['Work aisle too narrow: Range and B24 are 33 1/2" apart between the counter edge of one and the front of the other. The guideline is 42" at least.'])
    expect(facing('base-cabinet', (p) => setBoxName(placeElement(deleteElement(p, 'a'), 'a', 'island', { x: 0, y: 400 * IN }), 'b', 'Spices'))).toEqual(['Work aisle too narrow: Island and Spices are 27" apart between counter edges. The guideline is 42" at least.'])
  })

  it('names a Blocked Task and an undecided suggestion, after anything serious', () => {
    expect(attentionLines(recordInspection(editTask(addPermit(start, { id: 'pm', type: 'plumbing', changeIds: [] }), REMOVE, { status: 'blocked' }), 'pm', 'final', { result: 'failed' }))).toEqual([
      { serious: true, name: 'Plumbing Permit, Final', text: 'Failed', screen: 'permits', search: '?type=plumbing' },
      { serious: false, name: 'Remove Wall', text: 'Blocked', screen: 'tasks', search: '?status=blocked' },
      { serious: false, name: 'Remove Wall', text: 'Building Permit suggested: Undecided', screen: 'permits', search: '?type=building' },
    ])
  })
})

it('counts the Tasks and Purchases by status, and the Inspections by result, one with a deleted Task among them', () => {
  let doc = editTask(editTask(permitted, REMOVE, { status: 'done' }), CLOSE_UP, { status: 'in progress' })
  doc = editPurchase(recordInspection(doc, 'pm', 'framing', { result: 'passed' }), 'add:f', { status: 'ordered' })
  doc = deleteTask(doc, inspectionTaskId('pm', 'framing'))
  // Remove Wall, Close up, Finish, Install Fridge and the two Inspections left
  expect(counts(doc)).toEqual({
    tasks: { 'not started': 4, 'in progress': 1, blocked: 0, done: 1 },
    purchases: { needed: 0, ordered: 1, delivered: 0, returned: 0 },
    inspections: { pending: 2, passed: 1, failed: 0 },
  })
})

describe('Coming up', () => {
  const TODAY = '2027-01-25' // 14 days on is 2027-02-08, past the month's end
  const task = (dates: Partial<TaskOverride>) => addTask(decided, 't', { name: 'Paint', trade: 'painter', phase: 'finish', ...dates })
  const purchase = (details: Parameters<typeof editPurchase>[2]) => editPurchase(decided, 'add:f', details)
  const said = (doc: typeof decided, today = TODAY) => comingUp(doc, today).map((l) => `${l.overdue ? 'overdue ' : ''}${l.date} ${l.name} ${l.text}`)

  it('is nothing while nothing has a date', () => {
    expect(comingUp(decided, TODAY)).toEqual([])
  })

  it.each([
    ['yesterday', '2027-01-24', ['overdue 2027-01-24 Paint Overdue: planned start']],
    ['today', '2027-01-25', ['2027-01-25 Paint Starts']],
    ['14 days on', '2027-02-08', ['2027-02-08 Paint Starts']],
    ['15 days on', '2027-02-09', []],
  ])('has a Task with no end that starts %s', (_, start, lines) => {
    expect(said(task({ start }))).toEqual(lines)
  })

  it('goes by the end of a Task that has one to call it overdue', () => {
    expect(said(task({ start: '2027-01-20', end: '2027-01-24' }))).toEqual(['overdue 2027-01-24 Paint Overdue: planned end'])
    expect(said(task({ end: '2027-01-24' }))).toEqual(['overdue 2027-01-24 Paint Overdue: planned end'])
    expect(said(task({ start: '2027-01-20', end: '2027-01-25' }))).toEqual([]) // under way, and ends today
    expect(said(task({ start: '2027-01-25', end: '2027-03-01' }))).toEqual(['2027-01-25 Paint Starts'])
  })

  it.each([
    ['yesterday', '2027-01-24', ['overdue 2027-01-24 Caulk Overdue: fix by']],
    ['today', '2027-01-25', ['2027-01-25 Caulk Fix by']],
    ['14 days on', '2027-02-08', ['2027-02-08 Caulk Fix by']],
    ['15 days on', '2027-02-09', []],
  ])('has an open Punch Item to fix by %s, until it is done', (_, end, lines) => {
    const doc = addPunchItem(decided, 'c', { name: 'Caulk', trade: 'painter', end })
    expect(said(doc)).toEqual(lines)
    expect(said(editTask(doc, 'manual:c', { status: 'done' }))).toEqual([])
    expect(attentionLines(doc)).toEqual([])
    expect(counts(doc).tasks['not started']).toBe(counts(decided).tasks['not started'] + 1)
  })

  it('leaves out a Task that is done, but not one in progress or Blocked', () => {
    for (const start of ['2027-01-24', '2027-01-26']) {
      expect(said(task({ start, status: 'done' }))).toEqual([])
      for (const status of ['in progress', 'blocked'] as const) expect(said(task({ start, status }))).toHaveLength(1)
    }
  })

  it.each([
    ['yesterday', '2027-01-24', ['overdue 2027-01-24 Fridge Overdue: expected']],
    ['today', '2027-01-25', ['2027-01-25 Fridge Expected']],
    ['14 days on', '2027-02-08', ['2027-02-08 Fridge Expected']],
    ['15 days on', '2027-02-09', []],
  ])('has an ordered Purchase expected %s, until it is delivered or returned', (_, expected, lines) => {
    expect(said(purchase({ status: 'ordered', expected }))).toEqual(lines)
    for (const status of ['delivered', 'returned'] as const) expect(said(purchase({ status, expected }))).toEqual([])
  })

  it('works out when a Purchase is expected from its Lead Time, and calls one never ordered expected but not overdue', () => {
    expect(said(purchase({ status: 'ordered', ordered: '2027-01-20', leadTime: 14 }))).toEqual(['2027-02-03 Fridge Expected'])
    expect(said(purchase({ expected: '2027-01-30' }))).toEqual(['2027-01-30 Fridge Expected'])
    expect(said(purchase({ expected: '2027-01-24' }))).toEqual([])
  })

  describe('of a Selection', () => {
    // A fridge with one option, which takes 30 days.
    const needed = (date: string) => setNeededBy(editOption(addOption(addSelection(decided, 's', 'add:f'), 's', 'o', 'RF28'), 's', 'o', { leadTime: 30 }), 's', date)

    it.each([
      ['yesterday', '2027-02-23', ['overdue 2027-01-24 Fridge Overdue: decide by']],
      ['today', '2027-02-24', ['2027-01-25 Fridge Decide by']],
      ['14 days on', '2027-03-10', ['2027-02-08 Fridge Decide by']],
      ['15 days on', '2027-03-11', []],
    ])('has an open one to decide by %s', (_, date, lines) => {
      expect(said(needed(date))).toEqual(lines)
    })

    it('leaves it out once an option is chosen, the Purchase is ordered or delivered, or its Change is gone', () => {
      const overdue = needed('2027-02-01')
      expect(comingUp(overdue, TODAY)).toMatchObject([{ screen: 'selections', search: '?q=Fridge' }])
      expect(said(chooseOption(overdue, 's', 'o'))).toEqual([])
      for (const status of ['ordered', 'delivered'] as const) expect(said(editPurchase(overdue, 'add:f', { status }))).toEqual([])
      const gone = editPlan(overdue, 'proposed', (p) => deleteElement(p, 'f'))
      expect(said(gone)).toEqual([])
      expect(said(editPlan(gone, 'proposed', () => overdue.proposedPlan!))).toHaveLength(1)
    })
  })

  describe('of a Warranty', () => {
    const covered = (w: Partial<Warranty> = {}, details = {}) => addWarranty(purchase({ status: 'delivered', delivered: '2026-02-24', ...details }), { id: 'w', for: { purchaseId: 'add:f' }, name: 'Fridge', length: { unit: 'years', count: 1 }, ...w })

    // Delivered 11 months ago, it ends on 2027-02-24.
    it.each([
      ['31 days before', '2027-01-24', []],
      ['30 days before', '2027-01-25', ['2027-02-24 Fridge Warranty ends']],
      ['on its last day', '2027-02-24', ['2027-02-24 Fridge Warranty ends']],
      ['the day after', '2027-02-25', []],
    ])('has it %s it ends, never overdue nor in Needs attention', (_, today, lines) => {
      expect(said(covered(), today)).toEqual(lines)
      expect(attentionLines(covered())).toEqual([])
    })

    it('links to where it is found, by the Item too', () => {
      expect(comingUp(covered({}, { item: 'RF28' }), TODAY)).toMatchObject([{ name: 'Fridge (RF28)', screen: 'warranties', search: '?q=Fridge+%28RF28%29' }])
    })

    it('follows the delivered date, unless a start was typed', () => {
      expect(said(editPurchase(covered(), 'add:f', { delivered: '2026-02-01' }))).toEqual(['2027-02-01 Fridge Warranty ends'])
      expect(said(editPurchase(covered({ start: '2026-02-10' }), 'add:f', { delivered: '2026-02-01' }))).toEqual(['2027-02-10 Fridge Warranty ends'])
    })

    it('leaves out one for a lifetime, not started or deleted, and one whose Purchase is returned until it is not', () => {
      expect(said(covered({ length: { unit: 'lifetime' } }))).toEqual([])
      expect(said(covered({}, { delivered: undefined }))).toEqual([])
      expect(said(deleteWarranty(covered(), 'w'))).toEqual([])
      const returned = editPurchase(covered(), 'add:f', { status: 'returned' })
      expect(said(returned)).toEqual([])
      expect(said(editPurchase(returned, 'add:f', { status: 'delivered' }))).toHaveLength(1)
    })

    it('leaves out one whose Quote is withdrawn, until it is accepted again', () => {
      let doc = addSubcontractor(decided, { id: 'acme', name: 'Acme', contact: '', trades: ['appliance installer'] })
      doc = acceptQuote(addQuote(doc, { id: 'q', subcontractorId: 'acme', price: 10000, taskIds: [INSTALL] }), 'q')
      doc = editWarranty(addWarranty(doc, { id: 'w', for: { quoteId: 'q' }, name: 'x', length: { unit: 'months', count: 6 } }), 'w', { start: '2026-08-01' })
      expect(said(doc)).toEqual(['2027-02-01 Quote: Acme, $100.00 Warranty ends'])
      expect(said(withdrawQuote(doc, 'q'))).toEqual([])
      expect(said(acceptQuote(withdrawQuote(doc, 'q'), 'q'))).toHaveLength(1)
    })
  })

  it('counts 14 days across the end of a year and of a leap February', () => {
    expect(said(task({ start: '2027-01-08' }), '2026-12-25')).toHaveLength(1)
    expect(said(task({ start: '2027-01-09' }), '2026-12-25')).toEqual([])
    expect(said(task({ start: '2028-03-05' }), '2028-02-20')).toHaveLength(1)
    expect(said(task({ start: '2028-03-06' }), '2028-02-20')).toEqual([])
  })

  it('puts Tasks and Purchases together by date, the overdue first, each with a link that finds it', () => {
    let doc = editPurchase(task({ start: '2027-02-01' }), 'add:f', { status: 'ordered', expected: '2027-01-28' })
    doc = editTask(editTask(doc, REMOVE, { start: '2027-01-10', end: '2027-01-12' }), CLOSE_UP, { start: '2027-01-02' })
    expect(comingUp(doc, TODAY)).toEqual([
      { overdue: true, date: '2027-01-02', name: 'Close up', text: 'Overdue: planned start', screen: 'tasks', search: '?q=Close+up' },
      { overdue: true, date: '2027-01-12', name: 'Remove Wall', text: 'Overdue: planned end', screen: 'tasks', search: '?q=Remove+Wall' },
      { overdue: false, date: '2027-01-28', name: 'Fridge', text: 'Expected', screen: 'purchases', search: '?q=Fridge' },
      { overdue: false, date: '2027-02-01', name: 'Paint', text: 'Starts', screen: 'tasks', search: '?q=Paint' },
    ])
  })
})
