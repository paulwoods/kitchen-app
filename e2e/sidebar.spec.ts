import { expect, type Page } from '@playwright/test'
import { openMenu, openScreen, projectPath, test } from './fixtures'

const TITLES = ['Overview', 'Existing Plan', 'Proposed Plan', 'Change Plan', 'Elevations', '3D Model', 'Tasks', 'Subcontractors', 'Permits', 'Attachments', 'Cabinets', 'Selections', 'Purchases', 'Warranties', 'Budget', 'Project Packet']
const screens = (page: Page) => page.getByRole('navigation', { name: 'Screens' })
const sidebar = (page: Page) => page.locator('.sidebar')
const menu = (page: Page) => page.getByRole('button', { name: 'Menu' })
const isPhone = (page: Page) => page.viewportSize()!.width <= 700
const widthOf = async (page: Page) => (await sidebar(page).boundingBox())!.width

test('every screen is reached from the sidebar, in order, with the current one marked', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await openMenu(page)
  await expect(screens(page).getByRole('link')).toHaveText(['Projects', ...TITLES])
  for (const [group, links] of Object.entries({ Plans: TITLES.slice(1, 6), Work: TITLES.slice(6, 10), Money: TITLES.slice(10, 15) }))
    await expect(page.getByRole('list', { name: group }).getByRole('link')).toHaveText(links)
  if (isPhone(page)) await page.keyboard.press('Escape')
  for (const title of TITLES) {
    await openScreen(page, title)
    await expect(page.locator('header .screen-name')).toHaveText(title)
    await openMenu(page)
    await expect(sidebar(page).locator('[aria-current=page]')).toHaveText([title])
    if (isPhone(page)) await page.keyboard.press('Escape')
  }
  await openScreen(page, 'Projects')
  await expect(page).toHaveURL('/')
})

test('the Project list and Help show only the links that make sense there', async ({ page }) => {
  await page.goto('/')
  await openMenu(page)
  await expect(sidebar(page).getByRole('link')).toHaveText(['Projects', 'Help'])
  await expect(sidebar(page).locator('[aria-current=page]')).toHaveText(['Projects'])
  await page.goto('/help')
  await openMenu(page)
  await expect(sidebar(page).getByRole('link')).toHaveText(['Projects', 'Help'])
  await expect(sidebar(page).locator('[aria-current=page]')).toHaveText(['Help'])
  await sidebar(page).getByRole('link', { name: 'Projects' }).click()
  await expect(page).toHaveURL('/')
})

test('the collapse choice is kept, once for the two plans you edit and once for the rest', async ({ page, projectId }) => {
  test.skip(isPhone(page), 'a phone has the menu instead')
  await page.goto(projectPath(projectId, 'existing'))
  expect(await widthOf(page)).toBe(56)
  await openScreen(page, 'Tasks')
  expect(await widthOf(page)).toBe(220)
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await expect(page.getByRole('button', { name: 'Expand sidebar' })).toBeFocused()
  await openScreen(page, 'Proposed Plan')
  await page.getByRole('button', { name: 'Expand sidebar' }).press('Enter')
  for (const [screen, width] of Object.entries({ existing: 220, proposed: 220, 'change-plan': 56, tasks: 56 })) {
    await page.goto(projectPath(projectId, screen))
    await expect(screens(page)).toBeVisible()
    expect(await widthOf(page), screen).toBe(width)
  }
  await page.goto('/')
  await expect(screens(page)).toBeVisible()
  expect(await widthOf(page)).toBe(56)
})

