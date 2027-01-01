import { describe, expect, it } from 'vitest'
import { budget, setContingency } from './budget.ts'
import { changePlan, changes } from './changes.ts'
import { clearanceWarnings } from './clearance.ts'
import { exportProject, importProject } from './projectFile.ts'
import { createProject, deleteElement, drawCountertop, drawSpace, drawWall, duplicateElement, duplicateProject, editPlan, joinWalls, moveElement, placeBacksplash, placeElement, proposedPlan, replaceElement, restoreElement, restoreRefusal, setBacksplash, setBacksplashMaterial, setCountertopHeight, setCountertopMaterial, setOpeningSize, setSideLength, setWallAngle, setWallLength, spaceOf, stackedAt, wallJoins, type Backsplash, type Plan, type Point, type ProjectDocument } from './project.ts'
import { centeredWall } from './testWalls.ts'
import { editPurchase, purchases } from './purchases.ts'
import { addOption, addSelection, chooseOption, editOption } from './selections.ts'
import { addSubcontractor, subcontractors } from './subcontractors.ts'
import { tasks, TRADES } from './tasks.ts'
import { backsplashSquareFeet, setUnitPrice, unitPriceRows } from './unitPrices.ts'

const IN = 16
const at = (x: number, y: number): Point => ({ x: x * IN, y: y * IN })
const EMPTY = createProject('p', 'k').existingPlan
// A 180" Wall across the screen, 4 1/2" thick: its clockwise side is below it.
const WALL = drawWall(EMPTY, 'w', at(0, 0), at(180, 0))
const BELOW = 10
// `start`, `width`, `bottom` and `height` in inches.
const splash = (plan: Plan, id: string, start: number, width: number, bottom = 36, height = 18, side = 1): Plan => ({
  ...plan, backsplashes: [...plan.backsplashes, { id, wallId: 'w', side: side as 1 | -1, offset: start * IN, width: width * IN, elevation: bottom * IN, height: height * IN }],
})
const one = (plan: Plan, id = 'b') => plan.backsplashes.find((b) => b.id === id)!
const inches = ({ offset, width, elevation, height, side }: Backsplash) => [offset, width, elevation, height].map((v) => v / IN).concat(side)
const project = (existingPlan: Plan, proposed?: (p: Plan) => Plan): ProjectDocument => {
  const doc = { ...createProject('p', 'k'), existingPlan }
  return proposed ? editPlan(doc, 'proposed', proposed) : doc
}
const kinds = (doc: ProjectDocument) => changes(doc).map((c) => `${c.kind} ${c.elementId}`)
const taskList = (doc: ProjectDocument) => tasks(doc).map((t) => [t.name, t.trade, t.phase])
// 144" by 25 1/2" against the Wall from 12" along it, over one Base Cabinet.
const counter = (plan: Plan, material = '') =>
  setCountertopMaterial(drawCountertop(placeElement(plan, 'c', 'base-cabinet', at(60, 14)), 't', [at(12, 2.25), at(156, 2.25), at(156, 27.75), at(12, 27.75)]), 't', material)

