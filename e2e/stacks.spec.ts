import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test } from './fixtures.ts'

const selected = (page: Page) => page.locator('aside h2').first()
const outline = (page: Page) => page.locator('.workspace > svg .selected-outline')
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
  await press(page, SPOT.x, SPOT.y - 208) // on the range's back edge, where the hood is in front
  await expect(selected(page)).toHaveText(/^Hood/)

  await openScreen(page, 'Change Plan')
  await page.locator('.changes').getByRole('button', { name: 'Range', exact: true }).click()
  await expectOutlined()
  await expect(outline(page).locator('rect')).toHaveCSS('stroke', await range.locator('rect').evaluate((e) => getComputedStyle(e).stroke)) // Add's colour
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(outline(page)).toHaveCount(0)
})
