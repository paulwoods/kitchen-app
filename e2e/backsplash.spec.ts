import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, openSection, planToClient, projectPath, test } from './fixtures.ts'

const title = (page: Page) => page.locator('aside h2').first()
const strips = (page: Page) => page.locator('.workspace > svg g.backsplash')
const field = (page: Page, label: string) => page.getByRole('textbox', { name: label, exact: true })
const type = async (page: Page, label: string, value: string) => {
  await field(page, label).fill(value)
  await field(page, label).press('Enter')
}
const at = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  return planToClient(page, x, y)
}
const press = async (page: Page, x: number, y: number) => {
  const to = await at(page, x, y)
  await page.mouse.click(to.x, to.y)
}
const place = async (page: Page, x: number, y: number) => {
  await page.getByRole('banner').getByRole('button', { name: 'Backsplash', exact: true }).click()
  await press(page, x, y)
}
const drag = async (page: Page, [x, y]: number[], by: number) => {
  const [from, to] = [await at(page, x, y), await at(page, x + by, y)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
}
// The fixture's top Wall runs right from (1444, 352), 4 1/2" thick, with a window from 83 3/4" to 119 3/4" along it.
const FACE = 352 + 36 + 12 // on a strip along its face in the Kitchen

test('a Backsplash is placed on the side clicked, sized in the panel, dragged along its Wall and undone', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await place(page, 2300, 2000)
  await expect(page.getByRole('status')).toHaveText('No room for a Backsplash there: click a side of a Wall that another leaves free.')
  await press(page, 2208, 500) // 47 3/4" along the Wall
  await expect(title(page)).toHaveText('Backsplash')
  await openSection(page, 'Size and position')
  for (const [label, value] of [['Start along Wall', /^3[23]( \d+\/\d+)?"$/], ['Width', '30"'], ['Height', '18"'], ['Height off floor', '36"']] as const) await expect(field(page, label)).toHaveValue(value)
  await type(page, 'Start along Wall', '33')
  await expect(field(page, 'Start along Wall')).toHaveValue('33"')
  await type(page, 'Width', '40')
  await expect(field(page, 'Width')).toHaveValue('40"')

  // pressed on its strip, once nothing is selected
  await press(page, 2300, 1500)
  await expect(page.locator('aside h2', { hasText: 'Backsplash' })).toHaveCount(0)
  await drag(page, [2208, FACE], 160)
  await expect(title(page)).toHaveText('Backsplash')
  await openSection(page, 'Size and position')
  await expect(field(page, 'Start along Wall')).toHaveValue(/^4[23]( \d+\/\d+)?"$/) // 10" on, give or take a pixel
  await page.getByRole('button', { name: 'Undo' }).click()
  await press(page, 2208, FACE)
  await openSection(page, 'Size and position')
  await expect(field(page, 'Start along Wall')).toHaveValue('33"')
  await expect(page.getByRole('button', { name: 'Duplicate Backsplash' })).toHaveCount(0)
  await page.keyboard.press('Delete')
  await expect(strips(page)).toHaveCount(0)
})

test('one that would overlap another is refused, typed or dragged, and one above another is chosen from Stacked here', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const wallId = p.existingPlan.walls.find((w: { start: { x: number; y: number }; angle: number }) => w.start.y === 352 && w.angle === 0).id
    const one = { wallId, side: 1, offset: 160, width: 640, elevation: 576, height: 288 }
    p.existingPlan.backsplashes = [{ ...one, id: 'low' }, { ...one, id: 'high', elevation: 864, height: 480 }, { ...one, id: 'next', offset: 960 }]
  })
  await page.goto(projectPath(projectId, 'existing'))
  await press(page, 1408 + 1200, FACE)
  await openSection(page, 'Size and position')
  await type(page, 'Start along Wall', '49')
  await expect(page.getByRole('status')).toHaveText('That would overlap another Backsplash on this side of the Wall.')
  await expect(field(page, 'Start along Wall')).toHaveValue('60"')
  await type(page, 'Start along Wall', '50') // touching
  await expect(field(page, 'Start along Wall')).toHaveValue('50"')
  await type(page, 'Width', '500')
  await expect(page.getByRole('status')).toHaveText(/^A Backsplash must stay within its Wall, from .+ to .+ along it\.$/)
  await drag(page, [1408 + 1200, FACE], -320)
  await expect(page.getByRole('status')).toHaveText('That would overlap another Backsplash on this side of the Wall.')
  await expect(field(page, 'Start along Wall')).toHaveValue('50"')

  await press(page, 1408 + 400, FACE)
  const rows = page.getByRole('region', { name: 'Stacked here' }).getByRole('button')
  await expect(rows).toHaveText(['Backsplash · 40" wide · 54" up', 'Backsplash · 40" wide · 36" up'])
  await rows.nth(1).press('Enter')
  await openSection(page, 'Size and position')
  await expect(field(page, 'Height off floor')).toHaveValue('36"')
})

test('Replace buys new tile, priced by the square foot less the window, and the Change Plan shows both', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const wallId = p.existingPlan.walls.find((w: { start: { x: number; y: number }; angle: number }) => w.start.y === 352 && w.angle === 0).id
    for (const plan of [p.existingPlan, p.proposedPlan]) {
      plan.backsplashes = [{ id: 'old', wallId, side: 1, offset: 40 * 16, width: 120 * 16, elevation: 36 * 16, height: 18 * 16, material: 'Tile' }]
      Object.assign(plan.openings.find((o: { kind: string }) => o.kind === 'window'), { sillHeight: 42 * 16, height: 40 * 16 })
    }
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, 1408 + 1100, FACE)
  await page.getByRole('button', { name: 'Replace Backsplash' }).click()
  await openSection(page, 'Details')
  await type(page, 'Material', 'Zellige')
  await openScreen(page, 'Change Plan')
  await expect(page.locator('.changes li', { hasText: /Replace\s*Backsplash/ })).toHaveCount(1)
  await expect(strips(page)).toHaveCount(2) // it, and the one it replaces
  await openScreen(page, 'Purchases')
  const prices = page.getByRole('table', { name: /Unit Prices/ })
  const row = prices.getByRole('row').filter({ hasText: 'Zellige' })
  await expect(row).toContainText('Backsplash')
  await expect(row).toContainText('12 sq ft')
  await row.getByRole('spinbutton').fill('20')
  await row.getByRole('spinbutton').press('Enter')
  await expect(page.getByText('12 sq ft × $20.00').first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('12 sq ft × $20.00').first()).toBeVisible()
})

