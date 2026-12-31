import { describe, expect, it } from 'vitest'
import { affectedTasks } from './affected.ts'
import { changePlan, changes } from './changes.ts'
import { INCH as IN } from './length.ts'
import { createProject, deleteElement, editPlan, moveElement, placeBacksplash, placeElement, proposedPlan, restoreElement, setBoxSize, setWallAngle, setWallLength, setWallThickness, wallEnd, wallPoint, type Plan, type Point, type ProjectDocument, type Wall } from './project.ts'
import { editTask, tasks } from './tasks.ts'

const EMPTY = createProject('', '').existingPlan
const at = (x: number, y: number): Point => ({ x: x * IN, y: y * IN })
const wall = (id: string, start: Point, length: number, angle = 0): Wall => ({ id, start, length: length * IN, angle, thickness: 72, loadBearing: false })
const near = (p: Point, q: Point) => expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeLessThanOrEqual(1.5)

// A 120" Wall with a door 24" to 56" along it, a window 80" to 116", a Cabinet, a fridge and a Backsplash, and a Wall round each corner.
const furnished = (angle: number): Plan => {
  const w = wall('w', at(300, 300), 120, angle)
  const on = (along: number, across = 0) => wallPoint(w, along * IN, across * IN)
  let p: Plan = { ...EMPTY, walls: [w, { ...wall('n1', on(-2.25, 2.25), 60, angle + 90) }, { ...wall('n2', on(122.25, 2.25), 60, angle + 90) }] }
  p = placeElement(p, 'door', 'door', on(40))
  p = placeElement(p, 'win', 'window', on(98))
  p = placeElement(p, 'cab', 'base-cabinet', on(70, 14))
  p = placeElement(p, 'fridge', 'fridge', on(96, -18))
  return placeBacksplash(p, 'splash', on(70, 3))
}
const places = (p: Plan) => {
  const wallOf = (id: string) => p.walls.find((w) => w.id === id)!
  return [
    ...p.openings.flatMap((o) => [wallPoint(wallOf(o.wallId), o.offset), wallPoint(wallOf(o.wallId), o.offset + o.width)]),
    ...p.backsplashes.flatMap((b) => [wallPoint(wallOf(b.wallId), b.offset), wallPoint(wallOf(b.wallId), b.offset + b.width)]),
    ...[...p.cabinets, ...p.appliances].map((b) => b.position),
  ]
}
const project = (existingPlan: Plan): ProjectDocument => ({ ...createProject('p', 'k'), existingPlan })
const kinds = (doc: ProjectDocument) => changes(doc).map((c) => `${c.kind} ${c.elementId}`)
const wallOf = (p: Plan) => p.walls.find((w) => w.id === 'w')!
const proposed = (doc: ProjectDocument, cmd: (p: Plan) => Plan) => editPlan(doc, 'proposed', cmd)
const existing = (doc: ProjectDocument, cmd: (p: Plan) => Plan) => editPlan(doc, 'existing', cmd)

