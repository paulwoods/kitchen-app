import { describe, expect, it } from 'vitest'
import { affectedPurchases, affectedTasks } from './affected.ts'
import { cabinetRows } from './cabinetLines.ts'
import { changes } from './changes.ts'
import { setFrontLayout, setFrontRow } from './fronts.ts'
import { INCH } from './length.ts'
import { lookColor } from './looks.ts'
import { modelSolids, type Face, type Solid } from './model.ts'
import { createProject, drawWall, duplicateElement, editPlan, placeElement, proposedPlan, replaceElement, setBoxFinish, setBoxSize, setInsideFinish, type BoxKind, type Plan } from './project.ts'
import { exportProject, importProject } from './projectFile.ts'
import { editPurchase } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const existing = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(p, 'w1', { x: 0, y: 0 }, { x: 160 * INCH, y: 0 }), 'c1', 'base-cabinet', { x: 40 * INCH, y: 20 * INCH }))
const inside = (text: string, id = 'c1') => (p: Plan) => setInsideFinish(p, id, text)
const cabinet = (p: Plan, id = 'c1') => p.cabinets.find((c) => c.id === id)!

describe("a Cabinet's Inside finish", () => {
  it('is trimmed, and a blank one clears it', () => {
    const typed = inside('  maple ')(existing.existingPlan)
    expect(cabinet(typed).insideFinish).toBe('maple')
    expect(cabinet(inside('  ')(typed)).insideFinish).toBeUndefined()
  })

  it('is a Modify with its Task when typed or changed on a kept Cabinet, until set back', () => {
    const typed = editPlan(existing, 'proposed', inside('maple'))
    expect(changes(typed)).toMatchObject([{ id: 'modify:c1', differences: [{ property: 'insideFinish', before: undefined, after: 'maple' }] }])
    expect(tasks(typed).map((t) => t.name)).toEqual(tasks(editPlan(existing, 'proposed', (p) => setBoxFinish(p, 'c1', 'maple'))).map((t) => t.name))
    expect(changes(editPlan(typed, 'proposed', inside('')))).toEqual([])
  })

  it('raises the warning when changed after the Cabinet is ordered or its Task done, until set back', () => {
    const added = editPlan(existing, 'proposed', (p) => inside('maple', 'c2')(placeElement(p, 'c2', 'base-cabinet', { x: 100 * INCH, y: 20 * INCH })))
    const ordered = editPurchase(added, 'add:c2', { status: 'ordered', item: 'B24' })
    const done = tasks(ordered).reduce((d, t) => editTask(d, t.id, { status: 'done' }), ordered)
    const changed = editPlan(done, 'proposed', inside('white', 'c2'))
    expect([...affectedPurchases(changed)]).toEqual(['add:c2'])
    expect(affectedTasks(changed).size).toBe(tasks(done).length)
    const back = editPlan(changed, 'proposed', inside('maple', 'c2'))
    expect([...affectedPurchases(back), ...affectedTasks(back)]).toEqual([])
  })

  it('typed on the Existing Plan reaches the Proposed Plan, unless it was changed there', () => {
    const corrected = editPlan(existing, 'existing', inside('maple'))
    expect(cabinet(proposedPlan(corrected)).insideFinish).toBe('maple')
    expect(changes(corrected)).toEqual([])
    const changed = editPlan(editPlan(corrected, 'proposed', inside('white')), 'existing', inside('birch'))
    expect(changes(changed)[0].differences).toEqual([{ property: 'insideFinish', before: 'birch', after: 'white' }])
  })

  it('is kept by a duplicate, a replacement, and an export and import', () => {
    const plan = inside('maple')(existing.existingPlan)
    expect(cabinet(duplicateElement(plan, 'c1', 'c2'), 'c2').insideFinish).toBe('maple')
    expect(cabinet(replaceElement(plan, 'c1', 'c2'), 'c2').insideFinish).toBe('maple')
    const typed = editPlan(existing, 'proposed', inside('maple'))
    expect(importProject(exportProject(typed)).project).toEqual(typed)
  })

  it('is listed with the Cabinets to buy only where typed', () => {
    const added = editPlan(existing, 'proposed', (p) => placeElement(p, 'c2', 'island', { x: 100 * INCH, y: 80 * INCH }))
    expect(cabinetRows(added)[0].insideFinish).toBeUndefined()
    expect(cabinetRows(editPlan(added, 'proposed', inside('maple', 'c2')))[0].insideFinish).toBe('maple')
  })
})

