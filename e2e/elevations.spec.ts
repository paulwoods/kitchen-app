import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, stopClock, test } from './fixtures'

const SOUTH = 'a46959a9-f059-493a-895c-2ed76978e848' // the Wall with the Cabinets on it, on both plans
const MIDDLE = '1aade525-9949-435a-b13d-10cda3b7ed5c' // only on the Existing Plan
const title = (page: Page) => page.locator('.elevations h2')
const drawing = (page: Page) => page.locator('.elevation')
const keyPlan = (page: Page) => page.getByRole('group', { name: 'Key plan' })
const choice = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true })

test('an Elevation opens from the sidebar, and the list, the key plan and Back all choose one', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  await openScreen(page, 'Elevations')
  await expect(choice(page, 'Plan')).toHaveValue('proposed')
  await expect(title(page)).toHaveText('Kitchen A')
  await expect(page.locator('.elevations [role=status]')).toHaveCount(0)

  await choice(page, 'Elevation').selectOption('Kitchen D')
  await expect(title(page)).toHaveText('Kitchen D')
  await expect(page).toHaveURL(new RegExp(`elevations\\?plan=proposed&elevation=${SOUTH}\\.r0$`))
  await expect(drawing(page)).toHaveAccessibleName('Kitchen D: Tall, Base, Plates, Wall')
  await expect(drawing(page).locator('.cabinet')).toHaveCount(4) // and not the two standing free
  await expect(keyPlan(page).locator('[aria-current]')).toHaveAccessibleName('Kitchen D')

  // By its letter on the key plan, which lets a click through to the side it is on.
  const letter = (await keyPlan(page).getByRole('link', { name: 'Kitchen A' }).locator('text').boundingBox())!
  await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2)
  await expect(title(page)).toHaveText('Kitchen A')
  await expect(drawing(page).locator('.opening')).toHaveCount(2)
  await page.goBack()
  await expect(title(page)).toHaveText('Kitchen D')
  await page.reload()
  await expect(title(page)).toHaveText('Kitchen D')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test("a Wall's panel links to each of its Elevations, on both plans", async ({ page, projectId }) => {
  for (const [screen, wall, y, names] of [['proposed', SOUTH, 3264, ['Kitchen D']], ['existing', MIDDLE, 2704, ['Kitchen D', 'Kitchen E']]] as const) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace > svg')).toBeVisible()
    const at = await planToClient(page, 2000, y)
    await page.mouse.click(at.x, at.y)
    const links = page.locator('aside p', { hasText: 'Elevations:' }).getByRole('link')
    await expect(links).toHaveText([...names])
    await links.last().click()
    await expect(page).toHaveURL(new RegExp(`elevations\\?plan=${screen}&elevation=${wall}`))
    await expect(title(page)).toHaveText(names.at(-1)!)
    await expect(choice(page, 'Plan')).toHaveValue(screen)
    await page.goBack()
    await expect(page.locator('.workspace > svg')).toBeVisible()
  }
})

test('every letter on the key plan opens its own Elevation', async ({ page, projectId }) => {
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=existing`) // where two of them face each other across a narrow strip
  await expect(title(page)).toHaveText('Kitchen A')
  const names = await choice(page, 'Elevation').locator('option').allTextContents()
  expect(names.length).toBeGreaterThan(6)
  for (const name of names) {
    await keyPlan(page).scrollIntoViewIfNeeded()
    const letter = (await keyPlan(page).getByRole('link', { name, exact: true }).locator('text').boundingBox())!
    await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2)
    await expect(title(page)).toHaveText(name)
  }
})

test('the height comes from the Ceiling Height, and a note says when none is measured', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'elevations'))
  await expect(page.getByText("Ceiling Height not measured: Walls drawn 8' high")).toBeVisible()
  const height = async () => Number(await drawing(page).locator('.wall-face').getAttribute('height'))
  expect(await height()).toBe(96 * 16)
  await editProject(request, projectId, (p) => { p.proposedPlan.spaces[0].ceilingHeight = 100 * 16 })
  await page.reload()
  await expect(title(page)).toBeVisible()
  await expect(page.getByText('Ceiling Height not measured')).toHaveCount(0)
  expect(await height()).toBe(100 * 16)
})

test('an Elevation that is gone gives way to another, and a plan with none says what to do', async ({ page, projectId, request }) => {
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${MIDDLE}.r0`)
  await expect(page.getByRole('status')).toHaveText('The Elevation you asked for is not on the Proposed Plan. This is Kitchen A.')
  await expect(drawing(page)).toBeVisible()
  await editProject(request, projectId, (p) => { Object.assign(p.proposedPlan, { walls: [], openings: [], cabinets: [], appliances: [], fixtures: [], moldings: [] }) })
  await page.reload()
  await expect(page.getByText('There are no Elevations to show yet')).toBeVisible()
  await expect(drawing(page)).toHaveCount(0)
  await page.locator('.elevations').getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'proposed'))
})

test('an Elevation in dark mode', async ({ page, projectId }) => {
  await stopClock(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
  await expect(title(page)).toHaveText('Kitchen D')
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot()
})