describe('placing a Backsplash', () => {
  it('is 30" wide where the Wall was clicked, from 36" to 54", on the side clicked', () => {
    expect(inches(one(placeBacksplash(WALL, 'b', at(60, BELOW))))).toEqual([45, 30, 36, 18, 1])
    expect(inches(one(placeBacksplash(WALL, 'b', at(60, -1))))).toEqual([45, 30, 36, 18, -1])
    expect(inches(one(placeBacksplash(WALL, 'b', at(5, BELOW))))).toEqual([0, 30, 36, 18, 1])
    expect(placeBacksplash(WALL, 'b', at(60, 60))).toBe(WALL)
  })

  it('lands to the nearest 1/16"', () => {
    expect(one(placeBacksplash(WALL, 'b', { x: 60 * IN + 5.4, y: BELOW * IN }))).toMatchObject({ offset: 45 * IN + 5, width: 30 * IN })
  })

  it('is as long as the Countertop there and stands on it, and is left alone when that is lengthened', () => {
    const plan = placeBacksplash(setCountertopHeight(counter(WALL), 't', 34 * IN), 'b', at(100, BELOW))
    expect(inches(one(plan))).toEqual([12, 144, 34, 18, 1])
    const longer = setSideLength(plan, 't', 0, 160 * IN)
    expect(longer.countertops).not.toEqual(plan.countertops)
    expect(longer.backsplashes).toEqual(plan.backsplashes)
    // past the end of the Countertop, and on the other side of the Wall, there is none
    expect(inches(one(placeBacksplash(counter(WALL), 'b', at(170, BELOW))))).toEqual([150, 30, 36, 18, 1])
    expect(inches(one(placeBacksplash(counter(WALL), 'b', at(100, -BELOW))))).toEqual([85, 30, 36, 18, -1])
  })

  it('goes as far as the Wall that meets this one, though the Countertop is drawn further', () => {
    const corner = centeredWall(WALL, 'x', at(0, 0), at(0, 100))
    const plan = drawCountertop(placeElement(corner, 'c', 'base-cabinet', at(30, 14)), 't', [at(0, 2.25), at(60, 2.25), at(60, 27.75), at(0, 27.75)])
    expect(inches(one(placeBacksplash(plan, 'b', at(30, BELOW))))).toEqual([0, 57.75, 36, 18, 1])
  })

  it('fits in the free room, and is refused where there is none', () => {
    expect(inches(one(placeBacksplash(splash(WALL, 'a', 30, 25), 'b', at(60, BELOW))))).toEqual([55, 20, 36, 18, 1])
    const both = splash(splash(WALL, 'a', 30, 25), 'z', 65, 25)
    expect(inches(one(placeBacksplash(both, 'b', at(60, BELOW))))).toEqual([55, 10, 36, 18, 1])
    // over a Countertop with one already behind the range, it takes the room on the side clicked
    expect(inches(one(placeBacksplash(splash(counter(WALL), 'a', 70, 30, 36, 30), 'b', at(120, BELOW))))).toEqual([100, 56, 36, 18, 1])
    const taken = splash(WALL, 'a', 0, 180)
    expect(placeBacksplash(taken, 'b', at(60, BELOW))).toBe(taken)
    expect(placeBacksplash(taken, 'b', at(60, -BELOW)).backsplashes).toHaveLength(2)
  })

  it('is in the Space its side faces, and takes up no room', () => {
    const plan = placeElement(drawSpace(drawSpace(WALL, 's', [at(0, 0), at(180, 0), at(180, 100), at(0, 100)], 'Kitchen'), 'h', [at(0, 0), at(180, 0), at(180, -100), at(0, -100)], 'Hall'), 'c', 'base-cabinet', at(60, 14))
    const both = splash(splash(plan, 'k', 10, 100, 0, 60), 'l', 10, 100, 0, 60, -1)
    expect(['k', 'l'].map((id) => spaceOf(both, id)?.name)).toEqual(['Kitchen', 'Hall'])
    expect(placeElement(both, 'd', 'dishwasher', at(86, 14)).appliances).toEqual(placeElement(plan, 'd', 'dishwasher', at(86, 14)).appliances)
    expect(clearanceWarnings(project(both))).toEqual(clearanceWarnings(project(plan)))
  })
})

