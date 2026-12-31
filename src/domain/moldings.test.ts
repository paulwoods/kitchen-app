import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedTasks } from './affected.ts'
import { addCabinetLine, cabinetRows, chooseCabinetLine, lineTotals, setLinePrice, setSku, setStockLength, stockLength, stockPieces } from './cabinetLines.ts'
import { changes, changeSnapshots } from './changes.ts'
import { INCH } from './length.ts'
import { printLayout } from './print.ts'
import { checkProject, exportProject, importProject } from './projectFile.ts'
import { editPurchase, purchases } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'
import {
  cabinetCodeHint, createProject, drawMolding, duplicateElement, editPlan, flipMolding, moldingCorner, moldingLines, moldingOutline, moldingPoints, moveElement, placeElement, replaceElement, setBoxFinish,
  setBoxNotes, setBoxSize, setLineLength, setMoldingPoint, type Cabinet, type ElementKind, type MoldingKind, type Plan, type ProjectDocument,
} from './project.ts'
import { centeredWall } from './testWalls.ts'

const at = (x: number, y: number) => ({ x: x * INCH, y: y * INCH })
const empty = createProject('p', 'k').existingPlan
// A Wall along the top; its face is at y = 2 1/4", so a 12" deep Wall Cabinet's front is at 14 1/4".
const room = centeredWall(empty, 'w', at(0, 0), at(200, 0))
const [WALL, FRONT] = [2.25, 14.25]
const get = (p: Plan, id: string) => p.cabinets.find((b) => b.id === id)!
const add = (p: Plan, id: string, kind: ElementKind, x: number, y = 8) => placeElement(p, id, kind, at(x, y))
// Three 30" Wall Cabinets, from 25" to 115", their tops at 84".
const row = add(add(add(room, 'a', 'wall-cabinet', 40), 'b', 'wall-cabinet', 70), 'c', 'wall-cabinet', 100)
type Spots = (readonly [number, number])[]
const draw = (p: Plan, id: string, kind: MoldingKind, spots: Spots, closed = false) => drawMolding(p, id, kind, spots.map(([x, y]) => at(x, y)), closed)
const inches = (points: { x: number; y: number }[]) => points.map((p) => [Math.round((p.x / INCH) * 100) / 100, Math.round((p.y / INCH) * 100) / 100])
const path = (p: Plan, id = 'm') => inches(moldingPoints(get(p, id)))
const outline = (p: Plan, id = 'm') => inches(moldingOutline(get(p, id)))
const lengths = (p: Plan, id = 'm') => moldingLines(get(p, id)).map((l) => l.length / INCH)
const cuts = (p: Plan, id = 'm') => moldingLines(get(p, id)).map((l) => l.cut / INCH)
// Round the left side, the fronts and the right side of the row.
const AROUND: Spots = [[25, WALL], [25, FRONT], [115, FRONT], [115, WALL]]

describe('where the points of a molding land', () => {
  it('is the nearest front or back corner of a Wall Cabinet, Tall Cabinet or End Panel, or else the inch', () => {
    const plan = add(add(row, 't', 'tall-cabinet', 160, 20), 'e', 'wall-end-panel', 117)
    for (const [near, corner] of [[[26, 15], [25, FRONT]], [[24, 3], [25, WALL]], [[173, 27], [172, 26.25]], [[116, 15], [115.75, FRONT]]] as [[number, number], [number, number]][])
      expect(moldingCorner(plan, at(...near))).toEqual({ point: at(...corner), snapped: true })
    expect(moldingCorner(plan, { x: 40 * INCH + 3, y: 60 * INCH - 5 })).toEqual({ point: at(40, 60) })
    expect(moldingCorner(add(room, 'b', 'base-cabinet', 40), at(29, 26))).toEqual({ point: at(29, 26) })
  })
})