describe('the inside of a Cabinet in the 3D Model', () => {
  const [WHITE, MAPLE] = [lookColor('white', ''), lookColor('maple', '')]
  const empty = createProject('p', 'k').existingPlan
  type Size = { width?: number; depth?: number; height?: number; elevation?: number }
  const one = (kind: BoxKind, { width = 30, depth = 24, height = 36, elevation = 0 }: Size = {}) =>
    inside('maple', 'c')(setBoxFinish(setBoxSize(placeElement(empty, 'c', kind, { x: 0, y: 0 }), 'c', { width: width * INCH, depth: depth * INCH, height: height * INCH, elevation: elevation * INCH }), 'c', 'white'))
  const of = (p: Plan) => modelSolids(p).filter((s) => s.id === 'c')
  type Spot = [x: number, y: number, up: number] // in inches: `x` from the middle to the right, `y` out from it
  // The faces of a box toward the start and the end of it along x, y and up, and the color of one.
  const FACES: [Face, Face][] = [['left', 'right'], ['back', 'front'], ['bottom', 'top']]
  const faceColor = (s: Solid, axis: number, end: number) => (s.inside?.faces.includes(FACES[axis][end]) ? s.inside.color : s.color)
  // The color of the first face met going from a place along x, y or up, either way, with everything that opens left out.
  const seen = (solids: Solid[], from: Spot, axis: 0 | 1 | 2, way: 1 | -1) => {
    const hits = solids.flatMap((s) => {
      if (s.shape.kind !== 'box' || s.opens) return []
      const spans = [s.shape.along, s.shape.across, s.shape.up].map((span) => span.map((v) => v / INCH))
      if (!spans.every(([a, b], i) => i === axis || (a < from[i] && from[i] < b))) return []
      const at = (way > 0 ? spans[axis][0] : spans[axis][1]) - from[axis]
      return at * way >= 0 ? [{ s, away: at * way }] : []
    })
    const [hit] = hits.sort((a, b) => a.away - b.away)
    return hit && faceColor(hit.s, axis, way > 0 ? 0 : 1)
  }

  it.each<[string, BoxKind, Size]>([
    ['usual', 'base-cabinet', {}], ['narrow', 'base-cabinet', { width: 3 }], ['low', 'wall-cabinet', { height: 6, elevation: 54 }], ['shallow', 'wall-cabinet', { depth: 2, elevation: 54 }], ['tall', 'tall-cabinet', { height: 90 }], ['big', 'island', { width: 90, depth: 50 }],
  ])('has every inner face of a %s one in the Inside finish, and its outside and front edges in the Finish', (_, kind, size) => {
    const { width, depth, height, elevation } = { width: 30, depth: 24, height: 36, elevation: 0, ...size }
    const solids = of(setFrontRow(setFrontLayout(one(kind, size), 'c', 'doors'), 'c', 0, { shelves: 0 }))
    const low = kind === 'wall-cabinet' ? elevation : 4
    const top = elevation + height
    const middle: Spot = [0.01, 0.01, (low + top) / 2]
    const ways = [[0, 1], [0, -1], [1, -1], [2, 1], [2, -1]] as const // right, left, back, top and floor
    for (const [axis, way] of ways) expect(seen(solids, middle, axis, way), `inside, ${axis} ${way}`).toBe(MAPLE)
    const far = (axis: number, way: number): Spot => middle.map((v, i) => (i === axis ? way * 999 : v)) as Spot
    for (const [axis, way] of ways) if (axis !== 2 || way > 0 || kind === 'wall-cabinet') expect(seen(solids, far(axis, way), axis, way > 0 ? -1 : 1), `outside, ${axis} ${way}`).toBe(WHITE)
    // All over the front edges, seen from in front.
    const edge = Math.min(0.75, width / 16, depth / 16, (top - low) / 16)
    for (const part of [0.1, 0.4, 0.6, 0.9]) for (const spot of [[width / 2 - part * edge, 99, middle[2]], [part * edge - width / 2, 99, middle[2]], [0.01, 99, top - part * edge], [0.01, 99, low + part * edge]] as Spot[])
      expect(seen(solids, spot, 1, -1), `front edge at ${spot}`).toBe(WHITE)
  })

  it('shows no two faces of different looks in one plane, which would flicker', () => {
    const under = placeElement(one('base-cabinet', { width: 36 }), 's', 'sink', { x: 0, y: 0 })
    const fronts = (['drawer-doors', 'drawers-3', 'shelves', 'glass', 'false-doors'] as const).flatMap((layout) => [one('base-cabinet'), one('base-cabinet', { width: 3 }), one('base-cabinet', { height: 9 }), under].map((p) => setFrontLayout(p, 'c', layout)))
    // Every kind of row over every other, and under a sink.
    const kinds = ['drawer', 'door', 'false', 'shelf', 'oven'] as const
    const pairs = kinds.flatMap((a) => kinds.flatMap((b) => [one('base-cabinet'), one('tall-cabinet', { height: 90 }), under].map((p) => {
      const c = cabinet(p, 'c')
      return { ...p, cabinets: [{ ...c, front: [{ kind: a, height: c.height / 2 }, { kind: b }] }] }
    })))
    for (const p of [...fronts, ...pairs, setFrontLayout(one('tall-cabinet', { width: 33, height: 93 }), 'c', 'single-oven'), setFrontRow(setFrontLayout(one('base-cabinet'), 'c', 'drawer-doors'), 'c', 1, { trays: 2 })]) {
      const boxes = of(p).flatMap((s) => (s.shape.kind === 'box' && [WHITE, MAPLE].includes(s.color) ? [{ s, spans: [s.shape.along, s.shape.across, s.shape.up] }] : []))
      for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) {
        for (const axis of [0, 1, 2]) for (const end of [0, 1]) {
          if (faceColor(a.s, axis, end) === faceColor(b.s, axis, end)) continue
          if (Math.abs(a.spans[axis][end] - b.spans[axis][end]) > 0.001) continue
          const shared = [0, 1, 2].map((k) => [Math.max(a.spans[k][0], b.spans[k][0]), Math.min(a.spans[k][1], b.spans[k][1])])
          if (shared.some(([from, to], k) => k !== axis && to - from < 0.01)) continue
          // Just off the middle of what they share: another piece there hides both.
          const off = shared.map(([from, to], k) => (k === axis ? a.spans[k][end] + (end ? 0.01 : -0.01) : (from + to) / 2))
          expect(boxes.some(({ spans }) => spans.every(([from, to], k) => from < off[k] && off[k] < to)), `${JSON.stringify([a.spans, b.spans])} ${axis} ${end}`).toBe(true)
        }
      }
    }
  })

  it('has shelves, trays and drawer boxes in the Inside finish, and doors, drawer fronts, false fronts and frames in the Finish', () => {
    const colors = (solids: Solid[]) => solids.filter((s) => !s.part && !s.glass).map((s) => s.color)
    const drawers = of(setFrontLayout(one('base-cabinet'), 'c', 'drawers-3')).filter((s) => s.opens)
    for (const id of new Set(drawers.map((s) => s.opens!.id))) expect(colors(drawers.filter((s) => s.opens!.id === id))).toEqual([WHITE, ...Array(5).fill(MAPLE)]) // a front and its box, moving together
    const trays = of(setFrontRow(setFrontLayout(one('base-cabinet'), 'c', 'drawer-doors'), 'c', 1, { trays: 2 }))
    expect(new Set(colors(trays.filter((s) => s.opens?.behind)))).toEqual(new Set([MAPLE]))
    expect(new Set(colors(trays.filter((s) => s.opens?.kind === 'swing')))).toEqual(new Set([WHITE]))
    for (const layout of ['doors', 'glass', 'shelves'] as const) {
      const solids = of(setFrontLayout(one('base-cabinet'), 'c', layout))
      const shelves = solids.filter((s) => !s.opens && s.shape.kind === 'box' && s.shape.along[1] - s.shape.along[0] > 20 * INCH && s.shape.up[0] > 8 * INCH && s.shape.up[1] < 32 * INCH && s.shape.across[0] < 0 && s.shape.across[1] > 0)
      expect(shelves.length, layout).toBeGreaterThan(0)
      expect(new Set(colors(shelves)), layout).toEqual(new Set([MAPLE]))
    }
    const front = (p: Plan) => of(p).filter((s) => s.shape.kind === 'box' && s.shape.across[1] === 12 * INCH)
    for (const layout of ['false-doors', 'shelves', 'doors'] as const) expect(new Set(colors(front(setFrontLayout(one('base-cabinet'), 'c', layout)))), layout).toEqual(new Set([WHITE]))
    const falseFront = of(setFrontLayout(one('base-cabinet'), 'c', 'false-doors'))
    expect(seen(falseFront, [0.01, 99, 33], 1, -1)).toBe(WHITE)
    expect(seen(falseFront, [0.01, 0.01, 33], 1, 1)).toBe(MAPLE)
    const under = one('base-cabinet')
    const falseBelow = of({ ...under, cabinets: [{ ...cabinet(under, 'c'), front: [{ kind: 'door', height: 16 * INCH }, { kind: 'false' }] }] })
    expect(seen(falseBelow, [0.01, 10.7, 25], 2, -1)).toBe(MAPLE) // the top of the board behind it, seen with the door over it open
  })

  it('keeps the dark hole of an oven opening, in a frame in the Finish', () => {
    const solids = of(setFrontLayout(one('tall-cabinet', { width: 33, height: 93 }), 'c', 'single-oven'))
    const hole = seen(solids, [0.01, 99, 50], 1, -1)
    expect(hole).not.toBe(MAPLE)
    expect(hole).not.toBe(WHITE)
    expect(seen(solids, [16, 99, 50], 1, -1)).toBe(WHITE)
    expect(seen(solids, [0.01, 10.5, 50], 2, 1)).toBe(WHITE) // the top of the hole, just behind its frame
  })

  it('is natural wood when blank or not known, whatever the Finish, and paint when only a color', () => {
    const shelf = (text: string) => {
      const { color, material } = of(inside(text, 'c')(setFrontLayout(one('base-cabinet'), 'c', 'shelves'))).find((s) => s.color !== WHITE && s.part === undefined) ?? {}
      return [color, material]
    }
    const natural = [lookColor('Natural', ''), 'wood']
    for (const text of ['', 'melamine', 'Natural']) expect(shelf(text), text).toEqual(natural)
    expect(shelf('maple')).toEqual([MAPLE, 'wood'])
    expect(shelf('painted gray')).toEqual([lookColor('gray', ''), 'paint'])
    expect(shelf('navy')).toEqual([lookColor('navy', ''), 'paint'])
  })

  it('is nothing to an End Panel or an Appliance', () => {
    const panel = modelSolids(inside('maple', 'c')(placeElement(empty, 'c', 'base-end-panel', { x: 0, y: 0 })))
    expect(panel).toEqual(modelSolids(placeElement(empty, 'c', 'base-end-panel', { x: 0, y: 0 })))
    for (const kind of ['range', 'fridge'] as const) expect(modelSolids(placeElement(empty, 'c', kind, { x: 0, y: 0 })).map((s) => s.color)).not.toContain(lookColor('Natural', ''))
  })
})
