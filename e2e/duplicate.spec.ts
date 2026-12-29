import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test, openSection } from './fixtures.ts'

const boxes = (page: Page, kind: string) => page.locator(`.workspace > svg g.box.${kind}`)
const selected = (page: Page) => page.locator('aside h2').first()
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
const adds = (page: Page) => page.locator('.changes li', { hasText: /^\s*Add/ })
const doubleClick = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, x, y)
  await page.mouse.dblclick(at.x, at.y)
}
const FRIDGE = [4560, 1024] as const

for (const screen of ['existing', 'proposed'])
  test(`double-clicking a Fridge on the ${screen} plan adds one beside it, and one Undo removes it`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    await expect(boxes(page, 'fridge')).toHaveCount(1)
    const before = await adds(page).count()
    await doubleClick(page, ...FRIDGE)
    await expect(boxes(page, 'fridge')).toHaveCount(2)
    await expect(selected(page)).toHaveText('Fridge 2') // the copy
    if (screen === 'proposed') await openSection(page, 'Changes')
    await expect(adds(page)).toHaveCount(screen === 'proposed' ? before + 1 : 0)
    await undo(page).click()
    await expect(boxes(page, 'fridge')).toHaveCount(1)
    await expect(undo(page)).toBeDisabled()
  })

test('the Duplicate button does the same, and a single click or a Wall adds nothing', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await boxes(page, 'fridge').locator('rect').first().click()
  await expect(selected(page)).toHaveText('Fridge')
  await expect(boxes(page, 'fridge')).toHaveCount(1)
  await page.getByRole('button', { name: 'Duplicate Fridge' }).click()
  await expect(boxes(page, 'fridge')).toHaveCount(2)
  await undo(page).click()

  await doubleClick(page, 512, 1920)
  await expect(selected(page)).toHaveText('Wall')
  await expect(page.locator('aside').getByRole('button', { name: /Duplicate/ })).toHaveCount(0)
  await expect(page.locator('.workspace > svg line.wall')).toHaveCount(9)
  await expect(undo(page)).toBeDisabled()
})

test('a double-click that places an element places only one', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await expect(boxes(page, 'island')).toHaveCount(0)
  await page.getByRole('button', { name: 'Island', exact: true }).click()
  await doubleClick(page, 2600, 1500)
  await expect(selected(page)).toHaveText('Island')
  await expect(boxes(page, 'island')).toHaveCount(1)
})

test('a double-click on the Change Plan adds nothing', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'change-plan'))
  const all = page.locator('.workspace > svg g.box')
  await expect(all).not.toHaveCount(0)
  const before = await all.count()
  await doubleClick(page, ...FRIDGE)
  await expect(all).toHaveCount(before)
})

test('with no room along its Wall, a Cabinet is not duplicated and a notice says so', async ({ page, projectId, request }) => {
  await editProject(request, projectId, ({ existingPlan: plan }) => {
    const wall = plan.walls[0]
    Object.assign(wall, { start: { x: 480, y: 480 }, length: 480, angle: 0, thickness: 72 })
    plan.walls = [wall]
    const cabinet = plan.cabinets.find((c: { kind: string }) => c.kind === 'base-cabinet')
    plan.cabinets = [{ ...cabinet, name: undefined, angle: 0, position: { x: 720, y: 708 }, wall: { wallId: wall.id, along: 240, side: 1 } }]
    plan.openings = []
    plan.appliances = []
  })
  await page.goto(projectPath(projectId, 'existing'))
  await expect(boxes(page, 'base-cabinet')).toHaveCount(1)
  await doubleClick(page, 720, 708)
  await expect(page.getByRole('status')).toHaveText('No room beside this Base Cabinet.')
  await expect(boxes(page, 'base-cabinet')).toHaveCount(1)
  await expect(undo(page)).toBeDisabled()
})

test('double-clicking a door or a Utility Point adds one beside it', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  const doors = page.locator('.workspace > svg .opening.door')
  await expect(doors).toHaveCount(1)
  const before = await adds(page).count()
  const [x, y] = await doors.locator('.gap').evaluate((l: SVGLineElement) => [(l.x1.baseVal.value + l.x2.baseVal.value) / 2, (l.y1.baseVal.value + l.y2.baseVal.value) / 2])
  await doubleClick(page, x, y)
  await expect(doors).toHaveCount(2)
  await expect(selected(page)).toHaveText('Door')
  await openSection(page, 'Changes')
  await expect(adds(page)).toHaveCount(before + 1)
  await undo(page).click()
  await expect(doors).toHaveCount(1)

  await openScreen(page, 'Existing Plan')
  const points = page.locator('.workspace > svg g.utility')
  await expect(points).toHaveCount(6)
  await doubleClick(page, 3824, 1312) // the outlet
  await expect(points).toHaveCount(7)
  await page.getByRole('button', { name: 'Duplicate Outlet' }).click()
  await expect(points).toHaveCount(8)
  await undo(page).click()
  await undo(page).click()
  await expect(points).toHaveCount(6)
})
