import { describe, expect, it } from 'vitest'
import { changes } from './changes.ts'
import { createProject, drawCountertop, drawFlooring, drawSpace, drawWall, duplicateElement, editPlan, flipDoor, linkUtilityPoint, moveElement, placeElement, proposedPlan, replaceElement, setBoxCode, setBoxFinish, setBoxName, setBoxSize, setDoorType, setOpeningSize, setUtilityPoint, type BoxKind, type Plan } from './project.ts'
import { centeredWall } from './testWalls.ts'

const IN = 16
const empty = createProject('p', 'k').existingPlan
// A 160" Wall along the top of the plan, and whatever is placed below it backs onto it.
const walled = drawWall(empty, 'w1', { x: 0, y: 0 }, { x: 160 * IN, y: 0 })
const base = (plan: Plan, id: string, x: number) => placeElement(plan, id, 'base-cabinet', { x: x * IN, y: 20 * IN })
const xOf = (plan: Plan, id: string) => [...plan.cabinets, ...plan.appliances, ...plan.fixtures].find((b) => b.id === id)!.position.x / IN

describe('where a duplicate goes', () => {
  it('is against the right-hand end of the original, on the same Wall', () => {
    const plan = duplicateElement(base(walled, 'a', 60), 'a', 'b')
    expect(plan.cabinets).toHaveLength(2)
    expect(xOf(plan, 'b')).toBe(84)
    expect(plan.cabinets[1]).toMatchObject({ id: 'b', angle: 0, wall: { wallId: 'w1', side: 1 } })
  })

  it('is on the right at any width and angle', () => {
    for (const width of [383, 384, 385, 399, 401]) {
      const wide = duplicateElement(setBoxSize(base(walled, 'a', 60), 'a', { width }), 'a', 'b')
      expect(wide.cabinets[1].wall!.along - wide.cabinets[0].wall!.along).toBe(width)
      for (const angle of [0, 37, 180, 213]) {
        const free = duplicateElement(setBoxSize(placeElement(empty, 'a', 'island', { x: 0, y: 0 }), 'a', { width, angle }), 'a', 'b')
        const [{ position: a }, { position: b }] = free.cabinets
        const rad = (angle * Math.PI) / 180
        expect(Math.abs((b.x - a.x) * Math.cos(rad) + (b.y - a.y) * Math.sin(rad) - width)).toBeLessThan(1)
      }
    }
  })

  it('is against the left-hand end when the right is taken or past the end of the Wall', () => {
    expect(xOf(duplicateElement(base(base(walled, 'a', 60), 'r', 84), 'a', 'b'), 'b')).toBe(36)
    expect(xOf(duplicateElement(base(walled, 'a', 148), 'a', 'b'), 'b')).toBe(124)
  })

  it('is on the right of someone facing it, whichever side of the Wall it is on', () => {
    const below = placeElement(walled, 'a', 'base-cabinet', { x: 60 * IN, y: -20 * IN })
    expect(xOf(duplicateElement(below, 'a', 'b'), 'b')).toBe(36)
    expect(xOf(duplicateElement(base(below, 'other face', 36), 'a', 'b'), 'b')).toBe(36)
    // here the Wall's start, at x 0, is the end its right runs out at
    expect(xOf(duplicateElement(placeElement(walled, 'a', 'base-cabinet', { x: 12 * IN, y: -20 * IN }), 'a', 'b'), 'b')).toBe(36)
  })

  it('is in the nearest gap wide enough when both ends are taken', () => {
    // 60 to 96 is full on the right, then a 12" gap; on the left 24 to 60, then 0 to 24 is free
    const run = [['l', 36], ['r', 84], ['r2', 120]].reduce((p, [id, x]) => base(p, id as string, x as number), base(walled, 'a', 60))
    expect(xOf(duplicateElement(run, 'a', 'b'), 'b')).toBe(12)
    expect(xOf(duplicateElement(base(run, 'l2', 12), 'a', 'b'), 'b')).toBe(144)
  })

  it('leaves the plan as it was when the Wall is full', () => {
    const short = base(drawWall(empty, 'w1', { x: 0, y: 0 }, { x: 40 * IN, y: 0 }), 'a', 12)
    expect(duplicateElement(short, 'a', 'b')).toBe(short)
  })

  it('stops at a Wall that meets the end of its own, and at a Cabinet round the corner', () => {
    const corner = centeredWall(walled, 'w2', { x: 160 * IN, y: 0 }, { x: 160 * IN, y: 100 * IN })
    const last = placeElement(corner, 'a', 'base-cabinet', { x: 145 * IN, y: 10 * IN })
    expect(xOf(duplicateElement(last, 'a', 'b'), 'b')).toBe(121)
    const round = placeElement(corner, 'side', 'base-cabinet', { x: 150 * IN, y: 14 * IN })
    expect(round.cabinets[0].wall!.wallId).toBe('w2')
    expect(xOf(duplicateElement(base(round, 'a', 115), 'a', 'b'), 'b')).toBe(91)
  })

  it('stops at a Wall that comes off the middle of its own', () => {
    const tee = drawWall(walled, 'w2', { x: 80 * IN, y: 0 }, { x: 80 * IN, y: 60 * IN })
    const plan = duplicateElement(base(base(tee, 'a', 60), 'l', 36), 'a', 'b')
    expect(xOf(plan, 'b')).toBe(12)
  })

  it('is not in a Wall or beyond it, for a sink as for a Cabinet', () => {
    const room = drawWall(empty, 'w1', { x: 0, y: 0 }, { x: 0, y: 100 * IN })
    const sinks = placeElement(placeElement(room, 'a', 'sink', { x: 30 * IN, y: 50 * IN }), 'r', 'sink', { x: 70 * IN, y: 50 * IN })
    expect(xOf(duplicateElement(sinks, 'a', 'b'), 'b')).toBe(103)
  })

  it('builds out a run without overlaps, on a Wall at any angle and free-standing', () => {
    for (const angle of [0, 37, 90, 180, 213]) {
      const rad = (angle * Math.PI) / 180
      const at = (along: number, out: number) => ({ x: Math.round((along * Math.cos(rad) - out * Math.sin(rad)) * IN), y: Math.round((along * Math.sin(rad) + out * Math.cos(rad)) * IN) })
      const wall = drawWall(empty, 'w1', { x: 0, y: 0 }, at(150, 0))
      const free = setBoxSize(placeElement(empty, 'c0', 'island', { x: 0, y: 0 }), 'c0', { angle })
      for (const [start, fits] of [[placeElement(wall, 'c0', 'base-cabinet', at(70, 16)), 5], [free, 9]] as const) {
        let plan: Plan = start
        for (let i = 1; i <= 8; i++) plan = duplicateElement(plan, 'c0', `c${i}`)
        expect(plan.cabinets).toHaveLength(fits)
        const { width } = plan.cabinets[0]
        for (const [i, a] of plan.cabinets.entries())
          for (const b of plan.cabinets.slice(i + 1)) expect(Math.hypot(a.position.x - b.position.x, a.position.y - b.position.y)).toBeGreaterThan(width - 2)
      }
    }
  })
})

