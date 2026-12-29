import { expect, type Page } from '@playwright/test'
import { test, projectPath, saveProjectWithEveryColour, stopClock } from './fixtures'

// The page, already in print media, prints the same when the screen is dark. Chromium can round an edge pixel by 1 in
// 255 from one paint to the next, light to light too, so that much is let by and nothing more.
async function expectSameFromDark(page: Page) {
  const print = async () => (await page.screenshot({ fullPage: true, animations: 'disabled' })).toString('base64')
  const light = await print()
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  const furthest = await page.evaluate(async (pngs) => {
    const [a, b] = await Promise.all(pngs.map(async (png) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
      const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, image.width, image.height).data
    }))
    return a.length === b.length ? a.reduce((most, v, i) => Math.max(most, Math.abs(v - b[i])), 0) : Infinity
  }, [light, await print()])
  expect(furthest).toBeLessThanOrEqual(1)
}

// Printed pages: the plan prints through the browser's beforeprint event, so the test raises it the way
// the browser does, with print media emulated. The Subcontractor sheet is state-driven.
test('plan prints to scale, with the scale line', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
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
  test(`${screen} print layout`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace svg').first()).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect(page.locator('.scale')).toContainText('Scale')
    await expect(page).toHaveScreenshot()
  })
}

test('budget prints', async ({ page, projectId }) => {
  await page.setViewportSize({ width: 720, height: 960 }) // 7.5in by 10in, inside the margins
  await page.goto(projectPath(projectId, 'budget'))
  await expect(page.locator('header h1')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await expect(page).toHaveScreenshot()
})

test("a Subcontractor's Tasks print as a sheet", async ({ page, projectId }) => {
  // window.print is stubbed: it opens no dialog, and the sheet stays until afterprint, which never fires.
  await page.addInitScript(() => (window.print = () => {}))
  await page.goto(projectPath(projectId, 'subcontractors'))
  await expect(page.locator('header h1')).toBeVisible()
  await page.getByRole('button', { name: 'Print Tasks' }).first().click()
  await expect(page.locator('h2', { hasText: 'Tasks for' })).toBeVisible()
  await page.emulateMedia({ media: 'print' }) // after the click: print CSS hides its button
  await expect(page).toHaveScreenshot()
  await expectSameFromDark(page)
})

for (const screen of ['', 'overview', 'existing', 'proposed', 'change-plan', 'elevations', '3d-model', 'cabinets', 'tasks', 'subcontractors', 'selections', 'purchases', 'permits', 'attachments', 'budget', 'packet']) {
  test(`${screen || 'projects list'} prints from dark mode as from light`, async ({ page, projectId, request }) => {
    await saveProjectWithEveryColour(request, projectId)
    if (screen === 'overview') await stopClock(page)
    await page.goto(screen ? projectPath(projectId, screen) : '/')
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
    if (screen === '3d-model') await expect(page.locator('.model canvas')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expectSameFromDark(page)
  })
}
