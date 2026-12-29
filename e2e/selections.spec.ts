import { expect, type Page } from '@playwright/test'
import { COOKTOP, editProject, openScreen, planToClient, projectPath, saveBusyProject, stopClock, test } from './fixtures'

// The Selections screen, and what follows from it on Purchases, the Budget and the Overview.
const selection = (page: Page, name: string) => page.getByRole('article').filter({ has: page.getByRole('heading', { name, exact: true }) })
const fill = async (page: Page, label: string, value: string) => {
  const field = page.getByLabel(label, { exact: true })
  await field.fill(value)
  await field.blur()
}
const expected = (page: Page) => page.locator('.budget tr', { hasText: 'Add Cooktop' }).locator('td').nth(1)

test('the option chosen fills in its Purchase and the Budget, until the Purchase is ordered', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'selections'))
  const free = page.getByLabel('Purchase of the new Selection')
  await expect(free.locator('option')).not.toHaveText([/Tall cabinet/])
  await free.selectOption('Add Cooktop (Kitchen)')
  await page.getByRole('button', { name: 'Add Selection' }).click()
  await expect(free.locator('option', { hasText: 'Cooktop' })).toHaveCount(0) // one each
  const cooktop = selection(page, 'Cooktop')
  await expect(cooktop).toContainText('None: no needed-by date, and no option has a Lead Time')
  for (const name of ['Bosch 800', 'GE Profile', 'Wolf']) {
    await cooktop.getByLabel('New option for Cooktop').fill(name)
    await cooktop.getByRole('button', { name: 'Add option' }).click()
    await expect(cooktop.getByLabel('New option for Cooktop')).toHaveValue('')
  }
  await fill(page, 'Maker of Bosch 800 for Cooktop', 'Bosch')
  await fill(page, 'Price of Bosch 800 for Cooktop', '1299.50')
  await fill(page, 'Lead Time of Bosch 800 for Cooktop', '5')
  await fill(page, 'Link of Bosch 800 for Cooktop', 'javascript:alert(1)')
  await expect(cooktop.getByRole('alert')).toContainText('Type an http or https address.')
  await fill(page, 'Link of Bosch 800 for Cooktop', 'bosch.example/800')
  await expect(cooktop.getByRole('link', { name: 'Open the page for Bosch 800 for Cooktop' })).toHaveAttribute('href', 'https://bosch.example/800')
  await fill(page, 'Price of GE Profile for Cooktop', '1099')
  await fill(page, 'Lead Time of GE Profile for Cooktop', '14')
  await fill(page, 'Lead Time of Wolf for Cooktop', '42')
  await expect(cooktop).toContainText('None: no needed-by date')
  await fill(page, 'Date Cooktop is needed by', '2027-03-30')
  await expect(cooktop).toContainText('2027-02-16')
  await expect(cooktop.locator('.selection-table .badge')).toHaveText('Open')

  await page.getByRole('button', { name: 'Choose Bosch 800 for Cooktop', exact: true }).click()
  await expect(cooktop.locator('.selection-table .badge')).toHaveText('Chosen')
  await openScreen(page, 'Purchases')
  await expect(page.getByLabel('Item for Cooktop')).toHaveAttribute('placeholder', 'Bosch 800')
  await expect(page.getByLabel('Supplier for Cooktop')).toHaveAttribute('placeholder', 'Bosch')
  await expect(page.getByLabel('Price of Cooktop')).toHaveAttribute('placeholder', '1299.5')
  await expect(page.getByLabel('Lead Time of Cooktop')).toHaveAttribute('placeholder', '5')
  await expect(page.getByLabel('Lead Time of Cooktop')).toHaveValue('')
  await expect(page.getByRole('link', { name: 'Open the page for Cooktop' })).toHaveAttribute('href', 'https://bosch.example/800')
  await openScreen(page, 'Budget')
  await expect(expected(page)).toHaveText('$1,299.50')

  await openScreen(page, 'Selections')
  await page.getByRole('button', { name: 'Choose GE Profile for Cooktop', exact: true }).click()
  await openScreen(page, 'Budget')
  await expect(expected(page)).toHaveText('$1,099.00')

  await openScreen(page, 'Purchases')
  await page.getByLabel('Status of Cooktop').selectOption('Ordered')
  await openScreen(page, 'Selections')
  await expect(cooktop).toContainText('Its Purchase is ordered, and keeps the values it was ordered with.')
  await page.getByRole('button', { name: 'Choose Bosch 800 for Cooktop', exact: true }).click()
  await openScreen(page, 'Budget')
  await expect(expected(page)).toHaveText('$1,099.00')
  await openScreen(page, 'Purchases')
  await page.reload()
  await expect(page.getByLabel('Item for Cooktop')).toHaveAttribute('placeholder', 'GE Profile')
  await expect(page.getByLabel('Lead Time of Cooktop')).toHaveAttribute('placeholder', '14')
})

