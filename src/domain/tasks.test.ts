import { describe, expect, it } from 'vitest'
import { editPlan, type ProjectDocument, createProject, deleteElement, drawSpace, drawWall, setCeilingHeight, moveElement, placeElement, replaceElement, setBoxSize, setOpeningSize, setWallLoadBearing, setWallThickness, drawCountertop, setSideLength } from './project.ts'
import { permitSuggestions } from './permits.ts'
import { purchases } from './purchases.ts'
import { PHASES, addPunchItem, addTask, phaseOrderWarnings, deleteTask, editTask, keepTask, punchList, tasks, tasksIn } from './tasks.ts'

const IN = 16
const wall = (loadBearing: boolean) => editPlan(createProject('p', 'k'), 'existing', (p) => setWallLoadBearing(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 120 * IN, y: 0 }), 'w1', loadBearing))
const listed = (doc: ReturnType<typeof wall>) => tasks(doc).map((t) => `${t.phase}: ${t.name} (${t.trade})`)

describe('Tasks generated from a Change', () => {
  it('removing a Wall that is not load-bearing yields a simpler set', () => {
    expect(listed(editPlan(wall(false), 'proposed', (d) => deleteElement(d, 'w1')))).toEqual([
      'demo: Remove Wall (demo)',
      'close-up: Close up (drywall)',
      'finish: Finish (painter)',
    ])
  })

  it('removing a load-bearing Wall yields engineer, permit, framing and inspection Tasks', () => {
    expect(listed(editPlan(wall(true), 'proposed', (d) => deleteElement(d, 'w1')))).toEqual([
      'planning: Structural engineer (engineer)',
      'planning: Permit (owner-builder)',
      'demo: Remove Wall (demo)',
      'rough-in: Framing (framer)',
      'inspection: Inspection (building authority)',
      'close-up: Close up (drywall)',
      'finish: Finish (painter)',
    ])
  })

  it('relocating a sink yields plumber rough-in, inspection and plumber finish Tasks', () => {
    const p = editPlan(wall(false), 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
    expect(listed(editPlan(p, 'proposed', (d) => moveElement(d, 's1', { x: 24 * IN, y: 0 })))).toEqual([
      'rough-in: Plumber rough-in (plumber)',
      'inspection: Inspection (building authority)',
      'finish: Plumber finish (plumber)',
    ])
  })

  it('resizing a Countertop yields one Change Task for the countertop fabricator', () => {
    const p = editPlan(wall(false), 'existing', (p) =>
      drawCountertop(placeElement(p, 'c1', 'base-cabinet', { x: 30 * IN, y: 14 * IN }), 't1', [{ x: 18 * IN, y: 2 * IN }, { x: 42 * IN, y: 2 * IN }, { x: 42 * IN, y: 28 * IN }, { x: 18 * IN, y: 28 * IN }]),
    )
    expect(listed(editPlan(p, 'proposed', (d) => setSideLength(d, 't1', 0, 30 * IN)))).toEqual(['install: Change Countertop (countertop fabricator)'])
  })

  // [what changes, the Tasks it yields]
  const cases: [string, (base: ReturnType<typeof wall>) => ReturnType<typeof wall>, string[]][] = [
    ['an added Wall', (b) => editPlan(b, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN })), ['rough-in: Framing (framer)', 'close-up: Close up (drywall)', 'finish: Finish (painter)']],
    ['a load-bearing Wall added', (b) => editPlan(b, 'proposed', (d) => setWallLoadBearing(drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }), 'w2', true)), ['planning: Structural engineer (engineer)', 'planning: Permit (owner-builder)', 'rough-in: Framing (framer)', 'inspection: Inspection (building authority)', 'close-up: Close up (drywall)', 'finish: Finish (painter)']],
    ['a sink moved in', (b) => editPlan(b, 'proposed', (d) => placeElement(d, 's1', 'sink', { x: 60 * IN, y: 60 * IN })), ['rough-in: Plumber rough-in (plumber)', 'inspection: Inspection (building authority)', 'install: Install Sink (plumber)', 'finish: Plumber finish (plumber)']],
    ['a Base placed', (b) => editPlan(b, 'proposed', (d) => placeElement(d, 'c1', 'base-cabinet', { x: 30 * IN, y: 30 * IN })), ['install: Install Base (cabinet installer)']],
    ['an Outlet placed', (b) => editPlan(b, 'proposed', (d) => placeElement(d, 'o1', 'outlet', { x: 30 * IN, y: 30 * IN })), ['rough-in: Electrician rough-in (electrician)', 'inspection: Inspection (building authority)', 'finish: Electrician finish (electrician)']],
    ['a sink removed', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN })), 'proposed', (d) => deleteElement(d, 's1')), ['demo: Remove Sink (plumber)']],
    ['a Base removed', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 'c1', 'base-cabinet', { x: 30 * IN, y: 30 * IN })), 'proposed', (d) => deleteElement(d, 'c1')), ['demo: Remove Base (cabinet installer)']],
    ['a Wall moved', (b) => editPlan(b, 'proposed', (d) => moveElement(d, 'w1', { x: 0, y: 16 * IN })), ['rough-in: Move Wall (framer)']],
    ['a Wall made thicker', (b) => editPlan(b, 'proposed', (d) => setWallThickness(d, 'w1', 6 * IN)), ['rough-in: Change Wall (framer)', 'close-up: Close up (drywall)', 'finish: Finish (painter)']],
    ['a door resized', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 'o1', 'door', { x: 60 * IN, y: 0 })), 'proposed', (d) => setOpeningSize(d, 'o1', { width: 28 * IN })), ['rough-in: Change Door (framer)']],
    ['a Wall made load-bearing', (b) => editPlan(b, 'proposed', (d) => setWallLoadBearing(d, 'w1', true)), ['planning: Structural engineer (engineer)', 'planning: Permit (owner-builder)', 'rough-in: Change Wall (framer)', 'inspection: Inspection (building authority)', 'close-up: Close up (drywall)', 'finish: Finish (painter)']],
    ['a sink replaced', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN })), 'proposed', (d) => replaceElement(d, 's1', 's2')), ['demo: Remove Sink (plumber)', 'rough-in: Plumber rough-in (plumber)', 'inspection: Inspection (building authority)', 'install: Install Sink (plumber)', 'finish: Plumber finish (plumber)']],
    ['an HVAC register relocated', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 'h1', 'hvac-register', { x: 60 * IN, y: 60 * IN })), 'proposed', (d) => moveElement(d, 'h1', { x: 16 * IN, y: 0 })), ['rough-in: HVAC rough-in (hvac)', 'inspection: Inspection (building authority)', 'finish: HVAC finish (hvac)']],
    ['an exhaust vent placed', (b) => editPlan(b, 'proposed', (d) => placeElement(d, 'v1', 'exhaust-vent', { x: 30 * IN, y: 0 })), ['rough-in: HVAC rough-in (hvac)', 'inspection: Inspection (building authority)', 'finish: HVAC finish (hvac)']],
    ['a sink resized', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN })), 'proposed', (d) => setBoxSize(d, 's1', { width: 30 * IN })), ['rough-in: Change Sink (plumber)']],
    ['a Fridge replaced', (b) => editPlan(editPlan(b, 'existing', (p) => placeElement(p, 'f1', 'fridge', { x: 100 * IN, y: 60 * IN })), 'proposed', (d) => replaceElement(d, 'f1', 'f2')), ['demo: Remove Fridge (appliance installer)', 'install: Install Fridge (appliance installer)']],
  ]
  it.each(cases)('%s has its own Tasks', (_, change, expected) => {
    expect(listed(change(wall(false)))).toEqual(expected)
  })
  it('Phases run in a fixed order', () => {
    expect(PHASES).toEqual(['planning', 'demo', 'rough-in', 'inspection', 'close-up', 'install', 'finish'])
  })
})