describe('the room side of a molding', () => {
  it('is away from the Cabinets, whichever way it was clicked: a crown goes out from the line, and a riser back', () => {
    for (const spots of [[[25, FRONT], [115, FRONT]], [[115, FRONT], [25, FRONT]]] as Spots[]) {
      const depths = (kind: MoldingKind) => [...new Set(outline(draw(row, 'm', kind, spots)).map(([, y]) => y))].sort((a, b) => a - b)
      expect(depths('crown-molding')).toEqual([FRONT, FRONT + 3])
      expect(depths('riser-molding')).toEqual([FRONT - 0.75, FRONT])
    }
  })

  it('is outside along the sides too, mitered at each corner', () => {
    for (const spots of [AROUND, [...AROUND].reverse()]) {
      const corners = outline(draw(row, 'm', 'crown-molding', spots))
      for (const corner of [[22, WALL], [22, 17.25], [118, 17.25], [118, WALL]]) expect(corners).toContainEqual(corner)
    }
  })

  it('is one of the two with no Cabinets along it, and flips', () => {
    const plan = draw(empty, 'm', 'crown-molding', [[0, 50], [96, 50]])
    const across = (p: Plan) => outline(p).map(([, y]) => y).find((y) => y !== 50)!
    expect(Math.abs(across(plan) - 50)).toBe(3)
    expect(across(flipMolding(plan, 'm')) - 50).toBe(50 - across(plan))
    expect(flipMolding(row, 'a')).toBe(row)
  })
})

describe('the starting height of a molding', () => {
  const up = (p: Plan, id = 'm') => get(p, id).elevation / INCH
  const front: Spots = [[25, FRONT], [115, FRONT]]

  it('is the highest top of the Wall and Tall Cabinets along it, or 84"', () => {
    const higher = setBoxSize(row, 'b', { height: 36 * INCH })
    for (const kind of ['riser-molding', 'crown-molding'] as const) {
      expect(up(draw(row, 'm', kind, front))).toBe(84)
      expect(up(draw(higher, 'm', kind, front))).toBe(90)
      expect(up(draw(higher, 'm', kind, [[25, FRONT], [55, FRONT]]))).toBe(84) // it only touches the higher one's corner
      expect(up(draw(higher, 'm', kind, [[0, 60], [96, 60]]))).toBe(84)
    }
  })

  it('is on the riser along it for a crown, which a riser added later does not lift', () => {
    const riser = setBoxSize(draw(row, 'r', 'riser-molding', AROUND), 'r', { height: 5 * INCH })
    expect(up(draw(riser, 'm', 'crown-molding', front))).toBe(89)
    expect(up(draw(riser, 'm', 'crown-molding', [[150, 60], [190, 60]]))).toBe(84)
    const later = draw(draw(row, 'm', 'crown-molding', front), 'r', 'riser-molding', front)
    expect([up(later), up(later, 'r')]).toEqual([84, 84])
  })
})

