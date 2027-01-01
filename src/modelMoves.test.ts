import { expect, it } from 'vitest'
import { advance, toggle, type Moving } from './modelMoves.ts'

// A pair of doors with two trays behind them, and a drawer above.
const cabinet = () => new Map<string, Moving>([
  ['left', { at: 0, to: 0 }], ['right', { at: 0, to: 0 }], ['drawer', { at: 0, to: 0 }],
  ['low', { at: 0, to: 0, behind: ['left', 'right'] }], ['high', { at: 0, to: 0, behind: ['left', 'right'] }],
])
const click = (all: Map<string, Moving>, ...ids: string[]) => ids.forEach((id) => toggle(all, id))
const settle = (all: Map<string, Moving>) => { while (advance(all, 1)); }
const open = (all: Map<string, Moving>) => [...all].filter(([, m]) => m.at).map(([id]) => id)

// Steps it until nothing moves, making sure no tray is ever out past a door that isn't fully open.
function play(all: Map<string, Moving>) {
  for (let i = 0, more = true; more; i++) {
    more = advance(all, 0.15)
    for (const m of all.values()) if (m.at) for (const id of m.behind ?? []) expect(all.get(id)!.at).toBe(1)
    expect(i).toBeLessThan(50)
  }
}

it('slides a tray only while every door in front of it is open', () => {
  const all = cabinet()
  click(all, 'low')
  settle(all)
  expect(open(all)).toEqual([])
  click(all, 'left', 'low')
  settle(all)
  expect(open(all)).toEqual(['left'])
  click(all, 'right', 'low') // while the door is still opening: it waits for it
  play(all)
  expect(open(all)).toEqual(['left', 'right', 'low'])
  click(all, 'high')
  click(all, 'low')
  play(all)
  expect(open(all)).toEqual(['left', 'right', 'high'])
})

it('slides in the trays that are out before a door in front of them closes, and leaves the other door', () => {
  const all = cabinet()
  click(all, 'drawer', 'left', 'right', 'low', 'high')
  play(all)
  click(all, 'right')
  advance(all, 0.5)
  expect([all.get('right')!.at, all.get('low')!.at]).toEqual([1, 0.5])
  play(all)
  expect(open(all)).toEqual(['left', 'drawer'])
})

it('opens a door again that was waiting to close, its trays still sliding in', () => {
  const all = cabinet()
  click(all, 'left', 'right', 'low')
  play(all)
  click(all, 'left')
  advance(all, 0.5)
  click(all, 'low') // no use while the door is to close
  click(all, 'left')
  play(all)
  expect(open(all)).toEqual(['left', 'right'])
})
