import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ChangeList, Legend, PlanDrawing } from './PlanDrawing.tsx'
import { FOOT } from './domain/length.ts'
import { createProject, deleteElement, drawCountertop, drawFlooring, drawSpace, drawWall, editPlan, moveElement, placeElement, setCeilingHeight } from './domain/project.ts'

// A 20 by 12 foot kitchen with a Countertop over an Island, whose Proposed Plan moves the range, takes out the sink and adds a fridge.
const room = (() => {
  const c = [{ x: 0, y: 0 }, { x: 20 * FOOT, y: 0 }, { x: 20 * FOOT, y: 12 * FOOT }, { x: 0, y: 12 * FOOT }]
  const existing = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => {
    const walled = c.reduce((p, at, i) => drawWall(p, `w${i}`, at, c[(i + 1) % 4]), plan)
    const furnished = placeElement(placeElement(walled, 'r', 'range', { x: 5 * FOOT, y: 6 * FOOT }), 's', 'sink', { x: 10 * FOOT, y: 6 * FOOT })
    const topped = drawCountertop(placeElement(furnished, 'i', 'island', { x: 8 * FOOT, y: 9 * FOOT }), 't', [
      { x: 6 * FOOT, y: 7 * FOOT }, { x: 10 * FOOT, y: 7 * FOOT }, { x: 10 * FOOT, y: 11 * FOOT }, { x: 6 * FOOT, y: 11 * FOOT },
    ])
    return drawFlooring(topped, 'f', c, 'Oak')
  })
  return editPlan(existing, 'proposed', (plan) =>
    placeElement(deleteElement(moveElement(plan, 'r', { x: 0, y: 2 * FOOT }), 's'), 'n', 'fridge', { x: 15 * FOOT, y: 6 * FOOT }))
})()

it('draws each plan of a Project', () => {
  const [existing, proposed, change] = (['existing', 'proposed', 'change-plan'] as const).map((screen) => renderToStaticMarkup(<PlanDrawing project={room} screen={screen} />))
  expect(existing).toContain('Sink')
  expect(existing).not.toContain('Fridge')
  expect(proposed).toContain('Fridge')
  expect(proposed).not.toContain('Sink')
  for (const drawn of ['Fridge', 'Sink', 'class="arrow"']) expect(change).toContain(drawn)
  for (const html of [existing, proposed, change]) {
    expect(html).toContain('Oak')
    expect(html).toContain('240&quot;')
  }
})

it('lays a plan out to scale on paper, whole', () => {
  // At 1/4" = 1', with 2 feet to spare all round.
  const svg = renderToStaticMarkup(<PlanDrawing project={room} screen="existing" />).match(/<svg[^>]*>/)![0]
  expect(svg).toContain(`viewBox="${-2 * FOOT} ${-2 * FOOT} ${24 * FOOT} ${16 * FOOT}"`)
  expect(svg).toContain('width="6in" height="4in"')
})

it('keeps the definitions of every drawing and legend on a page apart', () => {
  const html = renderToStaticMarkup(
    <>
      <PlanDrawing project={room} screen="existing" />
      <PlanDrawing project={room} screen="change-plan" />
      <PlanDrawing project={room} screen="change-plan" />
      <Legend changePlan />
    </>,
  )
  const ids = (s: string) => [...s.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
  expect(new Set(ids(html)).size).toBe(ids(html).length)
  // Each svg uses only what it defines itself, so none is lost if another is hidden.
  const used = html.match(/<svg.*?<\/svg>/gs)!.map((svg) => {
    const refs = [...svg.matchAll(/url\(#([^)]+)\)/g)].map((m) => m[1])
    expect(ids(svg)).toEqual(expect.arrayContaining(refs))
    return new Set(refs).size
  })
  expect(used.slice(0, 3)).toEqual([2, 3, 3]) // the grid and a Countertop's lines, and on the Change Plan its arrowhead
  expect(used.slice(3).filter(Boolean)).toEqual([1]) // the legend's Countertop
})

it('lists the Changes of a Project with nothing to press', () => {
  const html = renderToStaticMarkup(<ChangeList project={room} />)
  expect(html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).toBe('Changes No Space Relocate Range Remove Sink Add Fridge')
  expect(html).not.toContain('<button')
})

it('says there are no Changes yet, without asking for an edit', () => {
  const html = renderToStaticMarkup(<ChangeList project={createProject('p', 'Kitchen')} />)
  expect(html).toContain('<p>None yet.</p>')
})

it("shows a Space's Ceiling Height under its name, and only its name without one", () => {
  const spaced = editPlan(room, 'existing', (p) => drawSpace(p, 'k', [{ x: 0, y: 0 }, { x: 20 * FOOT, y: 0 }, { x: 20 * FOOT, y: 12 * FOOT }], 'Dining'))
  const drawn = (doc: typeof room) => renderToStaticMarkup(<PlanDrawing project={doc} screen="existing" />)
  expect(drawn(spaced)).toContain('>Dining</text>')
  expect(drawn(spaced)).not.toContain('Ceiling')
  expect(drawn(editPlan(spaced, 'existing', (p) => setCeilingHeight(p, 'k', 90 * 16)))).toMatch(/>Dining<\/tspan><tspan[^>]*>Ceiling 90&quot;<\/tspan>/)
})
