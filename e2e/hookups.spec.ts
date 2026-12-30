import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, openSection, planToClient, projectPath, test } from './fixtures'

const SAID = 'Stove takes 240 V 40 A, but its outlet is 120 V 20 A.'
const marker = (page: Page) => page.getByRole('img', { name: /^Hookup not provided/ }) // the plan has Clearance Warnings too
const panel = (page: Page) => page.locator('aside')
const warning = (page: Page) => panel(page).locator('.clearance-item').filter({ hasNotText: 'Too little landing area' }) // the range has no counter beside it
// Clear of everything else, with an outlet that serves the range beside it.
const RANGE = { x: 0, y: -1000 }
const OUTLET = { x: 800, y: -1000 }
const select = async (page: Page, at: { x: number; y: number }) => {
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0)) // the panel is below the plan on a phone
  const { x, y } = await planToClient(page, at.x, at.y)
  await page.mouse.click(x, y)
}

test.beforeEach(async ({ request, projectId }) => {
  await editProject(request, projectId, (p) => {
    p.proposedPlan.appliances.push({ id: 'stove', kind: 'range', name: 'Stove', position: RANGE, angle: 0, width: 480, depth: 416, height: 576, elevation: 0 })
    p.proposedPlan.utilityPoints.push({ id: 'power', kind: 'outlet', position: OUTLET, height: 288, volts: 120, amps: 20, servedIds: ['stove'] })
  })
})

test('usual Hookups fill in, can be corrected, and warn of a circuit that is not provided until it is', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await select(page, RANGE)
  const changes = await panel(page).locator('.count').textContent()
  await openSection(page, 'Hookups')
  const [volts, amps, gas] = [panel(page).getByLabel('Volts'), panel(page).getByLabel('Amps'), panel(page).getByRole('checkbox', { name: 'Gas' })]
  await expect(volts).toHaveValue('')
  await expect(marker(page)).toHaveCount(0)
  await expect(panel(page)).toContainText("check the maker's instructions")

  await panel(page).getByRole('button', { name: 'Usual for gas' }).click()
  await expect(gas).toBeChecked()
  await expect(page.getByRole('img', { name: 'Hookup not provided: Stove takes gas, but is linked only to an outlet.' })).toBeVisible()
  await panel(page).getByRole('button', { name: 'Usual for electric' }).click()
  await expect(gas).not.toBeChecked()
  await expect(volts).toHaveValue('240')
  await expect(amps).toHaveValue('40')
  await expect(page.getByRole('img', { name: `Hookup not provided: ${SAID}` })).toBeVisible()
  await expect(warning(page).locator('.clearance-note')).toHaveText(`Hookup not provided: ${SAID}`)
  await expect(panel(page).locator('.count')).toHaveText(changes!)

  await amps.fill('20')
  await amps.press('Enter')
  await volts.fill('')
  await volts.press('Enter')
  await expect(marker(page)).toHaveCount(0)
  await volts.fill('240')
  await volts.press('Enter')
  await expect(marker(page)).toHaveCount(1)
  await select(page, OUTLET)
  await openSection(page, 'Details')
  await panel(page).getByLabel('Volts').fill('230')
  await panel(page).getByLabel('Volts').press('Enter')
  await expect(marker(page)).toHaveCount(0)
})

test('a Fixture has one button for its usual Hookups, and a faucet none', async ({ page, request, projectId }) => {
  const FAUCET = { x: 0, y: -2000 }
  const SINK = { x: 800, y: -2000 }
  await editProject(request, projectId, (p) => {
    const box = { angle: 0, width: 480, depth: 352, height: 128, elevation: 0 }
    p.proposedPlan.fixtures.push({ ...box, id: 'tap', kind: 'faucet', position: FAUCET }, { ...box, id: 'basin', kind: 'sink', position: SINK })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await select(page, FAUCET)
  await openSection(page, 'Hookups')
  await expect(panel(page).getByLabel('Volts')).toBeVisible()
  await expect(panel(page).getByRole('button', { name: /usual/i })).toHaveCount(0)
  await select(page, SINK)
  await panel(page).getByRole('button', { name: 'Fill in usual hookups' }).click()
  await expect(panel(page).getByRole('checkbox', { name: 'Drain' })).toBeChecked()
  await expect(panel(page).getByRole('checkbox', { name: 'Water supply' })).toBeChecked()
  await expect(marker(page)).toHaveCount(2)
})

test('a Hookup Warning is on the Overview and in the packet, and accepted leaves the plan and Overview until undone', async ({ page, request, projectId }) => {
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .changes')).toBeVisible()
  await expect(page.locator('#hookups')).toHaveCount(0) // none given yet
  await editProject(request, projectId, (p) => { p.proposedPlan.appliances.at(-1).hookups = { volts: 240, amps: 40 } })

  await page.goto(projectPath(projectId, 'overview'))
  const line = page.getByRole('list', { name: 'Less serious' }).getByRole('link').filter({ hasText: SAID })
  await line.click()
  await expect(page).toHaveURL(/\/proposed$/)
  await select(page, RANGE)
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  await warning(page).getByRole('button', { name: 'Accept' }).click()
  await saved
  await expect(marker(page)).toHaveCount(0)
  await expect(panel(page).getByText(`Accepted: ${SAID}`, { exact: true })).toBeVisible()
  await openScreen(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible()
  await expect(line).toHaveCount(0)

  await openScreen(page, 'Project Packet')
  await expect(page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Appliances and Fixtures' })).toHaveAttribute('href', '#hookups')
  await expect(page.locator('#hookups thead th')).toHaveText(['Item', 'Cutout', 'Hookups', 'Utility Points', 'Hookup Warnings'])
  await expect(page.locator('#hookups tbody tr')).toHaveCount(1)
  await expect(page.locator('#hookups tbody :is(th, td)')).toHaveText(['Stove', '', '240 V 40 A', 'Outlet 120 V 20 A', `Accepted: ${SAID}`])
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize({ width: 720, height: 900 })
  await expect(page.locator('#hookups')).toHaveCSS('break-before', 'page')
  expect(await page.locator('#hookups').evaluate((e) => e.scrollWidth)).toBeLessThanOrEqual(720)

  await page.emulateMedia({ media: null })
  await page.goto(projectPath(projectId, 'proposed'))
  await select(page, RANGE)
  await warning(page).getByRole('button', { name: 'Undo' }).click()
  await expect(marker(page)).toHaveCount(1)
})
