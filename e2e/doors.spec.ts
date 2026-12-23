import { expect, type Page } from '@playwright/test'
import { planToClient, projectPath, test } from './fixtures.ts'

const door = (page: Page) => page.locator('.workspace > svg .opening.door')
// How the fixture's one door is drawn: its leaf and arc.
const drawn = async (page: Page) => {
  await expect(door(page)).toHaveCount(1)
  return door(page).locator('.mark').evaluateAll((marks) => marks.map((m) => m.outerHTML).join())
}
const change = (page: Page) => page.locator('.changes li', { hasText: /Modify\s+Door/ })
// Selects the first Opening of a kind, by the middle of its gap (a straight line has no size for Playwright to click).
const openOpening = async (page: Page, kind: string, title: string) => {
  const gap = page.locator(`.workspace > svg .opening.${kind} .gap`).first()
  const [x1, x2, y1, y2] = await gap.evaluate((line) => ['x1', 'x2', 'y1', 'y2'].map((k) => Number(line.getAttribute(k))))
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, (x1 + x2) / 2, (y1 + y2) / 2)
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2').first()).toHaveText(title)
}
const openDoor = (page: Page) => openOpening(page, 'door', 'Door')

test('flipping a door on the Proposed Plan is a Modify with its Task, until it is flipped back', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  const was = await drawn(page)
  await openDoor(page)
  await page.getByRole('button', { name: 'Flip hinges' }).click()
  await expect(change(page).locator('.differences li')).toHaveText([/^hinges: (left|right|top|bottom) → (left|right|top|bottom)$/])
  const hinged = await drawn(page)
  expect(hinged).not.toBe(was)
  await page.getByRole('button', { name: 'Flip side' }).click()
  await expect(change(page).locator('.differences li')).toHaveCount(2)
  await expect(change(page)).toContainText(/opens to: (left|right|top|bottom) → (left|right|top|bottom)/)
  expect(await drawn(page)).not.toBe(hinged)

  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await drawn(page)).toBe(hinged)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(change(page).locator('.differences li')).toHaveCount(2)
  await page.getByRole('link', { name: 'Tasks' }).click()
  await expect(page.locator('.task', { hasText: 'Change Door' })).toHaveCount(1)

  await page.getByRole('link', { name: 'Proposed Plan' }).click()
  await openDoor(page)
  await page.getByRole('button', { name: 'Flip hinges' }).click()
  await page.getByRole('button', { name: 'Flip side' }).click()
  await expect(change(page)).toHaveCount(0)
  expect(await drawn(page)).toBe(was)
})

test('flipping a door on the Existing Plan corrects both plans, and only doors can be flipped', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await openDoor(page)
  await page.getByRole('button', { name: 'Flip hinges' }).click()
  await page.getByRole('button', { name: 'Flip side' }).click()
  const flipped = await drawn(page)
  for (const [kind, title] of [['window', 'Window'], ['cased-opening', 'Cased opening']]) {
    await openOpening(page, kind, title)
    await expect(page.getByRole('button', { name: /^Flip/ })).toHaveCount(0)
  }
  await page.getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(page.locator('.changes li').first()).toBeVisible()
  expect(await drawn(page)).toBe(flipped)
  await expect(change(page)).toHaveCount(0)
})

test('a Door Type is chosen in the panel, with only the flips it has a use for', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await openDoor(page)
  const type = page.getByLabel('Door type')
  const flips = page.getByRole('button', { name: /^Flip/ })
  await expect(type).toHaveValue('swing')
  await expect(flips).toHaveText(['Flip hinges', 'Flip side'])
  const seen = new Set([await drawn(page)])
  for (const [name, buttons] of [['Double Swing', ['Flip side']], ['Saloon', []]] as const) {
    await type.selectOption(name)
    await expect(change(page)).toContainText(`Door type: Swing → ${name}`)
    await expect(flips).toHaveText([...buttons])
    await expect(page.getByLabel('Width')).toHaveValue('32"')
    seen.add(await drawn(page))
  }
  expect(seen.size).toBe(3)
  await page.getByRole('link', { name: 'Change Plan' }).click()
  await expect(page.locator('.workspace > svg .opening.door.modify path.swing')).toHaveCount(4)
  const stroke = (part: string) => page.locator(`.workspace > svg .opening.door.modify ${part}`).first().evaluate((e) => getComputedStyle(e).stroke)
  expect(await stroke('line.mark')).toBe('rgb(178, 106, 0)')
  expect(await stroke('.gap')).not.toBe('rgb(178, 106, 0)') // or its leaves could not be seen
  await page.getByRole('link', { name: 'Proposed Plan' }).click()
  await openDoor(page)
  await type.selectOption('Swing')
  await expect(change(page)).toHaveCount(0)
})
