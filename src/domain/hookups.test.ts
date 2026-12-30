import { describe, expect, it } from 'vitest'
import { hookupNote } from '../wording.ts'
import { needsAttention } from './attention.ts'
import { changes, drawnPlan } from './changes.ts'
import { acceptHookup, acceptedHookups, hookupWarnings } from './hookups.ts'
import {
  createProject, deleteElement, drawWall, duplicateElement, editPlan, joinWalls, linkUtilityPoint, moveElement, placeElement, proposedPlan, replaceElement, restoreElement, setBoxName, setHookups, setUtilityPoint, USUAL_HOOKUPS, wallJoins,
  type ApplianceKind, type FixtureKind, type Hookups, type Plan, type ProjectDocument, type UtilityKind, type UtilitySettings,
} from './project.ts'
import { checkProject } from './projectFile.ts'
import { editPurchase } from './purchases.ts'
import { editTask, tasks } from './tasks.ts'

const IN = 16
const at = { x: 0, y: 0 }
// A plan with one item, what it takes, and a Utility Point linked to it for each of `points`.
type Linked = [UtilityKind, UtilitySettings?][]
const place = (kind: ApplianceKind | FixtureKind, takes: Hookups, points: Linked) => (p: Plan) =>
  points.reduce((plan, [kind, circuit = {}], i) => linkUtilityPoint(setUtilityPoint(placeElement(plan, `u${i}`, kind, at), `u${i}`, circuit), `u${i}`, 'item'), setHookups(placeElement(p, 'item', kind, at), 'item', takes))
const project = (kind: ApplianceKind | FixtureKind, takes: Hookups, ...points: Linked) => editPlan(createProject('p', 'k'), 'existing', place(kind, takes, points))
const said = (doc: ProjectDocument) => hookupWarnings(doc).map((w) => hookupNote(proposedPlan(doc), w).text)
const outlet = (volts?: number, amps?: number): Linked[number] => ['outlet', { volts, amps }]
const RANGE = { volts: 240, amps: 40 }

describe('a circuit', () => {
  it('needs an outlet of the same volts and at least the amps', () => {
    expect(said(project('range', RANGE, outlet(120, 20)))).toEqual(['Range takes 240 V 40 A, but its outlet is 120 V 20 A.'])
    expect(said(project('range', RANGE, outlet(240, 30)))).toEqual(['Range takes 240 V 40 A, but its outlet is 240 V 30 A.'])
    expect(said(project('range', RANGE, outlet(240, 40)))).toEqual([])
    expect(said(project('range', RANGE, outlet(240, 50)))).toEqual([])
  })

  it('takes nominal volts of one family as the same', () => {
    const met = (takes: number, is: number) => !said(project('range', { volts: takes }, outlet(is, 20))).length
    for (const family of [[110, 115, 120, 125], [220, 230, 240, 250], [208]]) for (const a of family) {
      for (const b of [110, 115, 120, 125, 208, 220, 230, 240, 250, 277]) expect(met(a, b), `${a} by ${b}`).toBe(family.includes(b))
    }
    expect(met(277, 277)).toBe(true)
  })

  it('is met by any one of several outlets, and says them all if by none', () => {
    expect(said(project('range', RANGE, outlet(120, 20), outlet(240, 50)))).toEqual([])
    expect(said(project('range', RANGE, outlet(240, 30), outlet(120, 50)))).toEqual(['Range takes 240 V 40 A, but its outlets are 240 V 30 A and 120 V 50 A.'])
  })

  it('is not met by blank volts or amps, and says which are not known', () => {
    expect(said(project('range', RANGE, outlet(240)))).toEqual(['Range takes 240 V 40 A, but its outlet is 240 V with unknown amps.'])
    expect(said(project('range', RANGE, outlet(undefined, 40)))).toEqual(['Range takes 240 V 40 A, but its outlet is 40 A with unknown volts.'])
    expect(said(project('range', RANGE, outlet()))).toEqual(['Range takes 240 V 40 A, but its outlet is of unknown volts and amps.'])
  })

  it('with only volts or only amps is checked on that alone', () => {
    expect(said(project('range', { volts: 240 }, outlet(240)))).toEqual([])
    expect(said(project('range', { amps: 40 }, outlet(undefined, 40)))).toEqual([])
    expect(said(project('range', { volts: 240 }, outlet(120)))).toEqual(['Range takes 240 V, but its outlet is 120 V.'])
    expect(said(project('range', { amps: 40 }, outlet(240)))).toEqual(['Range takes 40 A, but its outlet is 240 V with unknown amps.'])
  })

  it('is not met by a switch or light, or by nothing', () => {
    const circuit = { volts: 120, amps: 15 }
    expect(said(project('hood', circuit, ['switch', circuit], ['light', circuit]))).toEqual(['Hood takes 120 V 15 A, but is linked only to a switch and a light.'])
    expect(said(project('hood', circuit))).toEqual(['Hood takes 120 V 15 A, but no Utility Point is linked to it.'])
  })
})

