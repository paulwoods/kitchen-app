import { describe, expect, it } from 'vitest'
import { addCabinetLine, cabinetRows, setLinePrice, setSku } from './cabinetLines.ts'
import { changes } from './changes.ts'
import { INCH } from './length.ts'
import { cabinetCodeHint, countertopCorner, createProject, deleteElement, drawCountertop, drawSpace, drawWall, editPlan, moveElement, placeElement, setBoxSize, setCeilingHeight, setWallAngle, setWallHeight, setWallLength, tooTall, tooTallForWall, type CabinetKind, type Plan } from './project.ts'
import { centeredWall } from './testWalls.ts'
import { exportProject, importProject } from './projectFile.ts'
import { purchases } from './purchases.ts'
import { tasks } from './tasks.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
// A Wall along the top of a Kitchen whose ceiling isn't measured; its face is at y = 2 1/4".
const room = drawSpace(drawWall(createProject('p', 'k').existingPlan, 'w', at(0, 0), at(160, 0)), 's', [at(0, 0), at(160, 0), at(160, 120), at(0, 120)], 'Kitchen')
const PANELS: CabinetKind[] = ['base-end-panel', 'wall-end-panel', 'tall-end-panel', 'refrigerator-end-panel']
const get = (p: Plan, id: string) => [...p.cabinets, ...p.appliances].find((b) => b.id === id)!
const ends = (p: Plan, id: string) => [-1, 1].map((s) => (get(p, id).position.x + (s * get(p, id).width) / 2) / INCH)

