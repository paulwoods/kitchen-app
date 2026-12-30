import { expect, type Page } from '@playwright/test'
import { editProject, planToClient, projectPath, test } from './fixtures'

const panel = (page: Page) => page.locator('aside')
// Clear of everything else: a fridge 28" wide, and an Island whose back is 20" in front of it.
const FRIDGE = { x: 0, y: -2000 }
const ISLAND = { x: 0, y: FRIDGE.y + (15 + 20 + 18) * 16 }
const select = async (page: Page) => {
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0)) // the panel is below the plan on a phone
  const { x, y } = await planToClient(page, FRIDGE.x, FRIDGE.y)
  await page.mouse.click(x, y)
}

test("a fridge's Doors are the usual ones until set, are checked for conflicts, make no Change, and can be undone", async ({ page, request, projectId }) => {
  await editProject(request, projectId, (p) => {
    p.proposedPlan.appliances.push({ id: 'icebox', kind: 'fridge', name: 'Icebox', position: FRIDGE, angle: 0, width: 28 * 16, depth: 480, height: 1120, elevation: 0 })
    p.proposedPlan.cabinets.push({ id: 'prep', kind: 'island', name: 'Prep', position: ISLAND, angle: 0, width: 768, depth: 576, height: 552, elevation: 0 })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await select(page)
  const doors = panel(page).getByRole('combobox', { name: 'Doors' })
  const chosen = doors.locator('option:checked')
  const conflict = page.getByRole('img', { name: 'Door conflict: Icebox, open, reaches 8" into Prep.' })
  const changes = await panel(page).locator('.count').textContent()
  await expect(chosen).toHaveText('Usual: hinged left')
  await expect(doors.locator('option')).toHaveText(['Usual: hinged left', 'Hinged left', 'Hinged right', 'Pair of doors'])
  await expect(conflict).toBeVisible()

  await doors.selectOption('Pair of doors')
  await expect(conflict).toHaveCount(0)
  await expect(panel(page).locator('.count')).toHaveText(changes!)
  await page.locator('header').getByRole('button', { name: 'Undo' }).click()
  await expect(conflict).toBeVisible()
  await select(page) // which undoing cleared
  await expect(chosen).toHaveText('Usual: hinged left')
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  await page.locator('header').getByRole('button', { name: 'Redo' }).click()
  await expect(conflict).toHaveCount(0)
  await saved

  await page.reload()
  await select(page)
  await expect(chosen).toHaveText('Pair of doors')
})
