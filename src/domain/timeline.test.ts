import { describe, expect, it } from 'vitest'
import { createProject, type ProjectDocument } from './project.ts'
import { purchases } from './purchases.ts'
import { addPunchItem, addTask, type TaskOverride } from './tasks.ts'
import { timeline } from './timeline.ts'

const project = (tasks: Record<string, Partial<TaskOverride>>, more: Partial<ProjectDocument> = {}): ProjectDocument => ({
  ...Object.entries(tasks).reduce((d, [name, t]) => addTask(d, name, { name, trade: 'demo', phase: 'demo', ...t }), createProject('p', 'k')),
  ...more,
})
// Each bar as "name: days from the first day shown + days long", under its Phase.
const bars = (doc: ProjectDocument, today = '2020-01-01') =>
  timeline(doc, today).phases.map(({ phase, bars }) => [phase, ...bars.map((b) => `${b.task.name}: ${b.at}+${b.days}`)])

// 2027-01-04 is a Monday.
describe('the bars', () => {
  it('run from start to end, both days included, from the Monday of the first week', () => {
    const doc = project({ Demo: { start: '2027-01-06', end: '2027-01-08' } })
    expect(bars(doc)).toEqual([['demo', 'Demo: 2+3']])
    expect(timeline(doc, '').from).toBe('2027-01-04')
    expect(timeline(doc, '').to).toBe('2027-01-10')
  })

  it('are one day long for a Task with only one date, and span both dates if they are the wrong way round', () => {
    expect(bars(project({ Starts: { start: '2027-01-05' }, Ends: { end: '2027-01-09' }, Back: { start: '2027-01-08', end: '2027-01-06' } }))).toEqual([['demo', 'Starts: 1+1', 'Back: 2+3', 'Ends: 5+1']])
  })

  it('are in Phase order, then by planned start, and leave out Tasks with no dates, which are listed apart', () => {
    const doc = project({ Paint: { phase: 'finish', start: '2027-01-04' }, Later: { start: '2027-01-13' }, Sometime: {}, Sooner: { start: '2027-01-12' } })
    expect(bars(doc)).toEqual([['demo', 'Sooner: 8+1', 'Later: 9+1'], ['finish', 'Paint: 0+1']])
    expect(timeline(doc, '').undated.map((t) => t.name)).toEqual(['Sometime'])
  })

  it('are only for the Tasks asked for', () => {
    const doc = project({ A: { start: '2027-01-04' }, B: { start: '2027-02-04' }, C: {} })
    const shown = timeline(doc, '', (id) => id === 'manual:B')
    expect(shown.phases.flatMap((p) => p.bars.map((b) => b.task.name))).toEqual(['B'])
    expect([shown.from, shown.undated]).toEqual(['2027-02-01', []])
  })

  it('are counted in whole days over a change of clocks and a new year', () => {
    expect(bars(project({ A: { start: '2026-12-30', end: '2027-03-31' } }))).toEqual([['demo', 'A: 2+92']])
  })
})

describe('the markers', () => {
  it('put a line at each Monday', () => {
    expect(timeline(project({ A: { start: '2026-12-30', end: '2027-01-12' } }), '').weeks).toEqual([{ date: '2026-12-28', at: 0 }, { date: '2027-01-04', at: 7 }, { date: '2027-01-11', at: 14 }])
  })

  it('mark today only within the days shown', () => {
    const doc = project({ A: { start: '2027-01-06' } })
    const today = (d: string) => timeline(doc, d).today
    expect(['2027-01-03', '2027-01-04', '2027-01-10', '2027-01-11'].map(today)).toEqual([undefined, 0, 6, undefined])
  })

  it('put each Purchase on the date it is expected, in date order, making room for it', () => {
    const doc = project({ A: { start: '2027-01-06' } }, {
      selections: [{ id: 'paint', name: 'Paint', options: [] }, { id: 'knobs', name: 'Knobs', options: [] }, { id: 'tile', name: 'Tile', options: [] }],
    })
    const ids = purchases(doc).map((p) => p.id)
    const dated = { ...doc, purchaseDetails: { [ids[0]]: { expected: '2027-01-20' }, [ids[1]]: { status: 'ordered' as const, ordered: '2026-12-29', leadTime: 2 } } }
    const { from, to, deliveries } = timeline(dated, '')
    expect(deliveries.map((d) => [d.purchase.name, d.date, d.at])).toEqual([['Knobs', '2026-12-31', 3], ['Paint', '2027-01-20', 23]])
    expect([from, to]).toEqual(['2026-12-28', '2027-01-24'])
  })
})

it('has no bars when no Task has a date a calendar can hold, whatever is being delivered', () => {
  const doc = project({ A: {}, B: { start: 'soon' } }, { selections: [{ id: 'paint', name: 'Paint', options: [] }] })
  const t = timeline({ ...doc, purchaseDetails: { [purchases(doc)[0].id]: { expected: '2027-01-20' } } }, '2027-01-20')
  expect([t.phases, t.undated.map((x) => x.name)]).toEqual([[], ['A', 'B']])
})

it('leaves out Punch Items, and the days only they have', () => {
  const doc = addPunchItem(project({ Demo: { start: '2027-01-06' } }), 'p', { name: 'Caulk', trade: 'painter', end: '2027-06-01' })
  const undated = addPunchItem(doc, 'q', { name: 'Filler', trade: 'painter' })
  expect(timeline(undated, '')).toEqual(timeline(project({ Demo: { start: '2027-01-06' } }), ''))
})

it('stays a size a browser can draw when a year is mistyped', () => {
  const { weeks } = timeline(project({ A: { start: '0207-01-04', end: '2027-01-08' } }), '')
  expect(weeks.length).toBeLessThan(500)
})
