import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, projectPath, stopClock, test } from './fixtures'

const DEMO = 'fced1b29-86ea-485a-838a-6f8babdedfb4' // a Subcontractor in the demo Trade
const FIRST = 'Door rubs on the frame'
const table = (page: Page) => page.getByRole('table', { name: 'Punch list' })
const names = (page: Page) => table(page).getByRole('textbox', { name: /^Description of/ }).evaluateAll((all) => all.map((e) => (e as HTMLTextAreaElement).value))

const saved = (more: object = {}) => ({ name: FIRST, trade: 'demo', phase: 'finish', punch: true, subcontractorId: DEMO, end: '2027-02-10', ...more })

test('a Punch Item is added, said to be about several things, edited in place and done', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(page.getByRole('heading', { name: 'Punch list' })).toBeVisible()
  await expect(table(page)).toHaveCount(0)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByRole('heading', { name: 'Punch list' })).toBeHidden() // with nothing under it
  await page.emulateMedia({ media: 'screen' })
  const description = page.getByLabel('Punch Item description')
  for (const name of [FIRST, 'Missing filler']) {
    await description.fill(name)
    await description.press('Enter')
    await expect(description).toHaveValue('')
  }
  expect(await names(page)).toEqual([FIRST, 'Missing filler'])
  await expect(page.locator('.task-table')).not.toContainText([FIRST])

  // What it is about, by ticking.
  const about = page.getByRole('group', { name: 'What Missing filler is about' })
  const summary = table(page).locator('tr', { has: page.getByLabel('Description of Missing filler') }).locator('summary')
  await summary.click()
  await about.getByRole('checkbox').first().check()
  await about.getByRole('checkbox', { name: /Fridge/ }).check()
  await expect(summary).toHaveText('Kitchen, Fridge (Kitchen)')

  // Every other edit keeps that, and puts the row where it now belongs.
  await page.getByLabel('Fix Missing filler by').fill('2027-02-10')
  await page.getByLabel('Fix Missing filler by').press('Enter')
  await expect.poll(() => names(page)).toEqual(['Missing filler', FIRST])
  await page.getByLabel('Description of Missing filler').fill('Filler beside the fridge')
  await page.getByLabel('Description of Missing filler').press('Enter')
  await page.getByLabel('Description of Filler beside the fridge').fill('  ')
  await page.getByLabel('Description of Filler beside the fridge').press('Enter')
  await page.getByRole('checkbox', { name: 'Filler beside the fridge is done' }).check()
  await expect.poll(() => names(page)).toEqual([FIRST, 'Filler beside the fridge'])
  await expect(table(page).locator('summary').last()).toHaveText('Kitchen, Fridge (Kitchen)')

  await page.getByRole('searchbox').fill('fridge kitchen filler')
  await expect.poll(() => names(page)).toEqual(['Filler beside the fridge'])
  await page.getByRole('searchbox').fill('')
  await page.getByRole('button', { name: 'Delete Filler beside the fridge' }).click()
  await expect.poll(() => names(page)).toEqual([FIRST])

  // Leaving a description as it was is no edit, even one saved with spaces the field would tidy.
  for (const name of ['Paint  chipped', 'Loose knob']) {
    await description.fill(name)
    await description.press('Enter')
    await expect(description).toHaveValue('')
  }
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect.poll(() => names(page)).toEqual([FIRST, 'Paint  chipped'])
  await page.getByLabel(/^Description of Paint/).focus()
  await page.getByLabel(/^Description of Paint/).blur()
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled()
})

test('a new Punch Item takes a Subcontractor of its Trade, a date and what it is about', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  const sub = page.getByLabel('Subcontractor for the new Punch Item')
  await page.getByLabel('Punch Item description').fill(FIRST)
  await expect(sub.locator('option')).toHaveText(['Unassigned'])
  await page.getByLabel('Trade for the new Punch Item').selectOption('demo')
  await sub.selectOption(DEMO)
  await page.getByLabel('Fix the new Punch Item by').fill('2027-02-10')
  await page.locator('form .about-picks summary').click()
  await page.getByRole('group', { name: 'What the new Punch Item is about' }).getByRole('checkbox', { name: 'Kitchen', exact: true }).check()
  await page.getByRole('button', { name: 'Add Punch Item' }).click()
  await expect(page.getByLabel(`Subcontractor for ${FIRST}`)).toHaveValue(DEMO)
  await expect(page.getByLabel(`Fix ${FIRST} by`)).toHaveValue('2027-02-10')
  await expect(table(page).locator('summary')).toHaveText('Kitchen')
  await expect(sub).toHaveValue('')
})

