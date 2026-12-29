import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test, openSection } from './fixtures.ts'

const PANELS = ['Base end panel', 'Wall end panel', 'Tall end panel', 'Refrigerator end panel']
const panels = (page: Page) => page.locator('.workspace > svg g.end-panel')
const field = (page: Page, label: string) => page.locator('aside').getByLabel(label, { exact: true })
const selected = (page: Page) => page.locator('aside h2').first()
const press = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, x, y)
  await page.mouse.click(at.x, at.y)
}
const place = async (page: Page, name: string, x: number, y: number) => {
  await page.getByRole('button', { name, exact: true }).click()
  await press(page, x, y)
  await expect(selected(page)).toHaveText(name)
}
// The middle of an End Panel on the screen: the only one, or the one of a kind.
const middle = async (page: Page, kind = 'end-panel') => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const { x, y, width, height } = (await page.locator(`.workspace > svg g.${kind} rect`).boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}

test('each End Panel is placed from the palette, sized in its panel, and listed as a Cabinet to buy', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const [i, name] of PANELS.entries()) {
    await place(page, name, 1800 + 300 * i, 1400)
    await expect(page.locator('aside summary')).toHaveText(['Details', 'Size and position', /^Changes/, 'Legend']) // no Front
    await openSection(page, 'Details')
    for (const label of ['Finish', 'Name', 'Cabinet Code', 'Notes']) await expect(field(page, label)).toBeEditable()
    await expect(page.getByLabel(/^Finished (left|right) side$/)).toHaveCount(0)
    await openSection(page, 'Size and position')
    await expect(field(page, 'Width')).toHaveValue('3/4"')
    for (const label of ['Depth', 'Height', 'Height off floor']) await expect(field(page, label)).toBeEditable()
  }
  await field(page, 'Height').fill('90')
  await field(page, 'Width').fill('1 1/2')
  await field(page, 'Width').press('Enter')
  await expect(field(page, 'Height')).toHaveValue('90"')
  await expect(panels(page)).toHaveCount(4)
  await expect(page.locator('.workspace > svg g.end-panel text')).toHaveCount(0)

  await openScreen(page, 'Cabinets')
  for (const name of PANELS) await expect(page.getByRole('rowheader', { name, exact: true })).toBeVisible()
  await page.reload()
  for (const name of PANELS) await expect(page.getByRole('rowheader', { name, exact: true })).toBeVisible()
})

test('an End Panel between other boxes can be pressed a few pixels off, and dragged', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await place(page, 'Island', 2300, 1500)
  await place(page, 'Base end panel', 2690, 1500)
  await press(page, 1700, 1800)
  await expect(selected(page)).toHaveCount(0)
  for (const off of [-5, 5]) {
    const at = await middle(page)
    await page.mouse.click(at.x + off, at.y)
    await expect(selected(page)).toHaveText('Base end panel')
    await press(page, 1700, 1800)
  }
  const from = await middle(page)
  await page.mouse.move(from.x + 3, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 63, from.y, { steps: 5 })
  await page.mouse.up()
  expect((await middle(page)).x - from.x).toBeGreaterThan(40)
})

for (const theme of ['light', 'dark'] as const)
  test(`End Panels in ${theme} mode`, async ({ page, projectId }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto(projectPath(projectId, 'existing'))
    for (const [i, name] of PANELS.entries()) await place(page, name, 2000 + 200 * i, 1500)
    await press(page, 1700, 1800)
    await page.mouse.move(0, 0)
    const [first, last] = [await middle(page, 'base-end-panel'), await middle(page, 'refrigerator-end-panel')]
    await expect(page).toHaveScreenshot({ clip: { x: first.x - 40, y: first.y - 70, width: last.x - first.x + 80, height: 140 } })
  })

test('an End Panel keeps its name in notices, on the Change Plan and in the Packet', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.cabinetLines = [{ id: 'hh', company: 'Acme', style: 'Shaker', codes: {}, prices: {}, notSupplied: [] }]
    const panel = { kind: 'base-end-panel', angle: 0, width: 12, depth: 384, height: 552, elevation: 0 }
    p.existingPlan.cabinets.push({ ...panel, id: 'gone', position: { x: 2000, y: 1500 } })
    p.proposedPlan.cabinets.push({ ...panel, id: 'new', position: { x: 2400, y: 1500 } })
    // a stub Wall with no room for a second panel on it
    p.proposedPlan.walls.push({ id: 'stub', start: { x: 2800, y: 1500 }, length: 16, angle: 0, thickness: 72, loadBearing: false })
    p.proposedPlan.cabinets.push({ ...panel, id: 'stuck', position: { x: 2808, y: 1728 }, wall: { wallId: 'stub', along: 8, side: 1 } })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await panels(page).nth(1).dispatchEvent('pointerdown', { button: 0, pointerId: 1 })
  await page.getByRole('button', { name: 'Duplicate Base end panel' }).click()
  await expect(page.getByText('No room beside this Base end panel.', { exact: true })).toBeVisible()

  await openScreen(page, 'Change Plan')
  await expect(page.locator('.changes li', { hasText: 'Base end panel' })).toHaveCount(3)
  await expect(page.locator('.workspace > svg g.end-panel.ghost rect')).toHaveCSS('fill-opacity', '0')

  await openScreen(page, 'Project Packet')
  await expect(page.locator('.cabinet-lines').getByRole('rowheader', { name: 'Base end panel', exact: true })).toHaveCount(2)
  await expect(page.locator('.packet svg g.end-panel').first()).toBeAttached()
})

