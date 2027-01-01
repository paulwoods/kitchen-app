import { setFrontLayout } from './domain/fronts.ts'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { ChangeList, DimLabel, Legend, PlanDrawing } from './PlanDrawing.tsx'
import { FOOT, INCH } from './domain/length.ts'
import { dragLength } from './domain/lengths.ts'
import { addMeasurement, showMeasurements } from './domain/measurements.ts'
import { createProject, deleteElement, drawCountertop, drawFlooring, drawMolding, drawSpace, editPlan, flipDoor, moveElement, placeElement, setBoxSize, setCeilingHeight, setDoorType, setFinishedSide, setInsideFinish, setWallHeight } from './domain/project.ts'
import { centeredWall } from './domain/testWalls.ts'

// A 20 by 12 foot kitchen with a Countertop over an Island, whose Proposed Plan moves the range, takes out the sink and adds a fridge.
const room = (() => {
  const c = [{ x: 0, y: 0 }, { x: 20 * FOOT, y: 0 }, { x: 20 * FOOT, y: 12 * FOOT }, { x: 0, y: 12 * FOOT }]
  const existing = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => {
    const walled = c.reduce((p, at, i) => centeredWall(p, `w${i}`, at, c[(i + 1) % 4]), plan)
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
    expect(html).toContain('235 1/2&quot;')
  }
})

