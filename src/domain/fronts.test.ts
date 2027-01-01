import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedTasks } from './affected.ts'
import { changes } from './changes.ts'
import { addFrontRow, frontLayout, frontLayoutsFor, frontRows, removeFrontRow, setFrontLayout, setFrontRow, type FrontLayout } from './fronts.ts'
import { INCH } from './length.ts'
import { createProject, drawWall, deleteElement, drawMolding, duplicateElement, editPlan, placeElement, proposedPlan, replaceElement, setBoxFinish, setBoxSize, type BoxKind, type Plan } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { editPurchase } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
const existing = editPlan(createProject('p', 'k'), 'existing', (p) => setBoxSize(placeElement(drawWall(p, 'w', at(0, 0), at(200, 0)), 'c', 'base-cabinet', at(40, 15)), 'c', { width: 36 * INCH }))
const plan = existing.existingPlan
const cabinet = (p: Plan, id = 'c') => p.cabinets.find((c) => c.id === id)!
// Its rows from the top, heights in inches.
const rows = (p: Plan, id = 'c') => frontRows(p, cabinet(p, id)).map(({ height, ...r }) => [...Object.values(r), height / INCH])
const pick = (layout: FrontLayout | undefined, id = 'c') => (p: Plan) => setFrontLayout(p, id, layout)
const one = (kind: BoxKind, height: number, width = 30) => setBoxSize(placeElement(createProject('p', 'k').existingPlan, 'c', kind, at(100, 100)), 'c', { width: width * INCH, height: height * INCH })
const total = (p: Plan) => frontRows(p, cabinet(p)).reduce((sum, r) => sum + r.height, 0)
const told = (doc: typeof existing) => changes(doc).flatMap((c) => c.differences ?? [])

describe("a Cabinet's Front", () => {
  it('is filled in from a Front Layout', () => {
    const laid = (layout: FrontLayout, p = plan) => rows(pick(layout)(p))
    expect(laid('drawer-doors')).toEqual([['drawer', 6], ['doors', 28.5]])
    expect(laid('doors')).toEqual([['doors', 34.5]])
    expect(laid('drawers-3')).toEqual([['drawer', 6], ['drawer', 12.25], ['drawer', 16.25]]) // the last with a 4" toe kick below it
    expect(laid('drawers-4')).toEqual([['drawer', 6], ['drawer', 8], ['drawer', 8], ['drawer', 12.5]])
    expect(laid('false-doors')).toEqual([['false', 6], ['doors', 28.5]])
    expect(laid('glass')).toEqual([['doors', true, 34.5]])
    expect(laid('shelves', one('wall-cabinet', 36))).toEqual([['shelf', 12], ['shelf', 12], ['shelf', 12]])
    expect(laid('upper-lower', one('wall-cabinet', 36))).toEqual([['doors', 18], ['doors', 18]])
    expect(laid('upper-lower', one('tall-cabinet', 90, 18))).toEqual([['door', 36], ['door', 54]])
    for (const layout of ['drawer-doors', 'doors', 'drawers-3', 'drawers-4', 'false-doors', 'upper-lower', 'glass', 'shelves'] as const) {
      expect(frontLayout(pick(layout)(plan), cabinet(pick(layout)(plan))), layout).toBe(layout)
      for (const height of [0.0625, 1, 5, 7, 12]) expect(total(pick(layout)(one('island', height))), `${layout} ${height}`).toBe(height * INCH)
    }
  })

  it('has its rows retyped, resized, added and removed, the last taking what is left', () => {
    const three = pick('drawers-3')(plan)
    const resized = setFrontRow(three, 'c', 1, { height: 10 * INCH })
    expect(rows(resized)).toEqual([['drawer', 6], ['drawer', 10], ['drawer', 18.5]])
    const single = setFrontRow(resized, 'c', 2, { kind: 'door' })
    expect(rows(setFrontRow(single, 'c', 2, { hinge: 'right', glass: true })).at(-1)).toEqual(['door', true, 'right', 18.5])
    expect(rows(setFrontRow(setFrontRow(single, 'c', 2, { hinge: 'right', glass: true }), 'c', 2, { kind: 'drawer' })).at(-1)).toEqual(['drawer', 18.5])
    expect(rows(removeFrontRow(resized, 'c', 0))).toEqual([['drawer', 10], ['drawer', 24.5]])
    expect(rows(removeFrontRow(resized, 'c', 2))).toEqual([['drawer', 6], ['drawer', 28.5]])
    expect(rows(addFrontRow(resized, 'c'))).toEqual([['drawer', 6], ['drawer', 10], ['drawer', 9.25], ['drawer', 9.25]])
    const full = pick('doors')(plan)
    expect(removeFrontRow(full, 'c', 0)).toBe(full)
  })

  it('refuses a height that leaves nothing of the last row above the toe kick, or no room for another row', () => {
    const three = pick('drawers-3')(plan)
    expect(rows(setFrontRow(three, 'c', 1, { height: 23.5 * INCH })).at(-1)).toEqual(['drawer', 5])
    for (const height of [23.5625, 100, 0.5, -1, NaN]) expect(setFrontRow(three, 'c', 1, { height: height * INCH })).toBe(three)
    const tight = setFrontRow(three, 'c', 1, { height: 23.5 * INCH })
    expect(addFrontRow(tight, 'c')).toBe(tight)
  })

  it('still adds up when the Cabinet is made shorter, and is as it was when made taller again', () => {
    const four = pick('drawers-4')(plan)
    for (const height of [20, 8, 2]) {
      const short = setBoxSize(four, 'c', { height: height * INCH })
      expect(total(short)).toBe(height * INCH)
      for (const [, h] of rows(short)) expect(h).toBeGreaterThan(0)
      expect(rows(setBoxSize(short, 'c', { height: 34.5 * INCH }))).toEqual(rows(four))
    }
  })

  it('is stored once set, and stays as set when a sink goes over it, until set back to the usual one', () => {
    expect(cabinet(plan)).not.toHaveProperty('front')
    const over = (p: Plan) => placeElement(p, 's', 'sink', cabinet(p).position)
    expect(rows(over(pick('drawer-doors')(plan)))[0][0]).toBe('drawer')
    expect(rows(deleteElement(pick('false-doors')(over(plan)), 's'))[0][0]).toBe('false')
    expect(rows(over(pick(undefined)(pick('drawer-doors')(plan))))[0][0]).toBe('false')
    const three = pick('drawers-3')(plan)
    expect(cabinet(pick(undefined)(three)).front).toBeUndefined()
  })

  it('is for Cabinets that have one', () => {
    for (const p of [one('base-end-panel', 30), drawMolding(createProject('p', 'k').existingPlan, 'c', 'crown-molding', [at(0, 0), at(30, 0)])]) expect(pick('doors')(p)).toEqual(p)
  })
})

