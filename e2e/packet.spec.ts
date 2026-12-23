import { expect, type Page } from '@playwright/test'
import { editProject, projectPath, saveProjectWithEveryColour, test } from './fixtures'

const SCREENS = ['existing', 'proposed', 'change-plan', 'tasks', 'subcontractors', 'purchases', 'permits', 'budget', 'packet']
const figure = (page: Page, name: string) => page.locator('.packet dt', { hasText: name }).locator('+ dd')

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2027-03-04T12:00:00'))) // the cover's date

test('the Project Packet is the last link on every Project screen, and its address reloads', async ({ page, projectId }) => {
  for (const screen of SCREENS) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.getByRole('navigation', { name: 'Plans' }).getByRole('link').last()).toHaveText('Project Packet')
  }
  await page.goto(projectPath(projectId, 'budget'))
  await page.getByRole('link', { name: 'Project Packet' }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'packet'))
  await page.reload()
  await expect(page.getByRole('link', { name: 'Project Packet' })).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.packet .cover')).toContainText('test 1')
  await expect(page.locator('.packet .cover')).toContainText('March 4, 2027')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the packet in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await saveProjectWithEveryColour(request, projectId)
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'packet'))
    await expect(page.locator('.packet .plan-drawing')).toHaveCount(3)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
    await expect(page).toHaveScreenshot()
  })
}

test("the cover's figures agree with the Tasks and Budget screens", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.quotes[0].accepted = true // $9,000
    p.permits[0].fee = 25050
    p.contingency = 10
    p.payments = [{ id: 'pay', date: '2027-01-02', amount: 300000, payee: 'load bearing people', for: { quoteId: p.quotes[0].id } }]
  })
  await page.goto(projectPath(projectId, 'packet'))
  await expect(figure(page, 'Budget expected')).toHaveText('$10,175.55')
  await expect(figure(page, 'Budget paid')).toHaveText('$3,000.00')
  await expect(figure(page, 'Budget still owed')).toHaveText('$6,250.50')
  const changes = await figure(page, 'Changes').textContent()
  const tasksDone = await figure(page, 'Tasks done').textContent()
  await expect(page.locator('.packet .changes section > ul > li')).toHaveCount(Number(changes))

  await page.goto(projectPath(projectId, 'budget'))
  await expect(page.locator('.budget tfoot td')).toHaveText(['', '$10,175.55', '$9,250.50', '$3,000.00', '$6,250.50'])
  await expect(page.locator('.budget tbody tr')).toHaveCount(Number(changes))
  await page.goto(projectPath(projectId, 'tasks'))
  const statuses = page.getByRole('combobox', { name: /^Status of/ })
  await expect(statuses.first()).toBeVisible()
  const values = await statuses.evaluateAll((all) => all.map((s) => (s as HTMLSelectElement).value))
  expect(tasksDone).toBe(`${values.filter((v) => v === 'done').length} of ${values.length}`)
})

test('the contents jump to the plans and the Changes, and nothing can be edited', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'packet'))
  const contents = page.getByRole('navigation', { name: 'Contents' }).getByRole('link')
  await expect(contents).toHaveText(['Existing Plan', 'Proposed Plan', 'Change Plan', 'Changes'])
  await expect(page.locator('.packet h2')).toHaveText(['test 1', 'Existing Plan', 'Proposed Plan', 'Change Plan', 'Changes'])
  for (const name of ['Existing Plan', 'Proposed Plan', 'Change Plan']) {
    const heading = page.locator('.packet').getByRole('heading', { name, exact: true })
    await expect(page.getByRole('img', { name, exact: true })).toBeVisible()
    await contents.filter({ hasText: name }).click()
    await expect.poll(async () => (await heading.boundingBox())!.y).toBeLessThan(120) // at the top of the page
    await contents.first().scrollIntoViewIfNeeded()
  }
  await contents.last().click()
  const changes = page.locator('.packet .changes')
  await expect(changes.getByRole('heading', { name: 'Changes' })).toBeInViewport()
  await expect(changes.getByRole('heading', { name: 'Kitchen' })).toBeInViewport()
  await expect(changes).toContainText('width: 30" → 42"')
  await page.reload() // an address with a section in it opens there
  await expect(changes.getByRole('heading', { name: 'Changes' })).toBeInViewport()

  await expect(page.locator('.packet').locator('button, input, select, textarea, form, [contenteditable]')).toHaveCount(0)
  await expect(page.locator('header button')).toHaveText(['Print'])
})

test('a packet left open overnight prints the new date', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .cover')).toContainText('March 4, 2027')
  await page.clock.setFixedTime(new Date('2027-03-05T12:00:00'))
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.packet .cover')).toContainText('March 5, 2027')
})

test('a Project with nothing in it still gives a packet', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const key of Object.keys(p)) if (!['id', 'name', 'existingPlan'].includes(key)) delete p[key]
    for (const list of Object.values(p.existingPlan)) (list as unknown[]).length = 0
  })
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .changes')).toContainText('None yet')
  await expect(figure(page, 'Changes')).toHaveText('0')
  await expect(figure(page, 'Tasks done')).toHaveText('0 of 0')
  await expect(figure(page, 'Budget expected')).toHaveText('$0.00')
  await expect(page.locator('.packet .plan-drawing')).toHaveCount(3)
})

// A Proposed Plan with a 59 foot Wall down the page, so that it and the Change Plan print portrait, as tall as a plan can
// be, and the Existing Plan landscape.
const tallProposal = (p: { proposedPlan: { walls: object[] } }) =>
  p.proposedPlan.walls.push({ id: 'tall', start: { x: 1408, y: 352 }, length: 59 * 192, angle: 90, thickness: 72, loadBearing: false })

// Letter pages, in points, as the PDF lists them.
const PORTRAIT = [612, 792]
const LANDSCAPE = [792, 612]
async function pdfPages(page: Page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)].map((m) => [Math.round(Number(m[1])), Math.round(Number(m[2]))])
}

test('in print the cover and each plan take a page, turned and scaled as the plan printed alone', async ({ page, projectId, request }) => {
  await editProject(request, projectId, tallProposal)
  const alone = []
  for (const screen of ['existing', 'proposed', 'change-plan']) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace > svg')).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    const { width, height } = (await page.locator('.workspace > svg').boundingBox())!
    alone.push({ scale: await page.locator('.scale').textContent(), legend: await page.locator('.editor > .legend').textContent(), width: Math.round(width), height: Math.round(height) })
    await page.emulateMedia({ media: null })
  }
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .plan-drawing')).toHaveCount(3)
  await page.evaluate(() => document.fonts.ready)
  await page.emulateMedia({ media: 'print' })
  const sections = await page.locator('.packet .plan-page').all()
  const packet = await Promise.all(sections.map(async (s) => {
    const { width, height } = (await s.locator('.plan-drawing').boundingBox())!
    return { scale: await s.locator('.scale').textContent(), legend: await s.locator('.legend').textContent(), width: Math.round(width), height: Math.round(height) }
  }))
  expect(packet).toEqual(alone)
  await expect(page.locator('header')).toBeHidden()
  await expect(page.locator('.packet .cover h2')).toBeVisible()
  // The cover, the plans, then the Changes.
  expect(await pdfPages(page)).toEqual([PORTRAIT, LANDSCAPE, PORTRAIT, PORTRAIT, PORTRAIT])
  await expect(page).toHaveScreenshot()
})
