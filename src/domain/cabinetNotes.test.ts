import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedTasks } from './affected.ts'
import { budget } from './budget.ts'
import { changes } from './changes.ts'
import { createProject, deleteElement, drawWall, duplicateElement, editPlan, joinWalls, placeElement, proposedPlan, replaceElement, restoreElement, setBoxFinish, setBoxNotes, setBoxSize, type Plan } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { editPurchase, purchases } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
const existing = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 }), 'c1', 'base-cabinet', { x: 40 * IN, y: 20 * IN }))
const note = (text: string, id = 'c1') => (p: Plan) => setBoxNotes(p, id, text)
const cabinet = (p: Plan, id = 'c1') => p.cabinets.find((c) => c.id === id)!

describe("a Cabinet's Notes", () => {
  it('are trimmed but keep the line breaks inside, and a blank one clears them', () => {
    const noted = note('  soft-close hinges\n\nfiller strip on left \n ')(existing.existingPlan)
    expect(cabinet(noted).notes).toBe('soft-close hinges\n\nfiller strip on left')
    expect(cabinet(note(' \n ')(noted)).notes).toBeUndefined()
  })

  it('make no Change, Task, Purchase or Budget line when typed, edited or cleared', () => {
    const typed = editPlan(existing, 'proposed', note('soft-close hinges'))
    expect(cabinet(proposedPlan(typed)).notes).toBe('soft-close hinges')
    for (const doc of [typed, editPlan(typed, 'proposed', note('push to open')), editPlan(typed, 'proposed', note('')), editPlan(editPlan(existing, 'existing', note('old')), 'proposed', note(''))]) {
      expect(changes(doc)).toEqual([])
      expect(tasks(doc)).toEqual([])
      expect(purchases(doc)).toEqual([])
      expect(budget(doc)).toEqual(budget(existing))
    }
  })

  it('raise no warning when typed, edited or cleared after the Cabinet is ordered and installed', () => {
    const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'c2', 'base-cabinet', { x: 100 * IN, y: 20 * IN }))
    for (const before of ['', 'soft-close hinges']) {
      const ordered = editPurchase(editPlan(added, 'proposed', note(before, 'c2')), 'add:c2', { status: 'ordered', item: 'B24' })
      const done = tasks(ordered).reduce((d, t) => editTask(d, t.id, { status: 'done' }), ordered)
      for (const after of ['push to open', '']) {
        const doc = editPlan(done, 'proposed', note(after, 'c2'))
        expect([...affectedPurchases(doc), ...affectedTasks(doc)]).toEqual([])
      }
      // it would notice a real edit
      expect(affectedPurchases(editPlan(done, 'proposed', (p) => setBoxFinish(p, 'c2', 'oak'))).size).toBe(1)
    }
  })

  it('are not copied to a duplicate', () => {
    const copied = duplicateElement(note('soft-close hinges')(existing.existingPlan), 'c1', 'c2')
    expect(cabinet(copied).notes).toBe('soft-close hinges')
    expect(cabinet(copied, 'c2')).not.toHaveProperty('notes')
  })

  it('stay with the original when it is replaced', () => {
    const noted = editPlan(existing, 'existing', note('soft-close hinges'))
    const swapped = editPlan(noted, 'proposed', (p) => replaceElement(p, 'c1', 'c2'))
    expect(cabinet(proposedPlan(swapped), 'c2')).not.toHaveProperty('notes')
    expect(cabinet(swapped.existingPlan).notes).toBe('soft-close hinges')
  })

  it('typed on the Existing Plan reach the Proposed Plan, unless it has its own', () => {
    const drafted = editPlan(existing, 'proposed', (p) => setBoxSize(p, 'c1', { width: 30 * IN }))
    expect(cabinet(proposedPlan(editPlan(drafted, 'existing', note('level the floor')))).notes).toBe('level the floor')
    expect(cabinet(proposedPlan(editPlan(editPlan(drafted, 'proposed', note('mine')), 'existing', note('level the floor')))).notes).toBe('mine')
  })

  it('never reach a replacement, which still takes other corrections', () => {
    const swapped = editPlan(existing, 'proposed', (p) => replaceElement(p, 'c1', 'c2'))
    const corrected = editPlan(editPlan(swapped, 'existing', note('level the floor')), 'existing', (p) => setBoxFinish(p, 'c1', 'oak'))
    expect(cabinet(proposedPlan(corrected), 'c2')).not.toHaveProperty('notes')
    expect(cabinet(proposedPlan(corrected), 'c2').finish).toBe('oak')
    // nor is a replacement's own note taken away with the same one on the original
    const both = editPlan(editPlan(corrected, 'proposed', note('level the floor', 'c2')), 'existing', note(''))
    expect(cabinet(proposedPlan(both), 'c2').notes).toBe('level the floor')
  })

  it('do not keep a Cabinet from its Wall when that is restored', () => {
    for (const [was, now] of [['', 'mine'], ['old', 'mine'], ['old', '']]) {
      const noted = editPlan(existing, 'existing', note(was))
      const loose = editPlan(editPlan(noted, 'proposed', (p) => deleteElement(p, 'w1')), 'proposed', note(now))
      const restored = restoreElement(loose, 'w1')
      expect(changes(restored)).toEqual([])
      expect(cabinet(proposedPlan(restored)).wall?.wallId).toBe('w1')
      expect(cabinet(proposedPlan(restored)).notes).toBe(now || undefined)
    }
  })

  it('typed on the Proposed Plan do not stop its Wall being joined with another, and are kept', () => {
    const second = editPlan(existing, 'existing', (p) => placeElement(drawWall(p, 'w2', { x: 160 * IN, y: 0 }, { x: 300 * IN, y: 0 }), 'c2', 'base-cabinet', { x: 220 * IN, y: 20 * IN }))
    const joined = joinWalls(editPlan(second, 'proposed', note('mine', 'c2')), 'w1', 'end')
    expect(joined.existingPlan.walls).toHaveLength(1)
    expect(changes(joined)).toEqual([])
    expect(cabinet(proposedPlan(joined), 'c2').notes).toBe('mine')
  })

  it('survive an export and import', () => {
    const noted = editPlan(existing, 'proposed', note('soft-close hinges\nfiller strip'))
    expect(importProject(exportProject(noted)).project).toEqual(noted)
  })
})