describe('End Panels', () => {
  it('start at their own sizes, against the Wall, and can be resized', () => {
    const sizes = PANELS.map((kind) => {
      const b = get(placeElement(room, 'e', kind, at(40, 20)), 'e')
      return [b.width, b.depth, b.height, b.elevation].map((v) => v / INCH)
    })
    expect(sizes).toEqual([[0.75, 24, 34.5, 0], [0.75, 12, 30, 54], [0.75, 24, 84, 0], [0.75, 24, 84, 0]])
    const resized = setBoxSize(placeElement(room, 'e', 'base-end-panel', at(40, 20)), 'e', { width: 1.5 * INCH, depth: 25 * INCH, height: 36 * INCH })
    expect(get(resized, 'e')).toMatchObject({ width: 24, depth: 400, height: 576, wall: { wallId: 'w' } })
  })

  it("take a Refrigerator End Panel's height from its Wall, else the ceiling, else 84 inches, when placed", () => {
    const height = (p: Plan, kind: CabinetKind = 'refrigerator-end-panel', y = 20) => get(placeElement(p, 'e', kind, at(40, y)), 'e').height / INCH
    const measured = setCeilingHeight(room, 's', 96 * INCH)
    const half = setWallHeight(measured, 'w', 42 * INCH)
    expect(height(room)).toBe(84)
    expect(height(measured)).toBe(96)
    expect(height(half)).toBe(42)
    expect(height(half, 'refrigerator-end-panel', 80)).toBe(96) // free-standing, so on no Wall
    expect(height(half, 'tall-end-panel')).toBe(84)
  })

  it('keep that height whatever becomes of the Wall, the ceiling or the panel afterwards', () => {
    const placed = placeElement(setCeilingHeight(room, 's', 96 * INCH), 'e', 'refrigerator-end-panel', at(40, 20))
    const later = setBoxSize(moveElement(setWallHeight(setCeilingHeight(placed, 's', 108 * INCH), 'w', 90 * INCH), 'e', at(10, 0)), 'e', { depth: 30 * INCH })
    expect(get(later, 'e').height).toBe(96 * INCH)
  })

  it('make a run of 37 1/2 inches either side of a Fridge', () => {
    let p = placeElement(room, 'f', 'fridge', at(60, 20))
    p = placeElement(p, 'left', 'refrigerator-end-panel', at(41, 20))
    p = placeElement(p, 'right', 'refrigerator-end-panel', at(79, 20))
    expect([ends(p, 'left'), ends(p, 'f'), ends(p, 'right')]).toEqual([[41.25, 42], [42, 78], [78, 78.75]])
  })

  it('stay against their neighbour when resized, as does a Cabinet beside one', () => {
    let p = placeElement(room, 'f', 'fridge', at(60, 20))
    p = placeElement(p, 'e', 'refrigerator-end-panel', at(79, 20))
    p = placeElement(p, 'c', 'base-cabinet', at(91, 20))
    expect(ends(setBoxSize(p, 'e', { height: 90 * INCH, depth: 30 * INCH, elevation: INCH }), 'e')).toEqual([78, 78.75])
    expect(ends(setBoxSize(p, 'c', { height: 30 * INCH }), 'c')).toEqual([78.75, 102.75])
    const atEnd = placeElement(placeElement(room, 'f', 'fridge', at(60, 20)), 'e', 'refrigerator-end-panel', at(79, 20))
    const wide = setBoxSize(atEnd, 'e', { width: 1.5 * INCH })
    expect(ends(wide, 'e')).toEqual([78, 79.5])
    expect(ends(setBoxSize(wide, 'e', { width: 0.75 * INCH }), 'e')).toEqual([78, 78.75])
  })

  it('leave a Countertop its corners where a run goes on past them', () => {
    let p = placeElement(room, 'c', 'base-cabinet', at(40, 20))
    p = placeElement(p, 'e', 'base-end-panel', at(53, 20))
    p = placeElement(p, 'd', 'base-cabinet', at(65, 20))
    expect(countertopCorner(p, at(51, 26)).point).toEqual(at(52, 27.75))
    expect(countertopCorner(p, at(54, 26)).point).toEqual(at(52.75, 27.75))
    // widened until its far corner is out of reach, its near one is the only one to land on
    const wide = setBoxSize(placeElement(placeElement(room, 'c', 'base-cabinet', at(40, 20)), 'e', 'base-end-panel', at(53, 20)), 'e', { width: 8 * INCH })
    expect(countertopCorner(wide, at(ends(wide, 'c')[1], 26)).point).toEqual(at(52, 27.75))
  })

  it('carry a Countertop past the end of a run, but stop its Overhang when they stand above it', () => {
    const run = (kind: CabinetKind) => placeElement(placeElement(room, 'c', 'base-cabinet', at(40, 20)), 'e', kind, at(53, 20))
    const front = 26.25 + 1.5
    // the Cabinet ends at 52, so a press just inside the run's end is nearer the joint than the panel's far corner
    expect(countertopCorner(run('base-end-panel'), at(51, 26)).point).toEqual(at(54.25, front))
    expect(countertopCorner(run('tall-end-panel'), at(51, 26)).point).toEqual(at(52, front))
    expect(countertopCorner(run('refrigerator-end-panel'), at(51, 26)).point).toEqual(at(52, front))
    const alone = placeElement(room, 'e', 'base-end-panel', at(40, 20))
    const over = [at(30, 2), at(50, 2), at(50, 28), at(30, 28)]
    expect(drawCountertop(alone, 't', over).countertops).toHaveLength(1)
    expect(drawCountertop(placeElement(room, 'e', 'tall-end-panel', at(40, 20)), 't', over).countertops).toHaveLength(0)
  })

  it('are flagged when too tall for the ceiling, and on a Wall as a Wall Cabinet is', () => {
    for (const kind of PANELS) expect(tooTall(setCeilingHeight(placeElement(room, 'e', kind, at(40, 20)), 's', 30 * INCH), 'e'), kind).toBeDefined()
    const flagged = PANELS.filter((kind) => tooTallForWall(setWallHeight(placeElement(room, 'e', kind, at(40, 20)), 'w', 30 * INCH), 'e'))
    expect(flagged).toEqual(['wall-end-panel'])
  })

  it('are bought and installed under their own names, priced by Cabinet Line, and suggest no Cabinet Code', () => {
    const doc = editPlan(createProject('p', 'k'), 'proposed', () => PANELS.reduce((p, kind, i) => placeElement(p, kind, kind, at(20 + 30 * i, 20)), room))
    const names = ['Base end panel', 'Wall end panel', 'Tall end panel', 'Refrigerator end panel']
    expect(cabinetRows(doc).map((r) => [r.name, r.finishedSides])).toEqual(names.map((n) => [n, undefined]))
    const ofPanels = (id: string) => PANELS.some((k) => id === `add:${k}`)
    expect(purchases(doc).filter((p) => ofPanels(p.id)).map((p) => p.name)).toEqual(names)
    expect(tasks(doc).filter((t) => ofPanels(t.changeId ?? '')).map((t) => [t.name, t.trade])).toEqual(names.map((n) => [`Install ${n}`, 'cabinet installer']))
    for (const c of doc.proposedPlan!.cabinets) expect(cabinetCodeHint({ ...c, width: INCH })).toBeUndefined()

    const line = setSku(addCabinetLine(doc, { id: 'l', company: 'Acme', style: 'Oak' }), 'l', 'add:base-end-panel', 'BEP')
    expect(setLinePrice(line, 'l', 'add:base-end-panel', { list: 5000 }).cabinetLines![0].prices).toEqual({ BEP: { list: 5000 } })
    const back = importProject(exportProject(doc)).project
    expect(back.proposedPlan!.cabinets).toEqual(doc.proposedPlan!.cabinets)
    expect(changes(back)).toEqual(changes(doc))
  })
})