describe('the cut lengths of a molding', () => {
  it('are the lengths of board they take, miters included', () => {
    const plan = draw(row, 'm', 'crown-molding', AROUND)
    expect(lengths(plan)).toEqual([12, 90, 12])
    expect(cuts(plan)).toEqual([15, 96, 15])
    expect(cuts(draw(row, 'm', 'riser-molding', AROUND))).toEqual([12, 90, 12]) // it is on the inside of the corners
  })

  it('at an inside corner are those of the line for a crown, and longer for a riser', () => {
    // Two rows that meet: Cabinets above the first line and to the right of the second.
    const spots: Spots = [[0, 50], [60, 50], [60, 100]]
    const rows = ([[30, 44, 60, 0], [66, 75, 50, 90]] as const).reduce<Plan>((p, [x, y, width, angle], i) => ({ ...p, cabinets: [...p.cabinets, { ...get(row, 'a'), id: `c${i}`, wall: undefined, position: at(x, y), width: width * INCH, angle }] }), empty)
    expect(cuts(draw(rows, 'm', 'crown-molding', spots))).toEqual([60, 50])
    expect(cuts(draw(rows, 'm', 'riser-molding', spots))).toEqual([60.75, 50.75])
  })

  it('include the miters of every corner of a closed loop', () => {
    const box: Spots = [[0, 0], [40, 0], [40, 20], [0, 20]]
    const loop = draw(empty, 'm', 'crown-molding', box, true)
    const outside = cuts(loop)[0] === 46 ? loop : flipMolding(loop, 'm')
    expect(cuts(outside)).toEqual([46, 26, 46, 26])
    expect(cuts(flipMolding(outside, 'm'))).toEqual([40, 20, 40, 20])
  })

  it('span both miters of a line between an outside and an inside corner, whichever end is which', () => {
    const plan = draw(empty, 'm', 'crown-molding', [[0, 100], [20, 100], [20, 60], [50, 60]])
    expect(cuts(plan)).toEqual([23, 43, 30])
    expect(cuts(flipMolding(plan, 'm'))).toEqual([20, 43, 33])
    expect(cuts(setBoxSize(draw(empty, 'm', 'riser-molding', [[0, 100], [20, 100], [20, 60], [50, 60]]), 'm', { depth: INCH }))[1]).toBe(41)
  })

  it('span both miters at corners that are not right angles', () => {
    const plan = draw(empty, 'm', 'crown-molding', [[0, 0], [30, 30], [70, 30], [100, 60]])
    // Each turns 45°, so its miter is 3" × tan 22.5°, or 1.243": 1 1/4" to the sixteenth.
    for (const p of [plan, flipMolding(plan, 'm')]) expect(cuts(p)[1]).toBe(41.25)
  })

  it('span both miters in a closed loop with both kinds of corner', () => {
    const inside = draw(empty, 'm', 'crown-molding', [[0, 0], [100, 0], [100, 20], [60, 20], [60, 40], [0, 40]], true)
    expect(cuts(inside)).toEqual([100, 20, 43, 23, 60, 40])
    expect(cuts(flipMolding(inside, 'm'))).toEqual([106, 26, 43, 23, 66, 46])
  })
})

describe('drawing a molding', () => {
  it('needs two points, or three for a loop, and no line of no length or folding back over the one before', () => {
    for (const spots of [[], [[0, 0]], [[0, 0], [0, 0]], [[0, 0], [50, 0], [10, 0]]] as Spots[]) expect(draw(empty, 'm', 'crown-molding', spots)).toBe(empty)
    expect(draw(empty, 'm', 'crown-molding', [[0, 0], [50, 0]], true)).toBe(empty)
    expect(draw(empty, 'm', 'crown-molding', [[0, 0], [50, 0], [100, 0], [130, 30]]).cabinets).toHaveLength(1)
  })
})

