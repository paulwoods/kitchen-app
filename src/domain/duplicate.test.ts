import { describe, expect, it } from 'vitest'
import { changes } from './changes.ts'
import { createProject, drawCountertop, drawFlooring, drawSpace, drawWall, duplicateElement, editPlan, linkUtilityPoint, moveElement, placeElement, proposedPlan, replaceElement, setBoxCode, setBoxFinish, setBoxName, setBoxSize, type BoxKind, type Plan } from './project.ts'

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
    const corner = drawWall(walled, 'w2', { x: 160 * IN, y: 0 }, { x: 160 * IN, y: 100 * IN })
    const last = placeElement(corner, 'a', 'base-cabinet', { x: 145 * IN, y: 10 * IN })
    expect(xOf(duplicateElement(last, 'a', 'b'), 'b')).toBe(121)
    const round = placeElement(corner, 'side', 'base-cabinet', { x: 150 * IN, y: 14 * IN })
    expect(round.cabinets[0].wall!.wallId).toBe('w2')
    expect(xOf(duplicateElement(base(round, 'a', 115), 'a', 'b'), 'b')).toBe(91)
  })

  it('steps over a Wall that comes off the middle of its own', () => {
    const tee = drawWall(walled, 'w2', { x: 80 * IN, y: 0 }, { x: 80 * IN, y: 60 * IN })
    const plan = duplicateElement(base(base(tee, 'a', 60), 'l', 36), 'a', 'b')
    expect(xOf(plan, 'b')).toBe(94.25) // the Wall is 4 1/2" thick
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

  it('is never made of a Wall, Countertop, Flooring or Space', () => {
    const square = [{ x: 0, y: 0 }, { x: 100 * IN, y: 0 }, { x: 100 * IN, y: 60 * IN }]
    const plan = drawSpace(drawFlooring(drawCountertop(base(walled, 'a', 60), 't', [...square, { x: 0, y: 60 * IN }]), 'f', square, 'oak'), 's', square, 'Kitchen')
    expect([plan.countertops, plan.flooring, plan.spaces].map((l) => l.length)).toEqual([1, 1, 1])
    for (const id of ['w1', 't', 'f', 's', 'nothing']) expect(duplicateElement(plan, id, 'b')).toBe(plan)
  })
})
