import { expect, type Page } from '@playwright/test'
import { deleteProject, editProject, projectPath, test } from './fixtures'

// The pages that are not a Project's screen: they have the same header and panel as the ones that are.

const WIDTHS = [390, 768, 1024, 1440]
const box = async (page: Page, selector: string) => {
  const { x, y, width } = (await page.locator(selector).boundingBox())!
  return { x, y, width }
}
// Other tests' Projects share the database: the list shows only this one, if any.
const listOnly = (page: Page, id?: string) =>
  page.route('/api/projects', async (route) => {
    const response = await route.fetch()
    const rows: { project: { id: string } }[] = await response.json()
    await route.fulfill({ response, json: rows.filter((r) => r.project.id === id) })
  })

test('the Project list, Help and a missing Project are laid out as a Project screen is, at any width', async ({ page, projectId }) => {
  await listOnly(page, projectId)
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(projectPath(projectId, 'budget'))
    await expect(page.locator('h1')).toBeVisible()
    const [header, title] = [await box(page, 'header'), await page.locator('h1').evaluate((e) => getComputedStyle(e).font)]
    const panel = await box(page, 'main')
    for (const address of ['/', '/help', projectPath('no-such-project')]) {
      const at = `${address} at ${width}`
      await page.goto(address)
      await expect(page.locator('h1')).toBeVisible()
      expect(await box(page, 'header'), at).toEqual(header)
      expect(await page.locator('h1').evaluate((e) => getComputedStyle(e).font), at).toBe(title)
      expect((await page.locator('header').boundingBox())!.height, at).toBeGreaterThanOrEqual(await page.evaluate(() => (innerWidth > 700 ? 50 : 62))) // as tall as a row of buttons
      const main = await box(page, 'main')
      expect([main.x, main.width], at).toEqual([panel.x, panel.width])
      expect(await page.evaluate(() => document.documentElement.scrollWidth), at).toBeLessThanOrEqual(width)
      expect(await page.locator('main').evaluate((e) => e.scrollWidth - e.clientWidth), at).toBe(0)
    }
  }
})

test('Projects are created, renamed, duplicated and deleted with the keyboard alone', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.name = `Keyboard ${projectId}` })
  await page.goto('/')
  const name = page.getByRole('textbox', { name: `Name of Keyboard ${projectId}`, exact: true })
  await name.focus()
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toHaveText('Open')
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toHaveText('Duplicate')
  await page.keyboard.press('Enter')
  const copy = page.getByRole('row').filter({ has: page.getByRole('textbox', { name: `Name of Keyboard ${projectId} (copy)` }) })
  await expect(copy).toHaveCount(1)
  await copy.getByRole('textbox').focus()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type(`Renamed ${projectId}`)
  await page.keyboard.press('Enter')
  const renamed = page.getByRole('row').filter({ has: page.getByRole('textbox', { name: `Name of Renamed ${projectId}` }) })
  await renamed.getByRole('button', { name: 'Delete' }).press('Enter')
  await renamed.getByRole('button', { name: 'Delete for good' }).press('Enter')
  await expect(renamed).toHaveCount(0)

  await page.getByRole('textbox', { name: 'Project name' }).fill(`New ${projectId}`)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/projects\/[^/]+\/overview$/)
  await expect(page.locator('h1')).toHaveText(`New ${projectId}`)
  await deleteProject(request, new URL(page.url()).pathname.split('/')[2])
})

test('with no Projects, the list says how to start', async ({ page }) => {
  await listOnly(page)
  await page.goto('/')
  await expect(page.getByText('No Projects yet')).toBeVisible()
  await expect(page.getByRole('table')).toHaveCount(0)
})

test('a Project that could not be loaded says why, not only that it is missing', async ({ page, projectId, errors }) => {
  await page.route('/api/projects', (route) => route.abort())
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Could not open saved Projects')
  errors.length = 0 // the failed request, which is expected
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`Help and a missing Project in ${colorScheme} mode`, async ({ page }) => {
    await page.emulateMedia({ colorScheme })
    for (const address of ['/help', projectPath('no-such-project')]) {
      await page.goto(address)
      await expect(page.locator('h1')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await expect(page).toHaveScreenshot()
    }
  })
}
