import { expect } from '@playwright/test'
import { test, projectPath } from './fixtures'

// Every route, at both widths: no console errors, one screen baseline each.
for (const screen of ['', 'existing', 'proposed', 'change-plan', 'tasks', 'subcontractors', 'purchases', 'permits', 'budget']) {
  test(`${screen || 'projects list'} screen`, async ({ page, projectId }) => {
    if (screen === '') {
      // Other tests' Projects share the database: the list shows only this test's.
      await page.route('/api/projects', async (route) => {
        const response = await route.fetch()
        const rows: { project: { id: string } }[] = await response.json()
        await route.fulfill({ response, json: rows.filter((r) => r.project.id === projectId) })
      })
      await page.goto('/')
    } else await page.goto(projectPath(projectId, screen))
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot()
  })
}