test('without local storage the sidebar still collapses, until a reload', async ({ page, projectId }) => {
  test.skip(isPhone(page), 'a phone has the menu instead')
  await page.addInitScript(() =>
    Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied', 'SecurityError') } }))
  await page.goto(projectPath(projectId, 'tasks'))
  await page.getByRole('button', { name: 'Collapse sidebar' }).click()
  await openScreen(page, 'Budget')
  expect(await widthOf(page)).toBe(56)
})

test('a collapsed sidebar shows a name on hover and on keyboard focus, even in a short window', async ({ page, projectId }) => {
  test.skip(isPhone(page), 'a phone has the menu instead')
  await page.setViewportSize({ width: 1440, height: 400 })
  await page.goto(projectPath(projectId, 'existing'))
  const tip = sidebar(page).locator('.tip')
  const link = (name: string) => screens(page).getByRole('link', { name })
  await expect(tip).toHaveCount(0)
  for (const [name, show] of [['Change Plan', 'hover'], ['Project Packet', 'focus']] as const) {
    if (show === 'hover') await link(name).hover()
    else {
      await page.mouse.move(700, 200)
      await link('Budget').focus()
      await page.keyboard.press('Tab')
      await expect(link(name)).toBeFocused()
    }
    await expect(tip).toHaveText(name)
    const [t, l] = [(await tip.boundingBox())!, (await link(name).boundingBox())!]
    expect(t.x).toBeGreaterThanOrEqual(56)
    expect(Math.abs(t.y + t.height / 2 - (l.y + l.height / 2))).toBeLessThan(3)
    // Nothing covers or clips it. It lets the pointer through, so that is switched on to ask.
    expect(await tip.evaluate((el) => {
      el.style.pointerEvents = 'auto'
      const { x, y, width, height } = el.getBoundingClientRect()
      return document.elementFromPoint(x + width - 3, y + height / 2) === el
    })).toBe(true)
  }
  // The last one still has the focus: its name stays as the pointer passes over it, and follows it as the list scrolls.
  await link('Project Packet').hover()
  await page.mouse.move(700, 200)
  await expect(tip).toHaveText('Project Packet')
  await screens(page).evaluate((nav) => nav.scrollBy(0, -40))
  await expect.poll(async () => Math.abs((await tip.boundingBox())!.y - (await link('Project Packet').boundingBox())!.y)).toBeLessThan(3)
})

test("the plans' header is one row at 1440px, and the plan keeps its width", async ({ page, projectId }) => {
  test.skip(isPhone(page), 'a phone wraps its header')
  for (const screen of ['existing', 'proposed']) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace > svg')).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    const tops = await page.locator('header button').evaluateAll((all) => all.map((b) => b.getBoundingClientRect().top))
    expect(tops.length).toBeGreaterThan(8)
    expect(new Set(tops).size).toBe(1)
    expect((await page.locator('.workspace > svg').boundingBox())!.width).toBeGreaterThanOrEqual(1012 - 65) // 1012 before the sidebar
  }
})

test('no page scrolls sideways at any width', async ({ page, projectId }) => {
  test.skip(isPhone(page), 'it sets its own widths')
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/', '/help', ...['overview', 'existing', 'change-plan', 'elevations', '3d-model', 'tasks', 'budget'].map((s) => projectPath(projectId, s))]) {
      await page.goto(path)
      await expect(page.locator('h1')).toBeVisible()
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${path} at ${width}`).toBeLessThanOrEqual(width)
    }
  }
})

test('the phone menu opens the full sidebar and closes on a choice, a tap outside or Esc', async ({ page, projectId }) => {
  test.skip(!isPhone(page), 'only a phone has the menu')
  await page.goto(projectPath(projectId, 'existing'))
  await expect(sidebar(page)).toBeHidden()
  await menu(page).click()
  await expect(sidebar(page)).toBeVisible()
  expect((await sidebar(page).boundingBox())!.x).toBe(0)
  await expect(sidebar(page).getByRole('button', { name: /sidebar/ })).toHaveCount(0) // nothing to collapse
  await expect(page).toHaveScreenshot()
  await page.mouse.move(380, 400)
  await page.mouse.wheel(0, 300)
  await page.waitForTimeout(200)
  expect(await page.evaluate(() => scrollY)).toBe(0) // the page behind stays put
  await page.mouse.click(380, 400)
  await expect(sidebar(page)).toBeHidden()
  await expect(menu(page)).toBeFocused()
  await menu(page).click()
  await screens(page).getByRole('link', { name: 'Tasks' }).click()
  await expect(page).toHaveURL(/tasks$/)
  await expect(sidebar(page)).toBeHidden()
  await expect(menu(page)).toBeFocused()
  for (const path of ['/', '/help', projectPath('no-such-project', 'tasks')]) {
    await page.goto(path)
    await menu(page).click()
    await expect(sidebar(page)).toBeVisible()
  }
})

test('the phone menu keeps the keyboard inside it, and away from the plan', async ({ page, projectId }) => {
  test.skip(!isPhone(page), 'only a phone has the menu')
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  await menu(page).focus()
  await page.keyboard.press('Enter')
  await expect(screens(page).getByRole('link', { name: 'Projects' })).toBeFocused()
  for (let i = 0; i < 20; i++) {
    await page.keyboard.press('Tab')
    // The browser's own controls take a turn, when the page has no focus at all.
    expect(await page.evaluate(() => document.activeElement === document.body || !!document.activeElement!.closest('.sidebar'))).toBe(true)
  }
  await page.keyboard.press('Escape')
  await expect(sidebar(page)).toBeHidden()
  await expect(menu(page)).toBeFocused()
  await expect(page.getByRole('button', { name: 'Draw Walls' })).toHaveAttribute('aria-pressed', 'true') // that Esc was the menu's
})

test('neither the sidebar nor the menu prints', async ({ page, projectId }) => {
  for (const path of ['/', '/help', projectPath(projectId, 'tasks')]) {
    await page.goto(path)
    await openMenu(page)
    await page.emulateMedia({ media: 'print' })
    await expect(sidebar(page)).toBeHidden()
    await expect(menu(page)).toBeHidden()
    await page.emulateMedia({ media: 'screen' })
  }
})
