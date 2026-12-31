import { expect, type Page } from '@playwright/test'
import { deleteProject, editProject, openScreen, projectPath, test } from './fixtures'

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
    for (const address of ['/', '/help', '/help/tasks', projectPath('no-such-project')]) {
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
  const row = (name: string) => page.getByRole('row').filter({ has: page.getByRole('rowheader', { name, exact: true }) })
  const focused = page.locator(':focus')
  const link = (name: string) => row(name).getByRole('link') // the only one in the row, so there is no Open
  await expect(link(`Keyboard ${projectId}`)).toHaveText(`Keyboard ${projectId}`)
  await link(`Keyboard ${projectId}`).press('Enter')
  await expect(page).toHaveURL(projectPath(projectId, 'overview'))
  await page.goBack()
  await link(`Keyboard ${projectId}`).focus()
  for (const action of ['Rename', 'Duplicate']) {
    await page.keyboard.press('Tab')
    await expect(focused).toHaveText(action)
  }
  await page.keyboard.press('Enter')
  const copy = row(`Keyboard ${projectId} (copy)`)
  await expect(copy).toHaveCount(1)
  await expect(page.getByRole('table').getByRole('textbox')).toHaveCount(0)

  // Rename selects the name, so typing replaces it. Escape keeps the old name, as an empty one does; Enter saves.
  const field = page.getByRole('textbox', { name: `Name of Keyboard ${projectId} (copy)`, exact: true })
  await copy.getByRole('button', { name: 'Rename' }).focus()
  for (const [typed, key] of [['Not this', 'Escape'], ['', 'Enter']]) {
    await page.keyboard.press('Enter')
    await expect(field).toBeFocused()
    await page.keyboard.press('Backspace')
    await expect(field).toHaveValue('')
    await page.keyboard.type(typed)
    await page.keyboard.press(key)
    await expect(field).toHaveCount(0)
    await expect(copy.getByRole('button', { name: 'Rename' })).toBeFocused()
  }
  await page.keyboard.press('Enter')
  await page.keyboard.type(`Renamed ${projectId}`)
  await page.keyboard.press('Enter')
  const renamed = row(`Renamed ${projectId}`)
  await expect(renamed.getByRole('button', { name: 'Rename' })).toBeFocused()
  await expect(page.getByRole('table').getByRole('textbox')).toHaveCount(0)
  await expect(link(`Renamed ${projectId}`)).toHaveText(`Renamed ${projectId}`)
  await renamed.getByRole('button', { name: 'Delete' }).press('Enter')
  await renamed.getByRole('button', { name: 'Delete for good' }).press('Enter')
  await expect(renamed).toHaveCount(0)

  await page.getByRole('textbox', { name: 'Project name' }).fill(`New ${projectId}`)
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/projects\/[^/]+\/overview$/)
  await expect(page.locator('h1')).toHaveText(`New ${projectId}`)
  await deleteProject(request, new URL(page.url()).pathname.split('/')[2])
})

test('clicking elsewhere saves a new name, and only one Project is renamed at a time', async ({ page, projectId }) => {
  await listOnly(page, projectId)
  await page.goto('/')
  const rows = page.locator('tbody tr')
  const fields = page.getByRole('table').getByRole('textbox')
  await rows.getByRole('button', { name: 'Duplicate' }).click()
  await expect(rows).toHaveCount(2)
  await rows.first().getByRole('button', { name: 'Rename' }).click()
  await fields.fill(`First ${projectId}`)
  await rows.last().getByRole('button', { name: 'Rename' }).click()
  await expect(rows.first().getByRole('rowheader')).toHaveText(`First ${projectId}`)
  await expect(fields).toHaveCount(1)
  await expect(rows.last().getByRole('textbox')).toBeFocused()
  await fields.fill(`Second ${projectId}`)
  await page.locator('h1').click()
  await expect(fields).toHaveCount(0)
  await expect(rows.getByRole('rowheader')).toHaveText([`First ${projectId}`, `Second ${projectId}`])
  await rows.last().getByRole('button', { name: 'Delete' }).click()
  await rows.last().getByRole('button', { name: 'Delete for good' }).click()
  await expect(rows).toHaveCount(1)
  await rows.getByRole('link', { name: `First ${projectId}`, exact: true }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'overview'))
})

test('Escape saves nothing, even of a name with spaces around it', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.name = `Spaced ${projectId} ` })
  await listOnly(page, projectId)
  await page.goto('/')
  let saves = 0
  page.on('request', (r) => { if (r.method() === 'PUT') saves++ })
  await page.getByRole('button', { name: 'Rename' }).click()
  await page.keyboard.type('Not this')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Rename' })).toBeFocused()
  await page.getByRole('button', { name: 'Duplicate' }).click() // a save that does happen, so any before it has been seen
  await expect.poll(() => saves).toBeGreaterThan(0)
  expect(saves).toBe(1)
  await page.locator('tbody tr').last().getByRole('button', { name: 'Delete' }).click()
  await page.getByRole('button', { name: 'Delete for good' }).click()
})

test('leaving the Project list ends a rename', async ({ page, projectId }) => {
  await listOnly(page, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  await openScreen(page, 'Projects')
  await page.getByRole('button', { name: 'Rename' }).click()
  await page.goBack()
  await expect(page).toHaveURL(/overview$/)
  await page.goForward()
  await expect(page.getByRole('button', { name: 'Rename' })).toBeVisible()
  await expect(page.getByRole('table').getByRole('textbox')).toHaveCount(0)
})

test('renaming a Project with a long name leaves the rows where they are', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.name = 'A kitchen with a very long name '.repeat(12).trim() })
  await listOnly(page, projectId)
  await page.goto('/')
  await page.evaluate(() => document.fonts.ready)
  const height = async () => (await page.locator('tbody tr').boundingBox())!.height
  const before = await height()
  await page.getByRole('button', { name: 'Rename' }).click()
  await expect(page.getByRole('table').getByRole('textbox')).toBeFocused()
  expect(Math.abs((await height()) - before)).toBeLessThan(2)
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
    for (const address of ['/help', projectPath('no-such-project'), '/help/tasks', '/help?q=stock+length']) {
      await page.goto(address)
      await expect(page.locator('h1')).toBeVisible()
      await page.evaluate(() => document.fonts.ready)
      await expect(page).toHaveScreenshot()
    }
  })
}
