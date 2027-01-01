import { expect, type Page } from '@playwright/test'
import { deleteProject, editProject, openScreen, projectPath, saveBusyProject, stopClock, test } from './fixtures'

// What each line says is tested in src/overview.test.ts.
const card = (page: Page, title: string) => page.getByRole('region', { name: title, exact: true })
const lines = (page: Page) => card(page, 'Needs attention').getByRole('listitem').getByRole('link')
const coming = (page: Page) => card(page, 'Coming up').getByRole('listitem').getByRole('link')
const figures = async (page: Page, title: string) => Object.fromEntries(await card(page, title).locator('dl > div').evaluateAll((all) => all.map((d) => [d.querySelector('dt')!.textContent!, d.querySelector('dd')!.textContent!])))

// Start here's steps, and the heading that opens and closes them.
const steps = (page: Page) => page.locator('.start li a')
const startHere = (page: Page) => page.locator('summary', { has: page.getByRole('heading', { name: 'Start here', exact: true }) })

// What has Start here closed at first, besides a Change.
const RECORDED = ['taskOverrides', 'purchaseDetails', 'quotes', 'permits', 'payments', 'warranties']

test.beforeEach(({ page }) => stopClock(page))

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
  for (const words of ['Done, but', 'renegotiate?', 'since it was ordered', 'Failed: Header too short', 'Starts before', 'Orphaned:', 'Blocked', 'Undecided', 'the nearest']) expect(all.map((l) => l.text).join('\n'), words).toContain(words)
  for (const [i, { href, name, text }] of all.entries()) {
    await lines(page).nth(i).click()
    await expect(page).toHaveURL(href)
    // The screen says the same, a sentence at a time, of the same thing.
    const found = page.locator('main')
    if (href.endsWith('/proposed')) await expect(page.getByRole('img', { name: `${name}: ${text}` })).toBeVisible() // on the plan, until an item is selected
    else {
      const said = text.replace(/^.* suggested: /, '')
      if (text !== 'Blocked' && !text.startsWith('Failed')) await expect(found, href).toContainText(said.split(/(?<=\.) (?=Starts)/)[0])
      await expect(found, href).toContainText(name.replace(/^Quote: |, \$.*|, Rough-in$/g, ''))
    }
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

test('with nothing wrong and nothing dated, it says so', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const key of Object.keys(p)) if (!['id', 'name', 'schemaVersion', 'existingPlan'].includes(key)) delete p[key]
    p.existingPlan.appliances = [] // its fridge and microwave have no counter near them
    p.proposedPlan = structuredClone(p.existingPlan)
    p.proposedPlan.cabinets.pop() // its one Change
  })
  await page.goto(projectPath(projectId, 'overview'))
  await expect(page.getByText('Nothing needs attention.')).toBeVisible()
  await expect(page.getByText('Nothing is overdue, starts or is expected in the next 14 days.')).toBeVisible()
  await expect(lines(page)).toHaveCount(0)
  await expect(coming(page)).toHaveCount(0)
  await expect(page.getByText('0 of 1 done')).toBeVisible()
  expect(await page.getByRole('progressbar').evaluate((p: HTMLProgressElement) => p.position)).toBe(0)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('Nothing needs attention.')).toBeVisible()
})