describe('roll-out trays', () => {
  const rot = pick('drawer-rot-2')
  const trays = (count: number, row = 1) => (p: Plan) => setFrontRow(p, 'c', row, { trays: count })

  it('are filled in by Drawer + 2 ROT, behind a pair of doors on a Cabinet over 24" wide', () => {
    expect(rows(rot(one('base-cabinet', 34.5, 24)))).toEqual([['drawer', 6], ['door', 2, 28.5]])
    expect(rows(rot(one('island', 34.5, 25)))).toEqual([['drawer', 6], ['doors', 2, 28.5]])
    expect(frontLayout(rot(plan), cabinet(rot(plan)))).toBe('drawer-rot-2')
    expect(frontLayout(trays(0)(rot(plan)), cabinet(trays(0)(rot(plan))))).toBe('drawer-doors')
  })

  it('have that Front Layout only on Base Cabinets and Islands', () => {
    for (const [kind, offered] of [['base-cabinet', true], ['island', true], ['tall-cabinet', false], ['wall-cabinet', false]] as const) {
      const p = one(kind, 60)
      expect(frontLayoutsFor(cabinet(p)).includes('drawer-rot-2'), kind).toBe(offered)
      expect(frontLayoutsFor(cabinet(p)), kind).toHaveLength(offered ? 9 : 8)
      if (!offered) expect(rot(p), kind).toBe(p)
    }
    const tall = trays(2)(pick('drawer-doors')(one('tall-cabinet', 60)))
    expect(rows(tall)).toEqual([['drawer', 6], ['doors', 2, 54]])
    expect(frontLayout(tall, cabinet(tall))).toBeUndefined()
  })

  it('number 0 to 4 on a door row, but on no Wall Cabinet', () => {
    const set = pick('drawer-doors')(plan)
    for (const count of [1, 4]) expect(rows(trays(count)(set))[1]).toEqual(['doors', count, 28.5])
    expect(cabinet(trays(0)(trays(3)(set))).front).toEqual(cabinet(set).front)
    for (const count of [-1, 5, 1.5, NaN]) expect(trays(count)(set), `${count}`).toBe(set)
    expect(trays(2, 0)(set)).toBe(set) // a drawer
    const wall = one('wall-cabinet', 30)
    expect(trays(2, 0)(wall)).toBe(wall)
  })

  it('go with the doors, stay as those change, and are copied to a new row', () => {
    const set = rot(plan)
    expect(rows(setFrontRow(set, 'c', 1, { kind: 'door', hinge: 'right', glass: true }))[1]).toEqual(['door', true, 'right', 2, 28.5])
    for (const kind of ['drawer', 'false', 'shelf'] as const) expect(rows(setFrontRow(setFrontRow(set, 'c', 1, { kind }), 'c', 1, { kind: 'doors' }))[1], kind).toEqual(['doors', 28.5])
    expect(rows(addFrontRow(set, 'c')).slice(1)).toEqual([['doors', 2, 14.25], ['doors', 2, 14.25]])
  })

  it('are told in a Change, by the name of the Front Layout or row by row', () => {
    const changed = editPlan(existing, 'proposed', rot)
    expect(told(changed)).toEqual([{ property: 'front', before: 'drawer over doors', after: 'drawer + 2 ROT' }])
    expect(changes(editPlan(changed, 'proposed', trays(0)))).toEqual([])
    const after = (count: number) => told(editPlan(existing, 'proposed', (p) => trays(count)(setFrontRow(p, 'c', 1, { kind: 'door' }))))[0].after
    expect(after(3)).toBe('6" drawer, single door hinged left with 3 roll-out trays')
    expect(after(1)).toBe('6" drawer, single door hinged left with 1 roll-out tray')
  })

  it('raise the warning about a Cabinet ordered without them', () => {
    const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'n', 'base-cabinet', at(100, 15)))
    const ordered = editPurchase(added, 'add:n', { status: 'ordered', item: 'B24' })
    const changed = editPlan(ordered, 'proposed', pick('drawer-rot-2', 'n'))
    expect([...affectedPurchases(changed)]).toEqual(['add:n'])
    expect([...affectedPurchases(editPlan(changed, 'proposed', pick('drawer-doors', 'n')))]).toEqual([])
  })
})