describe('what keeps a duplicate out', () => {
  const two = (kind: BoxKind, other: BoxKind) => {
    const plan = placeElement(placeElement(walled, 'a', kind, { x: 60 * IN, y: 20 * IN }), 'o', other, { x: 100 * IN, y: 20 * IN })
    const [a, o] = [xOf(plan, 'a'), xOf(plan, 'o')]
    const right = duplicateElement(moveElement(plan, 'o', { x: (a + 30 - o) * IN, y: 0 }), 'a', 'b')
    return xOf(right, 'b') < a
  }

  it('is what stands at the same height', () => {
    expect(two('base-cabinet', 'tall-cabinet')).toBe(true)
    expect(two('wall-cabinet', 'tall-cabinet')).toBe(true)
    expect(two('base-cabinet', 'wall-cabinet')).toBe(false)
    expect(two('wall-cabinet', 'base-cabinet')).toBe(false)
  })

  it('is, for what sits in a Countertop, only what else does', () => {
    expect(two('sink', 'base-cabinet')).toBe(false)
    expect(two('base-cabinet', 'sink')).toBe(false)
    expect(two('sink', 'cooktop')).toBe(true)
    expect(two('sink', 'faucet')).toBe(false)
  })

  it('is no door or window', () => {
    const plan = placeElement(base(walled, 'a', 60), 'd', 'door', { x: 90 * IN, y: 0 })
    expect(xOf(duplicateElement(plan, 'a', 'b'), 'b')).toBe(84)
  })
})

