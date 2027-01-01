import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test, openSection } from './fixtures.ts'

const selected = (page: Page) => page.locator('aside h2').first()
const outline = (page: Page) => page.locator('.workspace > svg .selected-outline')
const rows = (page: Page) => page.getByRole('region', { name: 'Stacked here' }).getByRole('button')
const current = (page: Page) => page.locator('.stacked [aria-current="true"]')
const SPOT = { x: 2240, y: 1500 } // clear plan
const at = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  return planToClient(page, x, y)
}
const press = async (page: Page, x: number, y: number) => {
  const to = await at(page, x, y)
  await page.mouse.click(to.x, to.y)
}
const cabinet = (name: string, kind: string, elevation: number) => ({ id: name, name, kind, elevation, angle: 0, width: 480, depth: 384, height: 336, position: SPOT })
const stack = [cabinet('Low', 'base-cabinet', 0), cabinet('Middle', 'wall-cabinet', 864), cabinet('High', 'wall-cabinet', 1200)]

for (const [order, placed] of [['lowest first', [0, 1, 2]], ['highest first', [2, 1, 0]], ['highest between', [0, 2, 1]]] as const)
  test(`a click on stacked Cabinets selects the highest, placed ${order}`, async ({ page, projectId, request }) => {
    await editProject(request, projectId, (p) => p.existingPlan.cabinets.push(...placed.map((i) => stack[i])))
    await page.goto(projectPath(projectId, 'existing'))
    await press(page, SPOT.x, SPOT.y)
    await expect(selected(page)).toHaveText('High')
  })

test("a selected range under a hood shows its whole outline, which follows a drag, takes no click and doesn't print", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const size = { angle: 0, width: 480, position: SPOT }
    // the hood covers all but the range's front
    p.proposedPlan.appliances.push({ ...size, id: 'hood', kind: 'hood', depth: 416, height: 288, elevation: 1056, position: { x: SPOT.x, y: SPOT.y - 32 } }, { ...size, id: 'range', kind: 'range', depth: 416, height: 576, elevation: 0 })
  })
  const range = page.locator('.workspace > svg g.box.range')
  const expectOutlined = async () => {
    await expect(outline(page)).toHaveCount(1)
    expect(await outline(page).locator('rect').boundingBox()).toEqual(await range.locator('rect').boundingBox())
    // painted after every box and Countertop
    expect(await outline(page).evaluate((o) => [...document.querySelectorAll('.workspace > svg :is(.box, .countertop)')].every((b) => b.compareDocumentPosition(o) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true)
  }
  await page.goto(projectPath(projectId, 'proposed'))
  const front = SPOT.y + 196
  await press(page, SPOT.x + 100, front)
  await expect(selected(page)).toHaveText('Range')
  await expectOutlined()
  await expect(outline(page).locator('rect')).toHaveCSS('stroke', 'rgb(79, 70, 229)')

  const before = (await range.locator('rect').boundingBox())!
  const [from, to] = [await at(page, SPOT.x + 100, front), await at(page, SPOT.x + 100, front + 320)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
  expect((await range.locator('rect').boundingBox())!.y).toBeGreaterThan(before.y + 10)
  await expectOutlined()
  await page.mouse.up()
  await page.getByRole('button', { name: 'Undo' }).click()

  await press(page, SPOT.x + 100, front)
  await expect(selected(page)).toHaveText('Range')
  await press(page, SPOT.x, SPOT.y - 200) // at the range's back, where the hood is in front
  await expect(selected(page)).toHaveText('Range')
  await expect(rows(page)).toHaveText(['Hood 3 · 30" wide · 66" up', 'Sink 1 · 33" wide · 27" up', 'Range · 30" wide · 0" up'])
  await rows(page).first().click()
  await expect(selected(page)).toHaveText(/^Hood/)

  await openScreen(page, 'Change Plan')
  await page.locator('.changes').getByRole('button', { name: 'Range', exact: true }).click()
  await expectOutlined()
  await expect(outline(page).locator('rect')).toHaveCSS('stroke', await range.locator('rect').evaluate((e) => getComputedStyle(e).stroke)) // Add's colour
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(outline(page)).toHaveCount(0)
})

const STACK = ['High · 30" wide · 75" up', 'Middle · 30" wide · 54" up', 'Low · 30" wide · 0" up · B30']
// Nothing but the stack on the Existing Plan.
const onlyTheStack = (p: { existingPlan: Record<string, unknown[]> }) => {
  for (const key of Object.keys(p.existingPlan)) p.existingPlan[key] = []
  p.existingPlan.cabinets = stack.map((c) => (c.name === 'Low' ? { ...c, code: 'B30' } : c))
}

test('each of three stacked Cabinets is picked from the list, which stays as it is, and the lowest is dragged and duplicated', async ({ page, projectId, request }) => {
  await editProject(request, projectId, onlyTheStack)
  await page.goto(projectPath(projectId, 'existing'))
  await press(page, SPOT.x + 150, SPOT.y - 100)
  await expect(rows(page)).toHaveText(STACK)
  await expect(current(page)).toHaveText(STACK[0])
  for (const [i, name] of [[1, 'Middle'], [2, 'Low'], [0, 'High'], [2, 'Low']] as const) {
    await rows(page).nth(i).click()
    await expect(selected(page)).toHaveText(name)
    await expect(rows(page)).toHaveText(STACK)
    await expect(current(page)).toHaveText(STACK[i])
  }

  // Where they are on the plan, as the page may scroll.
  const places = (kind: string) => page.locator(`.workspace > svg g.box.${kind} > g`).evaluateAll((all) => all.map((g) => g.getAttribute('transform')))
  const there = `translate(${SPOT.x} ${SPOT.y}) rotate(0)`
  expect(await places('base-cabinet')).toEqual([there])
  const [from, to] = [await at(page, SPOT.x, SPOT.y), await at(page, SPOT.x, SPOT.y + 640)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
  expect(await places('base-cabinet')).not.toEqual([there])
  expect(await places('wall-cabinet')).toEqual([there, there])
  await expect(selected(page)).toHaveText('Low')
  await expect(rows(page)).toHaveCount(0) // moved clear of the others

  await page.getByRole('button', { name: 'Undo' }).click()
  await press(page, SPOT.x, SPOT.y)
  await rows(page).nth(2).click()
  const on = await at(page, SPOT.x, SPOT.y)
  await page.mouse.dblclick(on.x, on.y)
  await expect(page.locator('.workspace > svg g.box.base-cabinet')).toHaveCount(2)
  expect((await places('base-cabinet'))[0]).toBe(there)
  expect(await places('wall-cabinet')).toEqual([there, there])
})

test('the lower of two moldings is held by its grip, and a press that first saves a typed size still lists its own spot', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    onlyTheStack(p)
    const [low, middle] = p.existingPlan.cabinets
    const riser = (name: string, elevation: number) => ({ ...low, id: name, name, code: undefined, kind: 'riser-molding', width: 960, depth: 12, height: 48, elevation, position: { x: SPOT.x, y: SPOT.y + 640 } })
    p.existingPlan.cabinets = [riser('Under', 1344), riser('Over', 1500), { ...low, wall: { wallId: 'wall', along: 960, side: 1 } }, { ...middle, width: 160, depth: 192, position: { x: SPOT.x - 160, y: SPOT.y - 96 } }]
    p.existingPlan.walls = [{ id: 'wall', start: { x: SPOT.x - 960, y: SPOT.y - 228 }, length: 1920, angle: 0, thickness: 72, loadBearing: false }]
  })
  await page.goto(projectPath(projectId, 'existing'))
  const grip = [SPOT.x, SPOT.y + 640 - 40] as const // behind the strip
  await press(page, ...grip)
  await expect(selected(page)).toHaveText('Over')
  await rows(page).nth(1).click()
  await press(page, ...grip)
  await expect(selected(page)).toHaveText('Under')

  await press(page, SPOT.x + 100, SPOT.y) // clear of the Wall Cabinet
  await expect(selected(page)).toHaveText('Low')
  await openSection(page, 'Size and position')
  await page.locator('aside').getByLabel('Depth', { exact: true }).fill('20') // its back stays on the Wall, so its center moves
  await press(page, SPOT.x - 160, SPOT.y - 100)
  await expect(rows(page)).toHaveText(['Middle · 10" wide · 54" up', STACK[2]])
})