describe("a change to a kept Cabinet's Front", () => {
  it('is a Modify told in words, until set back', () => {
    const changed = editPlan(existing, 'proposed', pick('drawers-3'))
    expect(changes(changed)).toMatchObject([{ id: 'modify:c', differences: [{ property: 'front', before: 'drawer over doors', after: '3 drawers' }] }])
    expect(tasks(changed).map((t) => t.changeId)).toEqual(['modify:c'])
    for (const layout of ['drawer-doors', undefined] as const) expect(changes(editPlan(changed, 'proposed', pick(layout)))).toEqual([])
    const back = editPlan(editPlan(existing, 'existing', pick('drawers-3')), 'proposed', pick(undefined))
    expect(told(back)).toEqual([{ property: 'front', before: '3 drawers', after: 'drawer over doors' }])
    expect(changes(editPlan(back, 'proposed', pick('drawers-3')))).toEqual([])
  })

  it('is told row by row when no Front Layout tells it', () => {
    const custom = editPlan(existing, 'proposed', (p) => setFrontRow(setFrontRow(p, 'c', 1, { kind: 'door', hinge: 'right', glass: true }), 'c', 0, { height: 8 * INCH }))
    expect(told(custom)).toEqual([{ property: 'front', before: 'drawer over doors', after: '8" drawer, single glass door hinged right' }])
    // Both are "drawer over doors", for their widths.
    const wide = editPlan(editPlan(existing, 'existing', (p) => setFrontRow(p, 'c', 1, { kind: 'door' })), 'existing', (p) => setBoxSize(p, 'c', { width: 24 * INCH }))
    const pair = editPlan(editPlan(wide, 'proposed', (p) => setBoxSize(p, 'c', { width: 36 * INCH })), 'proposed', pick('drawer-doors'))
    expect(told(pair).find((d) => d.property === 'front')).toEqual({ property: 'front', before: '6" drawer, single door hinged left', after: '6" drawer, pair of doors' })
  })

  it('is none when a sink or cooktop is put over one never set, or it is then set to what it was', () => {
    for (const kind of ['sink', 'cooktop'] as const) {
      const over = editPlan(existing, 'proposed', (p) => placeElement(p, 's', kind, cabinet(p).position))
      expect(rows(proposedPlan(over))[0][0]).toBe('false')
      expect(changes(over).map((c) => c.id)).toEqual(['add:s'])
      const kept = editPlan(over, 'proposed', pick('drawer-doors'))
      expect(rows(proposedPlan(kept))[0][0]).toBe('drawer')
      expect(changes(kept).map((c) => c.id)).toEqual(['add:s'])
    }
  })

  it('is none when set to what it shows under a new sink, or a row of a shortened Cabinet is set back', () => {
    const over = editPlan(existing, 'proposed', (p) => placeElement(p, 's', 'sink', cabinet(p).position))
    expect(changes(editPlan(over, 'proposed', pick('false-doors'))).map((c) => c.id)).toEqual(['add:s'])
    const short = editPlan(editPlan(existing, 'existing', pick('drawers-4')), 'existing', (p) => setBoxSize(p, 'c', { height: 20 * INCH }))
    const retyped = editPlan(short, 'proposed', (p) => setFrontRow(p, 'c', 3, { kind: 'door' }))
    expect(told(retyped)).toHaveLength(1)
    expect(changes(editPlan(retyped, 'proposed', (p) => setFrontRow(p, 'c', 3, { kind: 'drawer' })))).toEqual([])
  })

  it('is carried from the Existing Plan unless it was changed on the Proposed Plan', () => {
    const drafted = editPlan(existing, 'proposed', (p) => setBoxFinish(p, 'c', 'oak'))
    expect(told(editPlan(drafted, 'existing', pick('drawers-3'))).map((d) => d.property)).toEqual(['finish'])
    const own = editPlan(existing, 'proposed', pick('drawers-4'))
    expect(told(editPlan(own, 'existing', pick('drawers-3')))).toEqual([{ property: 'front', before: '3 drawers', after: '4 drawers' }])
  })

  it('raises the warning after the Cabinet is ordered or its Task done, until set back', () => {
    const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'n', 'base-cabinet', at(100, 15)))
    const ordered = editPurchase(added, 'add:n', { status: 'ordered', item: 'B24' })
    const done = tasks(ordered).reduce((d, t) => editTask(d, t.id, { status: 'done' }), ordered)
    const changed = editPlan(done, 'proposed', pick('drawers-3', 'n'))
    expect([...affectedPurchases(changed)]).toEqual(['add:n'])
    expect(affectedTasks(changed).size).toBe(tasks(done).length)
    for (const layout of [undefined, 'drawer-doors'] as const) { // the usual one, chosen either way
      const back = editPlan(changed, 'proposed', pick(layout, 'n'))
      expect([...affectedPurchases(back), ...affectedTasks(back)]).toEqual([])
    }
  })
})