// The sink in front of a Wall, moved 18" along it in the Proposed Plan: its Relocate generates three Tasks.
const existing = editPlan(wall(false), 'existing', (p) => placeElement(p, 's1', 'sink', { x: 60 * IN, y: 60 * IN }))
const moved = editPlan(existing, 'proposed', (d) => moveElement(d, 's1', { x: 18 * IN, y: 0 }))
const ids = (doc: ProjectDocument) => tasks(doc).map((t) => t.id)

describe("the Owner-Builder's say over the Tasks", () => {
  it('a Task keeps its identity however often the Tasks are worked out again', () => {
    expect(ids(moved)).toEqual(['relocate:s1/Plumber rough-in', 'relocate:s1/Inspection', 'relocate:s1/Plumber finish'])
    const later = editPlan(editPlan(moved, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN })), 'proposed', (d) => deleteElement(d, 'w2'))
    expect(ids(later).filter((id) => id.startsWith('relocate:s1'))).toEqual(ids(moved))
  })

  it('an edited Task keeps the edit, and the Owner-Builder can be its Trade', () => {
    const edited = editTask(moved, 'relocate:s1/Inspection', { trade: 'owner-builder' })
    expect(tasks(edited).find((t) => t.id === 'relocate:s1/Inspection')).toMatchObject({ name: 'Inspection', trade: 'owner-builder', phase: 'inspection' })
    const later = editPlan(edited, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }))
    expect(tasks(later).find((t) => t.id === 'relocate:s1/Inspection')?.trade).toBe('owner-builder')
  })

  it('a Task is not started until scheduled, then keeps its dates and status', () => {
    expect(tasks(moved)[0]).toMatchObject({ status: 'not started' })
    const scheduled = editTask(moved, 'relocate:s1/Inspection', { start: '2027-03-01', end: '2027-03-02', status: 'blocked' })
    const later = editPlan(scheduled, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }))
    expect(tasks(later).find((t) => t.id === 'relocate:s1/Inspection')).toMatchObject({ start: '2027-03-01', end: '2027-03-02', status: 'blocked', trade: 'building authority' })
  })

  it('a deleted Task stays deleted', () => {
    const later = editPlan(deleteTask(moved, 'relocate:s1/Plumber rough-in'), 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }))
    expect(ids(later)).not.toContain('relocate:s1/Plumber rough-in')
  })

  it('a Task added by hand is kept, linked to no Change', () => {
    const added = addTask(moved, 'tiles', { name: 'Order tiles', trade: 'owner-builder', phase: 'planning' })
    const [task] = tasks(added).filter((t) => t.name === 'Order tiles')
    expect(task).toMatchObject({ id: 'manual:tiles', trade: 'owner-builder', phase: 'planning' })
    expect(task.changeId).toBeUndefined()
    const later = editPlan(added, 'proposed', (d) => drawWall(d, 'w2', { x: 0, y: 80 * IN }, { x: 80 * IN, y: 80 * IN }))
    expect(ids(later)).toContain(task.id)
  })
})

