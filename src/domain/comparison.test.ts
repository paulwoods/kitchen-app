import { describe, expect, it } from 'vitest'
import { setAllowance, setContingency } from './budget.ts'
import { comparison } from './comparison.ts'
import { createProject, deleteElement, drawSpace, drawWall, duplicateProject, editPlan, moveElement, placeElement, replaceElement, setCeilingHeight, setBoxSize, type Plan, type ProjectDocument } from './project.ts'
import { acceptQuote, addQuote, addSubcontractor } from './subcontractors.ts'
import { tasks } from './tasks.ts'

const IN = 16
const propose = (doc: ProjectDocument, edit: (p: Plan) => Plan) => editPlan(doc, 'proposed', edit)
const duplicate = (doc: ProjectDocument) => duplicateProject(doc, 'q', 'k (copy)')

// A Wall, a sink and a fridge; then the sink moves, the Wall comes out and an Island is added.
let kitchen = editPlan(createProject('p', 'k'), 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }))
kitchen = editPlan(kitchen, 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
kitchen = editPlan(kitchen, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 100 * IN }))
const moveSink = (p: Plan) => moveElement(p, 's1', { x: 18 * IN, y: 0 })
const planned = propose(kitchen, (p) => placeElement(deleteElement(moveSink(p), 'w1'), 'i1', 'island', { x: 200 * IN, y: 200 * IN }))
const priced = [['relocate:s1', 100000], ['remove:w1', 50000], ['add:i1', 300000]].reduce((d, [id, cents]) => setAllowance(d, id as string, cents as number), planned)

// Each row as the Changes on the left, on the right (null for none), and the difference.
const table = (a: ProjectDocument, b: ProjectDocument) =>
  comparison(a, b).rows.map((r) => [...r.sides.map((s) => s && s.changes.map((c) => c.id).join(' + ')), r.difference])
const sum = (c: ReturnType<typeof comparison>) => c.rows.reduce((t, r) => t + r.difference, 0)

describe('the Comparison', () => {
  it('of a Project with its fresh Duplicate has every Change on both sides and no difference, in the order of the Budget', () => {
    expect(table(priced, duplicate(priced))).toEqual([
      ['remove:w1', 'remove:w1', 0],
      ['relocate:s1', 'relocate:s1', 0],
      ['add:i1', 'add:i1', 0],
    ])
    expect(comparison(priced, duplicate(priced)).difference).toBe(0)
    expect(comparison(priced, duplicate(priced)).unshared).toBe(false)
  })

  it('has nothing on the side an added Island was removed from, and differs by its cost with Contingency', () => {
    const a = setContingency(priced, 10)
    const b = propose(duplicate(a), (p) => deleteElement(p, 'i1'))
    expect(table(a, b)[0]).toEqual(['add:i1', null, -330000])
    expect(comparison(a, b).difference).toBe(-330000)
    expect(table(b, a)[0]).toEqual([null, 'add:i1', 330000]) // the second less the first
  })

  it("moves an accepted Quote to money not tied to a Change once the Island it is for is gone, so the totals agree", () => {
    let a = addSubcontractor(planned, { id: 'acme', name: 'Acme', contact: '', trades: [] })
    const taskIds = tasks(a).filter((t) => t.changeId === 'add:i1').map((t) => t.id)
    a = acceptQuote(addQuote(a, { id: 'q1', subcontractorId: 'acme', price: 250000, taskIds }), 'q1')
    const c = comparison(a, propose(duplicate(a), (p) => deleteElement(p, 'i1')))
    expect(c.rows[0]).toMatchObject({ id: 'i1', sides: [{ expected: 250000 }, null], difference: -250000 })
    expect(c.rows[1]).toEqual({ id: undefined, sides: [{ changes: [], expected: 0 }, { changes: [], expected: 250000 }], difference: 250000 })
    expect(c.difference).toBe(0)
  })

  it('leaves out money not tied to a Change when neither Project has any', () => {
    expect(comparison(priced, duplicate(priced)).rows.every((r) => r.id)).toBe(true)
  })

  it('has one row for a Plan Element relocated in one Project and replaced in the other', () => {
    const a = propose(kitchen, moveSink)
    const b = propose(duplicate(kitchen), (p) => replaceElement(replaceElement(p, 's1', 's2'), 's2', 's3'))
    expect(table(a, b)).toEqual([['relocate:s1', 'replace:s1', 0]])
  })

  it('has one row for an added Plan Element that the other Project has replaced', () => {
    const b = propose(duplicate(planned), (p) => replaceElement(p, 'i1', 'i2'))
    expect(table(planned, b)).toContainEqual(['add:i1', 'add:i2', 0])
    expect(comparison(planned, b).rows).toHaveLength(3)
  })

  it('has one row for a Plan Element with two Changes, at what they cost together', () => {
    let b = propose(duplicate(kitchen), (p) => setBoxSize(moveSink(p), 's1', { width: 36 * IN }))
    b = setAllowance(setAllowance(b, 'relocate:s1', 70000), 'modify:s1', 20000)
    expect(table(setAllowance(propose(kitchen, moveSink), 'relocate:s1', 70000), b)).toEqual([['relocate:s1', 'relocate:s1 + modify:s1', 20000]])
  })

  it('has a row for a Space whose ceiling changed', () => {
    const corners = [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 120 * IN, y: 120 * IN }]
    const spaced = editPlan(kitchen, 'existing', (p) => setCeilingHeight(drawSpace(p, 'k', corners, 'Kitchen'), 'k', 96 * IN))
    expect(table(spaced, propose(duplicate(spaced), (p) => setCeilingHeight(p, 'k', 108 * IN)))).toEqual([[null, 'modify:k', 0]])
  })

  it('has differences that add up to that of the totals, though the Contingencies differ', () => {
    const a = setContingency(setAllowance(priced, 'relocate:s1', 33333), 7)
    const b = setContingency(propose(duplicate(a), (p) => deleteElement(p, 'i1')), 12.5)
    const c = comparison(a, b)
    expect(c.totals.map((t) => t.expected)).toEqual([35666 + 53500 + 321000, 37500 + 56250])
    expect(c.difference).toBe(93750 - 410166)
    expect(sum(c)).toBe(c.difference)
  })

  it('puts the largest difference first, whether up or down, and those with none last', () => {
    let b = propose(duplicate(priced), (p) => replaceElement(p, 'f1', 'f2'))
    b = setAllowance(setAllowance(setAllowance(b, 'replace:f1', 40000), 'remove:w1', 150000), 'add:i1', 240000)
    expect(table(priced, b).map((r) => r[2])).toEqual([100000, -60000, 40000, 0])
  })

  it("keeps rows that differ by the same in both Budgets' order, whichever side they are on", () => {
    const a = propose(kitchen, (p) => placeElement(p, 'i1', 'island', { x: 200 * IN, y: 200 * IN }))
    const b = propose(duplicate(a), (p) => deleteElement(p, 'f1'))
    expect(table(a, b)).toEqual([[null, 'remove:f1', 0], ['add:i1', 'add:i1', 0]])
    expect(table(b, a)).toEqual([['remove:f1', null, 0], ['add:i1', 'add:i1', 0]])
  })

  it('says when the Projects share no Changes', () => {
    const other = propose(createProject('z', 'other'), (p) => placeElement(p, 'x1', 'range', { x: 0, y: 0 }))
    expect(comparison(priced, other).unshared).toBe(true)
    expect(comparison(priced, other).rows).toHaveLength(4)
  })
})