test('one placed at a Countertop matches it, then goes with its Wall, and comes back with it', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const points = [[1700, 388], [2340, 388], [2340, 788], [1700, 788]].map(([x, y]) => ({ x, y }))
    p.existingPlan.countertops = [{ id: 'top', points, height: 576 }]
    p.proposedPlan.countertops = [{ id: 'top', points, height: 576 }]
  })
  await page.goto(projectPath(projectId, 'existing'))
  await place(page, 2000, FACE)
  await openSection(page, 'Size and position')
  for (const [label, value] of [['Start along Wall', '16"'], ['Width', '40"'], ['Height', '18"'], ['Height off floor', '36"']]) await expect(field(page, label)).toHaveValue(value)
  await openScreen(page, 'Proposed Plan')
  await expect(strips(page)).toHaveCount(1) // carried over as a Correction
  await press(page, 1408 + 1000, 352)
  await expect(title(page)).toHaveText('Wall')
  await page.keyboard.press('Delete')
  await expect(strips(page)).toHaveCount(0)
  const changes = page.locator('.changes li')
  const removed = changes.filter({ hasText: /Remove\s*Backsplash/ })
  await expect(removed).toContainText('Restore its Wall first')
  await changes.filter({ hasText: /Remove\s*Wall/ }).getByRole('button', { name: /Restore/ }).last().click()
  await expect(strips(page)).toHaveCount(1)
  await expect(removed).toHaveCount(0)
})

test('a Backsplash is on the Elevation of its side of the Wall, in the packet and in the 3D Model', async ({ page, projectId, request }) => {
  const black = 'Black granite'
  await editProject(request, projectId, ({ proposedPlan: p }) => {
    const wallId = p.walls.find((w: { start: { x: number; y: number }; angle: number }) => w.start.y === 352 && w.angle === 0).id
    p.backsplashes = [{ id: 'b', wallId, side: 1, offset: 40 * 16, width: 120 * 16, elevation: 36 * 16, height: 18 * 16, material: black }]
    Object.assign(p.openings.find((o: { kind: string }) => o.kind === 'window'), { sillHeight: 42 * 16, height: 40 * 16 })
  })
  await page.goto(projectPath(projectId, 'elevations'))
  const drawing = page.locator('.elevation')
  await expect(drawing).toHaveAccessibleName(/^Kitchen A: .*Backsplash/)
  await expect(drawing.locator('.backsplash rect')).toHaveAttribute('width', String(120 * 16))
  await expect(drawing.locator('.locates')).toHaveText('Black granite 18" high')
  // The window is drawn over it, which cuts it out.
  expect(await drawing.evaluate((svg) => !!(svg.querySelector('.backsplash')!.compareDocumentPosition(svg.querySelector('.opening.window')!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true)
  await openScreen(page, 'Project Packet')
  await expect(page.locator('.packet .elevation .backsplash')).toHaveCount(1)

  await openScreen(page, '3D Model')
  const canvas = page.locator('.model canvas')
  await expect(page.locator('.model').getByLabel('Facing')).toBeVisible({ timeout: 20_000 })
  const status = page.locator('.model').getByRole('status')
  const { x, y, width, height } = (await canvas.boundingBox())!
  // Down the middle of the model, somewhere on the far Wall.
  await expect(async () => {
    for (let part = 0.15; part < 0.6; part += 0.02) for (const across of [0.4, 0.45, 0.5, 0.55]) {
      await page.mouse.click(x + width * across, y + height * part)
      if (/^Backsplash/.test((await status.textContent()) ?? '')) return
    }
    throw new Error('not found')
  }).toPass({ timeout: 40_000 })
  await expect(status).toHaveText(`Backsplash, ${black}: 120" wide, 18" high, 36" off the floor`)
})
