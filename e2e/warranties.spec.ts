import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, projectPath, saveBusyProject, stopClock, test } from './fixtures'

// When a Warranty ends, its marks and its order are tested in src/domain/warranties.test.ts. Today is 2027-02-05.
const table = (page: Page) => page.getByRole('table', { name: 'Warranties' })
const names = (page: Page) => table(page).locator('tbody th b')
const row = (page: Page, i: number) => table(page).locator('tbody tr').nth(i)
const ends = (page: Page, i: number) => row(page, i).locator('[data-label=Ends]')
const forWhat = (page: Page) => page.getByLabel('What the new Warranty is for')
const FRIDGE = 'replace:ea1ad585-900b-4824-bc84-d3b283722534'

test.beforeEach(({ page }) => stopClock(page))

test('a Warranty is added, edited in place, ended, deleted and brought back', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, (p) => { p.purchaseDetails[FRIDGE] = { status: 'delivered', supplier: 'Appliance Barn', delivered: '2026-02-20' } })
  await page.goto(projectPath(projectId, 'warranties'))
  await expect(forWhat(page)).toBeVisible()
  // Accepted Quotes only.
  const offered = await forWhat(page).locator('option').allTextContents()
  expect(offered.filter((o) => o.startsWith('Quote:'))).toHaveLength(1)
  await page.getByRole('button', { name: 'Add Warranty' }).click()
  await expect(table(page)).toHaveCount(0) // refused without what it is for
  await forWhat(page).selectOption({ label: offered.find((o) => o.startsWith('Fridge'))! })
  await expect(page.getByLabel('Who gives the new Warranty')).toHaveAttribute('placeholder', 'Appliance Barn')
  await page.getByRole('button', { name: 'Add Warranty' }).click()
  await expect(names(page)).toHaveCount(1)
  await expect(row(page, 0)).toContainText('from 2026-02-20')
  await expect(ends(page, 0)).toHaveText('2027-02-20')

  // A second one on the same Purchase, for a lifetime, and one for work, not started.
  await forWhat(page).selectOption({ label: offered.find((o) => o.startsWith('Fridge'))! })
  await page.getByLabel("Unit of the new Warranty's length").selectOption('Lifetime')
  await expect(page.getByLabel('Length of the new Warranty')).toHaveCount(0)
  await page.getByLabel('Terms of the new Warranty').fill('Compressor')
  await page.getByRole('button', { name: 'Add Warranty' }).click()
  await forWhat(page).selectOption({ label: offered.find((o) => o.startsWith('Quote:'))! })
  await page.getByRole('button', { name: 'Add Warranty' }).click()
  await expect(names(page)).toHaveCount(3)
  expect(await table(page).locator('[data-label=Ends]').allTextContents()).toEqual(['2027-02-20', 'Lifetime', 'Not started'])

  // A length that can't be one is put back.
  const length = row(page, 0).getByRole('spinbutton')
  for (const wrong of ['0', '1.5', '']) {
    await length.fill(wrong)
    await length.press('Enter')
    await expect(length).toHaveValue('1')
  }
  await length.fill('18')
  await length.press('Enter')
  await row(page, 0).getByRole('combobox').selectOption('Months')
  await expect(ends(page, 0)).toHaveText('2027-08-20')

  // Spaces are no one's name.
  const giver = row(page, 0).locator('[data-label="Given by"] input')
  await giver.fill('  ')
  await giver.press('Enter')
  await expect(giver).toHaveValue('')
  await expect(giver).toHaveAttribute('placeholder', 'Appliance Barn')

  // Started long ago, it has ended and goes last. Clearing the start goes back to the delivered date.
  const start = page.getByLabel(/^Start of the Warranty on Fridge.*\(18 months\)$/)
  await start.fill('2020-01-31')
  await start.press('Enter')
  await expect(ends(page, 2)).toHaveText('2021-07-31Ended')
  await page.getByRole('searchbox').fill('ended')
  await expect(names(page)).toHaveCount(1)
  await page.getByRole('searchbox').fill('')
  await start.fill('')
  await start.press('Enter')
  await expect(ends(page, 0)).toHaveText('2027-08-20')

  await row(page, 0).getByRole('button', { name: /^Delete/ }).click()
  await expect(names(page)).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(names(page)).toHaveCount(3)
  await page.getByLabel(/^Terms of the Warranty on Quote/).fill('Labor')
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok() && !!r.request().postData()?.includes('Labor'))
  await page.getByLabel(/^Terms of the Warranty on Quote/).blur()
  await saved
  await page.reload()
  await expect(page.getByLabel(/^Terms of the Warranty on Quote/)).toHaveValue('Labor')
})

