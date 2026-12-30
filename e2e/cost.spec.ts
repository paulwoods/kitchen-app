import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, openSection, planToClient, projectPath, saveBusyProject, test } from './fixtures'

// The Budget's expected total, and how many Changes are not priced, in the heading of the plans' Changes list.
const heading = (page: Page) => page.locator('aside summary', { hasText: 'Changes' })
const cost = (page: Page) => heading(page).locator('.cost')
const notPriced = (page: Page) => heading(page).locator('small')
const notPricedCount = async (page: Page) => Number.parseInt(await notPriced(page).innerText())
const allowance = (page: Page, name: string) => page.getByRole('spinbutton', { name: `Allowance for ${name}` })
const amount = (text: string) => Number(text.replace(/[^\d.]/g, ''))
const budgetTotal = async (page: Page) => (await page.getByRole('table', { name: 'Budget' }).locator('tfoot [data-label="Expected"]').innerText()).trim()

test('the Proposed Plan and the Change Plan head their Changes with the total on the Budget, and the Existing Plan has none', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId) // with a Contingency, and money tied to no Change
  await page.goto(projectPath(projectId, 'budget'))
  const total = await budgetTotal(page)
  expect(amount(total)).toBeGreaterThan(0)
  for (const screen of ['proposed', 'change-plan']) {
    await page.goto(projectPath(projectId, screen))
    for (const section of ['Changes', 'Legend']) {
      await openSection(page, section)
      await expect(cost(page)).toHaveText(`· ${total}`)
      await expect(notPriced(page)).toHaveText(/^\d+ not priced$/)
    }
  }
  await page.goto(projectPath(projectId, 'existing'))
  await expect(page.locator('aside summary')).toHaveText(['Legend'])
  await expect(page.locator('aside')).not.toContainText('$')
})

test('a Cabinet with no cost is counted as not priced, until it has an Allowance', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(cost(page)).toHaveText('· $0.00')
  const before = await notPricedCount(page)
  await page.locator('.palette').getByRole('button', { name: 'Island', exact: true }).click()
  const at = await planToClient(page, 700, 1000)
  await page.mouse.click(at.x, at.y)
  await expect(notPriced(page)).toHaveText(`${before + 1} not priced`)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(notPriced(page)).toHaveText(`${before} not priced`)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(notPriced(page)).toHaveText(`${before + 1} not priced`)
  await openScreen(page, 'Budget')
  await allowance(page, 'Add Island').fill('1200')
  await allowance(page, 'Add Island').press('Enter')
  await allowance(page, 'Remove Wall').fill('0') // free, so priced
  await allowance(page, 'Remove Wall').press('Enter')
  await openScreen(page, 'Proposed Plan')
  await expect(cost(page)).toHaveText('· $1,200.00')
  await expect(notPriced(page)).toHaveText(`${before - 1} not priced`)
})

test('the total follows a Side as it is saved, and the count follows a drag before it is let go', async ({ page, projectId, request }) => {
  const rectangle = (x: number, y: number) => [{ x, y }, { x: x + 768, y }, { x: x + 768, y: y + 384 }, { x, y: y + 384 }]
  await editProject(request, projectId, (p) => {
    p.proposedPlan.countertops.push({ id: 'top', points: rectangle(2700, 2844), height: 576, material: 'Quartz' })
    p.unitPrices = { 'countertop:quartz': 6500 }
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(cost(page)).toHaveText('· $520.00') // 4' × 2' at $65
  // Resized: the total follows the Side as it is saved.
  await page.locator('.workspace > svg .countertop polygon').first().dispatchEvent('pointerdown', { button: 0, pointerId: 1 })
  await page.locator('.workspace > svg .countertop polygon').first().dispatchEvent('pointerup', { button: 0, pointerId: 1 })
  await openSection(page, 'Size and position')
  const side = page.locator('aside').getByLabel('Side 1', { exact: true })
  await side.fill('36')
  await side.press('Enter')
  await expect(side).toHaveValue('36"')
  await expect(cost(page)).not.toHaveText('· $520.00')
  const resized = await cost(page).innerText()
  // The fridge stands where it does today, so moving it is a Change with no cost, before it is let go.
  const before = await notPricedCount(page)
  await page.evaluate(() => window.scrollTo(0, 0)) // on a phone the field is below the plan
  const from = await planToClient(page, 4560, 1024)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x - 40, from.y, { steps: 4 })
  await expect(notPriced(page)).toHaveText(`${before + 1} not priced`)
  await page.mouse.up()
  await expect(notPriced(page)).toHaveText(`${before + 1} not priced`)
  await openScreen(page, 'Budget')
  expect(`· ${await budgetTotal(page)}`).toBe(resized)
})

test('with every Change priced there is no second line, and a six-figure total fits and prints', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  const box = (await cost(page).boundingBox())!
  const title = (await heading(page).locator('.count').boundingBox())!
  expect(box.y).toBe(title.y)
  await openScreen(page, 'Budget')
  const fields = page.getByRole('spinbutton', { name: /^Allowance for/ })
  await expect(fields.first()).toBeVisible()
  const ids = await fields.count()
  for (let i = 0; i < ids; i++) {
    await fields.nth(i).fill(i ? '0' : '987654.32')
    await fields.nth(i).press('Enter')
  }
  await openScreen(page, 'Proposed Plan')
  await expect(cost(page)).toHaveText('· $987,654.32')
  await expect(notPriced(page)).toHaveCount(0)
  const wide = page.viewportSize()!.width > 700
  if (wide) {
    expect((await cost(page).boundingBox())!.y).toBe((await heading(page).locator('.count').boundingBox())!.y) // on one line
    expect(await page.locator('aside').evaluate((a) => a.scrollWidth - a.clientWidth)).toBeLessThanOrEqual(0)
    for (const section of ['Legend', 'Changes']) {
      await openSection(page, section)
      await expect(heading(page)).toBeInViewport({ ratio: 0.99 })
    }
    await page.locator('aside button.pick', { hasText: 'Tall' }).first().click()
    for (const section of ['Details', 'Size and position', 'Front']) {
      await openSection(page, section)
      await expect(heading(page)).toBeInViewport({ ratio: 0.99 })
    }
  }
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(cost(page)).toBeVisible()
})