describe.each([0, 90, 180, 35, 230])('typing the Length of a Wall at %s°', (angle) => {
  const plan = furnished(angle)

  it.each([['start', 130], ['start', 119], ['end', 130], ['end', 119]] as const)('moves only the %s, to give %s"', (moving, length) => {
    const next = setWallLength(plan, 'w', length * IN, moving)
    const [was, now] = [plan, next].map(wallOf)
    expect(now.length).toBe(length * IN)
    if (moving === 'start') {
      near(wallEnd(now), wallEnd(was))
      if (angle % 90 === 0) expect(wallEnd(now)).toEqual(wallEnd(was))
      near(now.start, wallPoint(was, (120 - length) * IN))
    } else expect(now.start).toEqual(was.start)
    // what is on it stays put, and so do the Walls beside it
    places(next).forEach((p, i) => near(p, places(plan)[i]))
    expect(next.walls.slice(1)).toEqual(plan.walls.slice(1))
    expect(setWallLength(next, 'w', 120 * IN, moving).walls).toEqual(plan.walls)
  })

  it.each(['start', 'end'] as const)('is a Modify only on the Proposed Plan, with the %s moved', (moving) => {
    for (const length of [130, 119, 120.0625, 119.9375]) expect(kinds(proposed(project(plan), (p) => setWallLength(p, 'w', length * IN, moving)))).toEqual(['modify w'])
  })

  it('is a Modify only with both ends moved, one after the other, however often', () => {
    let doc = project(plan)
    for (const [length, moving] of [[130, 'start'], [135, 'end'], [128, 'start'], [131, 'end'], [150, 'start']] as const) doc = proposed(doc, (p) => setWallLength(p, 'w', length * IN, moving))
    expect(kinds(doc)).toEqual(['modify w'])
  })

  it.each(['start', 'end'] as const)('is a Relocate too if the Wall is dragged as well, before or after, with the %s moved', (moving) => {
    const bare = project({ ...EMPTY, walls: [wallOf(plan)] })
    const drag = (p: Plan) => moveElement(p, 'w', wallPoint({ ...wallOf(plan), start: at(0, 0) }, 10 * IN, 0))
    const resize = (p: Plan) => setWallLength(p, 'w', 130 * IN, moving)
    expect(kinds(proposed(bare, (p) => resize(drag(p))))).toEqual(['relocate w', 'modify w'])
    expect(kinds(proposed(bare, (p) => drag(resize(p))))).toEqual(['relocate w', 'modify w'])
    expect(kinds(proposed(bare, drag))).toEqual(['relocate w'])
  })

  it('carries a Correction end by end: an end that was moved on the Proposed Plan stays, and the other follows', () => {
    const doc = proposed(project(plan), (p) => setWallLength(p, 'w', 132 * IN, 'end'))
    const left = existing(doc, (p) => setWallLength(p, 'w', 122 * IN, 'start'))
    expect(wallOf(proposedPlan(left)).length).toBe(134 * IN)
    near(wallEnd(wallOf(proposedPlan(left))), wallEnd(wallOf(proposedPlan(doc))))
    expect(wallOf(proposedPlan(left)).start).toEqual(wallOf(left.existingPlan).start)
    const right = existing(doc, (p) => setWallLength(p, 'w', 122 * IN, 'end'))
    expect(wallOf(proposedPlan(right))).toEqual(wallOf(proposedPlan(doc)))
    // the mirror of both
    const mirror = proposed(project(plan), (p) => setWallLength(p, 'w', 132 * IN, 'start'))
    const followed = existing(mirror, (p) => setWallLength(p, 'w', 122 * IN, 'end'))
    expect(wallOf(proposedPlan(followed))).toMatchObject({ length: 134 * IN, start: wallOf(proposedPlan(mirror)).start })
    const kept = existing(mirror, (p) => setWallLength(p, 'w', 122 * IN, 'start'))
    expect(wallOf(proposedPlan(kept)).length).toBe(132 * IN)
    near(wallOf(proposedPlan(kept)).start, wallOf(proposedPlan(mirror)).start)
    for (const d of [left, right, followed, kept]) {
      expect(kinds(d)).toEqual(['modify w'])
      places(proposedPlan(d)).forEach((p, i) => near(p, places(plan)[i]))
    }
  })

  it.each(['start', 'end'] as const)('carries whole where the Proposed Plan left the Wall alone, with the %s moved, though not what is on it', (moving) => {
    const doc = proposed(project(plan), (p) => moveElement(p, 'door', wallPoint({ ...wallOf(plan), start: at(0, 0) }, 5 * IN, 0)))
    const next = existing(doc, (p) => setWallLength(p, 'w', 130 * IN, moving))
    expect(wallOf(proposedPlan(next))).toEqual(wallOf(next.existingPlan))
    expect(kinds(next)).toEqual(['relocate door'])
    places(proposedPlan(next)).forEach((p, i) => near(p, places(proposedPlan(doc))[i]))
  })

  it('takes away what is deleted from the Existing Plan, and restores what was removed, where it stood', () => {
    const doc = proposed(project(plan), (p) => setWallLength(p, 'w', 133 * IN, 'start'))
    for (const id of ['door', 'cab', 'fridge', 'splash']) {
      expect(kinds(existing(doc, (p) => deleteElement(p, id))), id).toEqual(['modify w'])
      const removed = proposed(doc, (p) => deleteElement(p, id))
      expect(kinds(removed), id).toEqual(['modify w', `remove ${id}`])
      const back = restoreElement(removed, id)
      expect(kinds(back), id).toEqual(['modify w'])
    }
  })
})

