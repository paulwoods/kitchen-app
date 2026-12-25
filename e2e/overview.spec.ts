import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, projectPath, saveBusyProject, test } from './fixtures'

// What each line says is tested in src/overview.test.ts.
const lines = (page: Page) => page.locator('.overview li a')
const card = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true })
const figures = async (page: Page, title: string) => Object.fromEntries(await card(page, title).locator('dl > div').evaluateAll((all) => all.map((d) => [d.querySelector('dt')!.textContent!, d.querySelector('dd')!.textContent!])))

test('every figure matches its own screen', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId))
  await openScreen(page, 'Overview')
  const [money, tasks, purchases, permits] = [await figures(page, 'Budget'), await figures(page, 'Tasks'), await figures(page, 'Purchases'), await figures(page, 'Permits')]
  const done = await page.locator('#tasks-done').textContent()

  await card(page, 'Budget').getByRole('link', { name: 'Budget' }).click()
  const total = page.locator('.budget tfoot td')
  await expect(total).toHaveText(['', ...Object.values(money)])
  expect(Object.keys(money)).toEqual(['Expected', 'Committed', 'Paid', 'Still owed'])

  // How many of a screen's fields read each word.
  const counted = async (words: string[], fields: string) => {
    const values = await page.locator(fields).evaluateAll((all) => all.map((s) => (s as HTMLSelectElement).selectedOptions[0].text))
    return Object.fromEntries(words.map((w) => [w, String(values.filter((v) => v === w).length)]))
  }
  await openScreen(page, 'Tasks')
  await expect(page.locator('.task').first()).toBeVisible()
  expect(tasks).toEqual(await counted(['Not started', 'In progress', 'Blocked', 'Done'], '[aria-label^="Status of"]'))
  expect(done).toBe(`${tasks.Done} of ${await page.locator('.task').count()} done`)
  await openScreen(page, 'Purchases')
  await expect(page.locator('.purchase-table')).toBeVisible()
  expect(purchases).toEqual(await counted(['Needed', 'Ordered', 'Delivered'], '[aria-label^="Status of"]'))
  await openScreen(page, 'Permits')
  await expect(page.locator('.inspection-table').first()).toBeVisible()
  expect(permits).toEqual(await counted(['Passed', 'Pending', 'Failed'], '[aria-label^="Result of"]'))
})

test('a status on the Tasks card opens the Tasks with it', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  await card(page, 'Tasks').getByRole('link', { name: 'Blocked' }).click()
  await expect(page).toHaveURL(/\/tasks\?status=blocked$/)
  await expect(page.locator('.task')).toHaveCount(1)
})

test('each thing that needs attention is a line, serious first, that leads to where it can be fixed', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  await expect(lines(page).first()).toBeVisible()
  const all = await lines(page).evaluateAll((links) => links.map((a) => ({
    href: a.getAttribute('href')!, name: a.querySelector('b')!.textContent!, text: a.querySelector('span')!.textContent!, list: a.closest('ul')!.getAttribute('aria-label'),
  })))
  expect(all.map((l) => l.list)).toEqual(all.map((l) => l.list).sort().reverse()) // Serious, then Less serious
  for (const words of ['Done, but', 'renegotiate?', 'since it was ordered', 'Failed: Header too short', 'Starts before', 'Orphaned:', 'Blocked', 'Undecided']) expect(all.map((l) => l.text).join('\n'), words).toContain(words)
  for (const [i, { href, name, text }] of all.entries()) {
    await lines(page).nth(i).click()
    await expect(page).toHaveURL(href)
    // The screen says the same, a sentence at a time, of the same thing.
    const found = page.locator('main')
    const said = text.replace(/^.* suggested: /, '')
    if (text !== 'Blocked' && !text.startsWith('Failed')) await expect(found, href).toContainText(said.split(/(?<=\.) (?=Starts)/)[0])
    await expect(found, href).toContainText(name.replace(/^Quote: |, \$.*|, Rough-in$/g, ''))
    await page.goBack()
    await expect(lines(page)).toHaveCount(all.length)
  }
})

test('a link low on the page opens its screen at the top, and a filter there leaves the scroll alone', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.setViewportSize({ width: 390, height: 844 }) // where the whole page scrolls
  await page.goto(projectPath(projectId, 'overview'))
  await card(page, 'Permits').getByRole('link').click()
  await expect(page.locator('.screen-name')).toHaveText('Permits')
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  await page.evaluate(() => scrollTo(0, 100))
  await page.getByRole('searchbox').fill('a')
  await page.getByLabel('Filter by type').selectOption('Building')
  await expect(page).toHaveURL(/type=building/)
  expect(await page.evaluate(() => scrollY)).toBe(100)
})

test('with nothing wrong or nothing at all, it says so', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const key of Object.keys(p)) if (!['id', 'name', 'schemaVersion', 'existingPlan'].includes(key)) delete p[key]
  })
  await page.goto(projectPath(projectId, 'overview'))
  await expect(page.getByText('Nothing needs attention.')).toBeVisible()
  await expect(lines(page)).toHaveCount(0)
  await expect(page.getByText('0 of 0 done')).toBeVisible()
  expect(await page.getByRole('progressbar').evaluate((p: HTMLProgressElement) => p.position)).toBe(0)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('Nothing needs attention.')).toBeVisible()
})

test('it fits any width, and prints cleanly', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(lines(page).first()).toBeVisible()
    expect(await page.locator('.overview').evaluate((e) => e.scrollWidth - e.clientWidth), `at ${width}`).toBe(0)
  }
  await page.setViewportSize({ width: 720, height: 960 }) // 7.5in by 10in, inside the margins
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => document.fonts.ready)
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden()
  await expect(page).toHaveScreenshot({ fullPage: true })
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`the Overview in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await saveBusyProject(request, projectId)
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'overview'))
    await expect(lines(page).first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot({ fullPage: true })
  })
