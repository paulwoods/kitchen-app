import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, projectPath, saveBusyProject, test } from './fixtures'

// The search and filters above each list. What matches is tested in src/filters.test.ts.
const bar = (page: Page) => page.getByRole('search')
const count = (page: Page) => bar(page).getByRole('status')
const names = (page: Page) => page.locator('.quiet tbody th b')
const SCREENS: [screen: string, filters: string[], search: string, total: string][] = [
  ['tasks', ['Filter by Trade', 'Filter by status', 'Filter by Subcontractor', 'Needs attention'], 'drywall', 'Tasks'],
  ['purchases', ['Filter by status', 'Needs attention'], 'barn', 'Purchases'],
  ['selections', ['Filter by status'], 'bosch', 'Selections'],
  ['subcontractors', ['Filter by Trade'], '555-0100', 'Subcontractors'],
  ['permits', ['Filter by type'], 'dismissed', 'Permits and suggestions'],
  ['cabinets', [], 'zzz', 'Cabinet'],
  ['budget', [], 'barn', 'lines'],
]

test('each list has its search and filters, and counts what they leave', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  for (const [screen, filters, search, many] of SCREENS) {
    await page.goto(projectPath(projectId, screen))
    await expect(count(page), screen).toHaveText(new RegExp(`^\\d+ ${many}$`))
    const controls = bar(page).locator('select, input[type=checkbox]')
    await expect(controls, screen).toHaveCount(filters.length)
    for (const name of filters) await expect(bar(page).getByLabel(name)).toBeVisible()
    await expect(bar(page).getByRole('button', { name: 'Clear' })).toHaveCount(0)
    const total = await count(page).textContent()
    await bar(page).getByRole('searchbox').fill(search)
    await expect(count(page), screen).toHaveText(`${search === 'zzz' ? 0 : 1} of ${total}`)
    await bar(page).getByRole('button', { name: 'Clear' }).click()
    await expect(count(page), screen).toHaveText(total!)
    await expect(count(page)).toBeFocused()
  }
})

test('filters combine, are kept in the address over a reload, and Back undoes one', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'tasks'))
  await page.getByLabel('Filter by Trade').selectOption('Drywall')
  await expect(page).toHaveURL(/\/tasks\?trade=drywall$/)
  await page.getByLabel('Filter by status').selectOption('Blocked')
  await expect(names(page)).toHaveText(['Close up'])
  await bar(page).getByRole('searchbox').pressSequentially('close')
  await expect(page).toHaveURL(/\?q=close&trade=drywall&status=blocked$/)
  await page.reload()
  await expect(names(page)).toHaveText(['Close up'])
  await expect(page.getByLabel('Filter by Trade')).toHaveValue('drywall')
  await expect(bar(page).getByRole('searchbox')).toHaveValue('close')
  await page.goBack() // one step for the status, and none for the letters
  await expect(page).toHaveURL(/\/tasks\?trade=drywall$/)
  await expect(page.getByLabel('Filter by status')).toHaveValue('')
  await page.goBack()
  await expect(page).toHaveURL(/\/tasks$/)
  await expect(page.getByLabel('Filter by Trade')).toHaveValue('')
})

test('an unknown value is ignored, and the sidebar links carry no filter', async ({ page, projectId }) => {
  await page.goto(`${projectPath(projectId, 'tasks')}?trade=wizard&q=zzz`)
  await expect(count(page)).toHaveText(/^0 of \d+ Tasks$/)
  await expect(page.getByLabel('Filter by Trade')).toHaveValue('')
  await page.getByRole('button', { name: 'Clear search and filters' }).click()
  await expect(count(page)).toHaveText(/^\d+ Tasks$/)
  await page.getByLabel('Filter by Trade').selectOption('Plumber')
  await openScreen(page, 'Purchases')
  await expect(page).toHaveURL(/\/purchases$/)
  await openScreen(page, 'Tasks')
  await expect(page).toHaveURL(/\/tasks$/)
})

test('a row edited until it no longer matches stays until the filters change', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(`${projectPath(projectId, 'tasks')}?status=blocked`)
  await page.getByLabel('Status of Close up').selectOption('done')
  await expect(names(page)).toHaveText(['Close up'])
  await expect(count(page)).toHaveText(/^1 of/)
  await bar(page).getByRole('searchbox').fill('c')
  await expect(names(page)).toHaveCount(0)

  // An Orphaned Task kept is stored anew, but it is the same row.
  await page.goto(`${projectPath(projectId, 'tasks')}?attention=yes&q=orphaned`)
  await page.getByRole('button', { name: 'Keep Install Sink' }).click()
  await expect(page.getByRole('button', { name: 'Delete Install Sink' })).toBeVisible()
})

