import { expect } from '@playwright/test'
import { test, projectPath, planToClient } from './fixtures'

test('the Select tool inspects a Wall and a box', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  // The first gapped Wall sits in clear plan at x 80..944, y 1920: its centre selects it.
  const at = await planToClient(page, 512, 1920)
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2')).toHaveText('Wall')
  await page.locator('g.box.fridge rect').click()
  await expect(page.locator('aside h2')).not.toHaveText('Wall')
  await expect(page.locator('aside h2')).toBeVisible()
})

test('drawing a Wall snaps its first corner onto an existing Wall end, and Undo/Redo round-trips it', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const walls = page.locator('.workspace svg line.wall')
  const before = 9 // the fixture's 7 real Walls + the gapped pair (a bare count() races the mount)
  await expect(walls).toHaveCount(before)
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  // 30 plan units right of the gapped Wall's east end at (1376, 1920), within its 72-unit snap reach…
  const a = await planToClient(page, 1406, 1920)
  await page.mouse.click(a.x, a.y)
  // …then 480 plan units straight down: the drawn Wall starts on that end exactly.
  const b = await planToClient(page, 1408, 2400)
  await page.mouse.click(b.x, b.y)
  await page.keyboard.press('Escape')
  await expect(walls).toHaveCount(before + 1)
  const first = await walls
    .nth(before)
    .evaluate((l: SVGLineElement) => ({ x1: l.x1.baseVal.value, y1: l.y1.baseVal.value, x2: l.x2.baseVal.value, y2: l.y2.baseVal.value }))
  expect(first.x1, 'snapped onto the end of the gapped Wall at x=1376').toBe(1376)
  expect(first.y1).toBe(1920)
  // The far corner is one click wide of 480; one pixel is ~15 plan units on a phone, so allow a snap step either way
  // around 480 (481 when the far end keeps the 32-unit slide along x the snap made, 464 when it lands plumb a step short).
  const length = Math.round(Math.hypot(first.x2 - first.x1, first.y2 - first.y1))
  expect(length).toBeGreaterThanOrEqual(464)
  expect(length).toBeLessThanOrEqual(497)

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(walls).toHaveCount(before)
  await expect(page.getByRole('button', { name: 'Redo' })).toBeEnabled()
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(walls).toHaveCount(before + 1)
  await page.keyboard.press('Control+z')
  await expect(walls).toHaveCount(before)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
})

test('two in-line Walls with a gap join into one', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const walls = page.locator('.workspace svg line.wall')
  await expect(walls).toHaveCount(9) // 7 real Walls + the gapped pair
  const at = await planToClient(page, 512, 1920)
  await page.mouse.click(at.x, at.y)
  const join = page.locator('aside').getByRole('button', { name: /Join with in-line Wall/ })
  await expect(join).toBeEnabled()
  await join.click()
  await expect(walls).toHaveCount(8)
  const joined = await walls
    .last()
    .evaluate((l: SVGLineElement) => Math.round(Math.hypot(l.x2.baseVal.value - l.x1.baseVal.value, l.y2.baseVal.value - l.y1.baseVal.value)))
  expect(joined).toBe(864 + 48 + 384) // the 48-unit gap is closed
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(walls).toHaveCount(9)
})

test('rotating a free-standing box rotates its label', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  const box = page.locator('g.box.fridge')
  const before = await box.locator('text').first().getAttribute('transform')
  await box.locator('rect').click()
  const angle = page.locator('aside label', { hasText: 'Angle (°)' }).locator('input')
  await angle.fill('45')
  await angle.press('Enter')
  await expect.poll(() => box.locator('text').first().getAttribute('transform')).not.toBe(before)
})

test('a Wall deleted on the Proposed Plan comes back with Restore', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  const walls = page.locator('.workspace svg line.wall')
  await expect(walls).toHaveCount(8) // the fixture's Proposed Plan has already removed one of its 9 Walls
  const removeWall = page.locator('.changes li', { hasText: /Remove\s+Wall/ })
  await expect(removeWall).toHaveCount(1)
  const at = await planToClient(page, 512, 1920) // the first gapped Wall
  await page.mouse.click(at.x, at.y)
  await page.keyboard.press('Delete')
  await expect(walls).toHaveCount(7)
  await expect(removeWall).toHaveCount(2)
  await removeWall.first().getByRole('button', { name: 'Restore' }).click()
  await removeWall.first().getByRole('button', { name: 'Restore' }).click()
  await expect(walls).toHaveCount(9)
  await expect(removeWall).toHaveCount(0)
})

