import { describe, expect, it } from 'vitest'
import { commit, redo, startHistory, undo } from './history.ts'
import { createProject, drawWall, editPlan, setWallLength } from './project.ts'

const original = createProject('p', 'k')
const walled = editPlan(original, 'existing', (p) => drawWall(p, 'w1', { x: 0, y: 0 }, { x: 960, y: 0 }))

describe('undo and redo', () => {
  it('applying an edit then undoing it yields the original document', () => {
    expect(undo(commit(startHistory(original), walled)).present).toBe(original)
  })

  it('redo reapplies the undone edit', () => {
    expect(redo(undo(commit(startHistory(original), walled))).present).toBe(walled)
  })

  it('a new edit after undo discards the redo stack', () => {
    const longer = editPlan(original, 'existing', (p) => setWallLength(p, 'w1', 1920))
    const h = commit(undo(commit(startHistory(original), walled)), longer)
    expect(redo(h)).toBe(h)
    expect(undo(h).present).toBe(original)
  })

  it('undoes several edits in reverse order', () => {
    const longer = editPlan(walled, 'existing', (p) => setWallLength(p, 'w1', 1920))
    const h = commit(commit(startHistory(original), walled), longer)
    expect(undo(h).present).toBe(walled)
    expect(undo(undo(h)).present).toBe(original)
  })

  it('does nothing with nothing to undo or redo, or when an edit changed nothing', () => {
    const h = startHistory(original)
    expect(undo(h)).toBe(h)
    expect(redo(h)).toBe(h)
    expect(commit(h, original)).toBe(h)
  })
})