describe('editing a Backsplash', () => {
  const plan = splash(splash(splash(WALL, 'b', 20, 30), 'a', 60, 30), 'far', 20, 30, 36, 18, -1)

  it('is slid along its Wall, and stays within it', () => {
    expect(one(moveElement(plan, 'b', at(5, 40))).offset).toBe(25 * IN)
    expect(one(moveElement(plan, 'b', at(-50, 0))).offset).toBe(0)
    expect(moveElement(plan, 'b', at(0, 40))).toBe(plan)
  })

  it('goes by 1/16", on a Wall at any angle', () => {
    expect(one(moveElement(plan, 'b', { x: 5.4, y: 0 })).offset).toBe(20 * IN + 5)
    const down = setWallAngle(plan, 'w', 60)
    expect(one(moveElement(down, 'b', { x: 7.3 * Math.cos(Math.PI / 3), y: 7.3 * Math.sin(Math.PI / 3) })).offset).toBe(20 * IN + 7)
  })

  it('can touch another on its side but not overlap it, and does not mind one on the other side', () => {
    expect(one(moveElement(plan, 'b', at(10, 0))).offset).toBe(30 * IN)
    expect(moveElement(plan, 'b', at(11, 0))).toBe(plan)
    expect(one(setBacksplash(plan, 'b', { width: 40 * IN }).plan).width).toBe(40 * IN)
    expect(setBacksplash(plan, 'b', { width: 41 * IN })).toEqual({ plan, refused: 'That would overlap another Backsplash on this side of the Wall.' })
    // one above the other
    expect(one(setBacksplash(plan, 'b', { offset: 60 * IN, elevation: 54 * IN }).plan)).toMatchObject({ offset: 60 * IN, elevation: 54 * IN })
    expect(setBacksplash(plan, 'b', { offset: 60 * IN, elevation: 53 * IN }).refused).toBeDefined()
  })

  it('refuses to reach past its Wall, and sizes that are none', () => {
    expect(setBacksplash(plan, 'a', { offset: 151 * IN })).toEqual({ plan, refused: 'A Backsplash must stay within its Wall, from 0" to 180" along it.' })
    expect(setBacksplash(plan, 'a', { width: 0 }).plan).toBe(plan)
    expect(setBacksplash(plan, 'a', { height: NaN }).plan).toBe(plan)
    expect(setBacksplash(plan, 'a', { elevation: -1 }).plan).toBe(plan)
  })

  it('has a trimmed material, or none, and cannot be duplicated', () => {
    expect(one(setBacksplashMaterial(plan, 'b', ' Tile ')).material).toBe('Tile')
    expect(one(setBacksplashMaterial(setBacksplashMaterial(plan, 'b', 'Tile'), 'b', ' ')).material).toBeUndefined()
    expect(duplicateElement(plan, 'b', 'n')).toBe(plan)
  })

  it('is among what is stacked at a spot, so that one above another can be selected', () => {
    const over = splash(splash(counter(WALL), 'low', 20, 100), 'high', 20, 100, 54, 20)
    expect(stackedAt(over, at(60, 3)).map((e) => e.id)).toEqual(['high', 'low', 't', 'c'])
    expect(stackedAt(over, at(60, -3)).map((e) => e.id)).toEqual([])
  })
})

