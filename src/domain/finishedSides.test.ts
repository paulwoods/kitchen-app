import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedTasks } from './affected.ts'
import { budget } from './budget.ts'
import { cabinetRows } from './cabinetLines.ts'
import { changes } from './changes.ts'
import { createProject, drawWall, duplicateElement, editPlan, placeElement, proposedPlan, replaceElement, setBoxFinish, setFinishedSide, type Plan } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { editPurchase } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
const existing = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }), 'c1', 'base-cabinet', { x: 40 * IN, y: 20 * IN }))
const tick = (side: 'left' | 'right', finished = true, id = 'c1') => (p: Plan) => setFinishedSide(p, id, side === 'left' ? 'finishedLeft' : 'finishedRight', finished)
const cabinet = (p: Plan, id = 'c1') => p.cabinets.find((c) => c.id === id)!

describe("a Cabinet's Finished Sides", () => {
  it('are a Modify with its Task and Budget line when changed on a kept Cabinet, until set back', () => {
    const ticked = editPlan(existing, 'proposed', tick('left'))
    expect(changes(ticked)).toMatchObject([{ id: 'modify:c1', differences: [{ property: 'finishedLeft', before: undefined, after: true }] }])
    expect(tasks(ticked).map((t) => t.changeId)).toEqual(['modify:c1'])
    expect([...budget(ticked).byChange.keys()]).toEqual(['modify:c1'])
    expect(changes(editPlan(ticked, 'proposed', tick('left', false)))).toEqual([])

    const was = editPlan(existing, 'existing', tick('right'))
    const unticked = editPlan(was, 'proposed', tick('right', false))
    expect(changes(unticked)[0].differences).toEqual([{ property: 'finishedRight', before: true, after: undefined }])
    expect(changes(editPlan(unticked, 'proposed', tick('right')))).toEqual([])
  })

  it('raise the warning when changed after the Cabinet is ordered or its Task done, until set back', () => {
    const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'c2', 'base-cabinet', { x: 100 * IN, y: 20 * IN }))
    for (const was of [false, true]) {
      const ordered = editPurchase(editPlan(added, 'proposed', tick('left', was, 'c2')), 'add:c2', { status: 'ordered', item: 'B24' })
      const done = tasks(ordered).reduce((d, t) => editTask(d, t.id, { status: 'done' }), ordered)
      const changed = editPlan(done, 'proposed', tick('left', !was, 'c2'))
      expect([...affectedPurchases(changed)]).toEqual(['add:c2'])
      expect(affectedTasks(changed).size).toBe(tasks(done).length)
      const back = editPlan(changed, 'proposed', tick('left', was, 'c2'))
      expect([...affectedPurchases(back), ...affectedTasks(back)]).toEqual([])
    }
  })

  it('ticked on the Existing Plan reach the Proposed Plan, each side unless it was changed there', () => {
    const both = editPlan(editPlan(existing, 'existing', tick('left')), 'existing', tick('right'))
    const changed = editPlan(both, 'proposed', tick('left', false))
    const corrected = editPlan(editPlan(changed, 'existing', tick('right', false)), 'existing', (p) => setBoxFinish(p, 'c1', 'oak'))
    expect(changes(corrected)[0].differences).toEqual([{ property: 'finishedLeft', before: true, after: undefined }])
    const drafted = editPlan(existing, 'proposed', tick('right'))
    expect(cabinet(proposedPlan(editPlan(drafted, 'existing', tick('left'))))).toMatchObject({ finishedLeft: true, finishedRight: true })
  })

  it('are not copied to a duplicate, but are to a replacement', () => {
    const plan = tick('right')(tick('left')(existing.existingPlan))
    const copy = cabinet(duplicateElement(plan, 'c1', 'c2'), 'c2')
    expect(copy).not.toHaveProperty('finishedLeft')
    expect(copy).not.toHaveProperty('finishedRight')
    expect(cabinet(replaceElement(plan, 'c1', 'c2'), 'c2')).toMatchObject({ finishedLeft: true, finishedRight: true })
  })

  it('are listed in words with the Cabinets to buy', () => {
    const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'c2', 'island', { x: 100 * IN, y: 80 * IN }))
    const listed = (...sides: ('left' | 'right')[]) => cabinetRows(sides.reduce((d, s) => editPlan(d, 'proposed', tick(s, true, 'c2')), added))[0].finishedSides
    expect([listed(), listed('left'), listed('right'), listed('right', 'left')]).toEqual([undefined, 'Left', 'Right', 'Left and right'])
  })

  it('survive an export and import', () => {
    const ticked = editPlan(existing, 'proposed', tick('left'))
    expect(importProject(exportProject(ticked)).project).toEqual(ticked)
  })
})