describe('any other Hookup', () => {
  it.each([['gas', 'gas'], ['water-supply', 'a water supply'], ['drain', 'a drain'], ['exhaust-vent', 'an exhaust vent']] as const)('%s needs a linked Utility Point of its kind', (kind, words) => {
    expect(said(project('dishwasher', { [kind]: true }))).toEqual([`Dishwasher takes ${words}, but no Utility Point is linked to it.`])
    expect(said(project('dishwasher', { [kind]: true }, [kind]))).toEqual([])
  })

  it('of a hood is not an HVAC register', () => {
    expect(said(project('hood', { 'exhaust-vent': true }, ['hvac-register'], ['hvac-register']))).toEqual(['Hood takes an exhaust vent, but is linked only to an HVAC register.'])
  })

  it('can be shared', () => {
    const takes = { 'water-supply': true, drain: true } as const
    const doc = editPlan(project('sink', takes, ['water-supply'], ['drain']), 'existing', (p) =>
      ['u0', 'u1'].reduce((plan, u) => linkUtilityPoint(plan, u, 'dw'), setHookups(placeElement(p, 'dw', 'dishwasher', { x: 40 * IN, y: 0 }), 'dw', takes)))
    expect(said(doc)).toEqual([])
  })

  it('gives a warning each', () => {
    expect(hookupWarnings(project('fridge', { volts: 120, 'water-supply': true, drain: true })).map((w) => w.id)).toEqual(['hookup-circuit:item', 'hookup-water-supply:item', 'hookup-drain:item'])
  })
})