describe('editing a molding', () => {
  const plan = draw(row, 'm', 'crown-molding', AROUND)

  it('drags a point, which snaps as in drawing, and leaves the height and room side', () => {
    const moved = setMoldingPoint(setBoxSize(plan, 'm', { elevation: 80 * INCH }), 'm', 2, at(86, 15))
    expect(path(moved)).toEqual([[25, WALL], [25, FRONT], [85, FRONT], [115, WALL]])
    expect(get(moved, 'm')).toMatchObject({ elevation: 80 * INCH, roomSide: get(plan, 'm').roomSide })
    expect(path(setMoldingPoint(plan, 'm', 0, at(10, 40)))[0]).toEqual([10, 40])
    expect(setMoldingPoint(plan, 'm', 0, at(25, FRONT))).toBe(plan) // onto the next one
  })

  it('stretches a line by its typed length and shifts the rest', () => {
    expect(path(setLineLength(plan, 'm', 1, 100 * INCH))).toEqual([[25, WALL], [25, FRONT], [125, FRONT], [125, WALL]])
    expect(path(setLineLength(plan, 'm', 0, 10 * INCH))).toEqual([[25, WALL], [25, 12.25], [115, 12.25], [115, 0.25]])
    for (const bad of [0, -5, NaN]) expect(setLineLength(plan, 'm', 1, bad)).toBe(plan)
  })

  it('stretches the opposite line of a closed loop along with it', () => {
    const loop = draw(empty, 'm', 'riser-molding', [[0, 0], [40, 0], [40, 20], [0, 20]], true)
    expect(lengths(setLineLength(loop, 'm', 0, 50 * INCH))).toEqual([50, 20, 50, 20])
    expect(lengths(setLineLength(loop, 'm', 3, 30 * INCH))).toEqual([40, 30, 40, 30])
    const notched = draw(empty, 'm', 'riser-molding', [[0, 0], [100, 0], [100, 20], [60, 20], [60, 40], [0, 40]], true)
    expect(setLineLength(notched, 'm', 0, 30 * INCH)).toBe(notched) // its opposite is too short to give that much
  })

  it('moves as one', () => {
    expect(path(moveElement(plan, 'm', at(10.2, 5)))).toEqual(AROUND.map(([x, y]) => [x + 10, y + 5]))
  })

  it('is duplicated beside itself, shape and all, without its Notes', () => {
    const copied = duplicateElement(setBoxNotes(draw(empty, 'm', 'crown-molding', [[0, 0], [0, 12], [90, 12], [90, 0]]), 'm', 'mind the beam'), 'm', 'n')
    const [first, copy] = [path(copied), path(copied, 'n')]
    expect(new Set(copy.map(([x], i) => x - first[i][0])).size).toBe(1)
    expect(Math.abs(copy[0][0] - first[0][0])).toBeGreaterThanOrEqual(90)
    expect(copy.map(([, y]) => y)).toEqual(first.map(([, y]) => y))
    expect(get(copied, 'n').notes).toBeUndefined()
  })

  it('stays put when its Cabinets move, and never draws one to it', () => {
    expect(get(moveElement(plan, 'a', at(-10, 0)), 'm')).toBe(get(plan, 'm'))
    const low = setBoxSize(draw(empty, 'm', 'riser-molding', [[12, 30], [108, 30]]), 'm', { elevation: 0 })
    expect(get(placeElement(low, 'i', 'island', at(133, 30)), 'i').position).toEqual(at(133, 30))
  })
})

describe('Changes to a kept molding', () => {
  const kept = editPlan(createProject('p', 'k'), 'existing', () => draw(row, 'm', 'crown-molding', AROUND))
  const told = (cmd: (p: Plan) => Plan) => changes(editPlan(kept, 'proposed', cmd)).map(({ kind, differences }) => ({ kind, ...(differences && { differences }) }))

  it('are a Relocate for moving all of it', () => {
    expect(told((p) => moveElement(p, 'm', at(5, 0)))).toEqual([{ kind: 'relocate' }])
  })

  it('are a Modify for a new shape, whichever point moved, or a flip', () => {
    expect(told((p) => setLineLength(p, 'm', 1, 100 * INCH))).toEqual([{ kind: 'modify', differences: [{ property: 'shape', before: '12" + 90" + 12"', after: '12" + 100" + 12"' }] }])
    expect(told((p) => setLineLength(p, 'm', 1, 90 * INCH + 1)).map((c) => c.kind)).toEqual(['modify'])
    expect(told((p) => setMoldingPoint(p, 'm', 0, at(25, 8))).map((c) => c.kind)).toEqual(['modify'])
    expect(told((p) => flipMolding(p, 'm'))).toEqual([{ kind: 'modify', differences: [{ property: 'roomSide', before: 'bottom', after: 'top' }] }])
    expect(told((p) => flipMolding(flipMolding(p, 'm'), 'm'))).toEqual([])
  })

  it('are both for a move and a new shape', () => {
    expect(told((p) => setLineLength(moveElement(p, 'm', at(5, 0)), 'm', 1, 100 * INCH)).map((c) => c.kind)).toEqual(['relocate', 'modify'])
  })

  it('follow a Correction to its place while it keeps its new shape', () => {
    const reshaped = editPlan(kept, 'proposed', (p) => setLineLength(p, 'm', 1, 100 * INCH))
    const corrected = editPlan(reshaped, 'existing', (p) => moveElement(p, 'm', at(0, 6)))
    expect(path(corrected.proposedPlan!)).toEqual([[25, 8.25], [25, 20.25], [125, 20.25], [125, 8.25]])
    expect(changes(corrected).map((c) => c.kind)).toEqual(['modify'])
  })
})