const saved = (more: object[] = []) => [
  { id: 'soon', for: { purchaseId: FRIDGE }, name: 'Fridge', length: { unit: 'years', count: 1 }, terms: 'Parts and labor.\nKeep the receipt.' },
  { id: 'gone', for: { purchaseId: 'add:nothing' }, name: 'Old hood', length: { unit: 'lifetime' }, start: '2026-01-01', givenBy: 'Broan' }, ...more,
]
const withWarranties = (p: { purchaseDetails: object; warranties: object[] }) => {
  Object.assign(p.purchaseDetails, { [FRIDGE]: { status: 'delivered', item: 'RF28', supplier: 'Appliance Barn', delivered: '2026-03-07' } })
  p.warranties = saved()
}

test('one about to end is in Coming up, until its Purchase is returned', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, withWarranties)
  await page.goto(projectPath(projectId, 'overview'))
  const line = page.getByRole('list', { name: 'Upcoming' }).getByRole('link', { name: 'Warranty ends' })
  await expect(line).toHaveText('Fridge (RF28) Warranty ends Mar 7, 2027 Warranties') // 30 days on
  await line.click()
  await expect(names(page)).toHaveText(['Fridge (RF28)'])
  await openScreen(page, 'Purchases')
  await page.getByLabel('Status of Fridge').selectOption('Returned')
  await openScreen(page, 'Warranties')
  await expect(row(page, 1).or(row(page, 0)).filter({ hasText: 'Fridge' })).toContainText('Returned')
  await expect(table(page)).toContainText('No longer in the Project')
  await openScreen(page, 'Overview')
  await expect(page.getByRole('region', { name: 'Coming up' })).toBeVisible()
  await expect(line).toHaveCount(0)
})

test('the packet lists every Warranty after the Purchases, and has no section without any', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('#purchases')).toBeVisible()
  await expect(page.locator('#warranties, a[href="#warranties"]')).toHaveCount(0)
  await editProject(request, projectId, withWarranties)
  await page.reload()
  await expect(page.locator('#warranties tbody tr')).toHaveText([
    'Fridge (RF28)Appliance Barn2026-03-071 year2027-03-07Parts and labor.\nKeep the receipt.', 'Old hoodNo longer in the ProjectBroan2026-01-01LifetimeLifetime',
  ])
  await expect(page.locator('#purchases + #warranties')).toHaveCount(1)
  await expect(page.getByRole('navigation', { name: 'Contents' }).getByRole('link', { name: 'Warranties' })).toHaveCount(1)
})

test('a file attached to a Warranty is named on Attachments', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, withWarranties)
  await page.goto(projectPath(projectId, 'warranties'))
  await page.getByRole('button', { name: 'Attachments of the Warranty on Fridge (RF28) (1 year)' }).click()
  await page.getByRole('dialog').getByLabel('Add photos or PDFs…').setInputFiles({ name: 'card.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n') })
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue('card.pdf')
  await page.getByRole('button', { name: 'Close' }).click()
  await openScreen(page, 'Attachments')
  await expect(page.locator('.attachment-table tbody tr')).toContainText('Warranty: Fridge (RF28), 1 year')
})

test('the Warranties look as they should, on screen and on paper', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, (p) => { withWarranties(p); p.warranties = saved([{ id: 'old', for: { purchaseId: FRIDGE }, name: 'Fridge', length: { unit: 'months', count: 6 } }, { id: 'work', for: { quoteId: p.quotes[0].id }, name: '', length: { unit: 'years', count: 10 } }]) })
  await page.goto(projectPath(projectId, 'warranties'))
  await expect(names(page)).toHaveCount(4)
  await page.evaluate(() => document.fonts.ready)
  await expect(page.locator('main')).toHaveScreenshot()
  for (const width of [980, 1010]) { // the narrowest table: nothing runs over the next column
    await page.setViewportSize({ width: width + 220, height: 900 })
    expect(await table(page).evaluate((t) => t.scrollWidth <= t.parentElement!.clientWidth)).toBe(true)
  }
  await page.setViewportSize({ width: 720, height: 960 })
  await page.emulateMedia({ media: 'print' })
  await expect(table(page)).toHaveScreenshot()
})
