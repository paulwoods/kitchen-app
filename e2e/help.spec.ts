import { expect, type Page } from '@playwright/test'
import { openMenu, projectPath, test } from './fixtures'

const SCREENS = ['overview', 'existing', 'proposed', 'change-plan', 'elevations', '3d-model', 'tasks', 'subcontractors', 'permits', 'attachments', 'cabinets', 'selections', 'purchases', 'warranties', 'budget', 'packet']
const helpLink = (page: Page) => page.getByRole('link', { name: 'Help', exact: true })
const openHelp = async (page: Page, title: string) => {
  await openMenu(page)
  const [help] = await Promise.all([page.waitForEvent('popup'), helpLink(page).click()])
  await expect(help.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
  return help
}
const title = (page: Page) => page.getByRole('heading', { level: 1 })
const expectShown = (page: Page, heading: string) => expect(page.getByRole('heading', { name: heading, exact: true })).toBeInViewport()
const helpNav = (page: Page, at: 'top' | 'bottom') => page.locator('.help-nav')[at === 'top' ? 'first' : 'last']().getByRole('link')

test('Help opens from the Project list in a new tab, at its section', async ({ page }) => {
  await page.goto('/')
  const help = await openHelp(page, 'Project list')
  await expect(help).toHaveURL('/help/projects')
  await expect(help).toHaveTitle('Project list · Help · Kitchen Remodel')
  await expect(page).toHaveURL('/')
})

test('Help opens from a Project screen at its section, leaves the screen as it was, and its address reloads', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  const plan = page.locator('.workspace > svg')
  await plan.click({ position: { x: 60, y: 60 } })
  await plan.hover({ position: { x: 200, y: 200 } })
  await expect(page.locator('.workspace .preview')).toHaveCount(1)
  const help = await openHelp(page, 'Existing Plan')
  await expect(help).toHaveURL('/help/existing')
  await expect(page.getByRole('button', { name: 'Draw Walls' })).toHaveAttribute('aria-pressed', 'true')
  await help.goto('/help/existing#shortcuts')
  await help.reload()
  await expectShown(help, 'Keyboard and mouse shortcuts')
})