it('outlines the Corners of a room with an X in each, in the colour of a Change only if both their Walls have it', () => {
  const drawn = (project: typeof room, screen: 'existing' | 'change-plan') => renderToStaticMarkup(<PlanDrawing project={project} screen={screen} />).match(/<path[^>]*class="corner[^>]*>/g)!
  const existing = drawn(room, 'existing')
  expect(existing).toHaveLength(4)
  for (const path of existing) expect(path).toMatch(/ d="M [^"]*Z M [^"]* M [^"]*"/) // the outline, then the X
  const without = editPlan(room, 'proposed', (p) => deleteElement(deleteElement(p, 'w0'), 'w1'))
  const classes = drawn(without, 'change-plan').map((path) => path.match(/class="([^"]*)"/)![1])
  expect(classes.filter((c) => c.includes('remove'))).toHaveLength(1) // between the two gone
  expect(classes.filter((c) => c === 'corner')).toHaveLength(1) // between the two that stay
})

it("marks a Clearance Warning on the Proposed Plan alone, and in its legend", () => {
  const project = editPlan(room, 'proposed', (p) => placeElement(placeElement(p, 'dw', 'dishwasher', { x: 3 * FOOT, y: 6 * FOOT }), 's2', 'sink', { x: 17 * FOOT, y: 6 * FOOT }))
  const marked = (['existing', 'proposed', 'change-plan'] as const).map((screen) =>
    [<PlanDrawing project={project} screen={screen} />, <Legend screen={screen} />].map((drawn) => renderToStaticMarkup(drawn).includes('class="clearance"')))
  expect(marked).toEqual([[false, false], [true, true], [false, false]])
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
      <Legend screen="change-plan" />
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

it('draws a Wall that stops short of the ceiling lighter, with its height beside its length, and its Change in words', () => {
  const low = editPlan(room, 'proposed', (p) => setWallHeight(p, 'w0', 42 * 16))
  const drawn = (screen: 'existing' | 'proposed') => renderToStaticMarkup(<PlanDrawing project={low} screen={screen} />)
  expect(drawn('proposed')).toContain('>235 1/2&quot; · 42&quot; high</text>')
  expect(drawn('proposed').match(/class="short-wall"/g)).toHaveLength(1)
  expect(drawn('existing')).not.toMatch(/ high<|short-wall/)
  expect(renderToStaticMarkup(<ChangeList project={low} />)).toContain('height: to the ceiling → 42&quot;')
})

it('tells a new Inside finish in words', () => {
  const was = editPlan(room, 'existing', (p) => setInsideFinish(p, 'i', 'maple'))
  expect(renderToStaticMarkup(<ChangeList project={editPlan(was, 'proposed', (p) => setInsideFinish(p, 'i', 'white'))} />)).toContain('<li>inside finish: maple → white</li>')
})

it('tells a Finished Side ticked or unticked in words', () => {
  const list = (doc: typeof room) => renderToStaticMarkup(<ChangeList project={doc} />)
  expect(list(editPlan(room, 'proposed', (p) => setFinishedSide(p, 'i', 'finishedLeft', true)))).toContain('<li>finished left side: no → yes</li>')
  const was = editPlan(room, 'existing', (p) => setFinishedSide(p, 'i', 'finishedRight', true))
  expect(list(editPlan(was, 'proposed', (p) => setFinishedSide(p, 'i', 'finishedRight', false)))).toContain('<li>finished right side: yes → no</li>')
})

it("tells a Cabinet's Front in words", () => {
  const list = renderToStaticMarkup(<ChangeList project={editPlan(room, 'proposed', (p) => setFrontLayout(p, 'i', 'drawers-3'))} />)
  expect(list).toContain('<li>front: drawer over doors → 3 drawers</li>')
})

// A 32" door from 44" to 76" along a 120" Wall that starts at the origin, and its leaf and arc as drawn.
const IN = 16
const hung = (to: { x: number; y: number }, at: { x: number; y: number }) => placeElement(centeredWall(createProject('p', 'k').existingPlan, 'w', { x: 0, y: 0 }, to), 'd', 'door', at)
const marks = (plan: ReturnType<typeof hung>) => {
  const html = renderToStaticMarkup(<PlanDrawing project={{ ...createProject('p', 'k'), existingPlan: plan }} screen="existing" />)
  const door = html.match(/<g class="opening door.*?<\/g>/)![0]
  const inches = (s: string) => Math.round(Number(s) / IN) || 0
  return [...door.matchAll(/<(line|path)([^>]*class="mark[^>]*)>/g)].map(([, tag, attrs]) => {
    if (tag === 'line') return `line ${['x1', 'y1', 'x2', 'y2'].map((k) => inches(attrs.match(new RegExp(` ${k}="([^"]*)"`))![1])).join(' ')}`
    const [, x1, y1, r, , sweep, x2, y2] = attrs.match(/M (\S+) (\S+) A (\S+) (\S+) 0 0 (\d) (\S+) ([^"]+)/)!
    return `arc ${[x1, y1, r, x2, y2].map(inches).join(' ')} sweep ${sweep}`
  })
}

it('draws a door hinged at either end and opening to either side of its Wall', () => {
  const door = hung({ x: 120 * IN, y: 0 }, { x: 60 * IN, y: 0 })
  const hinge = flipDoor(door, 'd', 'hinge')
  expect(marks(door)).toEqual(['line 44 0 44 32', 'arc 76 0 32 44 32 sweep 1'])
  expect(marks(hinge)).toEqual(['line 76 0 76 32', 'arc 44 0 32 76 32 sweep 0'])
  expect(marks(flipDoor(door, 'd', 'side'))).toEqual(['line 44 0 44 -32', 'arc 76 0 32 44 -32 sweep 0'])
  expect(marks(flipDoor(hinge, 'd', 'side'))).toEqual(['line 76 0 76 -32', 'arc 44 0 32 76 -32 sweep 1'])
})

it('draws a flipped door on a Wall at another angle', () => {
  expect(marks(flipDoor(hung({ x: 0, y: 120 * IN }, { x: 0, y: 60 * IN }), 'd', 'side'))).toEqual(['line 0 44 32 44', 'arc 0 76 32 32 44 sweep 0'])
})

it('draws a Double Swing door as two half leaves opening to one side', () => {
  const door = setDoorType(hung({ x: 120 * IN, y: 0 }, { x: 60 * IN, y: 0 }), 'd', 'double-swing')
  expect(marks(door)).toEqual(['line 44 0 44 16', 'arc 60 0 16 44 16 sweep 1', 'line 76 0 76 16', 'arc 60 0 16 76 16 sweep 0'])
  expect(marks(flipDoor(door, 'd', 'side'))).toEqual(['line 44 0 44 -16', 'arc 60 0 16 44 -16 sweep 0', 'line 76 0 76 -16', 'arc 60 0 16 76 -16 sweep 1'])
})

it('draws a Saloon door as two half leaves, shut, each swinging to both sides', () => {
  expect(marks(setDoorType(hung({ x: 120 * IN, y: 0 }, { x: 60 * IN, y: 0 }), 'd', 'saloon'))).toEqual([
    'line 44 0 60 0', 'arc 60 0 16 44 16 sweep 1', 'arc 60 0 16 44 -16 sweep 0',
    'line 76 0 60 0', 'arc 60 0 16 76 16 sweep 0', 'arc 60 0 16 76 -16 sweep 1',
  ])
})

it('draws a Pocket door partly shut, with its pocket dashed in the Wall it slides into', () => {
  const door = setDoorType(hung({ x: 120 * IN, y: 0 }, { x: 60 * IN, y: 0 }), 'd', 'pocket')
  expect(marks(door)).toEqual(['line 44 0 12 0', 'line 44 0 60 0'])
  expect(marks(flipDoor(door, 'd', 'hinge'))).toEqual(['line 76 0 108 0', 'line 76 0 60 0'])
})

it('draws a Barn door partly shut against the face it hangs on, with its slide dashed', () => {
  // The Wall is 4 1/2" thick, so its face is 2 1/4" off its middle, and the leaf's middle 3 3/4".
  const door = setDoorType(hung({ x: 120 * IN, y: 0 }, { x: 60 * IN, y: 0 }), 'd', 'barn')
  expect(marks(door)).toEqual(['line 76 4 12 4', 'line 28 4 60 4'])
  expect(marks(flipDoor(flipDoor(door, 'd', 'hinge'), 'd', 'side'))).toEqual(['line 44 -4 108 -4', 'line 92 -4 60 -4'])
  const upright = setDoorType(hung({ x: 0, y: 120 * IN }, { x: 0, y: 60 * IN }), 'd', 'barn')
  expect(marks(upright)).toEqual(['line -4 76 -4 12', 'line -4 28 -4 60'])
})

it('draws moldings as strips without lettering, round their corners, with a legend line each', () => {
  const project = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => {
    const round = (y: number) => [{ x: 0, y }, { x: 96 * INCH, y }, { x: 96 * INCH, y: y - 12 * INCH }]
    return drawMolding(drawMolding(plan, 'r', 'riser-molding', round(0)), 'c', 'crown-molding', round(100 * INCH))
  })
  const html = renderToStaticMarkup(<PlanDrawing project={project} screen="existing" />)
  // The riser is within its line, over the Cabinets; the crown is out from it.
  expect(html).toContain('points="0,0 1536,0 1536,-192 1524,-192 1524,-12 0,-12"')
  expect(html).toContain('points="0,1600 1536,1600 1536,1408 1584,1408 1584,1648 0,1648"')
  expect(html).not.toContain('<text')
  const legend = renderToStaticMarkup(<Legend screen="existing" />)
  for (const line of ['Dark strip along the fronts: Riser molding', 'Pale strip in front of them: Crown molding']) expect(legend).toContain(line)
})

it('draws End Panels as strips without lettering, which the legend explains', () => {
  const project = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) =>
    placeElement(placeElement(plan, 'e', 'base-end-panel', { x: 0, y: 0 }), 'c', 'tall-cabinet', { x: 5 * FOOT, y: 0 }))
  const html = renderToStaticMarkup(<PlanDrawing project={project} screen="existing" />)
  expect(html).toContain('end-panel base-end-panel')
  expect(html).toContain('Tall')
  expect(html).not.toContain('Base end panel')
  expect(html).not.toContain('3/4')
  expect(renderToStaticMarkup(<Legend screen="existing" />)).toContain('Narrow strip: an End Panel, dashed if overhead')
})

it('draws the lettering over every item, faded for a ghost', () => {
  const html = renderToStaticMarkup(<PlanDrawing project={room} screen="change-plan" />)
  expect(html.indexOf('class="lettering')).toBeGreaterThan(Math.max(html.lastIndexOf('<g class="box'), html.lastIndexOf('class="area countertop')))
  expect(html).toMatch(/class="lettering remove ghost">Sink</)
  expect(html).toMatch(/class="lettering relocate ghost">Range</)
  expect(html).toMatch(/class="lettering relocate">Range</)
  expect(html).toMatch(/class="lettering">Island</)
})

it('draws the boxes from the lowest off the floor to the highest, with End Panels and moldings over them', () => {
  const at = { x: 0, y: 0 }
  // Placed from the highest down; the range and dishwasher, both on the floor, keep the order they were placed in.
  const kinds = ['wall-end-panel', 'base-end-panel', 'hood', 'wall-cabinet', 'sink', 'range', 'dishwasher', 'base-cabinet'] as const
  const project = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => kinds.reduce((p, kind) => placeElement(p, kind, kind, at), drawMolding(plan, 'm', 'crown-molding', [at, { x: 96 * INCH, y: 0 }])))
  const html = renderToStaticMarkup(<PlanDrawing project={project} screen="existing" />)
  expect([...html.matchAll(/<g class="box ([^"]+)"/g)].map((m) => m[1].split(' ').at(-1))).toEqual([
    'base-cabinet', 'range', 'dishwasher', 'sink', 'wall-cabinet', 'hood', 'base-end-panel', 'wall-end-panel', 'crown-molding',
  ])
})

it('draws the Measurements of a page as tapes, over everything, unless it hides them', () => {
  const spot = (x: number, y: number) => ({ at: { x: x * FOOT, y: y * FOOT } })
  const project = addMeasurement(addMeasurement(room, { id: 'm', page: 'existing', from: spot(1, 2), to: spot(9, 2) }), { id: 'back', page: 'existing', from: spot(9, 3), to: spot(4, 3) })
  const drawn = (doc: typeof room, screen: 'existing' | 'proposed' = 'existing') => renderToStaticMarkup(<PlanDrawing project={doc} screen={screen} />)
  const [, tape, back] = drawn(project).split('class="tape"')
  expect(tape).toContain('>96&quot;</text>')
  expect(tape).not.toContain('rotate(180 ')
  expect(back).toContain('rotate(180 ') // right to left, but not upside down
  // at 1/4" to the foot a tick an inch would blur, and 1/4" is 24 pixels: the feet alone, less the one under the distance
  expect(tape.match(/M (\S+) /g)).toEqual([1, 2, 3, 5, 6, 7].map((ft) => `M ${ft * FOOT} `))
  expect(drawn(project).lastIndexOf('class="lettering')).toBeLessThan(drawn(project).indexOf('class="tape"'))
  expect(drawn(project, 'proposed')).not.toContain('tape')
  expect(drawn(showMeasurements(project, 'existing', false))).not.toContain('tape')
  expect([true, false].map((measured) => renderToStaticMarkup(<Legend screen="existing" measured={measured} />).includes('a Measurement'))).toEqual([true, false])
})

it('draws a tape off its line, with a dashed line from each end to the point it measures, and makes room for it', () => {
  const project = addMeasurement(room, { id: 'm', page: 'existing', from: { at: { x: FOOT, y: FOOT } }, to: { at: { x: 9 * FOOT, y: FOOT } } })
  const drawn = (offset?: number) => renderToStaticMarkup(<PlanDrawing project={{ ...project, measurements: [{ ...project.measurements![0], offset }] }} screen="existing" />)
  const top = (html: string) => Number(html.match(/viewBox="\S+ (\S+)/)![1])
  for (const onLine of [drawn(), drawn(0)]) expect(onLine).not.toContain('class="to-point"')
  const off = drawn(-20 * FOOT)
  expect(off).toContain(`class="to-point" d="M 0 0 V ${20 * FOOT} M ${8 * FOOT} 0 V ${20 * FOOT}"`)
  expect(off).toContain('stroke-dasharray=')
  expect(off).toContain('>96&quot;</text>')
  expect(top(off)).toBeLessThan(-19 * FOOT)
  expect(top(drawn())).toBeGreaterThan(-19 * FOOT)
})

it('writes a distance beside a tape too short for it', () => {
  const project = addMeasurement(room, { id: 'm', page: 'existing', from: { at: { x: FOOT, y: FOOT } }, to: { at: { x: FOOT + INCH / 2, y: FOOT } } })
  const [, tape] = renderToStaticMarkup(<PlanDrawing project={project} screen="existing" />).split('class="tape"')
  expect(tape.match(/<rect/g)).toHaveLength(2)
  expect(tape).toContain('>1/2&quot;</text>')
})

// Where the arrows of each length drawn in `html` point, in plan units.
const tips = (html: string) =>
  [...html.matchAll(/<g transform="translate\((\S+) (\S+)\) rotate\((\S+)\)" class="dim-line[^>]*>.*?<path class="heads" d="M (\S+) (\S+) [^M]*M (\S+) (\S+) /g)].map((m) => {
    const [x, y, angle, ...ends] = m.slice(1).map(Number)
    const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
    return [ends.slice(0, 2), ends.slice(2)].map(([a, b]) => ({ x: x + a * cos - b * sin, y: y + a * sin + b * cos }))
  })
const dim = (long: number, angle = 0, text = '96"', upp = 1) => {
  const rad = (angle * Math.PI) / 180
  return renderToStaticMarkup(<DimLabel from={{ x: 100, y: 200 }} to={{ x: 100 + long * Math.cos(rad), y: 200 + long * Math.sin(rad) }} angle={angle} thickness={72} upp={upp}>{text}</DimLabel>)
}

it.each([0, 35, 90, 135, 180, 270, 300])("points a Wall or Opening's arrows level with its ends, with a tick at each, at %i°", (angle) => {
  const html = dim(1000, angle)
  const [ends] = tips(html)
  // how far each is along the line measured, and off it
  const rad = (angle * Math.PI) / 180
  const from = ends.map(({ x, y }) => [(x - 100) * Math.cos(rad) + (y - 200) * Math.sin(rad), (x - 100) * Math.sin(rad) - (y - 200) * Math.cos(rad)]).sort((a, b) => a[0] - b[0])
  expect(from[0][0]).toBeCloseTo(0)
  expect(from[1][0]).toBeCloseTo(1000)
  for (const [, off] of from) expect(Math.abs(off - 48)).toBeLessThan(3) // half the Wall and 12 pixels, in line with the number
  expect(html.match(/<path class="ticks"/g)).toHaveLength(1)
})

it('draws only the number of a Wall or Opening too short for its arrows, which goes by the zoom', () => {
  // 96" is 1.6 ems wide and the arrows with their gaps another 1.6, at 15 pixels to the em: 48.
  expect(tips(dim(49))).toHaveLength(1)
  expect(tips(dim(47))).toHaveLength(0)
  expect(dim(47)).toContain('>96&quot;</text>')
  expect(tips(dim(49, 0, '96" · 42" high'))).toHaveLength(0)
  expect(tips(dim(49, 0, '96"', 2))).toHaveLength(0)
  expect(tips(dim(97, 0, '96"', 2))).toHaveLength(1)
})

it("runs a Cabinet's, Appliance's and Fixture's arrows from side to side, without ticks", () => {
  const of = (kind: 'island' | 'range' | 'sink', inches: number, angle = 0) => renderToStaticMarkup(<PlanDrawing screen="existing" project={editPlan(createProject('p', 'Kitchen'), 'existing', (plan) =>
    setBoxSize(placeElement(plan, 'b', kind, { x: 0, y: 0 }), 'b', { width: inches * INCH, angle }))} />)
  for (const kind of ['island', 'range', 'sink'] as const) {
    for (const angle of [0, 45, 90, 180]) {
      const [[a, b]] = tips(of(kind, 30, angle))
      const rad = (angle * Math.PI) / 180
      const along = [a, b].map(({ x, y }) => x * Math.cos(rad) + y * Math.sin(rad)).sort((p, q) => p - q)
      expect(along[0]).toBeCloseTo(-15 * INCH)
      expect(along[1]).toBeCloseTo(15 * INCH)
    }
    expect(of(kind, 30)).not.toContain('class="ticks"')
  }
  // 11" is 1.14 ems wide and the arrows with their gaps 1.6, at 60 units to the em: 164, or 10 1/4". 10" needs 186, or 11 5/8".
  expect(tips(of('island', 11))).toHaveLength(1)
  expect(tips(of('island', 10))).toHaveLength(0)
  expect(of('island', 10)).toContain('>10&quot;</text>')
})

it('gives a width after a name no arrows, and fades those of a ghost', () => {
  const over = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => placeElement(setBoxSize(placeElement(plan, 'b', 'base-cabinet', { x: 0, y: 0 }), 'b', { width: 36 * INCH }), 's', 'sink', { x: 0, y: 0 }))
  const html = renderToStaticMarkup(<PlanDrawing project={over} screen="existing" />)
  expect(html).toContain('>Sink 33&quot;</text>')
  expect(tips(html)).toHaveLength(1)
  const change = renderToStaticMarkup(<PlanDrawing project={room} screen="change-plan" />)
  expect(change).toContain('class="dim-line remove ghost"')
  expect(change).toContain('class="dim-line relocate ghost"')
  expect(change).toContain('class="dim-line relocate"')
})

// Each end of the lines that join a moved length to what it measures, about the middle of that.
const joins = (html: string) => [...html.matchAll(/class="dim-line joins[^>]*><path d="M (\S+) (\S+) V (\S+) M (\S+) (\S+) V (\S+)"/g)].map((m) => m.slice(1).map((v) => Math.round(Number(v) / INCH)))
const drawnPage = (project: typeof room, screen: 'existing' | 'change-plan' = 'existing') => renderToStaticMarkup(<PlanDrawing project={project} screen={screen} />)
const pull = (project: typeof room, id: string, inches: number, screen: 'existing' | 'change-plan' = 'existing') => dragLength(project, screen, id, { x: 0, y: 0 }, { x: 0, y: inches * INCH }, 1, 8)

it('joins a moved length to the ends of what it measures, once it is outside an item, though its arrows have no room', () => {
  const island = (width: number) => editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => setBoxSize(placeElement(plan, 'b', 'island', { x: 0, y: 0 }), 'b', { width: width * INCH, depth: 24 * INCH }))
  expect(joins(drawnPage(island(30)))).toEqual([])
  // It is usually 3" inside the front, 9" from the middle.
  for (const width of [30, 8]) {
    expect(joins(drawnPage(pull(island(width), 'b', 10)))).toEqual([[-width / 2, 12, 19, width / 2, 12, 19]])
    expect(joins(drawnPage(pull(island(width), 'b', -25)))).toEqual([[-width / 2, -12, -16, width / 2, -12, -16]])
    expect(joins(drawnPage(pull(island(width), 'b', -10)))).toEqual([]) // still inside
  }
  expect(tips(drawnPage(pull(island(8), 'b', 10)))).toHaveLength(0)
  const walled = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => centeredWall(plan, 'w', { x: 0, y: 0 }, { x: 120 * INCH, y: 0 }, 4 * INCH))
  expect(joins(drawnPage(pull(walled, 'w', -10)))).toEqual([[-60, -2, -13, 60, -2, -13]])
  expect(joins(drawnPage(pull(walled, 'w', 20)))).toEqual([[-60, 2, 17, 60, 2, 17]])
  expect(drawnPage(pull(walled, 'w', 20)).match(/>120&quot;<\/text>/g)).toHaveLength(1)
})

it('leaves the names where they are when a length is moved', () => {
  const names = (html: string) => [...html.matchAll(/<text [^>]*class="lettering[^>]*>[^<]*/g)].map((m) => m[0]).filter((t) => !/>[\d /]+&quot;$/.test(t))
  const project = editPlan(createProject('p', 'Kitchen'), 'existing', (plan) => placeElement(plan, 'b', 'island', { x: 0, y: 0 }))
  expect(names(drawnPage(project))).toHaveLength(1)
  expect(names(drawnPage(pull(project, 'b', 11)))).toEqual(names(drawnPage(project))) // over its name
})

it("fades a ghost's moved length and its joining lines", () => {
  const html = drawnPage(pull(pull(room, 's', 30, 'change-plan'), 'r@was', 30, 'change-plan'), 'change-plan')
  expect(html).toContain('class="dim-line joins remove ghost"')
  expect(html).toContain('class="dim-line joins relocate ghost"')
})