test('a save over a change made in another tab asks to reload and sends nothing more', async ({ page, projectId, context }) => {
  // The second tab hits the 409, whose console error is expected, so it sits outside the `errors` check on `page`.
  const other = await context.newPage()
  for (const p of [page, other]) {
    await p.goto(projectPath(projectId, 'existing'))
    await expect(p.locator('.workspace svg line.wall')).toHaveCount(9)
  }
  const join = async (p: typeof page) => {
    const at = await planToClient(p, 512, 1920)
    await p.mouse.click(at.x, at.y)
    await p.locator('aside').getByRole('button', { name: /Join with in-line Wall/ }).click()
  }
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT')
  await join(page)
  expect((await saved).ok()).toBe(true)

  const puts: string[] = []
  other.on('request', (r) => r.method() === 'PUT' && puts.push(r.url()))
  await join(other)
  await expect(other.getByRole('alert')).toContainText('changed on another device')
  await expect(other.getByRole('alert').getByRole('button', { name: 'Reload' })).toBeVisible()
  await other.getByRole('button', { name: 'Undo' }).click()
  await other.waitForTimeout(500)
  expect(puts).toHaveLength(1)
})

test('a closed palette group stays closed on the other editable plan and after a reload', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const palette = page.getByRole('navigation', { name: 'Palette' })
  const fridge = palette.getByRole('button', { name: 'Fridge', exact: true })
  const sink = palette.getByRole('button', { name: 'Sink', exact: true })
  await expect(fridge).toBeVisible()
  await page.locator('summary', { hasText: 'Appliance' }).click()
  await expect(fridge).toBeHidden()
  await page.getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(sink).toBeVisible()
  await expect(fridge).toBeHidden()
  await page.reload()
  await expect(sink).toBeVisible()
  await expect(fridge).toBeHidden()
  await page.locator('summary', { hasText: 'Appliance' }).click()
  // The toggle event that saves it fires a task after the click: wait for it before leaving.
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kitchen-app.palette.closed'))).toBe('[]')
  await page.goto(projectPath(projectId, 'existing'))
  await expect(fridge).toBeVisible()
})

// A Countertop drawn over the Existing Plan's Base Cabinet centred at (3312, 2476): 24" (384) by 26" (416).
async function drawCountertop(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  for (const [x, y] of [[3120, 2272], [3504, 2272], [3504, 2688], [3120, 2688]]) {
    const at = await planToClient(page, x, y)
    await page.mouse.click(at.x, at.y)
  }
  await page.keyboard.press('Enter')
  await expect(page.locator('aside h2')).toHaveText('Countertop')
}

test('typing a Countertop Side length changes no other Side; a length the next Sides can\'t reach is refused', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await drawCountertop(page)
  const side = (n: number) => page.locator('aside label', { hasText: `Side ${n}` }).locator('input')
  await expect(side(1)).toHaveValue('24"')
  await expect(side(2)).toHaveValue('26"')
  await side(1).fill('36')
  await side(1).press('Enter')
  await expect(side(1)).toHaveValue('36"')
  for (const [n, length] of [[2, '26"'], [3, '24"'], [4, '26"']] as const) await expect(side(n)).toHaveValue(length)
  // Sides 2 and 3 (26" and 24") reach at most 50" from the first corner, 26" below it: Side 1 at most 42 11/16".
  await side(1).fill('48')
  await side(1).press('Enter')
  await expect(page.getByRole('status')).toHaveText('Side 1 can be at most 42 11/16" while the other Sides keep their lengths.')
  await expect(side(1)).toHaveValue('36"')
})

test('a Countertop dragged and resized in the Proposed Plan has an arrow and both Changes in the Change Plan', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await drawCountertop(page)
  await page.getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(page).toHaveURL(/proposed$/)
  // The Cabinet it was drawn over is further left in the Proposed Plan: drag it, by its outline, over that one.
  const from = await planToClient(page, 3312, 2688)
  const to = await planToClient(page, 2928, 2688)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await page.mouse.up()
  await expect(page.getByRole('heading', { name: 'Countertop' })).toBeVisible()
  const side = page.locator('aside label', { hasText: 'Side 1' }).locator('input')
  await side.fill('28')
  await side.press('Enter')
  await expect(side).toHaveValue('28"')
  await page.getByRole('link', { name: 'Change Plan' }).click()
  await expect(page).toHaveURL(/change-plan$/)
  const listed = (kind: string) => page.locator('.changes li', { hasText: new RegExp(`${kind}\\s*Countertop`) })
  await expect(listed('Relocate')).toHaveCount(1)
  await expect(listed('Modify')).toHaveCount(1)
  // From the middle of where it was drawn.
  await expect(page.locator('.workspace svg line.arrow[x1="3312"][y1="2480"]')).toHaveCount(1)
})

test('a selected Countertop numbers its Sides, lights the one whose field is focused, and prints none', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await drawCountertop(page)
  const numbers = page.locator('.workspace svg g.side text')
  await expect(numbers).toHaveText(['1', '2', '3', '4'])
  await page.locator('aside label', { hasText: 'Side 2' }).locator('input').focus()
  await expect(page.locator('.workspace svg g.side.lit')).toHaveCount(1)
  await page.mouse.move(0, 0) // the pointer off every field, so only focus lights the Side
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot()
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(numbers).toHaveCount(0)
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await page.emulateMedia({ media: 'screen' })
  await page.keyboard.press('Escape')
  const off = await planToClient(page, 1000, 400) // clear plan: deselects
  await page.mouse.click(off.x, off.y)
  await expect(numbers).toHaveCount(0)
})