test('adding what the filters would hide clears them, and what they would show does not', async ({ page, projectId }) => {
  const add = async (name: string) => {
    await page.getByLabel('Task name').fill(name)
    await page.getByRole('button', { name: 'Add Task' }).click()
    await expect(page.getByLabel(`Status of ${name}`)).toBeVisible()
  }
  await page.goto(`${projectPath(projectId, 'tasks')}?trade=owner-builder`)
  await add('Order dumpster')
  await expect(page).toHaveURL(/\?trade=owner-builder$/)
  await page.getByLabel('Filter by Trade').selectOption('Plumber')
  await add('Sweep up')
  await expect(page).toHaveURL(/\/tasks$/)

  await page.goto(`${projectPath(projectId, 'permits')}?type=mechanical`)
  await page.getByRole('button', { name: 'Add Permit' }).click()
  await expect(page).toHaveURL(/\/permits$/)
  await page.goto(`${projectPath(projectId, 'subcontractors')}?trade=flooring`)
  await page.getByLabel('Subcontractor name').fill('Ann')
  await page.locator('.picks').first().getByLabel('Plumber').check()
  await page.getByRole('button', { name: 'Add Subcontractor' }).click()
  await expect(page).toHaveURL(/\/subcontractors$/)
  await expect(names(page).last()).toHaveText('Ann')
})

test('a Payment the search would show leaves it, even when its money is the first tied to no Change', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.permits.push({ id: 'none', type: 'mechanical', changeIds: [] }) })
  await page.goto(`${projectPath(projectId, 'budget')}?q=joe`)
  await page.getByLabel('Payment date').fill('2027-01-02')
  await page.getByLabel('Payment amount ($)').fill('50')
  await page.getByLabel('Payee').fill('Joe')
  await page.getByLabel('Payment for').selectOption('permit:none')
  await page.getByRole('button', { name: 'Record Payment' }).click()
  await expect(names(page)).toHaveText(['Permit: Mechanical'])
  await expect(page).toHaveURL(/\?q=joe$/)
})

test('totals count everything, and say so while a search is on', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  for (const screen of ['budget', 'cabinets']) {
    await page.goto(projectPath(projectId, screen))
    const total = page.locator('.quiet tfoot tr')
    await expect(total).toBeVisible()
    const figures = await total.locator('td').allTextContents()
    await expect(total).not.toContainText('everything')
    await bar(page).getByRole('searchbox').fill('zzz')
    await expect(page.locator('.quiet tbody tr')).toHaveCount(0)
    await expect(total).toContainText('everything, not only what is shown')
    expect(await total.locator('td').allTextContents()).toEqual(figures)
  }
})

test('a filtered list prints as shown, naming its filters, and the Project Packet is the same with or without them', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.setViewportSize({ width: 720, height: 960 }) // 7.5in by 10in, inside the margins
  await page.goto(`${projectPath(projectId, 'tasks')}?trade=drywall&attention=yes&q=close`)
  const named = page.locator('.filtered')
  await expect(named).toBeHidden()
  await page.emulateMedia({ media: 'print' })
  await expect(named).toHaveText(/^Showing 1 of \d+ Tasks\. Trade: Drywall · Needs attention · Search: “close”$/)
  await expect(named).toBeVisible()
  await expect(bar(page)).toBeHidden()
  await expect(names(page)).toHaveText(['Close up'])
  await expect(page).toHaveScreenshot()

  const packet = async (search: string) => {
    await page.goto(projectPath(projectId, 'packet') + search)
    await expect(page.locator('#budget')).toBeVisible()
    await expect(page.locator('#attachments')).toContainText('None yet.')
    return page.locator('.packet').innerText()
  }
  expect(await packet('?trade=drywall&q=close')).toBe(await packet(''))
})

test('the search and filters fit any width, and are reached and named by keyboard', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  // The longest a filter can be: a Subcontractor's name.
  await editProject(request, projectId, (p) => { p.subcontractors[0].name = 'The Very Long Name Of A Family Plumbing And Heating Company Of Springfield' })
  for (const [screen, filters] of SCREENS) {
    await page.goto(`${projectPath(projectId, screen)}?q=a`)
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      await expect(bar(page)).toBeVisible()
      expect(await page.locator('.tasks').evaluate((e) => e.scrollWidth - e.clientWidth), `${screen} at ${width}`).toBe(0)
    }
    await bar(page).getByRole('searchbox').focus()
    for (const name of filters) {
      await page.keyboard.press('Tab')
      await expect(bar(page).getByLabel(name)).toBeFocused()
    }
    await page.keyboard.press('Tab')
    await expect(bar(page).getByRole('button', { name: 'Clear' })).toBeFocused()
  }
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`filtered Tasks in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await saveBusyProject(request, projectId)
    await page.emulateMedia({ colorScheme })
    await page.goto(`${projectPath(projectId, 'tasks')}?attention=yes`)
    await expect(count(page)).toHaveText(/^\d+ of \d+ Tasks$/)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot()
  })
