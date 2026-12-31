import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { test, openScreen, planToClient, projectPath } from './fixtures'

const tapes = (page: Page) => page.locator('.workspace svg .tape:not(.sketch *)')
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const show = (page: Page) => page.getByLabel('Show measurements')
const saved = async (request: APIRequestContext, id: string) => (await (await request.get('/api/projects')).json()).find((r: { project: { id: string } }) => r.project.id === id).project
async function click(page: Page, x: number, y: number) {
  const at = await planToClient(page, x, y)
  await page.mouse.move(at.x, at.y)
  await page.mouse.click(at.x, at.y)
}
async function measure(page: Page, from: [number, number], to: [number, number]) {
  await button(page, 'Ruler').click()
  await click(page, ...from)
  await click(page, ...to)
  await page.keyboard.press('Escape')
  await expect(button(page, 'Select')).toHaveAttribute('aria-pressed', 'true')
}
async function drag(page: Page, from: [number, number], to: [number, number]) {
  const [a, b] = [await planToClient(page, ...from), await planToClient(page, ...to)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 4 })
  await page.mouse.up()
}
// The first gapped Wall runs from x 80 to 968 at y 1920, its upper face at y 1884. Above it is clear floor.
const LEFT: [number, number] = [80, 1884]
const RIGHT: [number, number] = [968, 1884]
const FLOOR: [number, number] = [968, 1440]

test('two clicks of the Ruler save a Measurement, which is selected, deleted and undone', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await button(page, 'Ruler').click()
  const sketch = page.locator('.workspace svg .sketch')
  await click(page, ...LEFT)
  await expect(sketch.locator('.snap')).toHaveCount(2)
  await click(page, ...LEFT) // the same point again does nothing
  await expect(tapes(page)).toHaveCount(0)
  const right = await planToClient(page, ...RIGHT)
  await page.mouse.move(right.x, right.y)
  await expect(sketch.locator('text')).toHaveText('55 1/2"') // it follows the pointer
  await page.keyboard.press('Escape') // drops the first end, and keeps the Ruler
  await expect(sketch.locator('.tape')).toHaveCount(0)
  await expect(button(page, 'Ruler')).toHaveAttribute('aria-pressed', 'true')
  await click(page, ...LEFT)
  await click(page, ...RIGHT)
  await expect(tapes(page)).toHaveText(['55 1/2"'])
  await expect(sketch.locator('.tape')).toHaveCount(0) // the next click starts another
  await expect(page.locator('aside h2')).toHaveCount(0) // and none selected the Wall
  await page.keyboard.press('Escape')
  await expect(button(page, 'Select')).toHaveAttribute('aria-pressed', 'true')

  await expect.poll(async () => (await saved(request, projectId)).measurements?.length).toBe(1)
  await page.reload()
  await expect(tapes(page)).toHaveCount(1)
  await click(page, 512, 1884) // on its number, over the Wall
  await expect(page.locator('aside h2')).toHaveText('Measurement')
  await expect(page.locator('aside')).toContainText('Distance: 55 1/2"')
  await expect(page.locator('aside')).toContainText('From: Wall 55 1/2", corner')
  await expect(page.locator('.tape.selected')).toHaveCount(1)
  await page.keyboard.press('Delete')
  await expect(tapes(page)).toHaveCount(0)
  await expect(page.locator('.workspace svg line.wall')).toHaveCount(9)
  await button(page, 'Undo').click()
  await expect(tapes(page)).toHaveCount(1)
  await click(page, 512, 1884)
  await page.getByRole('button', { name: 'Delete Measurement' }).click()
  await expect(tapes(page)).toHaveCount(0)
})

test('a Measurement follows its item, and goes and comes back with it', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await measure(page, RIGHT, FLOOR)
  await expect(tapes(page)).toHaveText(['27 3/4"'])
  const [from, to] = [await planToClient(page, 400, 1920), await planToClient(page, 400, 2240)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
  await expect(tapes(page)).toHaveText([/^4[78]/]) // 20" further away, to the pixel
  await page.keyboard.press('Delete')
  await expect(page.locator('.workspace svg line.wall')).toHaveCount(8)
  await expect(tapes(page)).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(tapes(page)).toHaveCount(1)
})

test('the Change Plan can be measured but not edited, and each page keeps its own', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'change-plan'))
  for (const name of ['Select', 'Ruler', 'Undo', 'Redo']) await expect(button(page, name)).toBeVisible()
  await expect(button(page, 'Draw Walls')).toBeHidden()
  const before = await saved(request, projectId)
  await measure(page, LEFT, RIGHT)
  await expect(tapes(page)).toHaveText(['55 1/2"'])
  await button(page, 'Undo').click()
  await expect(tapes(page)).toHaveCount(0)
  await expect(button(page, 'Undo')).toBeDisabled()
  await button(page, 'Redo').click()
  await expect.poll(async () => (await saved(request, projectId)).measurements?.length).toBe(1)
  const after = await saved(request, projectId)
  expect([after.existingPlan, after.proposedPlan]).toEqual([before.existingPlan, before.proposedPlan])

  await page.locator('g.box.fridge rect').first().click() // an item: Delete does nothing to it here
  await page.keyboard.press('Delete')
  await expect(tapes(page)).toHaveCount(1)
  await openScreen(page, 'Proposed Plan')
  await expect(page.locator('.workspace svg line.wall')).toHaveCount(8)
  await expect(tapes(page)).toHaveCount(0)
})

