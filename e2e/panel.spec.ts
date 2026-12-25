import { expect, type Page } from '@playwright/test'
import { projectPath, test } from './fixtures'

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