describe('Orphaned Tasks', () => {
  // The sink put back where it was in the Existing Plan: its Relocate is gone, and with it its Tasks.
  const back = (doc: ProjectDocument) => editPlan(doc, 'proposed', (d) => moveElement(d, 's1', { x: -18 * IN, y: 0 }))

  it('a Task the Owner-Builder changed is flagged when its Change is gone, and keeps the change', () => {
    const orphan = tasks(back(editTask(moved, 'relocate:s1/Plumber rough-in', { trade: 'owner-builder' }))).find((t) => t.id === 'relocate:s1/Plumber rough-in')
    expect(orphan).toMatchObject({ name: 'Plumber rough-in', trade: 'owner-builder', phase: 'rough-in', changeId: 'relocate:s1', orphaned: true })
    expect(ids(moved)).toContain('relocate:s1/Plumber rough-in') // and nothing was lost from the document
  })

  it('a generated Task the Owner-Builder left alone goes with its Change', () => {
    expect(ids(back(moved))).not.toContain('relocate:s1/Inspection')
  })

  it('can be kept as a Task in its own right, which then outlives further edits', () => {
    const kept = keepTask(back(editTask(moved, 'relocate:s1/Plumber rough-in', { trade: 'owner-builder' })), 'relocate:s1/Plumber rough-in')
    const keptTask = tasks(kept).find((t) => t.trade === 'owner-builder')
    expect(keptTask).toMatchObject({ id: 'manual:relocate:s1/Plumber rough-in', name: 'Plumber rough-in' })
    expect(keptTask?.changeId).toBeUndefined()
    expect(tasks(editPlan(kept, 'proposed', (d) => deleteElement(d, 's1'))).some((t) => t.trade === 'owner-builder' && t.name === 'Plumber rough-in')).toBe(true)
  })

  it('can be discarded', () => {
    const orphaned = back(editTask(moved, 'relocate:s1/Plumber rough-in', { trade: 'owner-builder' }))
    expect(tasks(deleteTask(orphaned, 'relocate:s1/Plumber rough-in')).some((t) => t.id === 'relocate:s1/Plumber rough-in')).toBe(false)
  })
  it('is keyed by its step, so an edit stays with its Task when the Change comes to yield different steps', () => {
    const removed = editPlan(wall(false), 'proposed', (d) => deleteElement(d, 'w1'))
    const mine = editTask(removed, 'remove:w1/Remove Wall', { trade: 'owner-builder' })
    // The Wall turns out to be load-bearing: engineer, permit and inspection Tasks are added around the rest.
    const later = editPlan(editPlan(wall(true), 'existing', (p) => setWallLoadBearing(p, 'w1', true)), 'proposed', (d) => deleteElement(d, 'w1'))
    const bearing = { ...later, taskOverrides: mine.taskOverrides }
    expect(tasks(bearing).find((t) => t.id === 'remove:w1/Remove Wall')).toMatchObject({ trade: 'owner-builder', phase: 'demo' })
    expect(tasks(bearing).find((t) => t.id === 'remove:w1/Structural engineer')?.trade).toBe('engineer')
  })

  it('an edited Task is flagged when its Change stops generating it, and keeps the edit', () => {
    const removed = editPlan(editPlan(wall(true), 'existing', (p) => setWallLoadBearing(p, 'w1', true)), 'proposed', (d) => deleteElement(d, 'w1'))
    const mine = editTask(removed, 'remove:w1/Inspection', { trade: 'owner-builder' })
    const simpler = { ...editPlan(wall(false), 'proposed', (d) => deleteElement(d, 'w1')), taskOverrides: mine.taskOverrides }
    expect(tasks(simpler).find((t) => t.id === 'remove:w1/Inspection')).toMatchObject({ trade: 'owner-builder', orphaned: true })
  })
})