test("a Subcontractor's sheet lists the Punch Items they still owe, and Quotes offer none", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    Object.assign(p.taskOverrides, { 'manual:a': saved({ about: [p.proposedPlan.spaces[0].id, 'gone'] }), 'manual:b': saved({ name: 'Already fixed', status: 'done' }) })
  })
  await page.addInitScript(() => { window.print = () => {} }) // the sheet stays until `afterprint`
  await page.goto(projectPath(projectId, 'subcontractors'))
  await expect(page.getByRole('group', { name: 'Tasks covered' })).not.toContainText(FIRST)
  await page.locator('.subcontractor-table tr', { hasText: 'demo' }).getByRole('button', { name: /^Print Tasks/ }).first().click()
  await expect(table(page).locator('tbody tr')).toHaveCount(1)
  await expect(table(page).locator('tbody td')).toHaveText(['', FIRST, 'Kitchen', '2027-02-10'])
  await expect(page.locator('.purchases').first()).not.toContainText(FIRST)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))

  await openScreen(page, 'Tasks')
  await page.getByRole('checkbox', { name: `${FIRST} is done` }).check()
  await openScreen(page, 'Subcontractors')
  await page.locator('.subcontractor-table tr', { hasText: 'demo' }).getByRole('button', { name: /^Print Tasks/ }).first().click()
  await expect(page.getByRole('heading', { name: /^Tasks for/ })).toBeVisible()
  await expect(table(page)).toHaveCount(0)
})

test('the sheet of a Subcontractor with only Punch Items does not say they have no Tasks', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const o of Object.values<{ subcontractorId?: string } | null>(p.taskOverrides)) if (o?.subcontractorId === DEMO) delete o.subcontractorId
    Object.assign(p.taskOverrides, { 'manual:a': saved() })
  })
  await page.addInitScript(() => { window.print = () => {} })
  await page.goto(projectPath(projectId, 'subcontractors'))
  await page.locator('.subcontractor-table tr', { hasText: 'demo' }).getByRole('button', { name: /^Print Tasks/ }).first().click()
  await expect(table(page).locator('tbody tr')).toHaveCount(1)
  await expect(page.locator('.purchases').first().locator('tbody tr')).toHaveCount(0)
  await expect(page.getByText('No Tasks assigned.')).toHaveCount(0)
})

test('a Payment to a Subcontractor who owes Punch Items says so, and is still recorded', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.quotes = [{ id: 'q', subcontractorId: DEMO, price: 900000, taskIds: p.quotes[0].taskIds }]
    Object.assign(p.taskOverrides, { 'manual:a': saved(), 'manual:b': saved({ name: 'Caulk' }) })
  })
  await page.goto(projectPath(projectId, 'budget'))
  const note = page.getByText(/still owes/)
  await expect(page.getByRole('button', { name: 'Record Payment' })).toBeVisible()
  await expect(note).toHaveCount(0)
  await page.getByLabel('Payment for').selectOption('quote:q')
  await expect(note).toHaveText(/ still owes 2 Punch Items\.$/)
  await page.getByLabel('Payment date').fill('2027-02-01')
  await page.getByLabel('Payment amount ($)').fill('100')
  await page.getByRole('button', { name: 'Record Payment' }).click()
  await expect(page.locator('.payment-table tbody tr')).toHaveCount(1)
})

test('the Overview says what to fix by when, and the packet lists every Punch Item apart', async ({ page, projectId, request }) => {
  await stopClock(page) // 2027-02-05
  await editProject(request, projectId, (p) => {
    Object.assign(p.taskOverrides, { 'manual:a': saved(), 'manual:b': saved({ name: 'Caulk', end: '2027-02-01' }), 'manual:c': saved({ name: 'Already fixed', status: 'done' }) })
  })
  await page.goto(projectPath(projectId, 'overview'))
  await expect(page.getByRole('list', { name: 'Overdue' }).getByRole('link', { name: /Caulk/ })).toContainText('Overdue: fix by Feb 1, 2027')
  await expect(page.getByRole('list', { name: 'Next 14 days' }).getByRole('link', { name: FIRST })).toContainText('Fix by Feb 10, 2027')
  await page.goto(projectPath(projectId, 'packet'))
  const [tasks, punch] = [page.locator('#tasks table').first(), page.locator('#tasks table').last()]
  await expect(punch.locator('tbody th')).toHaveText(['Caulk', FIRST, 'Already fixed'])
  await expect(punch.locator('.badge')).toHaveText(['Open', 'Open', 'Done'])
  await expect(tasks).not.toContainText('Caulk')
})

test('at any width no Punch Item is cut off, and it prints whole', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const about = [p.proposedPlan.spaces[0].id, ...p.proposedPlan.appliances.map((a: { id: string }) => a.id)]
    Object.assign(p.taskOverrides, { 'manual:a': saved({ name: 'The door of the tall cabinet beside the fridge rubs on its frame when it is opened wide', trade: 'countertop fabricator', about }), 'manual:b': saved({ name: 'Caulk', status: 'done', subcontractorId: undefined, end: undefined }) })
  })
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(table(page)).toBeVisible()
  const spilt = () => table(page).locator('td, th, textarea').evaluateAll((cells) => cells.filter((c) => c.scrollWidth > c.clientWidth + 1 || (c.tagName === 'TEXTAREA' && c.scrollHeight > c.clientHeight + 1)).map((c) => c.textContent))
  for (const width of [390, 768, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    expect(await page.locator('.tasks').evaluate((e) => e.scrollWidth - e.clientWidth), `at ${width}`).toBe(0)
    expect(await spilt(), `at ${width}`).toEqual([])
  }
  await page.setViewportSize({ width: 720, height: 960 })
  await page.emulateMedia({ media: 'print' })
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(720)
  expect(await spilt()).toEqual([])
  await expect(table(page)).not.toContainText('About…', { useInnerText: true })
})
