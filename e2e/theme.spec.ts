import { expect, type Page } from '@playwright/test'
import { test, projectPath } from './fixtures'

const toDark = (page: Page) => page.getByRole('button', { name: 'Switch to dark mode' })
const toLight = (page: Page) => page.getByRole('button', { name: 'Switch to light mode' })
const DARK = 'rgb(11, 17, 32)'
const LIGHT = 'rgb(241, 245, 249)'
const expectPage = (page: Page, colour: string) => expect(page.locator('body')).toHaveCSS('background-color', colour)

test('the theme button switches with the keyboard, and the choice survives a reload and overrides the device', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(toDark(page)).toHaveAttribute('title', 'Switch to dark mode')
  await expectPage(page, LIGHT)
  await toDark(page).focus()
  await page.keyboard.press('Enter')
  await expectPage(page, DARK)
  await expect(toLight(page)).toBeFocused()
  await expect(toLight(page)).toHaveAttribute('title', 'Switch to light mode')
  await expect(toLight(page)).toHaveCSS('outline-style', 'solid')
  await page.reload() // the device is still light
  await expect(toLight(page)).toBeVisible()
  await expectPage(page, DARK)
  await toLight(page).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.reload()
  await expect(toDark(page)).toBeVisible()
  await expectPage(page, LIGHT)
})

test('the theme follows the device until the button is used', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(toLight(page)).toBeVisible()
  await expectPage(page, DARK)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect(toDark(page)).toBeVisible()
  await expectPage(page, LIGHT)
  await toDark(page).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.emulateMedia({ colorScheme: 'light' })
  await expectPage(page, DARK)
})

test('without local storage the app loads and the button still switches', async ({ page, projectId }) => {
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied', 'SecurityError') } }))
  await page.goto(projectPath(projectId, 'existing'))
  await toDark(page).click()
  await expectPage(page, DARK)
  await page.getByRole('link', { name: 'Budget' }).click()
  await expect(toLight(page)).toBeVisible()
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.emulateMedia({ colorScheme: 'light' })
  await expectPage(page, DARK)
})

test('dark mode is set before the app or its styles load', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('kitchen-app.theme', 'dark'))
  await page.route('**/src/main.tsx', () => {}) // never answers
  await page.goto('/', { waitUntil: 'commit' })
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark') // the empty page and browser-drawn controls
})