describe('the Phase-order warning', () => {
  // A load-bearing Wall taken out: engineer and permit (planning), Remove Wall (demo), Framing (rough-in), and so on.
  const removed = editPlan(wall(true), 'proposed', (d) => deleteElement(d, 'w1'))
  const on = (doc: ProjectDocument, id: string, start: string) => editTask(doc, `remove:w1/${id}`, { start })
  const warned = (doc: ProjectDocument) => [...phaseOrderWarnings(doc)].map(([id, before]) => `${id} < ${before.name}`)

  it("flags a Task scheduled before a Task of an earlier Phase for the same Change", () => {
    const doc = on(on(on(removed, 'Remove Wall', '2027-03-10'), 'Inspection', '2027-03-08'), 'Permit', '2027-03-01')
    expect(warned(doc)).toEqual(['remove:w1/Inspection < Remove Wall'])
  })

  it('is silent while Tasks are in Phase order, on the same day, or not yet scheduled', () => {
    expect(warned(on(on(removed, 'Remove Wall', '2027-03-10'), 'Framing', '2027-03-10'))).toEqual([])
    expect(warned(on(removed, 'Framing', '2027-03-01'))).toEqual([])
  })

  it('ignores Tasks of other Changes and Tasks added by hand', () => {
    const other = editPlan(on(removed, 'Framing', '2027-03-10'), 'proposed', (d) => placeElement(d, 'c1', 'base-cabinet', { x: 30 * IN, y: 30 * IN }))
    const doc = addTask(editTask(other, 'add:c1/Install Base', { start: '2027-03-01' }), 'early', { name: 'Order', trade: 'owner-builder', phase: 'planning', start: '2027-03-20' })
    expect(warned(doc)).toEqual([])
  })
})