test('under one Countertop, a click lists only what is at that spot, and a Utility Point over a selected Cabinet can be clicked', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    onlyTheStack(p)
    const [low, middle] = p.existingPlan.cabinets
    const beside = { x: SPOT.x + 480, y: SPOT.y }
    p.existingPlan.cabinets = [low, middle, { ...low, id: 'next', name: undefined, code: undefined, position: beside }]
    p.existingPlan.fixtures = [{ id: 'sink', kind: 'sink', position: beside, angle: 0, width: 400, depth: 300, height: 144, elevation: 432 }]
    const [x, y, right, bottom] = [SPOT.x - 240, SPOT.y - 192, SPOT.x + 720, SPOT.y + 216]
    p.existingPlan.countertops = [{ id: 'top', points: [{ x, y }, { x: right, y }, { x: right, y: bottom }, { x, y: bottom }], height: 576 }]
    p.existingPlan.utilityPoints = [{ id: 'drain', kind: 'drain', position: { x: SPOT.x + 100, y: SPOT.y + 90 }, height: 288 }]
  })
  await page.goto(projectPath(projectId, 'existing'))
  await press(page, SPOT.x - 100, SPOT.y)
  await expect(rows(page)).toHaveText([STACK[1], 'Countertop', STACK[2]])
  await rows(page).nth(1).click()
  await expect(selected(page)).toHaveText('Countertop')
  await expect(rows(page)).toHaveText([STACK[1], 'Countertop', STACK[2]])

  await press(page, SPOT.x + 480, SPOT.y) // inside the selected Countertop: what is there
  await expect(rows(page)).toHaveText(['Sink · 25" wide · 27" up', 'Countertop', 'Base Cabinet · 30" wide · 0" up'])
  await rows(page).nth(2).click()
  await expect(selected(page)).toHaveText('Base')

  await press(page, SPOT.x - 100, SPOT.y)
  await rows(page).nth(2).click()
  await expect(selected(page)).toHaveText('Low')
  await press(page, SPOT.x + 100, SPOT.y + 90)
  await expect(selected(page)).toHaveText('Drain')
  await expect(rows(page)).toHaveCount(0)
})

