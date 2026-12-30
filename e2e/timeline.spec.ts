import { expect, type Page } from '@playwright/test'
import { editProject, LANDSCAPE, pdfPages, projectPath, saveBusyProject, stopClock, test } from './fixtures'

// Where the bars and markers fall is tested in src/domain/timeline.test.ts.
const bars = (page: Page) => page.locator('.timeline .bar')
const open = async (page: Page, id: string, search = '') => {
  await page.goto(projectPath(id, 'tasks') + search)
  await page.getByRole('button', { name: 'Timeline' }).click()
  await page.evaluate(() => document.fonts.ready)
}
// More Tasks than a page has room for at their usual size, with and without dates, over most of a year.
const fill = (p: { taskOverrides: Record<string, object> }) => {
  for (let i = 0; i < 90; i++) {
    const date = new Date(Date.UTC(2027, 0, 1 + i * 3)).toISOString().slice(0, 10)
    p.taskOverrides[`manual:${i}`] = { name: `Task ${i} with a name that goes on for longer than there is room for on paper`, trade: 'demo', phase: 'demo', ...(i % 3 && { start: date }) }
  }
}

test.beforeEach(({ page }) => stopClock(page))

test('the table is shown first, and the Timeline has a bar for each dated Task, and the rest listed apart', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(page.getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.timeline')).toHaveCount(0)
  const tasks = await page.locator('.task').count()
  await page.getByRole('button', { name: 'Timeline' }).click()
  await expect(page.locator('.task')).toHaveCount(0)
  await expect(page.locator('.timeline .group .name')).toHaveText(['Demo', 'Inspection', 'Close-up', 'Install', 'Purchases expected'])
  for (const name of [
    'Remove Wall, 2027-01-01 to 2027-01-02, Done', 'Building rough-in inspection, 2027-01-15, Not started, Result: failed',
    'Close up, 2026-12-30 to 2026-12-31, Blocked', 'Install Fridge, 2027-02-01, In progress',
  ]) await expect(page.getByRole('button', { name, exact: true })).toBeVisible()
  expect(await bars(page).count() + await page.locator('.timeline li').count()).toBe(tasks)
  await expect(page.getByRole('img', { name: 'Fridge, expected 2027-02-19, Ordered' })).toBeVisible()
  await expect(page.locator('.timeline .status', { hasText: 'Result: failed' })).toHaveText('Not started Result: failed')
  await expect(page.locator('.timeline .today')).toHaveText('Today')
  await expect(page).toHaveScreenshot()
})

test('the search and filters choose the bars, and with no dates there is a message instead', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await open(page, projectId, '?trade=drywall')
  await expect(bars(page)).toHaveCount(1)
  await page.getByRole('searchbox').fill('fridge')
  await expect(bars(page)).toHaveCount(0)
  await page.getByLabel('Filter by Trade').selectOption('')
  await expect(page.getByRole('button', { name: /^Install Fridge/ })).toBeVisible()
  await page.getByRole('searchbox').fill('remove drain')
  await expect(page.locator('.timeline')).toContainText('None of these Tasks has a date yet.')
  await expect(page.locator('.timeline .chart')).toHaveCount(0)
  await expect(page.locator('.timeline li')).toHaveText(['Remove Drain Not started'])
})

test("a click on a bar, or Enter, goes to its Task's row in the table", async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await open(page, projectId)
  await page.getByRole('button', { name: /^Install Fridge/ }).click()
  const row = (name: string) => page.locator('.task', { has: page.getByLabel(`Status of ${name}`, { exact: true }) })
  await expect(row('Install Fridge')).toBeFocused()
  await expect(row('Install Fridge')).toBeInViewport()
  await expect(row('Install Fridge')).toHaveCSS('outline-style', 'solid')
  await expect(page.getByRole('button', { name: 'Table' })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Timeline' }).click()
  await page.getByRole('button', { name: /^Remove Wall/ }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: /^Building rough-in/ })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(row('Building rough-in inspection')).toBeFocused()

  // The switch itself goes to no row.
  await page.getByRole('button', { name: 'Timeline' }).click()
  await page.getByRole('button', { name: 'Table' }).click()
  await expect(page.getByRole('button', { name: 'Table' })).toBeFocused()
})

test('a bar reached by keyboard comes out from under the names', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.setViewportSize({ width: 390, height: 900 })
  await open(page, projectId)
  const clear = () => page.locator('.bar:focus').evaluate((bar) => {
    const [b, name, chart] = [bar, bar.closest('.chart')!.querySelector('.name')!, bar.closest('.table-scroll')!].map((e) => e.getBoundingClientRect())
    return b.left >= name.right && b.right <= chart.right
  })
  const count = await bars(page).count()
  for (const [key, step] of [['Tab', 1], ['Shift+Tab', -1]] as const) for (let i = 0; i < count; i++) {
    if (i + step < 0 || i + step >= count) continue
    const next = bars(page).nth(i + step)
    await bars(page).nth(i).focus()
    // Puts the next one behind the names, if it is far enough along to go there.
    await next.evaluate((bar) => { bar.closest('.table-scroll')!.scrollLeft += bar.getBoundingClientRect().left - 60 })
    await page.keyboard.press(key)
    await expect(next).toBeFocused()
    await expect.poll(clear, `${key} from bar ${i}`).toBe(true)
  }
})

