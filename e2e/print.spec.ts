import { expect } from '@playwright/test'
import { test, seedProject, projectPath } from './fixtures'

// Printed pages: the plan prints through the browser's beforeprint event, so the test raises it the way
// the browser does, with print media emulated. The Subcontractor sheet is state-driven.
test('plan prints to scale, with the scale line', async ({ page }) => {
  await seedProject(page)
  await page.goto(projectPath('existing'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.scale')).toContainText('Scale')
  await expect(page.locator('.scale')).toContainText('actual size')
  await expect(page).toHaveScreenshot()
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(page.locator('.scale')).toHaveCount(0) // back to the screen layout
})

for (const screen of ['proposed', 'change-plan']) {
  test(`${screen} print layout`, async ({ page }) => {
    await seedProject(page)
    await page.goto(projectPath(screen))
    await expect(page.locator('.workspace svg').first()).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect(page.locator('.scale')).toContainText('Scale')
    await expect(page).toHaveScreenshot()
  })
}

test('budget prints', async ({ page }) => {
  await seedProject(page)
  await page.goto(projectPath('budget'))
  await expect(page.locator('header h1')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page).toHaveScreenshot()
})

test("a Subcontractor's Tasks print as a sheet", async ({ page }) => {
  // window.print is stubbed: it opens no dialog, and the sheet stays until afterprint, which never fires.
  await page.addInitScript(() => (window.print = () => {}))
  await seedProject(page)
  await page.goto(projectPath('subcontractors'))
  await expect(page.locator('header h1')).toBeVisible()
  await page.getByRole('button', { name: 'Print Tasks' }).first().click()
  await expect(page.locator('h2', { hasText: 'Tasks for' })).toBeVisible()
  await page.emulateMedia({ media: 'print' }) // after the click: print CSS hides its button
  await expect(page).toHaveScreenshot()
})
