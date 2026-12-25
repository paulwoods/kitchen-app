import { expect, type Page } from '@playwright/test'
import { openScreen, planToClient, projectPath, test } from './fixtures.ts'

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
// The middle of an End Panel on the screen.
const middle = async (page: Page, i: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const { x, y, width, height } = (await panels(page).nth(i).locator('rect').boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}

test('each End Panel is placed from the palette, sized in its panel, and listed as a Cabinet to buy', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const [i, name] of PANELS.entries()) {
    await place(page, name, 1800 + 300 * i, 1400)
    await expect(field(page, 'Width')).toHaveValue('3/4"')
    await expect(page.getByLabel(/^Finished (left|right) side$/)).toHaveCount(0)
    for (const label of ['Depth', 'Height', 'Height off floor', 'Finish', 'Name', 'Cabinet Code', 'Notes']) await expect(field(page, label)).toBeEditable()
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
  await expect(field(page, 'Width')).toHaveCount(0)
  for (const off of [-5, 5]) {
    const at = await middle(page, 0)
    await page.mouse.click(at.x + off, at.y)
    await expect(selected(page)).toHaveText('Base end panel')
    await press(page, 1700, 1800)
  }
  const from = await middle(page, 0)
  await page.mouse.move(from.x + 3, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + 63, from.y, { steps: 5 })
  await page.mouse.up()
  expect((await middle(page, 0)).x - from.x).toBeGreaterThan(40)
})

for (const theme of ['light', 'dark'] as const)
  test(`End Panels in ${theme} mode`, async ({ page, projectId }) => {
    await page.emulateMedia({ colorScheme: theme })
    await page.goto(projectPath(projectId, 'existing'))
    for (const [i, name] of PANELS.entries()) await place(page, name, 2000 + 200 * i, 1500)
    await press(page, 1700, 1800)
    await page.mouse.move(0, 0)
    const [first, last] = [await middle(page, 0), await middle(page, 3)]
    await expect(page).toHaveScreenshot({ clip: { x: first.x - 40, y: first.y - 70, width: last.x - first.x + 80, height: 140 } })
  })
