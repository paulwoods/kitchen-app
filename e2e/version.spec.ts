import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { openMenu, test, projectPath } from './fixtures'

const VERSION = `v${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8')).version}`

// At the foot of the sidebar, below the theme button; on a phone, in the menu.
async function expectVersionInPlace(page: Page) {
  await openMenu(page)
  const version = page.getByText(VERSION, { exact: true })
  await expect(version).toBeInViewport({ ratio: 1 })
  const box = (await version.boundingBox())!
  const bar = (await page.locator('.sidebar').boundingBox())!
  const button = (await page.getByRole('button', { name: 'Switch to dark mode' }).boundingBox())!
  expect(bar.x).toBe(0)
  expect(bar.height).toBe(page.viewportSize()!.height)
  expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width)
  expect(box.y).toBeGreaterThan(bar.height - 100)
  expect(button.y + button.height).toBeLessThanOrEqual(box.y)
  expect(button.y + button.height).toBeGreaterThan(box.y - 10)
}

for (const screen of ['overview', 'existing', 'proposed', 'change-plan', '3d-model', 'cabinets', 'tasks', 'subcontractors', 'selections', 'purchases', 'permits', 'attachments', 'budget']) {
  test(`${screen} shows the version`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
    // The longest palette group open, so the palette is at its tallest.
    if (await page.locator('.palette').isVisible()) await page.locator('.palette summary', { hasText: 'Cabinet' }).click()
    await expectVersionInPlace(page)
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByText(VERSION, { exact: true })).toBeHidden()
    await expect(page.getByText('Switch to dark mode', { exact: true })).toBeHidden()
  })
}

test('the version stays put while a tall palette scrolls', async ({ page, projectId }) => {
  test.skip(page.viewportSize()!.width <= 700, 'the palette is a strip on narrow windows')
  await page.setViewportSize({ width: 1440, height: 400 })
  await page.goto(projectPath(projectId, 'existing'))
  const palette = page.getByRole('navigation', { name: 'Palette' })
  await expect(palette).toBeVisible({ timeout: 10_000 })
  await palette.locator('summary', { hasText: 'Cabinet' }).click()
  await palette.locator('summary').last().scrollIntoViewIfNeeded()
  expect(await palette.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await expectVersionInPlace(page)
})

test('the Project list shows the version', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible({ timeout: 10_000 })
  await expectVersionInPlace(page)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText(VERSION, { exact: true })).toBeHidden()
  await expect(page.getByText('Switch to dark mode', { exact: true })).toBeHidden()
})

test('a missing Project shows the version', async ({ page }) => {
  await page.goto(projectPath('no-such-project', 'existing'))
  await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible({ timeout: 10_000 })
  await expectVersionInPlace(page)
})

test('the loading page shows the version', async ({ page }) => {
  await page.route('/api/projects', () => {}) // never answers
  await page.goto('/')
  await expect(page.getByText('Loading…')).toBeVisible({ timeout: 10_000 })
  await expectVersionInPlace(page)
})

test('the version stays in place under a failed-save banner', async ({ page, projectId, errors }) => {
  await page.route(/\/api\/projects\/.+/, (route) => (route.request().method() === 'GET' ? route.continue() : route.abort()))
  await page.goto(projectPath(projectId, 'budget'))
  const contingency = page.getByLabel('Contingency')
  await contingency.fill('10')
  await contingency.blur()
  await expect(page.getByRole('alert')).toBeVisible({ timeout: 10_000 })
  await expectVersionInPlace(page)
  expect(errors.filter((e) => !e.includes('Failed to load resource'))).toEqual([])
  errors.length = 0 // the blocked save is meant to fail
})