test('what is coming up is by date, the overdue first, and each line finds it on its screen', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  const said = [
    'Close up Overdue: planned end Dec 31, 2026 Tasks', 'Building rough-in inspection Overdue: planned start Jan 15, 2027 Tasks',
    'Install Fridge Overdue: planned start Feb 1, 2027 Tasks', 'Fridge Expected Feb 19, 2027 Purchases',
  ]
  await expect(coming(page)).toHaveText(said)
  await expect(page.getByRole('list', { name: 'Overdue' }).getByRole('listitem')).toHaveCount(3)
  for (const [i, line] of said.entries()) {
    await coming(page).nth(i).click()
    await expect(page.locator('.screen-name')).toHaveText(line.split(' ').at(-1)!)
    await expect(page.locator('tbody th[scope=row] b').filter({ hasText: line.split(/ (?:Overdue|Expected)/)[0] })).toHaveCount(1)
    await page.goBack()
    await expect(coming(page)).toHaveCount(said.length)
  }
  // As Help says, a red line goes once its Task is Done or has a new date.
  await coming(page).nth(0).click()
  await page.getByLabel('Status of Close up').selectOption('Done')
  await openScreen(page, 'Overview')
  await expect(coming(page)).toHaveText(said.slice(1))
  await coming(page).nth(0).click()
  await page.getByLabel('Start of Building rough-in inspection').fill('2027-02-10')
  await page.getByLabel('Start of Building rough-in inspection').blur()
  await openScreen(page, 'Overview')
  await expect(coming(page)).toHaveText([said[2], 'Building rough-in inspection Starts Feb 10, 2027 Tasks', said[3]])
  // Or once its Purchase is Delivered.
  await page.clock.setFixedTime(new Date('2027-02-20T12:00:00'))
  await page.reload()
  await coming(page).filter({ hasText: 'Fridge Overdue: expected Feb 19, 2027' }).click()
  await page.getByLabel('Status of Fridge').selectOption('Delivered')
  await openScreen(page, 'Overview')
  await expect(coming(page)).toHaveText([said[2], 'Building rough-in inspection Overdue: planned start Feb 10, 2027 Tasks'])
})

test.describe('far from Greenwich', () => {
  for (const [timezoneId, time] of [['Pacific/Kiritimati', '2027-02-19T00:30:00+14:00'], ['Pacific/Honolulu', '2027-02-19T23:30:00-10:00']])
    test.describe(timezoneId, () => {
      test.use({ timezoneId })
      test('today is the date on the device', async ({ page, projectId, request }) => {
        await page.clock.setFixedTime(new Date(time))
        await saveBusyProject(request, projectId)
        await page.goto(projectPath(projectId, 'overview'))
        await expect(coming(page).last()).toHaveText('Fridge Expected Feb 19, 2027 Purchases') // not yet overdue
      })
    })
})

test('left open overnight, it catches up when the page is come back to', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  await expect(coming(page).last()).toContainText('Fridge Expected')
  await page.clock.setFixedTime(new Date('2027-02-20T08:00:00'))
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
  await expect(coming(page).last()).toContainText('Fridge Overdue: expected')
})

test('a new Project opens with Start here open above the rest, whose steps lead to their screens, and closed once it has a Change', async ({ page, request }) => {
  await page.goto('/')
  await page.getByLabel('Project name', { exact: true }).fill('Start here test')
  await page.getByRole('button', { name: 'New Project' }).click()
  await expect(page).toHaveURL(/\/projects\/[^/]+\/overview$/)
  const id = page.url().split('/').at(-2)!
  try {
    await expect(page.locator('main h2')).toHaveText(['Start here', 'Needs attention', 'Budget', 'Tasks', 'Purchases', 'Permits', 'Coming up'])
    await expect(page.getByText('Nothing needs attention.')).toBeVisible()
    await expect(page.getByText('Nothing is overdue, starts or is expected in the next 14 days.')).toBeVisible()
    for (const title of ['Tasks', 'Purchases', 'Permits']) expect(new Set(Object.values(await figures(page, title))), title).toEqual(new Set(['0']))
    await expect(steps(page).first()).toBeVisible()
    await expect(steps(page)).toHaveText(['Project list', 'Existing Plan', 'Proposed Plan', 'Change Plan', 'Cabinets', 'Tasks', 'Subcontractors', 'Selections', 'Purchases', 'Permits', 'Budget', 'Project Packet'])
    expect(await steps(page).evaluateAll((all) => all.map((a) => getComputedStyle(a).display))).toEqual(Array(12).fill('inline')) // in their sentences
    for (const [i, name] of (await steps(page).allTextContents()).entries()) {
      await steps(page).nth(i).click()
      if (i) await expect(page.locator('.screen-name')).toHaveText(name)
      else await expect(page).toHaveURL('/')
      await page.goBack()
      await expect(steps(page)).toHaveCount(12)
    }
    for (const width of [390, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      expect(await page.locator('.overview').evaluate((e) => e.scrollWidth - e.clientWidth), `at ${width}`).toBe(0)
    }

    const light = { id: 'l', kind: 'light', position: { x: 1600, y: 1600 }, height: 1536 }
    await expect(async () => editProject(request, id, (p) => (p.proposedPlan = { ...p.existingPlan, utilityPoints: [light] }))).toPass()
    await page.reload()
    await expect(startHere(page)).toBeVisible()
    await expect(steps(page).first()).toBeHidden()
  } finally {
    await deleteProject(request, id)
  }
})

test('with every Change undone, Start here starts closed while a Purchase is still ordered, and open with nothing recorded', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const recorded of RECORDED) delete p[recorded]
    p.existingPlan.appliances = [] // its fridge and microwave have no counter near them
    const fridge = { id: 'f', kind: 'fridge', position: { x: 1600, y: 1600 }, width: 576, depth: 480, height: 1120, rotation: 0 }
    p.proposedPlan = { ...p.existingPlan, appliances: [...p.existingPlan.appliances, fridge] }
  })
  await page.goto(projectPath(projectId, 'purchases'))
  await page.getByLabel('Status of Fridge').selectOption('Ordered')
  await expect(async () => editProject(request, projectId, (p) => {
    expect(p.purchaseDetails?.['add:f']?.status).toBe('ordered') // saved by the page
    p.proposedPlan = p.existingPlan
  })).toPass({ timeout: 10_000 })
  await page.goto(projectPath(projectId, 'overview'))
  await expect(lines(page)).toHaveText(['Purchase Its Change is gone since it was ordered: cancel or return it? Purchases'])
  await expect(steps(page).first()).toBeHidden()
  await editProject(request, projectId, (p) => { delete p.purchaseDetails })
  await page.reload()
  await expect(steps(page).first()).toBeVisible()
})

