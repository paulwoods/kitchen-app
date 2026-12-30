import { expect, type Page } from '@playwright/test'
import { openMenu, projectPath, test } from './fixtures'

const SCREENS = ['overview', 'existing', 'proposed', 'change-plan', 'elevations', '3d-model', 'tasks', 'subcontractors', 'permits', 'attachments', 'cabinets', 'selections', 'purchases', 'warranties', 'budget', 'packet']
const helpLink = (page: Page) => page.getByRole('link', { name: 'Help', exact: true })
const openHelp = async (page: Page) => {
  await openMenu(page)
  const [help] = await Promise.all([page.waitForEvent('popup'), helpLink(page).click()])
  await expect(help.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible()
  return help
}
const expectShown = (page: Page, heading: string) => expect(page.getByRole('heading', { level: 2, name: heading, exact: true })).toBeInViewport()

test('Help opens from the Project list in a new tab, at its section', async ({ page }) => {
  await page.goto('/')
  const help = await openHelp(page)
  await expect(help).toHaveURL('/help#projects')
  await expect(help).toHaveTitle('Help · Kitchen Remodel')
  await expectShown(help, 'Project list')
  await expect(page).toHaveURL('/')
})

test('Help opens from a Project screen at its section, leaves the screen as it was, and its address reloads', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  const plan = page.locator('.workspace > svg')
  await plan.click({ position: { x: 60, y: 60 } })
  await plan.hover({ position: { x: 200, y: 200 } })
  await expect(page.locator('.workspace .preview')).toHaveCount(1)
  const help = await openHelp(page)
  await expect(help).toHaveURL('/help#existing')
  await expectShown(help, 'Existing Plan')
  await expect(page.getByRole('button', { name: 'Draw Walls' })).toHaveAttribute('aria-pressed', 'true')
  await help.goto('/help#permits')
  await help.reload()
  await expectShown(help, 'Permits')
})

test('every Project screen links to its own section, in place on screen and hidden in print', async ({ page, projectId }) => {
  for (const screen of SCREENS) {
    await page.goto(projectPath(projectId, screen))
    await openMenu(page)
    await expect(helpLink(page)).toHaveAttribute('href', `/help#${screen}`)
    await expect(helpLink(page)).toHaveAttribute('target', '_blank')
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByText('Help', { exact: true })).toBeHidden()
    await page.emulateMedia({ media: 'screen' })
  }
})

test('a missing Project opens Help at the top, and the loading page has the link', async ({ page }) => {
  await page.goto(projectPath('no-such-project', 'tasks'))
  await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible()
  await openMenu(page)
  await expect(helpLink(page)).toHaveAttribute('href', '/help')
  await page.route('/api/projects', () => {}) // never answers
  await page.goto('/')
  await expect(page.getByText('Loading…')).toBeVisible()
  await openMenu(page)
  await expect(helpLink(page)).toBeVisible()
})

test('the Help page is in order, works from the keyboard, fits the window and prints without the sidebar', async ({ page }) => {
  await page.goto('/help')
  const levels = await page.locator('h1, h2, h3, h4').evaluateAll((all) => all.map((h) => Number(h.tagName[1])))
  expect(levels[0]).toBe(1)
  expect(levels.filter((l) => l === 1)).toHaveLength(1)
  for (const [i, level] of levels.entries()) if (i) expect(level - levels[i - 1]).toBeLessThanOrEqual(1)

  const contents = page.getByRole('navigation', { name: 'Contents' }).getByRole('link')
  await expect(contents).toHaveText([
    'Getting started', 'Project list', 'Overview', 'Existing Plan', 'Proposed Plan', 'Change Plan', 'Elevations', '3D Model', 'Tasks', 'Subcontractors', 'Permits', 'Attachments', 'Cabinets', 'Selections', 'Purchases', 'Warranties', 'Budget', 'Project Packet',
  ])
  await contents.filter({ hasText: 'Tasks' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/help#tasks')
  await expectShown(page, 'Tasks')

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.sidebar')).toBeHidden()
  await expect(page.getByRole('heading', { level: 1, name: 'Help' })).toBeVisible()
})