describe('Hookups', () => {
  it('are none until given, with no warnings, in new and old Projects alike', () => {
    const doc = checkProject(editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(p, 'item', 'range', at)))
    expect(doc.existingPlan.appliances[0].hookups).toBeUndefined()
    expect(hookupWarnings(doc)).toEqual([])
  })

  it('are only for Appliances and Fixtures, with positive volts and amps, and blank ones are cleared', () => {
    const plan = placeElement(project('range', RANGE).existingPlan, 'c', 'base-cabinet', { x: 900, y: 900 })
    expect(setHookups(plan, 'c', RANGE)).toBe(plan)
    for (const bad of [0, -1, NaN, Infinity]) expect(setHookups(plan, 'item', { volts: bad })).toBe(plan)
    expect(setHookups(plan, 'item', { ...RANGE, volts: undefined }).appliances[0].hookups).toEqual({ amps: 40 })
    expect(setHookups(plan, 'item', {}).appliances[0].hookups).toBeUndefined()
  })

  it('have usual ones by kind', () => {
    const usual = (kind: ApplianceKind | FixtureKind) => USUAL_HOOKUPS[kind]?.map((u) => u.hookups)
    expect(usual('range')).toEqual([{ volts: 240, amps: 40 }, { volts: 120, amps: 15, gas: true }])
    expect(usual('cooktop')).toEqual(usual('range'))
    expect(usual('wall-oven')).toEqual([{ volts: 240, amps: 30 }])
    expect(usual('fridge')).toEqual([{ volts: 120, amps: 15, 'water-supply': true }])
    expect(usual('dishwasher')).toEqual([{ volts: 120, amps: 15, 'water-supply': true, drain: true }])
    expect(usual('microwave')).toEqual([{ volts: 120, amps: 20 }])
    expect(usual('hood')).toEqual([{ volts: 120, amps: 15, 'exhaust-vent': true }])
    expect(usual('sink')).toEqual([{ 'water-supply': true, drain: true }])
    expect(usual('faucet')).toBeUndefined()
  })

  it('make no Change, and flag no done Task or ordered Purchase', () => {
    let doc = editPlan(project('sink', {}), 'proposed', (p) => placeElement(p, 'new', 'range', { x: 90 * IN, y: 0 }))
    doc = editPurchase(doc, 'add:new', { status: 'ordered' })
    for (const t of tasks(doc)) doc = editTask(doc, t.id, { status: 'done' })
    const after = editPlan(doc, 'proposed', (p) => setHookups(setHookups(p, 'new', { gas: true }), 'item', { drain: true }))
    expect(changes(after)).toEqual(changes(doc))
    expect(needsAttention(after).filter((p) => p.serious)).toEqual([])
    expect(needsAttention(after).filter((p) => p.why === 'hookup')).toEqual([
      { serious: false, on: 'plan', id: 'hookup-gas:new', why: 'hookup' }, { serious: false, on: 'plan', id: 'hookup-drain:item', why: 'hookup' },
    ])
  })

  it('are kept by a replacement and a duplicate', () => {
    const plan = project('range', RANGE).existingPlan
    expect(replaceElement(plan, 'item', 'new').appliances[0]).toMatchObject({ id: 'new', hookups: RANGE })
    expect(duplicateElement(plan, 'item', 'copy').appliances[1]).toMatchObject({ id: 'copy', hookups: RANGE })
  })

  it('carry from the Existing Plan into the Proposed Plan together, where it left them alone', () => {
    const GAS = { volts: 120, amps: 15, gas: true } as const
    const nowGas = (d: ProjectDocument) => proposedPlan(editPlan(d, 'existing', (p) => setHookups(p, 'item', GAS))).appliances[0].hookups
    const moved = editPlan(project('range', {}), 'proposed', (p) => moveElement(p, 'item', { x: 160, y: 0 }))
    const replaced = editPlan(project('range', {}), 'proposed', (p) => replaceElement(p, 'item', 'new'))
    expect(nowGas(moved)).toEqual(GAS)
    expect(nowGas(replaced)).toEqual(GAS)
    // An electric one there stays electric.
    expect(nowGas(editPlan(moved, 'proposed', (p) => setHookups(p, 'item', RANGE)))).toEqual(RANGE)
    expect(nowGas(editPlan(replaced, 'proposed', (p) => setHookups(p, 'new', RANGE)))).toEqual(RANGE)
  })

  it("don't stop what is on a Wall from being put back on it, or two Walls from being joined", () => {
    let doc = editPlan(createProject('p', 'k'), 'existing', (p) => placeElement(drawWall(drawWall(p, 'w', at, { x: 100 * IN, y: 0 }), 'w2', { x: 100 * IN, y: 0 }, { x: 200 * IN, y: 0 }), 'item', 'range', { x: 150 * IN, y: 15 * IN }))
    expect(doc.existingPlan.appliances[0].wall?.wallId).toBe('w2')
    const edited = editPlan(doc, 'proposed', (p) => setHookups(p, 'item', RANGE))
    expect(wallJoins(edited, 'w')).toEqual([{ end: 'end', otherId: 'w2' }])
    expect(proposedPlan(joinWalls(edited, 'w', 'end')).appliances[0].hookups).toEqual(RANGE)
    doc = editPlan(doc, 'proposed', (p) => setHookups(deleteElement(p, 'w2'), 'item', RANGE))
    doc = restoreElement(doc, 'w2')
    expect(changes(doc)).toEqual([])
    expect(proposedPlan(doc).appliances[0]).toMatchObject({ wall: { wallId: 'w2' }, hookups: RANGE })
  })

  it('are checked as a Project is read', () => {
    const doc = project('range', RANGE)
    expect(checkProject(doc).existingPlan.appliances[0].hookups).toEqual(RANGE)
    for (const hookups of [[], 'x', null, { volts: '240' }, { amps: 0 }, { gas: 'yes' }]) for (const group of ['appliances', 'fixtures'] as const)
      expect(() => checkProject({ ...doc, existingPlan: { ...doc.existingPlan, [group]: [{ ...doc.existingPlan.appliances[0], hookups }] } }), `${group} ${JSON.stringify(hookups)}`).toThrow('damaged')
  })
})

