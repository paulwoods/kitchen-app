import { expect, type Page } from '@playwright/test'
import { planToClient, projectPath, saveProjectWithEveryColour, test } from './fixtures'

// What becomes of a value typed in the side panel when the next press is on the plan.
const cabinet = (page: Page, i: number) => page.locator('.workspace svg g.box.cabinets').nth(i)
const field = (page: Page, label: string) => page.locator('aside').getByLabel(label, { exact: true })
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })

async function drag(page: Page, i: number) {
  await cabinet(page, i).scrollIntoViewIfNeeded() // on a phone the panel is below the plan
  const { x, y, width, height } = (await cabinet(page, i).boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2 + 60, y + height / 2 + 60, { steps: 5 })
  await page.mouse.up()
}
const place = (page: Page, i: number) => cabinet(page, i).locator('g').getAttribute('transform')

for (const screen of ['existing', 'proposed'])
  test(`a value typed in the panel is saved when another Cabinet is pressed on the ${screen} plan`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    for (const [label, typed, saved] of [['Width', '20', '20"'], ['Finish', 'oak', 'oak']]) {
      await cabinet(page, 0).click()
      const before = await field(page, label).inputValue()
      await field(page, label).fill(typed)
      await cabinet(page, 1).click()
      await expect(field(page, label)).toHaveValue(before) // the other Cabinet's, which was never typed in
      await cabinet(page, 0).click()
      await expect(field(page, label)).toHaveValue(saved)
      await undo(page).click()
      await expect(undo(page)).toBeDisabled() // the value was the only step
      await cabinet(page, 0).click()
      await expect(field(page, label)).toHaveValue(before)
    }
  })

test('a value typed in the panel is kept when the same Cabinet is pressed', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click()
  await field(page, 'Width').fill('20')
  await cabinet(page, 0).click()
  await expect(field(page, 'Width')).toHaveValue('20"')
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()
})

for (const [which, i] of [['the same', 0], ['another', 1]] as const)
  test(`a value typed in the panel and a drag of ${which} Cabinet are both kept, an Undo step each`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, 'existing'))
    await cabinet(page, 0).click()
    await field(page, 'Finish').fill('oak')
    const from = await place(page, i)
    await drag(page, i)
    expect(await place(page, i)).not.toBe(from)
    await cabinet(page, 0).click()
    await expect(field(page, 'Finish')).toHaveValue('oak')
    await undo(page).click()
    expect(await place(page, i)).toBe(from)
    await cabinet(page, 0).click()
    await expect(field(page, 'Finish')).toHaveValue('oak')
    await undo(page).click()
    await expect(undo(page)).toBeDisabled()
  })

const unsaved = (page: Page) => page.getByRole('status').filter({ hasText: 'not changed' })
const WAYS: [name: string, go: (page: Page) => Promise<void>][] = [
  ['another Cabinet is pressed', (page) => cabinet(page, 1).click()],
  ['empty plan is pressed', (page) => page.locator('.workspace svg').first().click({ position: { x: 5, y: 5 } })],
  ['a tool is picked', (page) => page.getByRole('button', { name: 'Draw Walls' }).click()],
  ['a Change is clicked', (page) => page.locator('aside button.pick', { hasText: 'Hood' }).first().click()],
]
for (const [name, go] of WAYS)
  test(`a value that can't be saved is named when ${name}, until the next press on the plan`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, 'proposed'))
    await cabinet(page, 0).click()
    await field(page, 'Width').fill('abc')
    await go(page)
    await expect(unsaved(page)).toHaveText('Width not changed: “abc” can\'t be used here.')
    await expect(undo(page)).toBeDisabled()
    await page.locator('.workspace svg').first().click({ position: { x: 5, y: 5 } })
    await expect(unsaved(page)).toHaveCount(0)
  })

test('a length the plan refuses is named in the same words', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const pressWindow = async () => {
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    const at = await planToClient(page, 3072, 352)
    await page.mouse.click(at.x, at.y)
    await expect(page.locator('aside h2')).toHaveText('Window')
  }
  await pressWindow()
  const before = await field(page, 'Width').inputValue()
  await field(page, 'Width').fill('900')
  await cabinet(page, 0).click()
  await expect(unsaved(page)).toHaveText('Width not changed: “900” can\'t be used here.')
  await pressWindow()
  await expect(unsaved(page)).toHaveCount(0)
  await expect(field(page, 'Width')).toHaveValue(before)
})

test("a value that can't be saved stays, in red and with no message, while its panel is open", async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click()
  const before = await field(page, 'Width').inputValue()
  for (const leave of [() => page.keyboard.press('Tab'), () => page.keyboard.press('Enter'), () => cabinet(page, 0).click()]) {
    await field(page, 'Width').fill('abc')
    await leave()
    await expect(field(page, 'Width')).toHaveAttribute('aria-invalid', 'true')
    await expect(field(page, 'Width')).toHaveValue('abc')
    await expect(page.getByRole('status')).toHaveCount(0)
  }
  // Typed back as it was, there is nothing left to say.
  await field(page, 'Width').fill(before)
  await cabinet(page, 1).click()
  await expect(page.locator('aside h2')).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('no message follows deleting the Cabinet whose field held the value', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click()
  await field(page, 'Width').fill('abc')
  await page.locator('aside').getByRole('button', { name: 'Delete' }).click()
  await expect(undo(page)).toBeEnabled()
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('a Side length its Countertop refuses says why when another object is pressed, in place of that message', async ({ page, projectId, request }) => {
  await saveProjectWithEveryColour(request, projectId)
  await page.goto(projectPath(projectId, 'existing'))
  await page.locator('.workspace > svg .area.countertop').scrollIntoViewIfNeeded()
  const at = await planToClient(page, 3120, 2480) // on its outline
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2')).toHaveText('Countertop')
  await field(page, 'Side 1').fill('900')
  await cabinet(page, 0).click()
  await expect(page.locator('aside h2')).not.toHaveText('Countertop')
  await expect(page.getByRole('status')).toHaveText(/^Side 1 can be at most/)
})