test('every Project screen links to its own section, which is there, in place on screen and hidden in print', async ({ page, projectId }) => {
  for (const screen of SCREENS) {
    await page.goto(projectPath(projectId, screen))
    await openMenu(page)
    await expect(helpLink(page)).toHaveAttribute('href', `/help/${screen}`)
    await expect(helpLink(page)).toHaveAttribute('target', '_blank')
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByText('Help', { exact: true })).toBeHidden()
    await page.emulateMedia({ media: 'screen' })
    await page.goto(`/help/${screen}`)
    await expect(title(page)).toBeVisible()
    await expect(page).toHaveURL(`/help/${screen}`)
    expect(await page.evaluate(() => document.documentElement.scrollWidth), screen).toBeLessThanOrEqual(page.viewportSize()!.width)
    const [text, main] = await page.locator('main').evaluate((m) => [m.querySelector(':scope > p')!.getBoundingClientRect().width, m.clientWidth - parseFloat(getComputedStyle(m).paddingLeft) - parseFloat(getComputedStyle(m).paddingRight)])
    expect(text, screen).toBeCloseTo(main, 0) // the text fills the panel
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

const SECTIONS = ['Getting started', 'Project list', 'Overview', 'Existing Plan', 'Proposed Plan', 'Change Plan', 'Elevations', '3D Model', 'Tasks', 'Subcontractors', 'Permits', 'Attachments', 'Cabinets', 'Selections', 'Purchases', 'Warranties', 'Budget', 'Project Packet']
const contents = (page: Page) => page.getByRole('navigation', { name: 'Contents' }).getByRole('link')

test('the Contents list every section, open one from the keyboard, and an unknown section leads back to them', async ({ page }) => {
  await page.goto('/help/no-such-section')
  await expect(page).toHaveURL('/help')
  await expect(page).toHaveTitle('Help · Kitchen Remodel')
  await expect(contents(page)).toHaveText(SECTIONS)
  await contents(page).filter({ hasText: 'Tasks' }).focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/help/tasks')
  await expect(title(page)).toHaveText('Tasks')
  await expect(page).toHaveTitle('Tasks · Help · Kitchen Remodel')
  await page.goBack()
  await expect(contents(page)).toHaveText(SECTIONS)
})

test('a section is in order, links to the ones either side of it at its top and bottom, and prints by itself', async ({ page }) => {
  await page.goto('/help/proposed')
  const levels = await page.locator('h1, h2, h3, h4').evaluateAll((all) => all.map((h) => Number(h.tagName[1])))
  expect(levels.filter((l) => l === 1)).toHaveLength(1)
  for (const [i, level] of levels.entries()) expect(level - (levels[i - 1] ?? 0)).toBeLessThanOrEqual(1)

  for (const at of ['top', 'bottom'] as const) await expect(helpNav(page, at)).toHaveText(['Previous: Existing Plan', 'Contents', 'Next: Change Plan'])
  await helpNav(page, 'bottom').last().focus()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL('/help/change-plan')
  await expect(title(page)).toHaveText('Change Plan')
  await expect(title(page)).toBeInViewport() // at its top
  await helpNav(page, 'top').first().click()
  await expect(title(page)).toHaveText('Proposed Plan')
  await helpNav(page, 'top').nth(1).click()
  await expect(page).toHaveURL('/help')

  await page.goto('/help/start')
  await expect(helpNav(page, 'top')).toHaveText(['Contents', 'Next: Project list'])
  await page.goto('/help/packet')
  await expect(helpNav(page, 'bottom')).toHaveText(['Previous: Budget', 'Contents'])
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.sidebar')).toBeHidden()
  for (const nav of await page.locator('.help-nav').all()) await expect(nav).toBeHidden()
  await expect(title(page)).toBeVisible()
})

test('a link in a section goes to the exact spot, on another page or its own, as often as it is pressed', async ({ page }) => {
  await page.goto('/help/start')
  await page.locator('main').getByRole('link', { name: 'printing an Elevation' }).click()
  await expect(page).toHaveURL('/help/elevations#print-elevation')
  await expectShown(page, 'Print an Elevation to scale')
  await page.goto('/help/existing/') // the first press also drops the slash
  for (let i = 0; i < 2; i++) {
    await page.locator('main').getByRole('link', { name: 'Open a section of the panel' }).first().click()
    await expect(page).toHaveURL('/help/existing#sections')
    await expectShown(page, 'Open a section of the panel')
    await page.evaluate(() => scrollTo(0, 0))
  }
})

test('the search finds sections and the headings in them, and survives a reload and Back', async ({ page }) => {
  await page.goto('/')
  await page.goto('/help')
  const box = page.getByRole('searchbox', { name: 'Search Help' })
  await expect(page.getByRole('status')).toHaveText('18 sections')
  await box.pressSequentially('STOCK length')
  await expect(page).toHaveURL('/help?q=STOCK+length')
  await expect(page.getByRole('status')).toHaveText(/^\d of 18 sections$/)
  await expect(contents(page).filter({ hasText: /^Permits$/ })).toHaveCount(0)
  await page.reload()
  await expect(box).toHaveValue('STOCK length')
  await contents(page).filter({ hasText: 'Price molding by the stock length' }).click()
  await expect(page).toHaveURL('/help/cabinets#stock-length')
  await expectShown(page, 'Price molding by the stock length')
  await page.goBack()
  await expect(box).toHaveValue('STOCK length')
  await expect(contents(page).filter({ hasText: 'Price molding by the stock length' })).toBeVisible()
  await box.fill('heavy edge') // said only by the legend
  await expect(contents(page).filter({ hasText: 'What the marks mean' })).toBeVisible()
  await box.fill('no-such-word')
  await expect(page.getByText('No sections match.')).toBeVisible()
  await expect(contents(page)).toHaveCount(0)
  await page.goBack() // the typing left nothing behind it to go back through
  await expect(page).toHaveURL('/')
})