describe('a Backsplash when its Wall changes', () => {
  const plan = splash(WALL, 'b', 100, 60)

  it('goes with a Wall moved or turned, with no Change of its own', () => {
    expect(kinds(project(plan, (p) => setWallAngle(moveElement(p, 'w', at(5, 20)), 'w', 90)))).toEqual(['relocate w'])
  })

  it('is moved back within a Wall made shorter, and narrowed if it still does not fit', () => {
    expect(inches(one(setWallLength(plan, 'w', 120 * IN)))).toEqual([60, 60, 36, 18, 1])
    expect(inches(one(setWallLength(plan, 'w', 50 * IN)))).toEqual([0, 50, 36, 18, 1])
  })

  it('pushes back the one beside it rather than lie over it', () => {
    const two = splash(splash(WALL, 'a', 60, 60), 'b', 120, 60)
    const shorter = setWallLength(two, 'w', 130 * IN)
    expect(['a', 'b'].map((id) => inches(one(shorter, id)).slice(0, 2))).toEqual([[10, 60], [70, 60]])
    const tight = setWallLength(two, 'w', 100 * IN)
    expect(['a', 'b'].map((id) => inches(one(tight, id)).slice(0, 2))).toEqual([[0, 50], [50, 50]])
    // the one pushed keeps some room however wide the other is
    const wide = setWallLength(splash(splash(WALL, 'a', 0, 60), 'b', 60, 120), 'w', 90 * IN)
    expect(['a', 'b'].map((id) => inches(one(wide, id)).slice(0, 2))).toEqual([[0, 30], [30, 60]])
  })

  it('keeps a width a Project file can hold on a Wall with next to no room', () => {
    const cornered = drawWall(plan, 'v', at(180, -40), at(180, 40))
    const doc = project(setWallLength(cornered, 'w', 2 * IN))
    expect(one(doc.existingPlan).width).toBeGreaterThan(0)
    expect(() => importProject(exportProject(doc))).not.toThrow()
  })

  it('is not corrected on the Proposed Plan where it would lie over another there', () => {
    const placed = editPlan(project(WALL, (p) => splash(p, 'n', 45, 30)), 'existing', (p) => splash(p, 'e', 50, 30))
    expect(proposedPlan(placed).backsplashes.map((b) => b.id)).toEqual(['n'])
    expect(kinds(placed).sort()).toEqual(['add n', 'remove e'])

    const two = project(splash(splash(WALL, 'a', 0, 30), 'b', 100, 30), (p) => setBacksplash(p, 'a', { width: 60 * IN }).plan)
    const corrected = editPlan(two, 'existing', (p) => setBacksplash(p, 'b', { offset: 40 * IN }).plan)
    expect(inches(one(corrected.existingPlan)).slice(0, 2)).toEqual([40, 30])
    expect(['a', 'b'].map((id) => inches(one(proposedPlan(corrected), id)).slice(0, 2))).toEqual([[0, 60], [100, 30]])
  })

  it('is deleted with it, by a Remove of its own on the Proposed Plan, and restored with it', () => {
    expect(deleteElement(plan, 'w').backsplashes).toEqual([])
    const doc = project(plan, (p) => deleteElement(p, 'w'))
    expect(kinds(doc)).toEqual(['remove w', 'remove b'])
    expect(restoreRefusal(doc, 'b')).toBe('Restore its Wall first')
    expect(changes(restoreElement(doc, 'w'))).toEqual([])
    expect(project(plan, (p) => setWallLength(p, 'w', 170 * IN)).proposedPlan!.backsplashes).toEqual(plan.backsplashes)
  })

  it('is not carried onto a Wall the Proposed Plan no longer has', () => {
    const doc = editPlan(project(WALL, (p) => deleteElement(p, 'w')), 'existing', (p) => placeBacksplash(p, 'b', at(60, BELOW)))
    expect(proposedPlan(doc).backsplashes).toEqual([])
  })

  it('cannot be restored over one put in its place', () => {
    const doc = project(plan, (p) => splash(deleteElement(p, 'b'), 'n', 90, 30))
    expect(restoreRefusal(doc, 'b')).toBe('Another Backsplash is in its place')
    expect(restoreElement(doc, 'b')).toBe(doc)
  })

  it('stays where it stands when Walls are joined, on the same face, even of a Wall that ran the other way', () => {
    const pair = drawWall(drawWall(EMPTY, 'w', at(0, 0), at(180, 0)), 'o', at(240, 0), at(180, 0))
    const on = (p: Plan) => splash(splash(p, 'b', 100, 60), 'c', 10, 20)
    const both = { ...on(pair), backsplashes: on(pair).backsplashes.map((b) => (b.id === 'c' ? { ...b, wallId: 'o' } : b)) }
    const doc = joinWalls(project(both, (p) => placeElement(p, 'i', 'island', at(60, 80))), 'w', 'end')
    expect(doc.existingPlan.walls).toHaveLength(1)
    expect(inches(one(doc.existingPlan, 'b'))).toEqual([100, 60, 36, 18, 1])
    // `o` ran from 240" back to 180", so 10" to 30" along it is 210" to 230", and its clockwise side is the other one
    expect(one(doc.existingPlan, 'c')).toMatchObject({ wallId: 'w', offset: 210 * IN, width: 20 * IN, side: -1 })
    expect(kinds(doc)).toEqual(['add i'])
    const changed = project(both, (p) => setBacksplashMaterial(p, 'c', 'Tile'))
    expect(wallJoins(changed, 'w')[0].refused).toBe('The Proposed Plan has changed the 60" Wall or something on it')
  })
})