test('Start here opens and closes by mouse and keyboard, prints as it is, and the next visit forgets it', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'overview'))
  const first = steps(page).first()
  const printed = async (shown: boolean) => {
    await page.emulateMedia({ media: 'print' })
    await expect(first).toBeVisible({ visible: shown })
    await page.emulateMedia({ media: 'screen' })
  }
  await expect(startHere(page)).toBeVisible()
  await expect(first).toBeHidden()
  await printed(false)
  await startHere(page).click()
  await expect(first).toBeVisible()
  await printed(true)
  await startHere(page).press('Enter')
  await expect(first).toBeHidden()
  await startHere(page).press('Space')
  await expect(first).toBeVisible()
  expect((await startHere(page).boundingBox())!.height).toBeGreaterThanOrEqual(page.viewportSize()!.width > 700 ? 28 : 44) // room for a finger
  await openScreen(page, 'Tasks')
  await openScreen(page, 'Overview')
  await expect(startHere(page)).toBeVisible()
  await expect(first).toBeHidden()
})

test('every way of opening a Project leads to the Overview, and Back leaves it', async ({ page, projectId }) => {
  const overview = projectPath(projectId, 'overview')
  await page.goto('/')
  await page.locator(`a[href="${overview}"]`).click()
  await expect(page).toHaveURL(overview)
  for (const address of [projectPath(projectId), `${projectPath(projectId)}/`, projectPath(projectId, 'no-such-screen')]) {
    await page.goto('/help')
    await page.goto(address)
    await expect(page).toHaveURL(overview)
    await expect(page.locator('.screen-name')).toHaveText('Overview')
    await page.goBack()
    await expect(page).toHaveURL('/help')
  }
  await page.goto(projectPath(projectId, 'budget'))
  await expect(page.locator('.screen-name')).toHaveText('Budget')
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
    if (page.viewportSize()!.width > 700) await page.setViewportSize({ width: 1440, height: 1000 }) // all of it, where it scrolls in its panel
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot({ fullPage: true })
  })

for (const colorScheme of ['light', 'dark'] as const)
  test(`Start here in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await editProject(request, projectId, (p) => { for (const recorded of ['proposedPlan', ...RECORDED]) delete p[recorded] })
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'overview'))
    await expect(steps(page).first()).toBeVisible()
    if (page.viewportSize()!.width > 700) await page.setViewportSize({ width: 1440, height: 1000 }) // all of it, where it scrolls in its panel
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot({ fullPage: true })
  })