describe('what is on a Wall whose start is moved in', () => {
  const plan = furnished(0)
  it('is pushed along, or narrowed, only once it no longer fits', () => {
    const pushed = setWallLength(plan, 'w', 90 * IN, 'start') // the door started 24" along
    expect(pushed.openings[0]).toMatchObject({ offset: 0, width: 32 * IN })
    expect(pushed.openings[1]).toMatchObject({ offset: 50 * IN, width: 36 * IN })
    const narrowed = setWallLength(plan, 'w', 20 * IN, 'start')
    expect(narrowed.openings[0]).toMatchObject({ offset: 0, width: 20 * IN })
    expect(narrowed.walls[0].start).toEqual(at(400, 300))
  })

  it('leaves an End Panel past the open start where it is', () => {
    let p: Plan = { ...EMPTY, walls: [wall('w', at(0, 0), 120)] }
    p = placeElement(p, 'cab', 'base-cabinet', at(12, 14))
    p = placeElement(p, 'panel', 'base-end-panel', at(-1, 14))
    const panel = (p: Plan) => p.cabinets.find((c) => c.id === 'panel')!.position
    expect(panel(p).x).toBeLessThan(0)
    expect(panel(setWallLength(p, 'w', 130 * IN, 'start'))).toEqual(panel(p))
  })
})

describe('a Correction to a Wall whose start the Proposed Plan moved', () => {
  const doc = proposed(project(furnished(0)), (p) => setWallLength(p, 'w', 130 * IN, 'start'))
  const after = (cmd: (p: Plan) => Plan) => existing(doc, cmd)

  it('drags all of it', () => {
    const next = after((p) => moveElement(p, 'w', at(0, -20)))
    expect(wallOf(proposedPlan(next))).toMatchObject({ start: at(290, 280), length: 130 * IN })
    expect(kinds(next)).toEqual(['modify w'])
  })
  it('turns it about the same place', () => {
    const next = after((p) => setWallAngle(p, 'w', 90))
    expect(wallOf(proposedPlan(next))).toMatchObject({ start: at(300, 290), angle: 90, length: 130 * IN })
    expect(kinds(next)).toEqual(['modify w'])
  })
  it('makes it thicker, with the same face put', () => {
    const next = after((p) => setWallThickness(p, 'w', 6.5 * IN))
    expect(wallOf(proposedPlan(next))).toMatchObject({ start: at(290, 299), thickness: 6.5 * IN })
    expect(kinds(next)).toEqual(['modify w'])
    const thickHere = proposed(existing(doc, (p) => deleteElement(p, 'fridge')), (p) => setWallThickness(p, 'w', 6.5 * IN)) // it stands on the face that moves
    expect(kinds(thickHere)).toEqual(['modify w'])
    const longer = existing(thickHere, (p) => setWallLength(p, 'w', 125 * IN, 'end'))
    expect(wallOf(proposedPlan(longer))).toMatchObject({ start: at(290, 299), length: 135 * IN })
    expect(kinds(longer)).toEqual(['modify w'])
  })
})

it('a dragged Wall stays where it was put, and takes a corrected Length at the end that was corrected', () => {
  const doc = proposed(project({ ...EMPTY, walls: [wall('w', at(0, 0), 120)] }), (p) => moveElement(p, 'w', at(0, 50)))
  const next = existing(doc, (p) => setWallLength(p, 'w', 122 * IN, 'start'))
  expect(wallOf(proposedPlan(next))).toMatchObject({ start: at(-2, 50), length: 122 * IN })
  expect(kinds(next)).toEqual(['relocate w'])
})

it('an end that follows a Correction never passes the one that stays', () => {
  const doc = proposed(project({ ...EMPTY, walls: [wall('w', at(0, 0), 120)] }), (p) => setWallLength(p, 'w', 10 * IN, 'end'))
  expect(wallOf(proposedPlan(existing(doc, (p) => setWallLength(p, 'w', 60 * IN, 'start')))).length).toBe(10 * IN)
})