describe('a molding saved with Returns', () => {
  // As it was stored: the middle of a straight run, with its length and Returns.
  const old = (id: string, kind: MoldingKind, more: object = {}) =>
    ({ id, kind, position: at(70, 20), angle: 0, width: 90 * INCH, depth: (kind === 'crown-molding' ? 3 : 0.75) * INCH, height: 4 * INCH, elevation: 87 * INCH, finish: 'oak', notes: 'mind the beam', returnLeft: 12 * INCH, returnRight: 6 * INCH, ...more }) as unknown as Cabinet
  const saved = (existing: Cabinet[], proposed?: Cabinet[]): ProjectDocument => ({ ...createProject('p', 'k'), existingPlan: { ...empty, cabinets: existing }, ...(proposed && { proposedPlan: { ...empty, cabinets: proposed } }) })

  it('becomes a path in the same place, a line for the run and one for each Return', () => {
    const { existingPlan: p } = importProject(JSON.stringify(saved([old('c', 'crown-molding'), old('r', 'riser-molding')]))).project
    expect(path(p, 'c')).toEqual([[25, 6.5], [25, 18.5], [115, 18.5], [115, 12.5]])
    expect(outline(p, 'c')).toEqual([[25, 6.5], [25, 18.5], [115, 18.5], [115, 12.5], [118, 12.5], [118, 21.5], [22, 21.5], [22, 6.5]])
    expect(path(p, 'r').map(([x]) => x)).toEqual([25, 25, 115, 115])
    expect(get(p, 'c')).toMatchObject({ id: 'c', position: at(70, 20), depth: 3 * INCH, height: 4 * INCH, elevation: 87 * INCH, finish: 'oak', notes: 'mind the beam' })
    expect(get(p, 'c')).not.toHaveProperty('returnLeft')
    expect(path(checkProject(saved([old('c', 'crown-molding', { returnLeft: undefined, returnRight: undefined, angle: 90 })])).existingPlan, 'c')).toEqual([[71.5, -25], [71.5, 65]])
  })

  it('makes no Change, whatever the Finish, and keeps those there were', () => {
    const c = old('c', 'crown-molding')
    expect(changes(checkProject(saved([c], [c])))).toEqual([])
    for (const [more, kind] of [[{ position: at(80, 20) }, 'relocate'], [{ angle: 90 }, 'relocate'], [{ width: 80 * INCH }, 'modify'], [{ returnLeft: undefined }, 'modify'], [{ depth: 2 * INCH }, 'modify']] as const)
      expect(changes(checkProject(saved([c], [{ ...c, ...more } as Cabinet]))).map((x) => x.id)).toEqual([`${kind}:c`])
  })

  it('that is only deeper in the Proposed Plan keeps its line, so a Correction still carries', () => {
    const c = old('c', 'crown-molding', { returnLeft: undefined, returnRight: undefined })
    const deeper = { ...c, depth: 4 * INCH }
    const snapshot = JSON.stringify(['modify', deeper])
    const doc = checkProject({ ...saved([c], [deeper]), purchaseDetails: { 'modify:c': { orderedFor: snapshot } } })
    const depthOnly = [{ property: 'depth', before: 3 * INCH, after: 4 * INCH }]
    expect(changes(doc)[0].differences).toEqual(depthOnly)
    expect(JSON.parse(doc.purchaseDetails!['modify:c'].orderedFor!)[1].path).toEqual(get(doc.proposedPlan!, 'c').path)
    const corrected = editPlan(doc, 'existing', (p) => setLineLength(p, 'c', 0, 100 * INCH))
    expect(lengths(corrected.proposedPlan!, 'c')).toEqual([100])
    expect(changes(corrected)[0].differences).toEqual(depthOnly)
  })

  it('stays as it was ordered and installed', () => {
    const c = old('c', 'crown-molding')
    const snapshot = JSON.stringify(['add', { ...c, notes: undefined }])
    const doc = checkProject({
      ...saved([], [c]),
      purchaseDetails: { 'add:c': { status: 'ordered', orderedFor: snapshot } },
      taskOverrides: { 'add:c/Install Crown molding': { name: 'Install Crown molding', trade: 'cabinet installer', phase: 'install', status: 'done', doneFor: snapshot }, 'add:c/x': null },
    })
    expect(tasks(doc).filter((t) => t.status === 'done')).toHaveLength(1)
    expect([...affectedPurchases(doc), ...affectedTasks(doc)]).toEqual([])
    const longer = editPlan(doc, 'proposed', (p) => setLineLength(p, 'c', 1, 100 * INCH))
    expect(affectedPurchases(longer).size + affectedTasks(longer).size).toBe(2)
  })

  it('is refused with a damaged path', () => {
    const m = get(draw(row, 'm', 'crown-molding', AROUND), 'm')
    expect(checkProject(saved([m])).existingPlan.cabinets).toEqual([m])
    for (const bad of [{ path: {} }, { path: [at(0, 0)] }, { path: [at(0, 0), at(0, 0)] }, { path: [at(0, 0), { x: 'a', y: 0 }] }, { roomSide: 0 }, { closed: false }])
      expect(() => checkProject(saved([{ ...m, ...bad } as unknown as Cabinet]))).toThrow('damaged')
  })
})