describe('a duplicate of an Opening', () => {
  const opening = (plan: Plan, id: string, kind: 'door' | 'window' | 'cased-opening', offset: number, width: number) => {
    const sized = setOpeningSize(placeElement(plan, id, kind, { x: 80 * IN, y: 0 }), id, { width: width * IN })
    return moveElement(sized, id, { x: (offset - sized.openings.at(-1)!.offset / IN) * IN, y: 0 })
  }
  const copyOf = (plan: Plan) => duplicateElement(plan, 'a', 'b').openings.find((o) => o.id === 'b')
  const offsetOf = (plan: Plan) => copyOf(plan)!.offset / IN

  it('goes further along its Wall, or else back along it, or else in the nearest stretch it fits', () => {
    const door = opening(walled, 'a', 'door', 60, 30)
    expect(offsetOf(door)).toBe(90)
    const right = opening(door, 'r', 'window', 100, 20)
    expect(offsetOf(right)).toBe(30)
    expect(offsetOf(opening(right, 'l', 'window', 40, 10))).toBe(10) // nearer than 120, past the window
  })

  it('keeps its width, so with no stretch as wide the plan is left as it was', () => {
    const plan = opening(opening(walled, 'a', 'cased-opening', 60, 60), 'r', 'window', 125, 20)
    expect(copyOf(plan)).toMatchObject({ offset: 0, width: 60 * IN })
    const full = opening(plan, 'l', 'window', 20, 20)
    expect(duplicateElement(full, 'a', 'b')).toBe(full)
  })

  it('stays clear of a Wall that meets the end of its own', () => {
    const corner = centeredWall(walled, 'w2', { x: 160 * IN, y: 0 }, { x: 160 * IN, y: 100 * IN })
    expect(offsetOf(opening(corner, 'a', 'door', 100, 30))).toBe(70)
  })

  it('has its size and the way it opens, and is not kept out by a Cabinet', () => {
    const door = flipDoor(flipDoor(setDoorType(opening(base(walled, 'c', 100), 'a', 'door', 60, 30), 'a', 'barn'), 'a', 'hinge'), 'a', 'side')
    const { id: _, offset: __, ...same } = door.openings[0]
    expect(same).toMatchObject({ doorType: 'barn', hinge: 'end', side: -1 })
    expect(copyOf(door)).toEqual({ ...same, id: 'b', offset: 90 * IN })
  })
})

describe('a duplicate of a Utility Point', () => {
  const outlet = (plan: Plan, id: string, x: number, y = 0) => placeElement(plan, id, 'outlet', { x: x * IN, y: y * IN })
  const copyOf = (plan: Plan) => duplicateElement(plan, 'a', 'b').utilityPoints.at(-1)!

  it('is 6" to the right, or at the next 6" step with no Utility Point there', () => {
    expect(copyOf(outlet(walled, 'a', 10)).position).toEqual({ x: 16 * IN, y: 0 })
    expect(copyOf(outlet(outlet(outlet(walled, 'a', 10), 'o', 16), 'p', 23)).position).toEqual({ x: 28 * IN, y: 0 })
    expect(copyOf(outlet(outlet(walled, 'a', 10), 'o', 16, 6)).position).toEqual({ x: 16 * IN, y: 0 })
  })

  it('has its height, volts and amps, but serves nothing', () => {
    const set = setUtilityPoint(outlet(placeElement(walled, 'f', 'fridge', { x: 60 * IN, y: 20 * IN }), 'a', 60), 'a', { height: 20 * IN, volts: 240, amps: 50 })
    const b = copyOf(linkUtilityPoint(set, 'a', 'f'))
    expect(b).toEqual({ id: 'b', kind: 'outlet', position: { x: 66 * IN, y: 0 }, height: 20 * IN, volts: 240, amps: 50 })
  })
})

