import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedTasks } from './affected.ts'
import { changes } from './changes.ts'
import { addFrontRow, frontLayout, frontLayoutsFor, frontRows, placeFromPalette, removeFrontRow, setFrontLayout, setFrontRow, shownRows, type FrontLayout } from './fronts.ts'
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
      expect(frontLayoutsFor(cabinet(p)), kind).toHaveLength(kind === 'tall-cabinet' ? 10 : offered ? 9 : 8)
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

describe('an Oven opening', () => {
  const laid = pick('single-oven')
  const tall = (height: number, width = 33) => laid(one('tall-cabinet', height, width))

  it('is filled in between a pair of doors and 3 drawers, the doors taking up the difference in height', () => {
    const below = [['oven', 31.5], ['drawer', 6], ['drawer', 12.25], ['drawer', 16.25]]
    for (const [height, doors] of [[72, 6], [84, 18], [93, 27]]) expect(rows(tall(height)), `${height}`).toEqual([['doors', doors], ...below])
    for (const width of [12, 24]) expect(rows(tall(84, width))[0], `${width}`).toEqual(['doors', 18])
    expect(frontLayout(tall(84), cabinet(tall(84)))).toBe('single-oven')
  })

  it('is lower with every other row on a Cabinet under 72" high, in the same proportions', () => {
    expect(rows(tall(36))).toEqual([['doors', 3], ['oven', 15.75], ['drawer', 3], ['drawer', 6.125], ['drawer', 8.125]])
    for (const height of [24, 47.3125, 60, 71.9375]) {
      const p = tall(height)
      expect(total(p)).toBe(height * INCH)
      expect(shownRows(p, cabinet(p)), `${height}`).toHaveLength(5)
      expect(frontLayout(p, cabinet(p))).toBe('single-oven')
    }
  })

  it('has that Front Layout only on Tall Cabinets, whose usual Front stays as it is', () => {
    for (const kind of ['base-cabinet', 'island', 'wall-cabinet', 'tall-cabinet'] as const) {
      const p = one(kind, 84)
      expect(frontLayoutsFor(cabinet(p)).includes('single-oven'), kind).toBe(kind === 'tall-cabinet')
      if (kind !== 'tall-cabinet') expect(laid(p), kind).toBe(p)
    }
    expect(rows(one('tall-cabinet', 84))).toEqual([['doors', 30], ['doors', 54]])
  })

  it('can be any row of any Cabinet with a Front, with its height typed, and keeps nothing of a door', () => {
    for (const kind of ['base-cabinet', 'island', 'wall-cabinet', 'tall-cabinet'] as const) {
      const set = setFrontRow(pick('upper-lower')(one(kind, 60)), 'c', 0, { glass: true })
      expect(rows(setFrontRow(setFrontRow(set, 'c', 0, { kind: 'oven' }), 'c', 0, { height: 20 * INCH }))[0], kind).toEqual(['oven', 20])
    }
  })

  it('is told in a Change, the name of its Front Layout in lowercase', () => {
    const doc = editPlan(createProject('p', 'k'), 'existing', () => one('tall-cabinet', 84))
    const changed = editPlan(doc, 'proposed', laid)
    expect(told(changed)).toEqual([{ property: 'front', before: 'upper and lower doors', after: 'single oven 2 door, 3 drawer' }])
    expect(told(editPlan(changed, 'proposed', (p) => setFrontRow(p, 'c', 0, { kind: 'drawer' })))[0].after).toBe('18" drawer, 31 1/2" oven opening, 6" drawer, 12 1/4" drawer, drawer')
  })
})