test('undoing the only Task goes back to the form that adds one', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const key of Object.keys(p)) if (!['id', 'name', 'existingPlan'].includes(key)) delete p[key]
  })
  await page.goto(projectPath(projectId, 'tasks'))
  await page.getByLabel('Task name').fill('Order dumpster')
  await page.getByRole('button', { name: 'Add Task' }).click()
  await page.getByRole('button', { name: 'Timeline' }).click()
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByText('No Tasks yet')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Add Task' })).toBeVisible()
})

test('it fits the width, and where a day would be too narrow the chart alone scrolls, its names staying put', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await open(page, projectId)
  const chart = page.locator('.timeline .table-scroll')
  for (const [width, scrolls] of [[390, true], [1440, false]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await expect.poll(() => chart.evaluate((e) => e.scrollWidth > e.clientWidth), `at ${width}`).toBe(scrolls) // once the page has its new width
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `at ${width}`).toBeLessThanOrEqual(width)
    expect(await page.locator('.tasks').evaluate((e) => e.scrollWidth - e.clientWidth), `at ${width}`).toBe(0)
  }
  await page.setViewportSize({ width: 390, height: 900 })
  const name = page.locator('.timeline .name', { hasText: 'Remove Wall' }) // and its status with it
  const bar = page.getByRole('button', { name: /^Remove Wall/ })
  const x = async (of: typeof name) => Math.round((await of.boundingBox())!.x)
  await expect.poll(() => chart.evaluate((e) => e.scrollWidth > e.clientWidth)).toBe(true)
  const [nameAt, barAt] = [await x(name), await x(bar)]
  await chart.evaluate((e) => e.scrollTo(200, 0))
  await expect.poll(() => x(bar)).toBe(barAt - 200)
  await expect.poll(() => x(name)).toBe(nameAt)
})

for (const many of [false, true])
  test(`it prints on one landscape page, ${many ? 'however many Tasks there are' : 'with its filters named'}`, async ({ page, projectId, request }) => {
    await saveBusyProject(request, projectId)
    if (many) await editProject(request, projectId, fill)
    await open(page, projectId, many ? '' : '?attention=yes')
    await page.setViewportSize({ width: 960, height: 720 }) // 10in by 7.5in, inside the margins
    await page.emulateMedia({ media: 'print' })
    await expect(page.locator('.filtered')).toHaveCount(many ? 0 : 1)
    await expect(bars(page).first()).toBeVisible()
    expect(await page.evaluate(() => [document.documentElement.scrollWidth <= 960, document.documentElement.scrollHeight <= 720])).toEqual([true, true])
    expect(await pdfPages(page)).toEqual([LANDSCAPE])
    await expect(page).toHaveScreenshot()
  })

test('the Project Packet has a landscape page of every Task after its Tasks, and none when no Task has a date', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, fill)
  await open(page, projectId)
  const counts = [await bars(page).count(), await page.locator('.timeline li').count()]
  await page.goto(`${projectPath(projectId, 'packet')}?trade=drywall`)
  const section = page.locator('#timeline')
  await expect(section.getByRole('heading')).toHaveText('Timeline')
  await expect(section.locator('.bar')).toHaveCount(counts[0])
  await expect(section.locator('li')).toHaveCount(counts[1])
  await expect(page.locator('#tasks + #timeline')).toHaveCount(1)
  await expect(section.getByRole('img', { name: 'Remove Wall, 2027-01-01 to 2027-01-02, Done', exact: true })).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await page.setViewportSize({ width: 960, height: 720 })
  await expect(section).toHaveCSS('page', 'landscape')
  const { width, height } = (await section.boundingBox())!
  expect([width <= 960, height <= 720]).toEqual([true, true])

  const pages = (await pdfPages(page)).filter(([w]) => w === LANDSCAPE[0]).length
  await page.emulateMedia({ media: null })
  await editProject(request, projectId, (p) => {
    for (const t of Object.values(p.taskOverrides) as ({ start?: string; end?: string } | null)[]) if (t) { delete t.start; delete t.end }
  })
  await page.reload()
  await expect(page.locator('#tasks')).toBeVisible()
  await expect(section).toHaveCount(0)
  await expect(page.getByRole('navigation', { name: 'Contents' })).not.toContainText('Timeline')
  await page.emulateMedia({ media: 'print' })
  expect((await pdfPages(page)).filter(([w]) => w === LANDSCAPE[0])).toHaveLength(pages - 1)
})

test('the Timeline in dark mode, which prints as it does from light', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.emulateMedia({ colorScheme: 'dark' })
  await open(page, projectId)
  await expect(page).toHaveScreenshot()
  await page.emulateMedia({ media: 'print' })
  await expect(page.locator('.bar.done').first()).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)')
  expect(await page.locator('.bar.done').first().evaluate((e) => getComputedStyle(e, '::before').backgroundColor)).toBe('rgb(4, 120, 87)')
})