test('a price typed on the Purchase counts instead, and the Selection says so', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'selections'))
  await page.getByRole('button', { name: 'Choose NGM8058UC for Cooktop', exact: true }).click()
  await openScreen(page, 'Purchases')
  await fill(page, 'Price of Cooktop', '1000')
  await openScreen(page, 'Selections')
  await expect(selection(page, 'Cooktop')).toContainText("The price typed on its Purchase, $1,000.00, counts instead of the chosen option's, $1,299.00.")
})

test('an option or a whole Selection can be deleted, and Undo brings it back', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'selections'))
  await page.getByRole('button', { name: 'Delete LF25S6330S for Fridge' }).click()
  await expect(selection(page, 'Fridge').locator('.badge')).toHaveText('Open')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(selection(page, 'Fridge').locator('.badge')).toHaveText(['Chosen', 'Chosen'])
  await expect(selection(page, 'Sink')).toContainText('No longer on the plan: its Change is gone.')
  await page.getByRole('button', { name: 'Delete the Selection for Sink' }).click()
  await expect(page.getByRole('article')).toHaveCount(2)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByRole('article')).toHaveCount(3)
})

test('an open Selection comes up on the Overview, which links to it', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, (p) => { p.selections.find((s: { changeId: string }) => s.changeId === COOKTOP).needed = '2027-03-10' }) // 35 days: February 3
  await stopClock(page)
  await page.goto(projectPath(projectId, 'overview'))
  await page.getByRole('link', { name: 'Cooktop Overdue: decide by Feb 3, 2027 Selections' }).click()
  await expect(page).toHaveURL(/\/selections\?q=Cooktop$/)
  await page.getByRole('button', { name: 'Choose PGP7030SLSS for Cooktop', exact: true }).click()
  await openScreen(page, 'Overview')
  await expect(page.getByText('Overdue: planned start').first()).toBeVisible()
  await expect(page.getByText('decide by')).toHaveCount(0)
})

test('taking the thing off the plan keeps its Selection, marked, and undoing that makes it work again', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  let at = { x: 0, y: 0 }
  await editProject(request, projectId, (p) => {
    p.selections[0].chosenId = 'bosch'
    at = p.proposedPlan.appliances.find((a: { id: string }) => `add:${a.id}` === COOKTOP).position
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace svg')).toBeVisible()
  const { x, y } = await planToClient(page, at.x, at.y)
  await page.mouse.click(x, y)
  await expect(page.locator('aside').getByRole('heading', { name: 'Cooktop' })).toBeVisible()
  await page.keyboard.press('Delete')
  // Seen from another tab, as going to another screen starts Undo afresh.
  const other = await page.context().newPage()
  await other.goto(projectPath(projectId, 'selections'))
  const marked = (count: number) => expect(async () => {
    await other.reload()
    await expect(selection(other, 'Cooktop')).toBeVisible()
    await expect(selection(other, 'Cooktop').getByText('No longer on the plan: its Change is gone.')).toHaveCount(count, { timeout: 500 })
  }).toPass({ timeout: 15_000 })
  await marked(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await marked(0)
  await other.goto(projectPath(projectId, 'purchases'))
  await expect(other.getByLabel('Price of Cooktop')).toHaveAttribute('placeholder', '1299')
})
