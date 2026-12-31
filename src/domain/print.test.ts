import { describe, expect, it } from 'vitest'
import { FOOT } from './length.ts'
import { createProject, drawFlooring, drawSpace, placeElement } from './project.ts'
import { centeredWall } from './testWalls.ts'
import { elevationLayout, fittedView, printLayout } from './print.ts'

// A rectangle of Walls, w by h feet, from the origin.
const room = (w: number, h: number) => {
  const c = [{ x: 0, y: 0 }, { x: w * FOOT, y: 0 }, { x: w * FOOT, y: h * FOOT }, { x: 0, y: h * FOOT }]
  return c.reduce((plan, p, i) => centeredWall(plan, `w${i}`, p, c[(i + 1) % 4]), createProject('p', 'k').existingPlan)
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
    const plan = drawSpace(placeElement(room(20, 12), 'u', 'outlet', { x: 30 * FOOT, y: 6 * FOOT }), 's', [{ x: 0, y: 0 }, { x: 0, y: -10 * FOOT }, { x: 5 * FOOT, y: 0 }], 'Pantry')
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

// What is written on an Elevation `w` by `h` feet over all, with these lines in its list.
const written = (w: number, h: number, list: string[] = []) => ({ extent: { left: -FOOT, right: (w - 1) * FOOT, bottom: -FOOT, top: (h - 1) * FOOT }, numbers: list.map((says) => ({ says })) })

describe('elevationLayout', () => {
  it('prints all of an Elevation, dimensions too, at the largest scale that fits, on the page turned the way that allows it', () => {
    expect(elevationLayout(written(18, 11))).toEqual({
      view: { x: -FOOT, y: -10 * FOOT, w: 18 * FOOT, h: 11 * FOOT }, // y runs down from the floor
      scale: { label: `1/2" = 1'-0"`, inchesPerFoot: 0.5 },
      orientation: 'landscape',
      paper: { w: 9, h: 5.5 },
    })
    expect(elevationLayout(written(14, 15))).toMatchObject({ orientation: 'portrait', paper: { w: 7, h: 7.5 } })
    expect(elevationLayout(written(22, 11))).toMatchObject({ orientation: 'landscape', scale: { label: `1/4" = 1'-0"` } })
  })

  it('leaves room below for the list, by how many lines it takes', () => {
    const short = Array.from({ length: 4 }, () => 'Outlet 42" from left, 44" up')
    const long = short.map((says) => `${'A sink with a very long name '.repeat(5)}${says}`)
    expect(elevationLayout(written(18, 11, short)).scale.inchesPerFoot).toBe(0.5)
    expect(elevationLayout(written(18, 11, long)).scale.inchesPerFoot).toBe(0.25)
    expect(elevationLayout(written(14, 11, long))).toMatchObject({ orientation: 'portrait', scale: { inchesPerFoot: 0.5 } })
  })
})

it('fits a Measurement that reaches past the items, on paper and on screen', () => {
  const ends = [{ x: 2 * FOOT, y: 2 * FOOT }, { x: 26 * FOOT, y: 6 * FOOT }]
  expect(printLayout(room(20, 12), undefined, ends).view).toEqual({ x: -2 * FOOT, y: -2 * FOOT, w: 30 * FOOT, h: 16 * FOOT })
  expect(fittedView(room(20, 12), undefined, ends)).toEqual({ x: -2 * FOOT, y: -2 * FOOT, w: 30 * FOOT, h: 16 * FOOT })
})

describe('fittedView', () => {
  const empty = createProject('p', 'k').existingPlan

  it('frames a plan of any size, wherever it is drawn, with 2 feet to spare', () => {
    expect(fittedView(room(60, 40))).toEqual({ x: -2 * FOOT, y: -2 * FOOT, w: 64 * FOOT, h: 44 * FOOT })
    const aside = drawSpace(empty, 's', [{ x: 40 * FOOT, y: 30 * FOOT }, { x: 60 * FOOT, y: 30 * FOOT }, { x: 60 * FOOT, y: 42 * FOOT }], 'Pantry')
    expect(fittedView(aside)).toEqual({ x: 38 * FOOT, y: 28 * FOOT, w: 24 * FOOT, h: 16 * FOOT })
  })

  it('leaves the 2 feet round a label that runs past what it names', () => {
    const sliver = [{ x: 0, y: 0 }, { x: FOOT, y: 0 }, { x: FOOT, y: 20 * FOOT }, { x: 0, y: 20 * FOOT }]
    const { x, w } = fittedView(drawFlooring(empty, 'f', sliver, 'Wide reclaimed white oak planks, oiled and waxed by hand'))
    expect(w).toBeGreaterThan(20 * FOOT)
    expect(x + w / 2).toBeCloseTo(FOOT / 2) // the label is centred on the sliver
  })

  it('centers a small plan in 15 by 10 feet', () => {
    const wall = centeredWall(empty, 'w', { x: 40 * FOOT, y: 30 * FOOT }, { x: 43 * FOOT, y: 30 * FOOT })
    expect(fittedView(wall)).toEqual({ x: 34 * FOOT, y: 25 * FOOT, w: 15 * FOOT, h: 10 * FOOT })
  })

  it('opens an empty plan on the 30 by 20 foot sheet', () => {
    expect(fittedView(empty)).toEqual({ x: 0, y: 0, w: 30 * FOOT, h: 20 * FOOT })
  })
})