it('a turned Wall is a Relocate still, and a Cabinet made deeper on a slanted Wall only a Modify', () => {
  const doc = proposed(project(furnished(35)), (p) => setBoxSize(setWallLength(p, 'w', 131 * IN, 'start'), 'cab', { depth: 27 * IN }))
  expect(kinds(doc)).toEqual(['modify w', 'modify cab'])
  expect(kinds(proposed(project({ ...EMPTY, walls: [wall('w', at(0, 0), 120)] }), (p) => setWallAngle(setWallLength(p, 'w', 130 * IN, 'start'), 'w', 90)))).toEqual(['relocate w', 'modify w'])
})

it('the Change Plan draws what was removed from a Wall where it stood', () => {
  const doc = proposed(project(furnished(0)), (p) => deleteElement(setWallLength(p, 'w', 130 * IN, 'start'), 'door'))
  const { plan, marks } = changePlan(doc)
  expect(marks.get('door')).toContain('ghost')
  expect(plan.openings.find((o) => o.id === 'door')!.offset).toBe(34 * IN)
})

it('work done on a door is not called out of date by a Length that leaves the door where it is', () => {
  let doc = proposed(project(furnished(0)), (p) => placeElement(deleteElement(p, 'door'), 'new', 'door', at(340, 300)))
  const task = tasks(doc).find((t) => t.changeId === 'add:new')!
  doc = editTask(doc, task.id, { status: 'done' })
  expect(affectedTasks(doc).size).toBe(0)
  for (const which of ['proposed', 'existing'] as const) expect(affectedTasks(editPlan(doc, which, (p) => setWallLength(p, 'w', 130 * IN, 'start'))).size).toBe(0)
  expect(affectedTasks(proposed(doc, (p) => moveElement(p, 'new', at(4, 0)))).size).toBe(1)
})

describe('a slanted Wall, however its ends round', () => {
  const angles = Array.from({ length: 71 }, (_, i) => (i + 1) * 5).filter((a) => a % 90)

  it('never creeps or reads as a Relocate, whatever Lengths are typed', () => {
    for (const angle of angles) {
      const plan = furnished(angle)
      let p = plan
      for (const sixteenths of [2005, 1979, 2176, 1933, 2133, 1921, 2090, 2011, 1987, 2222, 1999, 2101]) {
        p = setWallLength(p, 'w', sixteenths, 'start')
        near(wallEnd(wallOf(p)), wallEnd(wallOf(plan)))
        expect([angle, ...kinds(proposed(project(plan), () => p))]).toEqual([angle, 'modify w'])
      }
      expect(setWallLength(p, 'w', 1920, 'start').walls).toEqual(plan.walls)
    }
  })

  it('takes a Correction at the same end with nothing on it Relocated', () => {
    for (const angle of angles) for (const length of [131, 118.4375, 125.3125]) {
      const doc = existing(proposed(project(furnished(angle)), (p) => setWallLength(p, 'w', 132 * IN, 'start')), (p) => setWallLength(p, 'w', length * IN, 'start'))
      expect([angle, length, ...kinds(doc)]).toEqual([angle, length, 'modify w'])
    }
  })

  it('is restored with what was against it back where it stood', () => {
    for (const angle of angles) {
      const doc = proposed(proposed(project(furnished(angle)), (p) => setWallLength(p, 'w', 130 * IN, 'start')), (p) => deleteElement(p, 'w'))
      expect([angle, ...kinds(restoreElement(doc, 'w'))]).toEqual([angle])
    }
  })
})

it('a door shows as Relocated when its Wall was dragged, then its ends typed back to where they were', () => {
  const plan = furnished(0)
  const doc = proposed(project({ ...plan, walls: [wallOf(plan)] }), (p) => {
    return setWallLength(moveElement(setWallLength(p, 'w', 130 * IN, 'start'), 'w', at(10, 0)), 'w', 120 * IN, 'end')
  })
  expect(wallOf(proposedPlan(doc)).start).toEqual(wallOf(plan).start)
  expect(kinds(doc)).toContain('relocate door')
  expect(kinds(doc).filter((k) => k.endsWith(' w'))).toEqual([])
  // and an untouched Wall it is: a Correction carries whole
  const corrected = existing(doc, (p) => setWallLength(p, 'w', 122 * IN, 'start'))
  expect(wallOf(proposedPlan(corrected))).toEqual(wallOf(corrected.existingPlan))
})
