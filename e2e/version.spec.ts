import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import { test, projectPath } from './fixtures'

const VERSION = `v${JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf-8')).version}`

// Wide: at the foot of a 140px bar on the left. Narrow: one line below everything else.
async function expectVersionInPlace(page: Page) {
  const version = page.getByText(VERSION, { exact: true })
  await expect(version).toBeVisible({ timeout: 10_000 })
  const { width, height } = page.viewportSize()!
  const box = (await version.boundingBox())!
  const theme = page.getByRole('button', { name: 'Switch to dark mode' })
  await expect(theme).toBeVisible()
  const button = (await theme.boundingBox())!
  if (width > 700) {
    await expect(version).toBeInViewport({ ratio: 1 })
    expect(box.y + box.height).toBeGreaterThan(height - 40)
    const bar = (await page.locator('.left-bar').boundingBox())!
    expect(bar.width).toBe(140)
    expect(bar.x).toBeLessThan(20)
    expect(box.x + box.width).toBeLessThanOrEqual(bar.x + bar.width)
    expect(button.y + button.height).toBeLessThanOrEqual(box.y) // just above it
    expect(button.y + button.height).toBeGreaterThan(box.y - 10)
  } else {
    const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight)
    expect(box.y + box.height).toBeGreaterThan(pageHeight - 40)
    expect(box.height).toBeLessThan(30)
    expect(button.x).toBeGreaterThanOrEqual(box.x + box.width) // beside it
    expect(button.y + button.height).toBeGreaterThan(pageHeight - 40)
  }
}

for (const screen of ['existing', 'proposed', 'change-plan', 'cabinets', 'tasks', 'subcontractors', 'purchases', 'permits', 'budget']) {
  test(`${screen} shows the version`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('h1').first()).toBeVisible({ timeout: 10_000 })
    // Every palette group open, so the palette is at its tallest.
    for (const group of await page.locator('.palette details:not([open]) summary').all()) await group.click()
    await expectVersionInPlace(page)
    await page.emulateMedia({ media: 'print' })
    await expect(page.getByText(VERSION, { exact: true })).toBeHidden()
    await expect(page.locator('.theme')).toBeHidden()
  })
}

test('the version stays put while a tall palette scrolls', async ({ page, projectId }) => {
  test.skip(page.viewportSize()!.width <= 700, 'the palette is a strip on narrow windows')
  await page.setViewportSize({ width: 1440, height: 400 })
  await page.goto(projectPath(projectId, 'existing'))
  const palette = page.getByRole('navigation', { name: 'Palette' })
  await expect(palette).toBeVisible({ timeout: 10_000 })
  await palette.getByRole('button').last().scrollIntoViewIfNeeded()
  expect(await palette.evaluate((el) => el.scrollTop)).toBeGreaterThan(0)
  await expectVersionInPlace(page)
})

test('the Project list shows the version', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('h1')).toBeVisible({ timeout: 10_000 })
  await expectVersionInPlace(page)
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText(VERSION, { exact: true })).toBeHidden()
  await expect(page.locator('.theme')).toBeHidden()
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