describe('a Wall oven placed from the palette', () => {
  const put = (id: string, x = 100, y = 100) => (p: Plan) => placeFromPalette(p, id, 'wall-oven', at(x, y))
  const oven = (p: Plan, id = 'o') => p.appliances.find((a) => a.id === id)!
  const size = (p: Plan, id = 'o') => (['width', 'depth', 'height', 'elevation'] as const).map((k) => oven(p, id)[k] / INCH)
  const tall = pick('single-oven')(one('tall-cabinet', 93, 33))

  it('starts in the middle of the Oven opening of the Tall Cabinet it is placed on', () => {
    const p = put('o', 112, 92)(tall)
    expect(size(p)).toEqual([30, 24, 29.5, 35.5])
    expect(oven(p).position).toEqual(cabinet(p).position)
    expect(p.cabinets).toEqual(tall.cabinets)
  })

  it('is against the same Wall, turned as the Cabinet is, and as deep', () => {
    const walled = setBoxSize(placeElement(drawWall(createProject('p', 'k').existingPlan, 'w', at(200, 0), at(0, 0)), 'c', 'tall-cabinet', at(80, 15)), 'c', { depth: 30 * INCH })
    const p = put('o', 80, 20)(pick('single-oven')(walled))
    expect(size(p)).toEqual([21, 30, 29.5, 35.5])
    const { wall, angle, position } = cabinet(p)
    expect(wall).toBeDefined()
    expect(oven(p)).toMatchObject({ wall, angle, position })
  })

  it('takes the highest opening with no Wall oven in it, and its usual start once all have one', () => {
    // The doors become an opening too: 27" high, from 66" up.
    const double = setFrontRow(tall, 'c', 0, { kind: 'oven' })
    const one = put('o')(double)
    expect(size(one)).toEqual([30, 24, 25, 67])
    const two = put('n')(one)
    expect(size(two, 'n')).toEqual([30, 24, 29.5, 35.5])
    const full = put('x')(two)
    expect(oven(full, 'x')).toEqual(oven(placeElement(two, 'x', 'wall-oven', at(100, 100)), 'x'))
    expect(size(put('x')(deleteElement(two, 'o')), 'x')).toEqual(size(one))
    // One made a little too high for its opening isn't in the next one as well.
    expect(size(put('n')(setBoxSize(one, 'o', { height: 30 * INCH, elevation: 63 * INCH })), 'n')).toEqual(size(two, 'n'))
  })

  it('starts as it always has anywhere else', () => {
    const walled = placeElement(drawWall(createProject('p', 'k').existingPlan, 'w', at(0, 0), at(200, 0)), 'c', 'tall-cabinet', at(40, 15))
    const opening = (kind: BoxKind) => setFrontRow(one(kind, 60), 'c', 0, { kind: 'oven' })
    for (const p of [walled, opening('base-cabinet'), opening('wall-cabinet')]) for (const [x, y] of [[40, 15], [100, 100], [150, 15]]) expect(put('o', x, y)(p)).toEqual(placeElement(p, 'o', 'wall-oven', at(x, y)))
    expect(put('o', 130, 100)(tall)).toEqual(placeElement(tall, 'o', 'wall-oven', at(130, 100)))
    expect(placeFromPalette(tall, 'm', 'microwave', at(100, 100))).toEqual(placeElement(tall, 'm', 'microwave', at(100, 100)))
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

describe('shelves behind doors', () => {
  const shelves = (count: number | undefined, row = 0) => (p: Plan) => setFrontRow(p, 'c', row, { shelves: count })
  const doors = pick('doors')(plan)
  const front = (p: Plan) => cabinet(p).front

  it('are filled in by Pantry over 4 trays, split 54" up, or halfway on a low Cabinet', () => {
    for (const [height, upper, width, kind] of [[93, 39, 36, 'doors'], [84, 30, 36, 'doors'], [93, 39, 24, 'door'], [50, 25, 24.5, 'doors']] as const) {
      const p = pick('pantry')(one('tall-cabinet', height, width))
      expect(front(p), `${height}`).toEqual([{ kind, height: upper * INCH, shelves: 3 }, { kind, trays: 4 }])
      expect(frontLayout(p, cabinet(p))).toBe('pantry')
    }
    expect(frontLayout(one('tall-cabinet', 93), cabinet(one('tall-cabinet', 93)))).toBe('upper-lower')
  })

  it('have that Front Layout only on Tall Cabinets', () => {
    for (const kind of ['base-cabinet', 'island', 'wall-cabinet'] as const) {
      const p = one(kind, 60)
      expect(frontLayoutsFor(cabinet(p)), kind).not.toContain('pantry')
      expect(pick('pantry')(p), kind).toBe(p)
    }
  })

  it('number 0 to 8 on a door row of every kind of Cabinet, or are automatic', () => {
    for (const kind of ['base-cabinet', 'island', 'tall-cabinet', 'wall-cabinet'] as const) {
      const set = pick('doors')(one(kind, 30))
      for (const count of [0, 1, 8]) expect(front(shelves(count)(set)), `${kind} ${count}`).toEqual([{ kind: 'doors', shelves: count }])
      for (const count of [-1, 9, 1.5, NaN]) expect(shelves(count)(set), `${kind} ${count}`).toBe(set)
      expect(front(shelves(undefined)(shelves(0)(set)))).toEqual(front(set))
    }
    const drawer = pick('drawers-3')(plan)
    expect(shelves(2)(drawer)).toBe(drawer)
  })

  it('give way to trays, go with the doors, and are copied to a new row', () => {
    const set = shelves(3)(doors)
    const trays = setFrontRow(set, 'c', 0, { trays: 2 })
    expect(front(trays)).toEqual([{ kind: 'doors', trays: 2 }])
    expect(shelves(3)(trays)).toBe(trays)
    expect(front(setFrontRow(set, 'c', 0, { trays: 0 }))).toEqual(front(set))
    expect(front(setFrontRow(set, 'c', 0, { kind: 'door' }))).toEqual([{ kind: 'door', shelves: 3 }])
    for (const kind of ['drawer', 'false', 'shelf', 'oven'] as const) expect(front(setFrontRow(setFrontRow(set, 'c', 0, { kind }), 'c', 0, { kind: 'doors' })), kind).toEqual(front(doors))
    expect(front(addFrontRow(set, 'c'))).toEqual([{ kind: 'doors', height: 17.25 * INCH, shelves: 3 }, { kind: 'doors', shelves: 3 }])
  })

  it('are told in a Change, none and automatic apart, and in the warning about an ordered Cabinet', () => {
    const kept = editPlan(existing, 'existing', pick('doors'))
    const after = (count: number) => told(editPlan(kept, 'proposed', shelves(count)))
    expect(after(3)).toEqual([{ property: 'front', before: 'full-height doors', after: 'pair of doors with 3 shelves' }])
    expect(after(1)[0].after).toBe('pair of doors with 1 shelf')
    expect(after(0)[0].after).toBe('pair of doors with no shelves')
    expect(changes(editPlan(editPlan(kept, 'proposed', shelves(0)), 'proposed', shelves(undefined)))).toEqual([])

    const replaced = editPlan(kept, 'proposed', (p) => replaceElement(p, 'c', 'n'))
    const ordered = editPurchase(replaced, 'replace:c', { status: 'ordered' })
    const changed = editPlan(ordered, 'proposed', (p) => setFrontRow(p, 'n', 0, { shelves: 0 }))
    expect([...affectedPurchases(changed)]).toHaveLength(1)
    expect([...affectedPurchases(editPlan(changed, 'proposed', (p) => setFrontRow(p, 'n', 0, { shelves: undefined })))]).toEqual([])
  })

  it('are kept in the order Postgres gives their fields, on a copy, a replacement and an import, and refused where they can\'t be', () => {
    const set = pick('pantry')(one('tall-cabinet', 93))
    expect(Object.keys(front(set)![0])).toEqual(['kind', 'height', 'shelves']) // shorter names first
    for (const p of [duplicateElement(set, 'c', 'n'), replaceElement(set, 'c', 'n')]) expect(cabinet(p, 'n').front).toEqual(front(set))
    const doc = { ...existing, existingPlan: shelves(0)(set) }
    expect(importProject(exportProject(doc)).project).toEqual(doc)
    const load = (row: object) => () => importProject(JSON.stringify({ ...doc, existingPlan: { ...set, cabinets: [{ ...cabinet(set), front: [row] }] } }))
    expect(load({ kind: 'doors', shelves: 8 })).not.toThrow()
    for (const row of [{ kind: 'doors', shelves: 9 }, { kind: 'doors', shelves: -1 }, { kind: 'doors', shelves: 1.5 }, { kind: 'doors', shelves: '2' }, { kind: 'doors', shelves: null }, { kind: 'drawer', shelves: 2 }, { kind: 'shelf', shelves: 0 }, { kind: 'doors', trays: 2, shelves: 0 }])
      expect(load(row), JSON.stringify(row)).toThrow('damaged')
  })
})

describe('a set Front', () => {
  const set = setFrontRow(setFrontRow(pick('drawers-3')(plan), 'c', 2, { kind: 'door', hinge: 'right', glass: true, trays: 2 }), 'c', 1, { kind: 'oven' })

  it('is the same on a duplicate and a replacement', () => {
    for (const p of [duplicateElement(set, 'c', 'n'), replaceElement(set, 'c', 'n')]) expect(rows(p, 'n')).toEqual(rows(set))
  })

  it('survives an export and import, and a damaged one is refused', () => {
    const doc = { ...existing, existingPlan: set }
    expect(importProject(exportProject(doc)).project).toEqual(doc)
    for (const front of [[], 'doors', [{ kind: 'flap' }], [{ kind: 'drawer' }, { kind: 'door' }], [{ kind: 'drawer', height: -1 }, { kind: 'door' }], [{ kind: 'door', hinge: 'up' }], [{ kind: 'door', height: 96 }], [{ kind: 'doors', trays: 5 }], [{ kind: 'doors', trays: -1 }], [{ kind: 'doors', trays: 1.5 }], [{ kind: 'doors', trays: '2' }], [{ kind: 'drawer', trays: 2 }], [{ kind: 'oven', glass: true }]])
      expect(() => importProject(JSON.stringify({ ...doc, existingPlan: { ...set, cabinets: [{ ...cabinet(set), front }] } })), JSON.stringify(front)).toThrow('damaged')
    const onKind = (kind: string) => () => importProject(JSON.stringify({ ...doc, existingPlan: { ...set, cabinets: [{ ...cabinet(set), kind, front: [{ kind: 'doors', trays: 2 }] }] } }))
    expect(onKind('tall-cabinet')).not.toThrow()
    expect(onKind('wall-cabinet')).toThrow('damaged')
  })
})