for (const screen of ['existing', 'proposed', 'change-plan'])
  test(`a tape is dragged off its line and back on the ${screen} page, a step of Undo each time`, async ({ page, projectId, request }) => {
    const offset = async () => (await saved(request, projectId)).measurements?.[0]?.offset
    await page.goto(projectPath(projectId, screen))
    await measure(page, LEFT, RIGHT)
    await click(page, 512, 1884)
    await expect(page.locator('aside h2').first()).toHaveText('Measurement')
    await expect(page.locator('.tape.selected')).toHaveCount(1)
    await button(page, 'Undo').click() // the click was no step
    await expect(tapes(page)).toHaveCount(0)
    await button(page, 'Redo').click()

    await drag(page, [512, 1884], [700, 1564])
    await expect(tapes(page)).toHaveText(['55 1/2"'])
    await expect(page.locator('.tape .to-point')).toHaveCount(1)
    await expect.poll(offset).toBeLessThan(-280) // 20" up, to the pixel
    const up = await offset()
    expect(up).toBeGreaterThan(-360)
    expect(Number.isInteger(up / 16)).toBe(true)
    await page.reload()
    await expect(tapes(page)).toHaveCount(1)
    await click(page, 512, 1884 + up)
    await expect(page.locator('aside')).toContainText('Distance: 55 1/2"')
    await click(page, 80, 1884 + up / 2) // a dashed line lets a click through, here to the empty plan
    await expect(page.locator('.tape.selected')).toHaveCount(0)

    await drag(page, [512, 1884 + up], [512, 1884]) // it snaps back
    await expect(page.locator('.tape .to-point')).toHaveCount(0)
    await expect.poll(offset).toBe(0)
    await button(page, 'Undo').click()
    await expect(page.locator('.tape .to-point')).toHaveCount(1)
    await expect.poll(offset).toBe(up)
  })

test('a Measurement deleted while its tape is dragged stays deleted', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await measure(page, LEFT, RIGHT)
  const [from, to] = [await planToClient(page, 512, 1884), await planToClient(page, 512, 1564)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await expect(page.locator('.tape .to-point')).toHaveCount(1)
  await page.keyboard.press('Delete')
  await expect(tapes(page)).toHaveCount(0)
  await page.mouse.up()
  await button(page, 'Undo').click() // one step brings it back, on its line
  await expect(tapes(page)).toHaveCount(1)
  await expect(page.locator('.tape .to-point')).toHaveCount(0)
})

test('the Project Packet and the fitted view take in a tape dragged past the plan', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const svg = page.locator('.workspace svg').first()
  const top = async (of: typeof svg) => Number((await of.getAttribute('viewBox'))!.split(' ')[1])
  const before = await top(svg)
  await openScreen(page, 'Project Packet')
  const packet = page.locator('#existing svg.plan-drawing')
  const packetBefore = await top(packet)
  await openScreen(page, 'Existing Plan')
  await measure(page, LEFT, RIGHT)
  await drag(page, [512, 1884], [512, before + 100])
  expect(await top(svg)).toBe(before)
  await button(page, 'Reset view').click()
  await expect.poll(() => top(svg)).toBeLessThan(before)
  await openScreen(page, 'Project Packet')
  await expect(packet.locator('.tape .to-point')).toHaveCount(1)
  expect(await top(packet)).toBeLessThan(packetBefore)
})

test('Show measurements hides them on that page, in print and in the packet, and is no step of Undo', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await expect(show(page)).toBeChecked()
  await measure(page, LEFT, RIGHT)
  await openScreen(page, 'Project Packet')
  await expect(page.locator('svg .tape text')).toHaveText(['55 1/2"'])
  await expect(page.getByText('Yellow tape: a Measurement')).toHaveCount(1) // in the legend of that plan alone

  await openScreen(page, 'Existing Plan')
  await measure(page, RIGHT, FLOOR)
  await show(page).uncheck()
  await expect(tapes(page)).toHaveCount(0)
  await button(page, 'Undo').click() // takes back the second Measurement
  await expect(show(page)).not.toBeChecked()
  await expect.poll(async () => { const p = await saved(request, projectId); return [p.measurements.length, p.measurementsHidden] }).toEqual([1, ['existing']])
  await openScreen(page, 'Project Packet')
  await expect(page.getByRole('heading', { name: 'Existing Plan' }).first()).toBeVisible()
  await expect(page.locator('svg .tape')).toHaveCount(0)

  await openScreen(page, 'Proposed Plan')
  await expect(show(page)).toBeChecked()
  await openScreen(page, 'Existing Plan')
  await expect(show(page)).not.toBeChecked()
  await button(page, 'Ruler').click() // turns it on
  await expect(show(page)).toBeChecked()
  await expect(tapes(page)).toHaveCount(1)
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`tapes on the plan in ${colorScheme} mode, and in print`, async ({ page, projectId }) => {
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'existing'))
    await measure(page, LEFT, RIGHT)
    await measure(page, [1444, 388], [3000, 2000]) // a diagonal from the corner of the room
    await measure(page, [3008, 1008], [3008, 1056]) // too short for its number
    await drag(page, [512, 1884], [512, 1564]) // off its line, and selected
    await expect(page.locator('.tape.selected')).toHaveCount(1)
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot()
    if (colorScheme === 'dark') return // it prints as in light mode
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect(page.locator('.scale')).toContainText('Scale')
    await expect(page).toHaveScreenshot()
  })
