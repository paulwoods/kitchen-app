import { expect } from '@playwright/test'
import { test, seedProject, projectPath } from './fixtures'

// Every route, at both widths: no console errors, one screen baseline each.
for (const screen of ['', 'existing', 'proposed', 'change-plan', 'tasks', 'subcontractors', 'purchases', 'permits', 'budget']) {
  test(`${screen || 'projects list'} screen`, async ({ page }) => {
    await seedProject(page)
    if (screen === '') await page.reload() // so the list loads the seeded Project, like the screen routes do
    else await page.goto(projectPath(screen))
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot()
  })
}
