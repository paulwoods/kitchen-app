import { describe, expect, it } from 'vitest'
import { addCabinetLine, cabinetRows, setLinePrice, setSku } from './cabinetLines.ts'
import { changes } from './changes.ts'
import { INCH } from './length.ts'
import { cabinetCodeHint, countertopCorner, createProject, drawCountertop, drawSpace, drawWall, editPlan, moveElement, placeElement, setBoxSize, setCeilingHeight, setWallHeight, tooTall, tooTallForWall, type CabinetKind, type Plan } from './project.ts'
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
    expect(purchases(doc).filter((p) => ofPanels(p.changeId)).map((p) => p.name)).toEqual(names)
    expect(tasks(doc).filter((t) => ofPanels(t.changeId ?? '')).map((t) => [t.name, t.trade])).toEqual(names.map((n) => [`Install ${n}`, 'cabinet installer']))
    for (const c of doc.proposedPlan!.cabinets) expect(cabinetCodeHint({ ...c, width: INCH })).toBeUndefined()

    const line = setSku(addCabinetLine(doc, { id: 'l', company: 'Acme', style: 'Oak' }), 'l', 'add:base-end-panel', 'BEP')
    expect(setLinePrice(line, 'l', 'add:base-end-panel', { list: 5000 }).cabinetLines![0].prices).toEqual({ BEP: { list: 5000 } })
    const back = importProject(exportProject(doc))
    expect(back.proposedPlan!.cabinets).toEqual(doc.proposedPlan!.cabinets)
    expect(changes(back)).toEqual(changes(doc))
  })
})
