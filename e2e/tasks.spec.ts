import { expect, type Locator } from '@playwright/test'
import { editProject, test, projectPath } from './fixtures'

const COLUMNS = ['Task', 'Phase', 'Trade', 'Subcontractor', 'Status', 'Start', 'End', 'Actions']
const CLEAR = 'rgba(0, 0, 0, 0)'
const setDate = (field: Locator) => field.evaluate((e) => getComputedStyle(e.parentElement!, '::after').content)

test('the columns line up across every row and Phase, under their headings', async ({ page, projectId }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto(projectPath(projectId, 'tasks'))
  const tables = page.locator('.tasks table')
  await expect(tables.first().locator('thead th')).toHaveText(COLUMNS)
  expect(await tables.count()).toBeGreaterThan(2)
  // The fixture's first Task has a warning, which must not push its columns out of line.
  await expect(page.locator('.task').first().locator('.note')).toBeVisible()
  const lefts = await page.locator('.tasks tr').evaluateAll((rows) => rows.map((r) => [...r.children].map((c) => Math.round(c.getBoundingClientRect().left)).join()))
  expect(new Set(lefts).size).toBe(1)
  await expect(page.getByRole('table', { name: 'Demo' })).toBeVisible()
})

test('a field looks like text until its row is pointed at or it has the focus', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  const start = page.getByLabel('Start of Remove Drain')
  const trade = page.getByLabel('Trade for Remove Drain')
  for (const field of [start, trade]) await expect(field).toHaveCSS('border-top-color', CLEAR)
  expect(await setDate(start)).toContain('Set date')
  expect(await setDate(page.getByLabel('Start of Remove Wall'))).toBe('none')

  await page.locator('.task', { hasText: 'Remove Drain' }).locator('b').hover()
  for (const field of [start, trade]) await expect(field).not.toHaveCSS('border-top-color', CLEAR)
  await page.mouse.move(0, 0)
  await expect(trade).toHaveCSS('border-top-color', CLEAR)

  await start.click({ position: { x: 14, y: 14 } }) // one click on "Set date", and it can be typed in from the month
  await expect(start).not.toHaveCSS('border-top-color', CLEAR)
  expect(await setDate(start)).toBe('none')
  await page.keyboard.type('03042027')
  await page.keyboard.press('Enter')
  await expect(start).toHaveValue('2027-03-04')
})

test('every field of a Task is named for it, and edited with the keyboard alone', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  const row = page.locator('.task', { hasText: 'Remove Drain' })
  const field = (label: string) => row.getByLabel(`${label} Remove Drain`, { exact: true })
  await field('Phase for').focus()
  for (const label of ['Trade for', 'Subcontractor for', 'Status of', 'Start of', 'End of', 'Delete']) {
    await expect(async () => {
      if (!(await field(label).evaluate((e) => e === document.activeElement))) await page.keyboard.press('Tab') // a date takes a Tab for each part
      await expect(field(label)).toBeFocused({ timeout: 50 })
    }).toPass()
    if (label === 'Status of') await page.keyboard.type('Blocked')
    if (label === 'Start of') await page.keyboard.type('03042027')
    if (label === 'End of') await page.keyboard.type('03052027')
  }
  await expect(field('Start of')).toHaveValue('2027-03-04')
  await expect(field('End of')).toHaveValue('2027-03-05')
  await expect(field('Status of')).toHaveValue('blocked')
  await page.keyboard.press('Enter')
  await expect(row).toHaveCount(0)
})

test('a Task added by hand is given its Phase, then its Trade', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  await page.getByLabel('Task name').fill('Order dumpster')
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Phase for the new Task')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('Trade for the new Task')).toBeFocused()
})

test('at any width no Task is cut off, and without headings every field shows its label', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.taskOverrides['add:gone/install'] = { name: 'Fit the old sink', trade: 'countertop fabricator', phase: 'install', status: 'done' } // Orphaned: it has two buttons
  })
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(page.locator('.task').first()).toBeVisible()
  for (const width of [390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.locator('.tasks').evaluate((e) => e.scrollWidth - e.clientWidth), `at ${width}`).toBe(0)
    const spilt = await page.locator('.task :is(td, th)').evaluateAll((cells) => cells.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent))
    expect(spilt, `at ${width}`).toEqual([])
    const headed = await page.locator('.tasks thead').first().isVisible()
    expect(headed, `at ${width}`).toBe(width >= 1280)
    const labels = await page.locator('.task').first().locator('td').evaluateAll((cells) => cells.map((c) => getComputedStyle(c, '::before').content))
    expect(labels.slice(0, 6), `at ${width}`).toEqual(headed ? Array(6).fill('none') : COLUMNS.slice(1, 7).map((c) => `"${c}"`))
  }
})

test("an Inspection's result shows under its name, passed in green and failed in red", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.permits[0].inspections = { 'rough-in': { result: 'passed' }, framing: { result: 'failed', notes: 'Header too short' } }
  })
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(page.locator('th .note', { hasText: 'Passed' })).toHaveCSS('background-color', 'rgb(232, 245, 233)')
  await expect(page.locator('th .note', { hasText: 'Failed: Header too short' })).toHaveCSS('color', 'rgb(179, 38, 30)')
})

test('in forced colours an empty date does not read twice', async ({ page, projectId }) => {
  await page.emulateMedia({ forcedColors: 'active' })
  await page.goto(projectPath(projectId, 'tasks'))
  const start = page.getByLabel('Start of Remove Drain')
  await expect(start).toBeVisible()
  expect(await start.evaluate((e) => getComputedStyle(e.parentElement!, '::after').display)).toBe('none')
})

test('a touch screen underlines what can be edited', async ({ browser, projectId }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  await page.goto(projectPath(projectId, 'tasks'))
  const trade = page.getByLabel('Trade for Remove Drain')
  await expect(trade).toHaveCSS('border-top-color', CLEAR)
  await expect(trade).not.toHaveCSS('border-bottom-color', CLEAR)
  for (const field of await page.locator('.task').first().locator('input, select, button').all()) expect((await field.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await context.close()
})

test('the Tasks print whole on a letter page', async ({ page, projectId }) => {
  await page.setViewportSize({ width: 720, height: 960 }) // 7.5in by 10in, inside the margins
  await page.goto(projectPath(projectId, 'tasks'))
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.tasks thead').first()).toBeVisible()
  await expect(page.getByLabel('Start of Remove Drain')).toBeHidden() // an unset date prints blank
  expect(await setDate(page.getByLabel('Start of Remove Drain'))).toBe('none')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(720)
  await expect(page).toHaveScreenshot()
})