describe('buying moldings', () => {
  // Added: a 96" riser, a crown round a 90" front with 12" sides, and a Wall Cabinet.
  let doc = editPlan(createProject('p', 'k'), 'proposed', () => {
    const p = draw(row, 'r', 'riser-molding', [[150, 60], [246, 60]])
    return { ...draw(p, 'c', 'crown-molding', AROUND), walls: [], cabinets: draw(p, 'c', 'crown-molding', AROUND).cabinets.filter((c) => !['b', 'c0'].includes(c.id) && (c.kind !== 'wall-cabinet' || c.id === 'a')) }
  })
  doc = addCabinetLine(doc, { id: 'l', company: 'Acme', style: 'Oak' })
  for (const [id, sku, list] of [['r', 'RM', 1000], ['c', 'CM', 2000], ['a', 'W3030', 5000]] as const) {
    doc = setLinePrice(setSku(doc, 'l', `add:${id}`, sku), 'l', `add:${id}`, { list, sale: list / 2 })
  }
  const line = (d: typeof doc) => d.cabinetLines![0]
  const pieces = (d: typeof doc, id: string) => stockPieces(d, line(d), `add:${id}`)
  // How many 96" lengths a riser takes with lines this long, each turning a corner from the one before.
  const taken = (...sizes: number[]) => {
    const spots = sizes.reduce<Spots>((all, size, i) => { const [x, y] = all.at(-1)!; return [...all, i % 2 ? [x, y + size] : [x + size, y]] }, [[0, 100]])
    const plan = draw(empty, 'r', 'riser-molding', spots)
    // Too thin for its miters to add anything, so its lines are cut as long as they are.
    return pieces(editPlan(doc, 'proposed', () => setBoxSize(plan, 'r', { depth: 1e-6 })), 'r')
  }

  it('counts the stock lengths its lines can be cut from, reusing offcuts and joining only a line too long for one', () => {
    expect(stockLength(line(doc), 'add:r')).toBe(96 * INCH)
    expect([pieces(doc, 'r'), pieces(doc, 'c'), pieces(doc, 'a')]).toEqual([1, 2, 1])
    expect(taken(60, 60, 60)).toBe(3)
    expect(taken(72, 12, 12)).toBe(1)
    expect(taken(96 + 1 / 16)).toBe(2)
    expect(taken(192)).toBe(2)
    expect(taken(100, 94, 94)).toBe(4)
    expect(taken(100, 90, 60)).toBe(3) // 4" is left over from the first, cut from the 36" left of the last
    expect(taken(38, 38, 29, 29, 29, 29)).toBe(2) // longest first would take 3
    expect(pieces(setStockLength(doc, 'l', 'add:c', 48 * INCH), 'c')).toBe(3) // 96 is joined, 15 and 15 share
  })

  it('counts the whole board of a line between an outside and an inside corner', () => {
    const d = editPlan(doc, 'proposed', () => draw(empty, 'c', 'crown-molding', [[0, 100], [45, 100], [45, 6], [93, 6]]))
    expect(cuts(d.proposedPlan!, 'c')).toEqual([48, 97, 48])
    expect(cabinetRows(d).map((r) => r.width / INCH)).toEqual([193])
    expect(pieces(d, 'c')).toBe(3)
  })

  it('takes no more for a line that is over by the rounding of its points', () => {
    for (let angle = 0; angle < 360; angle++) {
      const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
      const p = drawMolding(empty, 'r', 'riser-molding', [at(-48 * cos, -48 * sin), at(48 * cos, 48 * sin)])
      expect(pieces(editPlan(doc, 'proposed', () => p), 'r'), `${angle}°`).toBe(1)
    }
  })

  it('shares a stock length among moldings with the same SKU, in that Cabinet Line only', () => {
    let d = addCabinetLine(setSku(doc, 'l', 'add:r', 'CM'), { id: 'o', company: 'Other', style: 'Oak' })
    d = setStockLength(setSku(d, 'o', 'add:r', 'CM'), 'l', 'add:c', 48 * INCH)
    expect(d.cabinetLines!.map((l) => stockLength(l, 'add:r'))).toEqual([48 * INCH, 96 * INCH])
    expect(setStockLength(doc, 'l', 'add:r', 0)).toBe(doc)
    expect(setStockLength(d, 'o', 'add:c', 48 * INCH)).toBe(d) // it has no SKU there
  })

  it('multiplies totals and the Purchase price by the count, but never a price typed by hand', () => {
    expect(lineTotals(doc, line(doc))).toMatchObject({ list: 1000 + 2 * 2000 + 5000, toPay: 500 + 2 * 1000 + 2500 })
    const chosen = chooseCabinetLine(doc, 'l')
    const price = (d: typeof doc) => purchases(d).find((p) => p.id === 'add:c')!.price
    expect(price(chosen)).toBe(2000)
    expect(price(editPurchase(chosen, 'add:c', { price: 1500 }))).toBe(1500)
  })

  it('are Cabinets of their own to buy and install, by their total length, with no suggested code', () => {
    expect(cabinetRows(doc).map((r) => [r.name, r.width / INCH, r.finishedSides])).toEqual([['Wall cabinet', 30, undefined], ['Riser molding', 96, undefined], ['Crown molding', 126, undefined]])
    expect(tasks(doc).map((t) => t.name)).toContain('Install Crown molding')
    expect(cabinetCodeHint(get(doc.proposedPlan!, 'c'))).toBeUndefined()
  })

  it('counts a molding that replaces another', () => {
    const existing = editPlan(doc, 'existing', () => doc.proposedPlan!)
    const d = setSku(editPlan(existing, 'proposed', (p) => replaceElement(p, 'c', 'c2')), 'l', 'replace:c', 'CM')
    expect(stockPieces(d, line(d), 'replace:c')).toBe(2)
  })

  it('opens Project files with moldings as they were saved, and flags one ordered and then reshaped', () => {
    expect(importProject(exportProject(doc)).project).toEqual(doc)
    const ordered = editTask(editPurchase(doc, 'add:c', { status: 'ordered' }), 'add:c/Install Crown molding', { status: 'done' })
    expect(affectedPurchases(ordered).size).toBe(0)
    expect(affectedPurchases(editPlan(ordered, 'proposed', (p) => setBoxFinish(p, 'c', 'white'))).size).toBe(1)
    expect(changeSnapshots(doc).get('add:c')).toContain('"path"')
  })
})

it('prints a molding no further out than it reaches', () => {
  const alone = printLayout(room).view
  const { view } = printLayout(draw(room, 'm', 'riser-molding', [[60, -11.5], [60, 20], [100, 20]]))
  expect((view.y - alone.y) / INCH).toBe(-11.5)
  expect(view.w).toBe(alone.w)
})