describe('a Hookup Warning', () => {
  const CIRCUIT = 'hookup-circuit:item'
  const doc = project('range', { ...RANGE, gas: true }, outlet(120, 20))
  const edit = (d: ProjectDocument, cmd: (p: Plan) => Plan) => editPlan(d, 'proposed', cmd)

  it('is on the Proposed Plan only, at its item', () => {
    expect(drawnPlan(doc, 'proposed').warnings.filter((w) => w.rule === 'hookup')).toMatchObject([{ id: CIRCUIT, at }, { id: 'hookup-gas:item', at }])
    expect(drawnPlan(doc, 'existing').warnings).toEqual([])
    expect(drawnPlan(doc, 'change-plan').warnings).toEqual([])
    const fixed = edit(doc, (p) => setUtilityPoint(p, 'u0', { volts: 240, amps: 50 }))
    expect(hookupWarnings(fixed).map((w) => w.id)).toEqual(['hookup-gas:item'])
  })

  it('can be accepted, one at a time, and that undone', () => {
    const accepted = acceptHookup(doc, CIRCUIT, true)
    expect(hookupWarnings(accepted).map((w) => w.id)).toEqual(['hookup-gas:item'])
    expect(acceptedHookups(accepted).map((w) => w.id)).toEqual([CIRCUIT])
    expect(needsAttention(accepted).filter((p) => p.why === 'hookup').map((p) => p.id)).toEqual(['hookup-gas:item'])
    expect(hookupWarnings(acceptHookup(accepted, CIRCUIT, false))).toEqual(hookupWarnings(doc))
    expect(acceptHookup(doc, 'hookup-drain:item', true)).toBe(doc)
  })

  it('returns if the Hookup or a linked circuit changes, but not for anything else', () => {
    const accepted = acceptHookup(doc, CIRCUIT, true)
    const isBack = (cmd: (p: Plan) => Plan) => hookupWarnings(edit(accepted, cmd)).some((w) => w.id === CIRCUIT)
    expect(isBack((p) => setHookups(p, 'item', { volts: 240, amps: 50, gas: true }))).toBe(true)
    expect(isBack((p) => setUtilityPoint(p, 'u0', { amps: 15 }))).toBe(true)
    expect(isBack((p) => setUtilityPoint(p, 'u0', { volts: undefined }))).toBe(true)
    expect(isBack((p) => linkUtilityPoint(p, 'u0', 'item', false))).toBe(true)
    expect(isBack((p) => linkUtilityPoint(setUtilityPoint(placeElement(p, 'o2', 'outlet', at), 'o2', { volts: 240, amps: 30 }), 'o2', 'item'))).toBe(true)
    expect(isBack((p) => moveElement(setBoxName(p, 'item', 'Stove'), 'item', { x: 160, y: 0 }))).toBe(false)
    expect(isBack((p) => setHookups(p, 'item', { ...RANGE, drain: true }))).toBe(false)
    expect(isBack((p) => linkUtilityPoint(placeElement(p, 'g', 'gas', at), 'g', 'item'))).toBe(false)
  })

  it('stays accepted in a file, and a damaged record is refused', () => {
    const accepted = acceptHookup(doc, CIRCUIT, true)
    expect(hookupWarnings(checkProject(JSON.parse(JSON.stringify(accepted))))).toEqual(hookupWarnings(accepted))
    expect(checkProject(doc)).not.toHaveProperty('acceptedHookups')
    for (const acceptedHookups of [[], { a: 40 }, { a: null }]) expect(() => checkProject({ ...doc, acceptedHookups })).toThrow('damaged')
  })
})
