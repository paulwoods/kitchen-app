import { expect } from '@playwright/test'
import { test, projectPath, saveProjectWithEveryColour, stopClock, openSection } from './fixtures'

// Every route, at both widths: no console errors, one screen baseline each.
for (const screen of ['', 'overview', 'existing', 'proposed', 'change-plan', 'elevations', '3d-model', 'cabinets', 'tasks', 'subcontractors', 'selections', 'purchases', 'warranties', 'permits', 'attachments', 'budget']) {
  test(`${screen || 'projects list'} screen`, async ({ page, projectId }) => {
    if (screen === 'overview' || screen === 'elevations') await stopClock(page)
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
    if (screen === '3d-model') await expect(page.locator('.model canvas')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot()
  })
}

// The three plans in dark mode, using every plan colour.
for (const screen of ['existing', 'proposed', 'change-plan']) {
  test(`${screen} screen in dark mode`, async ({ page, projectId, request }) => {
    await saveProjectWithEveryColour(request, projectId)
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto(projectPath(projectId, screen))
    const plan = page.locator('.workspace > svg')
    await expect(plan.locator('.countertop').first()).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await openSection(page, 'Legend')
    const sheet = await plan.evaluate((svg) => getComputedStyle(svg).backgroundColor)
    await expect(page.locator('.legend svg').first()).toHaveCSS('background-color', sheet)
    if (screen === 'existing') {
      await plan.locator('g.box.fridge rect').click() // links it to the Utility Point that serves it
      await expect(plan.locator('.link')).toHaveCount(1)
      await openSection(page, 'Legend')
    }
    if (screen === 'proposed') {
      await plan.locator('.countertop polygon').dispatchEvent('pointerdown', { button: 0, pointerId: 1 })
      await openSection(page, 'Size and position')
      await page.locator('aside label', { hasText: 'Side 2' }).locator('input').focus()
      await expect(plan.locator('.side.lit')).toHaveCount(1)
    }
    await plan.evaluate((svg) => svg.scrollIntoView()) // a phone scrolled to the field
    await page.mouse.move(0, 0)

    for (const gap of await plan.locator('.opening:not(.selected) .gap').all()) await expect(gap).toHaveCSS('stroke', sheet)
    await expect(page).toHaveScreenshot()
  })
}