test('a Utility Point is 5" across on every plan, and a press just outside it reaches the sink under it', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const sink = { id: 'sink', kind: 'sink', position: SPOT, angle: 0, width: 528, depth: 352, height: 144, elevation: 432 }
    const points = ['water-supply', 'drain', 'outlet', 'switch', 'light', 'gas', 'hvac-register', 'exhaust-vent'].map((kind, i) => ({ id: kind, kind, position: { x: SPOT.x + 200 * i, y: SPOT.y }, height: 288 }))
    for (const plan of [p.existingPlan, p.proposedPlan] as unknown as { fixtures: object[]; utilityPoints: object[] }[]) Object.assign(plan, { fixtures: [sink], utilityPoints: points })
  })
  const points = page.locator('.workspace > svg g.utility')
  for (const [screen, title] of [['existing', 'Existing Plan'], ['change-plan', 'Change Plan'], ['proposed', 'Proposed Plan']]) {
    if (screen === 'existing') await page.goto(projectPath(projectId, screen))
    else await openScreen(page, title)
    await expect(points).toHaveCount(8)
    const across = await points.locator('circle').evaluateAll((circles) => (circles as SVGCircleElement[]).map((c) =>
      Math.round((2 * c.r.baseVal.value * c.getScreenCTM()!.a) / c.ownerSVGElement!.getScreenCTM()!.a)))
    expect(across).toEqual(Array(8).fill(5 * 16))
    const letters = await points.locator('.mark').evaluateAll((marks) => (marks as SVGTextElement[]).map((m) =>
      Math.round((parseFloat(getComputedStyle(m).fontSize) * m.getScreenCTM()!.a) / m.ownerSVGElement!.getScreenCTM()!.a)))
    expect(letters).toEqual(Array(8).fill(3 * 16)) // halved with it
  }

  await press(page, SPOT.x, SPOT.y + 60) // within the 10" circle it once was
  await expect(selected(page)).toHaveText('Sink')
  await press(page, SPOT.x, SPOT.y)
  await expect(selected(page)).toHaveText('Water supply')
  const circle = points.first().locator('circle')
  const before = (await circle.boundingBox())!
  const [from, to] = [await at(page, SPOT.x, SPOT.y), await at(page, SPOT.x, SPOT.y + 480)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
  await expect.poll(async () => (await circle.boundingBox())!.y).toBeGreaterThan(before.y + 10)
})

test('an element picked from the Changes list goes by its center, and nothing is listed for one alone or on the Change Plan', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const range = { id: 'range', kind: 'range', angle: 0, width: 480, depth: 416, height: 576, elevation: 0, position: SPOT }
    p.proposedPlan.fixtures = []
    p.proposedPlan.appliances.push(range, { ...range, id: 'hood', kind: 'hood', height: 288, depth: 200, elevation: 1056 })
    p.proposedPlan.cabinets.push({ ...stack[0], id: 'alone', position: { x: SPOT.x, y: SPOT.y + 640 } })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, SPOT.x, SPOT.y + 180) // the range, clear of the hood
  await expect(selected(page)).toHaveText('Range')
  await expect(rows(page)).toHaveCount(0)
  await openSection(page, 'Changes')
  await page.locator('.changes').getByRole('button', { name: 'Range', exact: true }).click()
  await expect(rows(page)).toHaveCount(2)
  await press(page, SPOT.x, SPOT.y + 640)
  await expect(selected(page)).toHaveText('Low')
  await expect(rows(page)).toHaveCount(0)

  await openScreen(page, 'Change Plan')
  await page.locator('.changes').getByRole('button', { name: 'Range', exact: true }).click()
  await expect(outline(page)).toHaveCount(1)
  await expect(rows(page)).toHaveCount(0)
  await press(page, SPOT.x, SPOT.y) // there, the one in front is still selected
  await expect(outline(page)).toHaveClass(/hood/)
})

test.describe('by touch', () => {
  test.use({ hasTouch: true })
  test('a stacked Cabinet is picked from the list with a tap', async ({ page, projectId, request }) => {
    await editProject(request, projectId, onlyTheStack)
    await page.goto(projectPath(projectId, 'existing'))
    const spot = await at(page, SPOT.x, SPOT.y)
    await page.touchscreen.tap(spot.x, spot.y)
    await expect(rows(page)).toHaveText(STACK)
    if (page.viewportSize()!.width <= 700) for (const row of await rows(page).all()) expect((await row.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    await rows(page).nth(2).tap()
    await expect(selected(page)).toHaveText('Low')
    await expect(rows(page)).toHaveText(STACK)
    const again = await at(page, SPOT.x, SPOT.y)
    await page.touchscreen.tap(again.x, again.y)
    await expect(selected(page)).toHaveText('Low')
  })
})