describe('the Changes and Tasks of a Backsplash', () => {
  const plan = setBacksplashMaterial(splash(WALL, 'b', 40, 40), 'b', 'Tile')
  const edited = (edit: (p: Plan) => Plan) => project(plan, edit)
  const set = (change: Parameters<typeof setBacksplash>[2]) => (p: Plan) => setBacksplash(p, 'b', change).plan

  it('is relocated by a slide, with one Task', () => {
    const doc = edited((p) => moveElement(p, 'b', at(6, 0)))
    expect(kinds(doc)).toEqual(['relocate b'])
    expect(taskList(doc)).toEqual([['Move Backsplash', 'tile setter', 'finish']])
    const { plan: drawn, arrows } = changePlan(doc)
    expect(drawn.backsplashes.map((b) => [b.id, b.offset / IN])).toEqual([['b', 46], ['b@was', 40]])
    expect(arrows).toHaveLength(1)
  })

  it('is only modified when resized, from either end', () => {
    const doc = edited(set({ width: 50 * IN }))
    expect(changes(doc)).toMatchObject([{ kind: 'modify', elementKind: 'backsplash', differences: [{ property: 'width', before: 40 * IN, after: 50 * IN }] }])
    expect(taskList(doc)).toEqual([['Change Backsplash', 'tile setter', 'finish']])
    // from its start: whichever is typed first
    expect(kinds(edited((p) => set({ width: 50 * IN })(set({ offset: 30 * IN })(p))))).toEqual(['modify b'])
    expect(kinds(edited((p) => set({ offset: 50 * IN })(set({ width: 30 * IN })(p))))).toEqual(['modify b'])
    expect(kinds(edited((p) => set({ offset: 100 * IN, width: 50 * IN })(p)))).toEqual(['relocate b', 'modify b'])
    for (const change of [{ elevation: 30 * IN }, { height: 20 * IN }]) expect(kinds(edited(set(change)))).toEqual(['modify b'])
  })

  it('is a Modify with nothing to buy for a new material, and bought by Replace', () => {
    const price = (doc: ProjectDocument) => setUnitPrice(doc, 'backsplash', 'Marble', 2000)
    const kept = price(edited((p) => setBacksplashMaterial(p, 'b', 'Marble')))
    expect(kinds(kept)).toEqual(['modify b'])
    expect(purchases(kept)).toEqual([])
    expect(budget(kept).total.expected).toBe(0)
    const bought = price(edited((p) => setBacksplashMaterial(replaceElement(p, 'b', 'n'), 'n', 'Marble')))
    expect(changes(bought)).toMatchObject([{ kind: 'replace', replaces: 'b' }])
    expect(purchases(bought)[0]).toMatchObject({ name: 'Backsplash', quantity: { squareFeet: 5, cost: 10000 } })
    expect(taskList(bought)).toEqual([['Remove Backsplash', 'tile setter', 'demo'], ['Install Backsplash', 'tile setter', 'finish']])
  })

  it('has its own Tasks when added or removed, over a kept Countertop too', () => {
    const doc = project(counter(WALL), (p) => placeBacksplash(p, 'b', at(100, BELOW)))
    expect(kinds(doc)).toEqual(['add b'])
    expect(purchases(doc)).toHaveLength(1)
    expect(taskList(doc)).toEqual([['Install Backsplash', 'tile setter', 'finish']])
    expect(taskList(edited((p) => deleteElement(p, 'b')))).toEqual([['Remove Backsplash', 'tile setter', 'demo']])
  })

  it('has a trade that a Subcontractor can have', () => {
    expect(TRADES).toContain('tile setter')
    const doc = addSubcontractor(createProject('p', 'k'), { id: 's', name: 'Ace Tile', contact: '', trades: ['tile setter'] })
    expect(subcontractors(doc)[0].trades).toEqual(['tile setter'])
  })
})

