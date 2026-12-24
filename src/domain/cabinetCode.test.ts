import { describe, expect, it } from 'vitest'
import { changeName } from '../useScreen.tsx'
import { changes } from './changes.ts'
import { boxName, cabinetCodeHint, createProject, drawWall, editPlan, placeElement, proposedPlan, replaceElement, setBoxCode, setBoxName, setBoxSize, type BoxKind, type Plan } from './project.ts'
import { editPurchase, purchases } from './purchases.ts'
import { tasks } from './tasks.ts'

const IN = 16
const at = { x: 40 * IN, y: 20 * IN }
const existing = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }), 'c1', 'base-cabinet', at))
const code = (text: string) => (p: Plan) => setBoxCode(p, 'c1', text)

describe('a Cabinet Code', () => {
  it('is trimmed, and a blank one clears it', () => {
    const coded = editPlan(existing, 'existing', code('  SB36 '))
    expect(coded.existingPlan.cabinets[0].code).toBe('SB36')
    expect(editPlan(coded, 'existing', code('  ')).existingPlan.cabinets[0].code).toBeUndefined()
  })

  it('names the Cabinet in place of its kind, unless it has a name of its own', () => {
    const coded = code('B24')(existing.existingPlan)
    expect(boxName(existing.existingPlan.cabinets[0])).toBe('Base')
    expect(boxName(coded.cabinets[0])).toBe('B24')
    expect(boxName(setBoxName(coded, 'c1', 'Pantry left').cabinets[0])).toBe('Pantry left')
  })

  it('makes no Change when typed, changed or cleared', () => {
    const typed = editPlan(existing, 'proposed', code('B24'))
    expect(proposedPlan(typed).cabinets[0].code).toBe('B24')
    for (const doc of [typed, editPlan(typed, 'proposed', code('DB24')), editPlan(typed, 'proposed', code(''))]) expect(changes(doc)).toEqual([])
  })

  it('typed on the Existing Plan reaches the Proposed Plan, unless that has its own', () => {
    const drafted = editPlan(existing, 'proposed', (p) => setBoxSize(p, 'c1', { width: 30 * IN }))
    expect(proposedPlan(editPlan(drafted, 'existing', code('B24'))).cabinets[0].code).toBe('B24')
    expect(proposedPlan(editPlan(editPlan(drafted, 'proposed', code('B30')), 'existing', code('B24'))).cabinets[0].code).toBe('B30')
  })

  it('is kept by a replacement, and left as typed by a resize', () => {
    const coded = code('B24')(existing.existingPlan)
    expect(replaceElement(coded, 'c1', 'c2').cabinets[0]).toMatchObject({ id: 'c2', code: 'B24' })
    expect(setBoxSize(coded, 'c1', { width: 30 * IN }).cabinets[0]).toMatchObject({ width: 30 * IN, code: 'B24' })
  })
})

describe('the hint for a Cabinet Code', () => {
  const placed = (kind: BoxKind, size = {}) => cabinetCodeHint(setBoxSize(placeElement(createProject('p', 'k').existingPlan, 'c1', kind, at), 'c1', size).cabinets[0])

  it('is worked out from the kind and size, and follows a resize', () => {
    expect(placed('base-cabinet')).toBe('B24')
    expect(placed('wall-cabinet')).toBe('W3030')
    expect(placed('tall-cabinet')).toBe('T2484')
    expect(placed('wall-cabinet', { width: 36 * IN, height: 15 * IN })).toBe('W3615')
  })

  it('is not given for an Island, or for a size it uses that is not whole inches', () => {
    expect(placed('island')).toBeUndefined()
    expect(placed('base-cabinet', { width: 24.5 * IN })).toBeUndefined()
    expect(placed('wall-cabinet', { height: 30.5 * IN })).toBeUndefined()
    expect(placed('base-cabinet', { height: 30.25 * IN })).toBe('B24') // its height is not in the code
  })
})

describe('a new Cabinet with a Cabinet Code', () => {
  const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'c2', 'base-cabinet', { x: 100 * IN, y: 20 * IN }))
  const coded = (doc: typeof added, text: string) => editPlan(doc, 'proposed', (p) => setBoxCode(p, 'c2', text))

  it('is a Purchase named by its kind and code, keeping its details when the code changes', () => {
    expect(purchases(added)[0].name).toBe('Base')
    const priced = editPurchase(coded(added, 'B24'), 'add:c2', { price: 30000 })
    expect(purchases(priced)[0]).toMatchObject({ name: 'Base B24', price: 30000 })
    expect(purchases(coded(priced, 'DB24'))[0]).toMatchObject({ name: 'Base DB24', price: 30000 })
  })

  it('has its Change named by its own name, then its code, then its kind', () => {
    expect(changeName(changes(added)[0])).toBe('Add Base')
    expect(changeName(changes(coded(added, 'B24'))[0])).toBe('Add B24')
    expect(changeName(changes(editPlan(coded(added, 'B24'), 'proposed', (p) => setBoxName(p, 'c2', 'Pantry left')))[0])).toBe('Add Pantry left')
  })

  it('keeps the same Tasks', () => {
    expect(tasks(coded(added, 'B24'))).toEqual(tasks(added))
  })
})