test('an End Panel goes past the open end of a Wall, and is refused where there is no room', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    // a Wall in the open, with two Base Cabinets that touch, the last ending where it does
    p.existingPlan.walls.push({ id: 'open', start: { x: 2000, y: 1200 }, length: 896, angle: 0, thickness: 72, loadBearing: false })
    const base = (id: string, along: number) => ({ id, kind: 'base-cabinet', angle: 0, width: 384, depth: 384, height: 552, elevation: 0, position: { x: 2000 + along, y: 1428 }, wall: { wallId: 'open', along, side: 1 } })
    p.existingPlan.cabinets.push(base('one', 320), base('two', 704))
  })
  const saved = async () => {
    const rows = await (await request.get('/api/projects')).json()
    const { existingPlan } = rows.find((r: { project: { id: string } }) => r.project.id === projectId).project
    return existingPlan.cabinets.filter((c: { kind: string }) => c.kind === 'base-end-panel').map((c: { position: { x: number }; width: number }) => [c.position.x - c.width / 2, c.position.x + c.width / 2])
  }
  const notice = page.getByText('No room for an End Panel here: move the Cabinets apart first.', { exact: true })
  const undo = page.getByRole('button', { name: 'Undo', exact: true })
  await page.goto(projectPath(projectId, 'existing'))

  await page.getByRole('button', { name: 'Base end panel', exact: true }).click()
  await press(page, 2512, 1428)
  await expect(notice).toBeVisible()
  await expect(panels(page)).toHaveCount(0)
  await expect(undo).toBeDisabled()

  await press(page, 2928, 1428) // the tool is still in hand
  await expect(selected(page)).toHaveText('Base end panel')
  await expect(notice).toHaveCount(0)
  await expect.poll(saved).toEqual([[2896, 2908]])
  await openSection(page, 'Size and position')
  await field(page, 'Width').fill('1 1/2')
  await field(page, 'Width').press('Enter')
  await expect.poll(saved).toEqual([[2896, 2920]])

  await page.reload()
  await expect(panels(page)).toHaveCount(1)
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y)
    await page.mouse.down()
    await page.mouse.move(to.x, to.y, { steps: 5 })
    await page.mouse.up()
  }
  const from = await middle(page)
  await drag(from, await planToClient(page, 2512, 1428))
  await expect(notice).toBeVisible()
  expect((await middle(page)).x).toBeCloseTo(from.x, 0)
  await expect(undo).toBeDisabled()
  expect(await saved()).toEqual([[2896, 2920]])

  // as Help has it: one Cabinet out of the way, the End Panel beside the other, and the first back up to it
  await drag(await planToClient(page, 2320, 1428), await planToClient(page, 2224, 1428))
  await place(page, 'Base end panel', 2494, 1428)
  await expect.poll(saved).toEqual([[2896, 2920], [2500, 2512]])
  await drag(await planToClient(page, 2224, 1428), await planToClient(page, 2304, 1428))
  await expect.poll(async () => {
    const rows = await (await request.get('/api/projects')).json()
    return rows.find((r: { project: { id: string } }) => r.project.id === projectId).project.existingPlan.cabinets.find((c: { id: string }) => c.id === 'one').position.x
  }).toBe(2308)

  // with both sides covered, it can be made no wider
  await press(page, 1700, 1800) // off the Cabinet just dragged, which is in front while it is selected
  await press(page, 2506, 1428)
  await expect(selected(page)).toHaveText('Base end panel')
  await openSection(page, 'Size and position')
  await field(page, 'Width').fill('3')
  await field(page, 'Width').press('Enter')
  await expect(notice).toBeVisible()
  await field(page, 'Width').fill('1/2')
  await field(page, 'Width').press('Enter')
  await expect(notice).toHaveCount(0)
  await expect.poll(async () => (await saved())[1][1] - (await saved())[1][0]).toBe(8)
})