describe('the area and cost of a Backsplash', () => {
  const plan = setBacksplashMaterial(splash(WALL, 'b', 30, 120), 'b', 'Quartz')
  // 36" wide, its sill at 42" and its top at 80", from 60" along the Wall.
  const window = (p: Plan, id = 'win', x = 78) => setOpeningSize(placeElement(p, id, 'window', at(x, 0)), id, { width: 36 * IN, sillHeight: 42 * IN, height: 38 * IN })
  const area = (p: Plan) => backsplashSquareFeet(p, one(p))

  it('is its rectangle, less what an Opening covers of it, counted once', () => {
    expect(area(plan)).toBe(15)
    expect(area(window(plan))).toBe(12)
    expect(area(window(window(plan), 'again'))).toBe(12) // two Openings in one place
    expect(area(window(plan, 'win', 30))).toBe(13.5) // half of it off the end
    expect(area(setOpeningSize(window(plan), 'win', { sillHeight: 54 * IN }))).toBe(15) // only touching
    expect(area(placeElement(plan, 'o', 'outlet', at(60, 3)))).toBe(15)
  })

  it('times its Unit Price is expected before Contingency, and neither committed nor owed', () => {
    const doc = setUnitPrice(setContingency(project(WALL, () => window(plan)), 0), 'backsplash', 'quartz', 2000)
    const cost = budget(doc).byChange.get('add:b')
    expect(cost).toMatchObject({ expected: 24000, committed: 0, owed: 0 })
    expect(budget(setContingency(doc, 10)).total.expected).toBe(26400)
    expect(purchases(doc)).toMatchObject([{ quantity: { squareFeet: 12, unitPrice: 2000, cost: 24000 } }])
    expect(budget(editPurchase(doc, 'add:b', { price: 30000 })).byChange.get('add:b')!.expected).toBe(30000)
  })

  it('has Unit Prices apart from a Countertop\'s', () => {
    const doc = setUnitPrice(project(WALL, () => splash(counter(plan, 'Quartz'), 'none', 30, 48, 60, 18)), 'backsplash', 'Quartz', 2000)
    const prices = (doc: ProjectDocument) => unitPriceRows(doc).map((r) => [r.kind, r.material, r.squareFeet, r.unitPrice])
    expect(prices(doc)).toEqual([['countertop', 'Quartz', 25.5, undefined], ['backsplash', 'Quartz', 15, 2000], ['backsplash', undefined, 6, undefined]])
    expect(prices(setUnitPrice(setUnitPrice(doc, 'backsplash', 'Quartz', undefined), 'countertop', 'Quartz', 6500)).map((r) => r[3])).toEqual([6500, undefined, undefined])
  })

  it('gives way to the price of its Selection\'s chosen option', () => {
    let doc = setUnitPrice(project(WALL, () => plan), 'backsplash', 'Quartz', 2000)
    doc = editOption(addOption(addSelection(doc, 's', 'add:b'), 's', 'o', 'Zellige'), 's', 'o', { price: 90000 })
    expect(budget(doc).byChange.get('add:b')!.expected).toBe(30000)
    doc = chooseOption(doc, 's', 'o')
    expect(budget(doc).byChange.get('add:b')!.expected).toBe(90000)
  })
})

describe('keeping a Backsplash', () => {
  const doc = project(splash(WALL, 'b', 40, 40), (p) => setBacksplashMaterial(p, 'b', 'Tile'))
  const damage = (b: object) => () => importProject(JSON.stringify({ ...doc, existingPlan: { ...doc.existingPlan, backsplashes: [{ ...one(doc.existingPlan), ...b }] } }))

  it('is in a duplicated Project and a Project\'s file', () => {
    expect(importProject(exportProject(doc)).project).toEqual(doc)
    expect(proposedPlan(duplicateProject(doc, 'q', 'Another')).backsplashes).toEqual(proposedPlan(doc).backsplashes)
  })

  it('opens a file saved before there were any', () => {
    const { backsplashes: _, ...old } = WALL
    expect(importProject(JSON.stringify({ ...createProject('p', 'k'), existingPlan: old })).project.existingPlan.backsplashes).toEqual([])
  })

  it('refuses a file with one that is damaged', () => {
    expect(damage({})).not.toThrow()
    for (const b of [{ side: 0 }, { offset: '1' }, { width: 0 }, { height: null }, { elevation: -1 }, { wallId: 'gone' }, { material: 3 }]) expect(damage(b)).toThrow('damaged')
  })
})