describe('Tasks for a changed Ceiling Height', () => {
  const height = (doc: ProjectDocument, which: 'existing' | 'proposed', inches: number) => editPlan(doc, which, (p) => setCeilingHeight(p, 'k', inches * IN))
  const measured = height(editPlan(createProject('p', 'k'), 'existing', (p) => drawSpace(p, 'k', [{ x: 0, y: 0 }, { x: 120 * IN, y: 0 }, { x: 0, y: 120 * IN }], 'Kitchen')), 'existing', 90)

  it('are to change it, close it up and finish it', () => {
    expect(listed(height(measured, 'proposed', 96))).toEqual(['rough-in: Change ceiling (framer)', 'close-up: Close up (drywall)', 'finish: Finish (painter)'])
  })

  it('come with no Purchase, and no Permit suggested', () => {
    const raised = height(measured, 'proposed', 96)
    expect([purchases(raised), permitSuggestions(raised)]).toEqual([[], []])
  })

  it('go when it is set back, leaving an edited one Orphaned', () => {
    const edited = editTask(height(measured, 'proposed', 96), 'modify:k/Change ceiling', { start: '2027-01-04' })
    expect(tasks(height(edited, 'proposed', 90))).toEqual([expect.objectContaining({ name: 'Change ceiling', changeId: 'modify:k', orphaned: true })])
  })
})

describe('the punch list', () => {
  const item = (doc: ProjectDocument, id: string, name: string, end?: string) => addPunchItem(doc, id, { name, trade: 'painter', end })
  const names = (doc: ProjectDocument) => punchList(tasks(doc)).map((t) => t.name)

  it('has a Punch Item with only a description and a Trade, open, and the finish Phase leaves it out', () => {
    const doc = item(addTask(wall(false), 't', { name: 'Paint', trade: 'painter', phase: 'finish' }), 'a', 'Caulk')
    expect(punchList(tasks(doc))).toMatchObject([{ name: 'Caulk', trade: 'painter', phase: 'finish', status: 'not started' }])
    expect(tasksIn('finish', tasks(doc)).map((t) => t.name)).toEqual(['Paint'])
  })

  it('lists open ones by Fix by date, undated ones last, then done ones', () => {
    let doc = item(wall(false), 'a', 'done early', '2027-01-01')
    doc = item(item(item(doc, 'b', 'undated'), 'c', 'later', '2027-03-01'), 'd', 'sooner', '2027-02-01')
    expect(names(editTask(doc, 'manual:a', { status: 'done' }))).toEqual(['sooner', 'later', 'undated', 'done early'])
  })

  it('an edit of any field keeps the others', () => {
    const whole = { name: 'Door rubs', trade: 'painter', subcontractorId: 'ann', end: '2027-02-01', about: ['w1', 'gone'] } as const
    const doc = addPunchItem(wall(false), 'a', { ...whole, about: [...whole.about] })
    for (const change of [{ name: 'Door sticks' }, { trade: 'framer' }, { subcontractorId: 'bob' }, { end: '2027-03-01' }, { status: 'done' }, { about: ['w1'] }] as const) {
      expect(punchList(tasks(editTask(doc, 'manual:a', change as Parameters<typeof editTask>[2])))[0]).toMatchObject({ ...whole, punch: true, phase: 'finish', ...change })
    }
  })
})