describe('a set Front', () => {
  const set = setFrontRow(pick('drawers-3')(plan), 'c', 2, { kind: 'door', hinge: 'right', glass: true, trays: 2 })

  it('is the same on a duplicate and a replacement', () => {
    for (const p of [duplicateElement(set, 'c', 'n'), replaceElement(set, 'c', 'n')]) expect(rows(p, 'n')).toEqual(rows(set))
  })

  it('survives an export and import, and a damaged one is refused', () => {
    const doc = { ...existing, existingPlan: set }
    expect(importProject(exportProject(doc)).project).toEqual(doc)
    for (const front of [[], 'doors', [{ kind: 'flap' }], [{ kind: 'drawer' }, { kind: 'door' }], [{ kind: 'drawer', height: -1 }, { kind: 'door' }], [{ kind: 'door', hinge: 'up' }], [{ kind: 'door', height: 96 }], [{ kind: 'doors', trays: 5 }], [{ kind: 'doors', trays: -1 }], [{ kind: 'doors', trays: 1.5 }], [{ kind: 'doors', trays: '2' }], [{ kind: 'drawer', trays: 2 }]])
      expect(() => importProject(JSON.stringify({ ...doc, existingPlan: { ...set, cabinets: [{ ...cabinet(set), front }] } })), JSON.stringify(front)).toThrow('damaged')
    const onKind = (kind: string) => () => importProject(JSON.stringify({ ...doc, existingPlan: { ...set, cabinets: [{ ...cabinet(set), kind, front: [{ kind: 'doors', trays: 2 }] }] } }))
    expect(onKind('tall-cabinet')).not.toThrow()
    expect(onKind('wall-cabinet')).toThrow('damaged')
  })
})
