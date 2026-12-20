import { describe, expect, it } from 'vitest'
import { FOOT } from './length.ts'
import { createProject, drawSpace, drawWall, placeElement } from './project.ts'
import { printLayout } from './print.ts'

// A rectangle of Walls, w by h feet, from the origin.
const room = (w: number, h: number) => {
  const c = [{ x: 0, y: 0 }, { x: w * FOOT, y: 0 }, { x: w * FOOT, y: h * FOOT }, { x: 0, y: h * FOOT }]
  return c.reduce((d, p, i) => drawWall(d, `w${i}`, p, c[(i + 1) % 4]), createProject('p', 'k')).existingPlan
}

describe('printLayout', () => {
  it('prints a 20 by 12 foot kitchen at 1/4" = 1\', framed with 2 feet to spare', () => {
    expect(printLayout(room(20, 12))).toEqual({
      view: { x: -2 * FOOT, y: -2 * FOOT, w: 24 * FOOT, h: 16 * FOOT },
      scale: { label: `1/4" = 1'-0"`, inchesPerFoot: 0.25 },
      orientation: 'landscape',
      paper: { w: 6, h: 4 },
    })
  })

  it('keeps half an inch of paper round the plan for its dimensions, at any scale', () => {
    const { view, scale, paper } = printLayout(room(60, 20))
    expect(scale.label).toBe(`1/8" = 1'-0"`)
    expect(view).toEqual({ x: -4 * FOOT, y: -4 * FOOT, w: 68 * FOOT, h: 28 * FOOT })
    expect(paper).toEqual({ w: 8.5, h: 3.5 })
  })

  it('drops to the largest scale that still fits the page', () => {
    expect(printLayout(room(60, 20)).scale.label).toBe(`1/8" = 1'-0"`)
    expect(printLayout(room(8, 6)).scale.label).toBe(`1/2" = 1'-0"`)
  })

  it('takes in whatever is drawn outside the Walls', () => {
    const doc = { ...createProject('p', 'k'), existingPlan: room(20, 12) }
    const plan = drawSpace(placeElement(doc, 'u', 'outlet', { x: 30 * FOOT, y: 6 * FOOT }), 's', [{ x: 0, y: 0 }, { x: 0, y: -10 * FOOT }, { x: 5 * FOOT, y: 0 }], 'Pantry').existingPlan
    expect(printLayout(plan).view).toEqual({ x: -4 * FOOT, y: -14 * FOOT, w: 38 * FOOT, h: 30 * FOOT }) // at 1/8", 4 feet to spare
  })

  it('prints an empty plan as the 30 by 20 foot sheet the editor opens on', () => {
    expect(printLayout(createProject('p', 'k').existingPlan)).toEqual({
      view: { x: 0, y: 0, w: 30 * FOOT, h: 20 * FOOT },
      scale: { label: `1/4" = 1'-0"`, inchesPerFoot: 0.25 },
      orientation: 'landscape',
      paper: { w: 7.5, h: 5 },
    })
  })

  it('turns to portrait when a tall plan prints larger that way', () => {
    const { scale, orientation } = printLayout(room(12, 30))
    expect(orientation).toBe('portrait')
    expect(scale.label).toBe(`1/4" = 1'-0"`)
  })

  it('stays landscape when both ways print at the same scale', () => {
    expect(printLayout(room(20, 12)).orientation).toBe('landscape')
  })
})