describe('what a duplicate is', () => {
  it('has all the original has but its name', () => {
    const sized = setBoxFinish(setBoxCode(setBoxSize(base(walled, 'a', 60), 'a', { width: 30 * IN, height: 30 * IN, elevation: 4 * IN }), 'a', 'B30'), 'a', 'oak')
    const [a, b] = duplicateElement(setBoxName(sized, 'a', 'Pantry left'), 'a', 'b').cabinets
    expect(a.name).toBe('Pantry left')
    expect(b).not.toHaveProperty('name')
    expect(b).toMatchObject({ kind: 'base-cabinet', width: 30 * IN, depth: 24 * IN, height: 30 * IN, elevation: 4 * IN, code: 'B30', finish: 'oak' })
  })

  it('leaves the Utility Points with the original', () => {
    const sink = placeElement(placeElement(empty, 's', 'sink', { x: 0, y: 0 }), 'u', 'drain', { x: 0, y: 0 })
    const linked = linkUtilityPoint(sink, 'u', 's')
    expect(duplicateElement(linked, 's', 's2').utilityPoints).toEqual(linked.utilityPoints)
  })

  const doc = editPlan(createProject('p', 'k'), 'existing', () => base(walled, 'a', 60))
  const duplicate = (id: string) => (p: Plan) => duplicateElement(p, id, 'b')

  it('is a Correction on the Existing Plan, reaching a Proposed Plan with Changes of its own', () => {
    const drafted = editPlan(doc, 'proposed', (p) => base(p, 'new', 140))
    const corrected = editPlan(drafted, 'existing', duplicate('a'))
    expect(proposedPlan(corrected).cabinets.map((c) => c.id).sort()).toEqual(['a', 'b', 'new'])
    expect(changes(corrected).map((c) => c.kind)).toEqual(['add'])
  })

  it('is one Add on the Proposed Plan, even of a replacement', () => {
    expect(changes(editPlan(doc, 'proposed', duplicate('a'))).map((c) => c.kind)).toEqual(['add'])
    const replaced = editPlan(doc, 'proposed', (p) => replaceElement(p, 'a', 'a2'))
    expect(changes(editPlan(replaced, 'proposed', duplicate('a2'))).map((c) => c.kind).sort()).toEqual(['add', 'replace'])
  })

  it('is a Correction or an Add for an Opening and a Utility Point too', () => {
    const fitted = editPlan(doc, 'existing', (p) => placeElement(placeElement(p, 'd', 'door', { x: 60 * IN, y: 0 }), 'u', 'outlet', { x: 10 * IN, y: 0 }))
    for (const id of ['d', 'u']) {
      expect(changes(editPlan(fitted, 'existing', duplicate(id)))).toEqual([])
      expect(changes(editPlan(fitted, 'proposed', duplicate(id))).map((c) => c.kind)).toEqual(['add'])
      const replaced = editPlan(fitted, 'proposed', (p) => replaceElement(p, id, 'new'))
      expect(changes(editPlan(replaced, 'proposed', duplicate('new'))).map((c) => c.kind).sort()).toEqual(['add', 'replace'])
    }
  })

  it('is never made of a Wall, Countertop, Flooring or Space', () => {
    const square = [{ x: 0, y: 0 }, { x: 100 * IN, y: 0 }, { x: 100 * IN, y: 60 * IN }]
    const plan = drawSpace(drawFlooring(drawCountertop(base(walled, 'a', 60), 't', [...square, { x: 0, y: 60 * IN }]), 'f', square, 'oak'), 's', square, 'Kitchen')
    expect([plan.countertops, plan.flooring, plan.spaces].map((l) => l.length)).toEqual([1, 1, 1])
    for (const id of ['w1', 't', 'f', 's', 'nothing']) expect(duplicateElement(plan, id, 'b')).toBe(plan)
  })
})