describe('An End Panel at the end of a run', () => {
  // A Cabinet at either end of the Wall, on the side of it that `y` is on.
  const run = (plan: Plan, y = 20) => placeElement(placeElement(plan, 'a', 'tall-cabinet', at(12, y)), 'z', 'tall-cabinet', at(148, y))
  const outside = (x: number, kind: CabinetKind = 'base-end-panel', y = 20, plan = run(room, y)) => placeElement(plan, 'e', kind, at(x, y))
  const alongWall = (p: Plan, id: string) => get(p, id).wall!.along / INCH

  it('goes past the open end of the Wall to cover the last Cabinet, at either end and on either side', () => {
    for (const kind of PANELS)
      for (const y of [20, -20]) {
        for (const x of [159, 160, 161, 162]) expect(ends(outside(x, kind, y), 'e'), `${kind} ${x} ${y}`).toEqual([160, 160.75])
        for (const x of [1, 0, -1, -2]) expect(ends(outside(x, kind, y), 'e'), `${kind} ${x} ${y}`).toEqual([-0.75, 0])
        expect(get(outside(162, kind, y), 'e').wall).toMatchObject({ wallId: 'w', side: y > 0 ? 1 : -1 })
      }
    const partly = placeElement(room, 'z', 'base-cabinet', at(147.5, 20)) // snaps to 148
    const short = setBoxSize(partly, 'z', { width: 23.5 * INCH })
    expect(ends(outside(161, 'base-end-panel', 20, short), 'e')).toEqual([159.75, 160.5])
  })

  it('gets there by dragging too', () => {
    const p = placeElement(run(room), 'e', 'base-end-panel', at(80, 20))
    expect(ends(moveElement(p, 'e', at(81, 0)), 'e')).toEqual([160, 160.75])
    expect(ends(moveElement(p, 'e', at(-81, 0)), 'e')).toEqual([-0.75, 0])
  })

  it('stops at the end where there is nothing there to cover, as a Cabinet does', () => {
    expect(ends(outside(162, 'base-end-panel', 20, room), 'e')).toEqual([159.25, 160])
    expect(ends(outside(162, 'base-cabinet', 20, room), 'e')).toEqual([136, 160])
    expect(ends(moveElement(outside(80, 'base-cabinet', 20, room), 'e', at(81, 0)), 'e')).toEqual([136, 160])
    expect(ends(outside(162, 'wall-end-panel', 20, placeElement(room, 'z', 'base-cabinet', at(148, 20))), 'e')).toEqual([159.25, 160]) // over a Base Cabinet, not beside it
  })

  it('is refused where another Wall leaves it no room', () => {
    const met = centeredWall(room, 'v', at(160, 0), at(160, 120))
    const full = placeElement(met, 'z', 'tall-cabinet', at(148, 5))
    expect(get(full, 'z').wall?.wallId).toBe('w')
    expect(ends(full, 'z')).toEqual([133.75, 157.75])
    for (const kind of PANELS) for (const y of [2, 20]) expect(outside(157, kind, y, full), `${kind} ${y}`).toBe(full) // nearer either Wall
    // a Wall that this one only runs into, part way along, is as much in the way
    const crossed = run(drawWall(room, 'v', at(160, -60), at(160, 120)), 5)
    expect(get(crossed, 'z').wall?.wallId).toBe('w')
    for (const x of [157, 158]) expect(outside(x, 'base-end-panel', 1, crossed), `${x}`).toBe(crossed)
  })

  it('is refused where two Cabinets touch, and a dragged one stays where it was', () => {
    let joint = placeElement(placeElement(room, 'a', 'base-cabinet', at(40, 20)), 'b', 'fridge', at(70, 20))
    for (const x of [51, 52, 53]) for (const kind of ['base-end-panel', 'tall-end-panel', 'refrigerator-end-panel'] as const) expect(outside(x, kind, 20, joint)).toBe(joint)
    expect(ends(outside(40, 'wall-end-panel', 20, joint), 'e')).toEqual([39.625, 40.375]) // over a Base Cabinet, not beside it
    joint = outside(120, 'base-end-panel', 20, joint)
    expect(moveElement(joint, 'e', at(-68, 0))).toBe(joint)
    const between = placeElement(outside(27, 'base-end-panel', 20, placeElement(room, 'a', 'base-cabinet', at(40, 20))), 'c', 'base-cabinet', at(15, 20))
    expect(ends(between, 'e')).toEqual([27.25, 28])
    expect(setBoxSize(between, 'e', { width: 2 * INCH })).toBe(between)
    expect(ends(setBoxSize(between, 'e', { width: 0.5 * INCH }), 'e')).toEqual([27.5, 28])
  })

  it('is refused inside a Cabinet that faces another way', () => {
    const corner = placeElement(drawWall(room, 'v', at(0, 0), at(0, 120)), 'c', 'base-cabinet', at(14, 14))
    const side = moveElement(placeElement(corner, 'd', 'base-cabinet', at(10, 40)), 'd', at(0, -20))
    expect(get(side, 'd').angle).toBe(270)
    const only = deleteElement(side, 'c')
    expect(outside(12, 'base-end-panel', 10, only)).toBe(only)
  })

  it('keeps touching what it covers when resized, or when its Wall changes', () => {
    const p = outside(161)
    expect(ends(setBoxSize(p, 'e', { width: 1.5 * INCH }), 'e')).toEqual([160, 161.5])
    expect(ends(setBoxSize(p, 'e', { width: 30 * INCH }), 'e')).toEqual([160, 190])
    expect(ends(setBoxSize(p, 'e', { depth: 25 * INCH, height: 36 * INCH }), 'e')).toEqual([160, 160.75])
    expect(ends(moveElement(p, 'w', at(10, 5)), 'e')).toEqual([170, 170.75])
    expect(ends(moveElement(outside(-1), 'w', at(10, 5)), 'e')).toEqual([9.25, 10])
    const shorter = setWallLength(p, 'w', 150 * INCH)
    expect([ends(shorter, 'z')[1], ends(shorter, 'e')]).toEqual([150, [150, 150.75]])
    const turned = setWallAngle(p, 'w', 90)
    expect([alongWall(turned, 'z'), alongWall(turned, 'e')]).toEqual([148, 160.375])
    expect(ends(setWallLength(outside(80, 'base-end-panel', 20, room), 'w', 70 * INCH), 'e')).toEqual([69.25, 70])
  })

  it('stays where it is when what it covered is deleted', () => {
    expect(ends(deleteElement(outside(161), 'z'), 'e')).toEqual([160, 160.75])
  })

  it('is still there after an export and import, and a Correction elsewhere', () => {
    const doc = editPlan(editPlan(createProject('p', 'k'), 'existing', () => outside(161)), 'proposed', (p) => setBoxSize(p, 'a', { height: 80 * INCH }))
    expect(importProject(exportProject(doc)).project).toMatchObject({ existingPlan: { cabinets: doc.existingPlan.cabinets }, proposedPlan: { cabinets: doc.proposedPlan!.cabinets } })
    const corrected = editPlan(doc, 'existing', (p) => placeElement(p, 'new', 'base-cabinet', at(80, 20)))
    expect(ends(corrected.proposedPlan!, 'e')).toEqual([160, 160.75])
  })

  it('keeps touching what it covers on the Proposed Plan when a Correction shortens the Wall', () => {
    const existing = editPlan(createProject('p', 'k'), 'existing', () => run(room))
    const placed = editPlan(existing, 'proposed', (p) => outside(161, 'base-end-panel', 20, p))
    const both = editPlan(createProject('p', 'k'), 'existing', () => outside(161))
    const widened = editPlan(both, 'proposed', (p) => setBoxSize(p, 'e', { width: 1.5 * INCH }))
    for (const [doc, width] of [[placed, 0.75], [widened, 1.5]] as const)
      for (const length of [150, 159.5]) {
        const { proposedPlan } = editPlan(doc, 'existing', (p) => setWallLength(p, 'w', length * INCH))
        expect([ends(proposedPlan!, 'z')[1], ends(proposedPlan!, 'e')]).toEqual([length, [length, length + width]])
      }
  })

  it('is not left past the end by a shorter Wall when it covers nothing', () => {
    const alone = outside(162, 'base-end-panel', 20, room)
    expect(ends(setWallLength(alone, 'w', 159.5 * INCH), 'e')).toEqual([158.75, 159.5])
    const orphan = deleteElement(outside(161), 'z')
    expect(ends(setWallLength(orphan, 'w', 150 * INCH), 'e')).toEqual([150, 150.75])
  })

  it('can be as thin as 1/16"', () => {
    const thin = setBoxSize(outside(161), 'e', { width: 1 })
    expect(get(deleteElement(thin, 'z'), 'e').wall!.along).toBe(160 * INCH + 0.5)
  })

  it('can be made narrower even where a saved plan has it inside a Cabinet', () => {
    const joint = placeElement(placeElement(room, 'a', 'base-cabinet', at(40, 20)), 'b', 'base-cabinet', at(64, 20))
    const inside = outside(120, 'base-end-panel', 20, joint)
    const saved = { ...inside, cabinets: inside.cabinets.map((c) => (c.id === 'e' ? { ...c, position: { ...c.position, x: 52 * INCH }, wall: { ...c.wall!, along: 52 * INCH } } : c)) }
    expect(get(setBoxSize(saved, 'e', { width: 0.5 * INCH }), 'e').width).toBe(8)
    expect(setBoxSize(saved, 'e', { width: 2 * INCH })).toBe(saved)
  })
})
