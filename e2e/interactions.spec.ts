import { expect, type Page } from '@playwright/test'
import { test, deleteProject, editProject, openScreen, projectPath, planToClient, saveProjectWithEveryColour, openSection, pickTool } from './fixtures'

test('the Select tool inspects a Wall and a box', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  await expect(page.locator('.workspace svg .wall').first()).toHaveCSS('cursor', 'move')
  // The first gapped Wall sits in clear plan at x 80..944, y 1920: its centre selects it.
  const at = await planToClient(page, 512, 1920)
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2')).toHaveText('Wall')
  await page.locator('g.box.fridge rect').click()
  await expect(page.locator('aside h2')).not.toHaveText('Wall')
  await expect(page.locator('aside h2')).toBeVisible()
})

test('a Wall is dragged to a fraction of an inch, or onto another, and a press that barely moves only selects it', async ({ page, projectId, request }) => {
  const wall = (id: string, x: number, y: number, length: number, angle: number) => ({ id, start: { x, y }, length, angle, thickness: 72, loadBearing: false })
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) for (const key of Object.keys(plan)) if (Array.isArray(plan[key])) plan[key] = []
    p.existingPlan.walls = [wall('top', 800, 600, 1600, 0), wall('down', 2800, 1200, 960, 90)]
    p.proposedPlan.walls = structuredClone(p.existingPlan.walls)
    p.ownLengths = true
  })
  await page.goto(projectPath(projectId, 'existing'))
  const walls = page.locator('.workspace svg line.wall')
  await expect(walls).toHaveCount(2)
  const start = (i: number) => walls.nth(i).evaluate((l: SVGLineElement) => [l.x1.baseVal.value, l.y1.baseVal.value])
  const undo = page.getByRole('button', { name: 'Undo' })
  const guide = page.locator('.workspace svg line.guide')
  const at = await planToClient(page, 2800, 1700)
  const press = async () => {
    await page.mouse.move(at.x, at.y)
    await page.mouse.down()
  }

  await press()
  await page.mouse.move(at.x + 2, at.y + 2)
  await page.mouse.up()
  await expect(page.locator('aside h2')).toHaveText('Wall')
  await expect(undo).toBeDisabled()
  expect(await start(1)).toEqual([2800, 1200])

  // It keeps up with the pointer to 1/16", one plan unit, wherever that is.
  const perPixel = await page.locator('.workspace svg').first().evaluate((s) => 1 / (s as SVGSVGElement).getScreenCTM()!.d)
  await press()
  for (const pixels of [20, 21, 22, 23]) {
    await page.mouse.move(at.x, at.y + pixels)
    await expect.poll(async () => Math.abs((await start(1))[1] - 1200 - pixels * perPixel)).toBeLessThanOrEqual(1)
  }
  await page.mouse.up()
  await undo.click()
  expect(await start(1)).toEqual([2800, 1200])

  // Beside the end of the top one, at x 2400: 336 to the left and 564 up from where it is, give or take.
  const beside = await planToClient(page, 2800 - 350, 1700 - 550)
  await press()
  await page.mouse.move(beside.x, beside.y, { steps: 4 })
  await page.mouse.up()
  expect(await start(1)).toEqual([2436, 636])
  expect(await start(0)).toEqual([800, 600])
  await expect(page.locator('.workspace svg path.corner')).toHaveCount(1)
  await expect(guide).toHaveCount(0)
})

test('a dragged Wall shows what it is level with', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) for (const key of Object.keys(plan)) if (Array.isArray(plan[key])) plan[key] = []
    const wall = (id: string, x: number, y: number) => ({ id, start: { x, y }, length: 960, angle: 90, thickness: 72, loadBearing: false })
    p.existingPlan.walls = [wall('left', 800, 800), wall('right', 2400, 1200)]
    p.proposedPlan.walls = structuredClone(p.existingPlan.walls)
    p.ownLengths = true
  })
  await page.goto(projectPath(projectId, 'existing'))
  const walls = page.locator('.workspace svg line.wall')
  await expect(walls).toHaveCount(2)
  const [from, to] = [await planToClient(page, 2400, 1700), await planToClient(page, 2400, 1330)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 4 })
  await expect(page.locator('.workspace svg line.guide')).toHaveCount(1)
  await page.mouse.up()
  await expect(page.locator('.workspace svg line.guide')).toHaveCount(0)
  expect(await walls.nth(1).evaluate((l: SVGLineElement) => l.y1.baseVal.value)).toBe(800)
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`a load-bearing Wall is drawn as selected or removed in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await saveProjectWithEveryColour(request, projectId)
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'existing'))
    const wall = page.locator('.workspace svg .wall.load-bearing').last()
    await expect(wall).toHaveCSS('stroke', colorScheme === 'dark' ? 'rgb(255, 255, 255)' : 'rgb(0, 0, 0)')
    const at = await planToClient(page, 1800, 352)
    await page.mouse.click(at.x, at.y)
    await expect(page.locator('aside h2')).toHaveText('Wall')
    await expect(wall).toHaveCSS('stroke', colorScheme === 'dark' ? 'rgb(143, 140, 255)' : 'rgb(79, 70, 229)')
    await openScreen(page, 'Change Plan') // where a removed one is drawn as removed
    await expect(page.locator('.workspace svg .remove .wall.load-bearing')).toHaveCSS('stroke', colorScheme === 'dark' ? 'rgb(255, 138, 128)' : 'rgb(198, 40, 40)')
  })

test('drawing a Wall from an existing Wall\'s end leaves that where it is, with a Corner between them, and Undo/Redo round-trips it', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const walls = page.locator('.workspace svg line.wall')
  const before = 9 // the fixture's 7 real Walls + the gapped pair (a bare count() races the mount)
  await expect(walls).toHaveCount(before)
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  // 30 plan units left of the first gapped Wall's west end at (80, 1920), within its 72-unit snap reach…
  const a = await planToClient(page, 50, 1920)
  const corners = page.locator('.workspace svg path.corner')
  const cornersBefore = await corners.count()
  await page.mouse.click(a.x, a.y)
  // …then 480 plan units straight down from that end: the drawn Wall starts beside the square Corner past it, half a thickness out and half down.
  const b = await planToClient(page, 44, 2400)
  await page.mouse.click(b.x, b.y)
  await page.keyboard.press('Escape')
  await expect(walls).toHaveCount(before + 1)
  const first = await walls
    .nth(before)
    .evaluate((l: SVGLineElement) => ({ x1: l.x1.baseVal.value, y1: l.y1.baseVal.value, x2: l.x2.baseVal.value, y2: l.y2.baseVal.value }))
  expect(first.x1, 'beside the end of the gapped Wall at x=80').toBe(80 - 36)
  expect(first.y1).toBe(1920 + 36)
  await expect(corners).toHaveCount(cornersBefore + 1)
  // The far end is one click wide of 444; one pixel is ~15 plan units on a phone, so allow for that.
  const length = Math.round(Math.hypot(first.x2 - first.x1, first.y2 - first.y1))
  expect(length).toBeGreaterThanOrEqual(428)
  expect(length).toBeLessThanOrEqual(460)
  expect(first.x2, 'plumb').toBe(first.x1)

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
  expect(joined).toBe(1372 - 80) // from the free end to the face of the Wall at x=1408
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(walls).toHaveCount(9)
})

test('a run of Walls goes in 5° steps, as previewed, with a Corner between them', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) for (const key of Object.keys(plan)) if (Array.isArray(plan[key])) plan[key] = key === 'walls' ? plan[key].slice(0, 1) : []
    Object.assign(p.existingPlan.walls[0], { start: { x: 0, y: 0 }, length: 4800, angle: 0 })
  })
  await page.goto(projectPath(projectId, 'existing'))
  const walls = page.locator('.workspace svg line.wall')
  await expect(walls).toHaveCount(1)
  const line = (l: SVGLineElement) => [l.x1, l.y1, l.x2, l.y2].map((v) => v.baseVal.value)
  const preview = page.locator('.workspace svg polygon.preview')
  // The middles of the two ends of a Wall's outline.
  const middles = (p: SVGPolygonElement) => {
    const [a, b, c, d] = [...p.points]
    return [(a.x + d.x) / 2, (a.y + d.y) / 2, (b.x + c.x) / 2, (b.y + c.y) / 2].map(Math.round)
  }
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  const click = async (x: number, y: number) => {
    const at = await planToClient(page, x, y)
    await page.mouse.move(at.x, at.y)
    const shown = (await preview.count()) ? await preview.evaluate(middles) : null
    await page.mouse.click(at.x, at.y)
    return shown
  }
  await click(1000, 300)
  const shown = [await click(2000, 860), await click(3000, 880)] // about 29°, then 1°
  await expect(walls).toHaveCount(3)
  const drawn = [await walls.nth(1).evaluate(line), await walls.nth(2).evaluate(line)]
  for (const [i, v] of drawn.flat().entries()) expect(Math.abs(v - shown.flat()[i]!)).toBeLessThanOrEqual(1) // each corner of the outline is rounded
  await expect(page.locator('.workspace svg path.corner')).toHaveCount(1)
  expect(drawn[1][3]).toBe(drawn[1][1]) // level
  const [x1, y1, x2, y2] = drawn[0]
  expect((Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI).toBeCloseTo(30, 0)
})

test('a room drawn roughly in one go closes, with four square Corners', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) for (const key of Object.keys(plan)) if (Array.isArray(plan[key])) plan[key] = []
  })
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  const click = async (x: number, y: number) => {
    const at = await planToClient(page, x, y)
    await page.mouse.move(at.x, at.y)
    await page.mouse.click(at.x, at.y)
  }
  await click(800, 600)
  await click(2800, 610)
  await click(2850, 2000)
  const nearly = await planToClient(page, 830, 2040)
  await page.mouse.move(nearly.x, nearly.y)
  await expect(page.locator('.workspace svg line.guide')).toHaveCount(1) // level with where it started
  await page.mouse.click(nearly.x, nearly.y)
  await click(770, 640)
  await page.keyboard.press('Escape')
  await expect(page.locator('.workspace svg line.wall')).toHaveCount(4)
  await expect(page.locator('.workspace svg path.corner')).toHaveCount(4)
  const lengths = await page.locator('.workspace svg line.wall').evaluateAll((all) => (all as SVGLineElement[]).map((l) => Math.round(Math.hypot(l.x2.baseVal.value - l.x1.baseVal.value, l.y2.baseVal.value - l.y1.baseVal.value))))
  expect(lengths.slice(2)).toEqual(lengths.slice(0, 2))
})

test('a typed angle rounds to 5° and shows it at once, and the arrows step it', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await expect(page.locator('.workspace svg line.wall')).toHaveCount(9)
  const at = await planToClient(page, 512, 1920)
  await page.mouse.click(at.x, at.y)
  await openSection(page, 'Size and position')
  const angle = page.locator('aside label', { hasText: 'Angle (°)' }).locator('input')
  await expect(angle).toHaveValue('0')
  await angle.fill('358') // rounds to the angle it has: nothing to undo
  await angle.press('Enter')
  await expect(angle).toHaveValue('0')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await angle.fill('183')
  await angle.press('Enter')
  await expect(angle).toHaveValue('185')
  await angle.press('ArrowDown')
  await angle.press('ArrowDown')
  await expect(angle).toHaveValue('175')
  await angle.press('ArrowUp')
  await angle.press('Enter')
  await expect(angle).toHaveValue('180')
  await angle.fill('abc')
  await angle.press('ArrowUp')
  await angle.press('Enter')
  await expect(angle).toHaveValue('abc')
  await expect(angle).toHaveAttribute('aria-invalid', 'true')
})

test('rotating a free-standing box rotates its label', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  const box = page.locator('g.box.fridge')
  const name = page.locator('.lettering', { hasText: 'Fridge' })
  const before = await name.getAttribute('transform')
  await box.locator('rect').click()
  await openSection(page, 'Size and position')
  const angle = page.locator('aside label', { hasText: 'Angle (°)' }).locator('input')
  await angle.fill('45')
  await angle.press('Enter')
  await expect.poll(() => name.getAttribute('transform')).not.toBe(before)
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

for (const screen of ['existing', 'proposed'])
  test(`the palette on the ${screen} screen is titled, and one of its groups is open at a time`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    const palette = page.getByRole('navigation', { name: 'Palette' })
    const open = palette.locator('details[open] > summary')
    await expect(palette.getByRole('heading', { level: 2 })).toHaveText(['Palette'])
    await expect(palette.getByRole('heading', { level: 3 })).toHaveText(['Opening', 'Cabinet', 'Appliance', 'Fixture', 'Utility'])
    await expect(open).toHaveText(['Opening'])
    await palette.locator('summary', { hasText: 'Cabinet' }).click()
    await expect(open).toHaveText(['Cabinet'])
    await palette.locator('summary', { hasText: 'Appliance' }).press('Enter')
    await expect(open).toHaveText(['Appliance'])
    await palette.locator('summary', { hasText: 'Appliance' }).click()
    await expect(open).toHaveCount(0)
  })

test('a palette group the browser opens by itself, to show what Find found in it, closes the one that was open', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const groups = page.locator('.palette details')
  await expect(groups.first()).toHaveAttribute('open')
  await groups.nth(2).evaluate((d: HTMLDetailsElement) => { d.open = true })
  await expect(page.locator('.palette details[open] > summary')).toHaveText(['Appliance'])
  await groups.nth(2).locator('summary').click()
  await expect(page.locator('.palette details[open]')).toHaveCount(0)
})

test('the open palette group, or none, is kept on the other editable plan and after a reload', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const palette = page.getByRole('navigation', { name: 'Palette' })
  const open = palette.locator('details[open] > summary')
  await palette.locator('summary', { hasText: 'Fixture' }).click()
  await openScreen(page, 'Proposed Plan')
  await expect(open).toHaveText(['Fixture'])
  await page.reload()
  await expect(open).toHaveText(['Fixture'])
  await palette.locator('summary', { hasText: 'Fixture' }).click()
  await openScreen(page, 'Existing Plan')
  await expect(palette).toBeVisible()
  await expect(open).toHaveCount(0)
  await page.reload()
  await expect(palette).toBeVisible()
  await expect(open).toHaveCount(0)
})

test('a tool picked from the palette is still placed after its group closes', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const fridges = page.locator('.workspace > svg g.box.fridge')
  await expect(fridges).toHaveCount(1)
  await pickTool(page, 'Fridge')
  await page.locator('.palette summary', { hasText: 'Cabinet' }).click()
  await expect(page.locator('.palette button', { hasText: 'Fridge' })).toBeHidden()
  const at = await planToClient(page, 700, 1000)
  await page.mouse.click(at.x, at.y)
  await expect(fridges).toHaveCount(2)
  await pickTool(page, 'Fridge')
  await page.locator('.palette summary', { hasText: 'Cabinet' }).click()
  await page.keyboard.press('Escape')
  const other = await planToClient(page, 700, 1500)
  await page.mouse.click(other.x, other.y)
  await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(fridges).toHaveCount(2)
})

// A Countertop drawn over the Existing Plan's Base Cabinet centred at (3312, 2476): 24" (384) by 26" (416), its corners
// clear of the cabinets' own so that none snaps.
async function drawCountertop(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  for (const [x, y] of [[3216, 2272], [3600, 2272], [3600, 2688], [3216, 2688]]) {
    const at = await planToClient(page, x, y)
    await page.mouse.click(at.x, at.y)
  }
  await page.keyboard.press('Enter')
  await expect(page.locator('aside h2')).toHaveText('Countertop')
  await openSection(page, 'Size and position')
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
  await openScreen(page, 'Proposed Plan')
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
  await openScreen(page, 'Change Plan')
  await expect(page).toHaveURL(/change-plan$/)
  const listed = (kind: string) => page.locator('.changes li', { hasText: new RegExp(`${kind}\\s*Countertop`) })
  await expect(listed('Relocate')).toHaveCount(1)
  await expect(listed('Modify')).toHaveCount(1)
  // From the middle of where it was drawn.
  await expect(page.locator('.workspace svg line.arrow[x1="3408"][y1="2480"]')).toHaveCount(1)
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

// Presses at one plan point and drags to another, without releasing.
async function dragOut(page: import('@playwright/test').Page, from: [number, number], to: [number, number]) {
  const [a, b] = [await planToClient(page, ...from), await planToClient(page, ...to)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 4 })
}

for (const screen of ['existing', 'proposed'] as const)
  test(`dragging from corner to corner draws a rectangular Countertop on the ${screen} plan, and one Undo removes it`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    const countertops = page.locator('.workspace svg g.area.countertop')
    await expect(page.locator('g.box.fridge')).toBeVisible()
    const before = await countertops.count()
    await page.getByRole('button', { name: 'Countertop', exact: true }).click()
    await expect(page.locator('aside .hint').first()).toContainText(/drag.*or click/i)
    // The Base Cabinet stands further left in the Proposed Plan.
    const x = screen === 'existing' ? 3184 : 2736
    await dragOut(page, [x, 2272], [x + 384, 2688])
    await expect(page.locator('.workspace svg polygon.preview')).toHaveAttribute('points', `${x},2272 ${x + 384},2272 ${x + 384},2688 ${x},2688`)
    await expect(countertops).toHaveCount(before) // only a preview until released
    await page.mouse.up()
    await expect(page.getByRole('heading', { name: 'Countertop' })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Select', exact: true })).toHaveAttribute('aria-pressed', 'true')
    await expect(page.locator('.workspace svg .preview')).toHaveCount(0)
    await expect(countertops).toHaveCount(before + 1)
    await openSection(page, 'Size and position')
    for (const [n, length] of [[1, '24"'], [2, '26"'], [3, '24"'], [4, '26"']] as const)
      await expect(page.locator('aside label', { hasText: `Side ${n}` }).locator('input')).toHaveValue(length)
    await page.getByRole('button', { name: 'Undo' }).click()
    await expect(countertops).toHaveCount(before)
    await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  })

test('Esc during a Countertop drag draws nothing, and one covering no Base Cabinet is refused', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const countertops = page.locator('.workspace svg g.area.countertop')
  const preview = page.locator('.workspace svg .preview')
  const tool = page.getByRole('banner').getByRole('button', { name: 'Countertop', exact: true })
  await tool.click()
  await dragOut(page, [3184, 2272], [3568, 2688])
  await expect(preview).toHaveCount(1)
  await page.keyboard.press('Escape')
  await expect(preview).toHaveCount(0)
  await page.mouse.up()
  await expect(countertops).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()

  await tool.click()
  await dragOut(page, [400, 400], [800, 800]) // clear plan
  await page.mouse.up()
  await expect(page.getByRole('status')).toHaveText('A Countertop must cover a Base Cabinet, Base end panel or Island.')
  await expect(countertops).toHaveCount(0)
  await expect(preview).toHaveCount(0)
  await expect(tool).toHaveAttribute('aria-pressed', 'true') // ready to try again
})

test('a press that barely moves places a Countertop corner, and a later drag only places another', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const countertops = page.locator('.workspace svg g.area.countertop')
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  const first = await planToClient(page, 3184, 2272)
  await page.mouse.move(first.x - 2, first.y - 2)
  await page.mouse.down()
  await page.mouse.move(first.x, first.y)
  await page.mouse.up()
  const placed = page.locator('.workspace svg polyline.preview')
  await expect(placed).toHaveCount(1)
  // From the first corner, over the Base Cabinet, to the opposite one: a rectangle if it were the first press.
  await dragOut(page, [3184, 2272], [3568, 2688])
  await expect(page.locator('.workspace svg polygon.preview')).toHaveCount(0)
  await page.mouse.up()
  await expect(countertops).toHaveCount(0)
  await expect(placed).toHaveAttribute('points', /^\S+ 3568,2688 3568,2688$/)
  const third = await planToClient(page, 3184, 2688) // the triangle covers the Base Cabinet's centre
  await page.mouse.click(third.x, third.y)
  await page.mouse.click(first.x, first.y) // on the first corner: finishes
  await expect(countertops).toHaveCount(1)
  await openSection(page, 'Size and position')
  await expect(page.locator('aside label', { hasText: /^Side/ })).toHaveCount(3)
})

for (const tool of ['Flooring', 'Space'])
  test(`dragging with the ${tool} tool draws no rectangle`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, 'existing'))
    await page.getByRole('button', { name: tool, exact: true }).click()
    await dragOut(page, [3120, 2272], [3504, 2688])
    await expect(page.locator('.workspace svg .preview')).toHaveCount(0)
    await page.mouse.up()
    await expect(page.locator('.workspace svg polyline.preview')).toHaveAttribute('points', '3504,2688 3504,2688')
  })

test('a Countertop flicked out ends where it is released, even before the last move is drawn', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  const [a, b] = [await planToClient(page, 3184, 2272), await planToClient(page, 3568, 2688)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await Promise.all([page.mouse.move(b.x, b.y), page.mouse.up()])
  await openSection(page, 'Size and position')
  await expect(page.locator('aside label', { hasText: 'Side 1' }).locator('input')).toHaveValue('24"')
  await expect(page.locator('aside label', { hasText: 'Side 2' }).locator('input')).toHaveValue('26"')
})

test('a second finger does not drag out a Countertop', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  const [a, b] = [await planToClient(page, 3184, 2272), await planToClient(page, 3568, 2688)]
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...at: { x: number; y: number }[]) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(({ x, y }, id) => ({ x, y, id })) })
  await touch('touchStart', a)
  await touch('touchStart', a, b)
  await touch('touchMove', a, { x: b.x + 20, y: b.y + 20 }) // only the second finger moves
  await touch('touchEnd')
  await expect(page.locator('.workspace svg polygon.preview')).toHaveCount(0)
  await expect(page.locator('.workspace svg g.area.countertop')).toHaveCount(0)
  await expect(page.getByRole('status')).toHaveCount(0) // nor was one refused
})

// The Base Cabinet drawn over has its corners at x 3120 and 3504, y 2284 (its front) and 2668 (on the Wall). A wall oven
// and a dishwasher stand at its ends, so only its front has an Overhang (24). The run it is in ends, exposed, at x 5040.
test('a dragged Countertop snaps to the cabinet corners it is near, with an Overhang where nothing is in the way', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  const near = await planToClient(page, 3145, 2300)
  await page.mouse.move(near.x, near.y)
  const mark = page.locator('.workspace svg circle.snap')
  await expect(mark).toHaveAttribute('cx', '3120')
  await expect(mark).toHaveAttribute('cy', '2260')
  await dragOut(page, [3145, 2300], [5020, 2690])
  await expect(page.locator('.workspace svg polygon.preview')).toHaveAttribute('points', '3120,2260 5064,2260 5064,2668 3120,2668')
  await page.mouse.up()
  await expect(mark).toHaveCount(0)
  await expect(page.locator('.workspace svg g.area.countertop polygon').first()).toHaveAttribute('points', '3120,2260 5064,2260 5064,2668 3120,2668')
})

test('clicked Countertop corners snap to cabinet corners, and a click on the first still finishes', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  // The second click lands on the first corner again, so it places nothing.
  for (const [x, y] of [[3145, 2300], [3095, 2270], [3480, 2300], [3480, 2690], [3145, 2690]]) {
    const at = await planToClient(page, x, y)
    await page.mouse.click(at.x, at.y)
  }
  await expect(page.locator('.workspace svg polyline.preview')).toHaveAttribute('points', /^3120,2260 3504,2260 3504,2668 3120,2668 /)
  const first = await planToClient(page, 3145, 2300)
  await page.mouse.click(first.x, first.y)
  await expect(page.locator('.workspace svg g.area.countertop polygon').first()).toHaveAttribute('points', '3120,2260 3504,2260 3504,2668 3120,2668')
})

// The run along the bottom has its front at y 2284. A Base Cabinet put on the right-hand Wall stops 3/4" short of it, its
// front at x 4828 (an inch more on a phone's coarser pixels): the two fronts, each with its Overhang (24), cross at 4804, 2260.
test('clicked round two runs at a right angle, an L-shaped Countertop has straight inside Sides', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const click = async (x: number, y: number) => {
    const at = await planToClient(page, x, y)
    await page.mouse.click(at.x, at.y)
  }
  await pickTool(page, 'Base')
  await click(5020, 2080)
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  await click(4280, 2290)
  const near = await planToClient(page, 4828, 2276) // by the new cabinet's own corner
  await page.mouse.move(near.x, near.y)
  const mark = page.locator('.workspace svg circle.snap')
  await expect(mark).toHaveAttribute('cx', '4804')
  await expect(mark).toHaveAttribute('cy', '2260')
  for (const [x, y] of [[4828, 2276], [4828, 1888], [5212, 1888], [5212, 2668], [4280, 2668], [4280, 2290]]) await click(x, y)
  await expect(page.locator('.workspace svg g.area.countertop polygon').first()).toHaveAttribute('points', /^4272,2260 4804,2260 4804,\d+ /)
  await openSection(page, 'Size and position')
  await expect(page.locator('aside label', { hasText: /^Side/ })).toHaveCount(6)
})

const savedProject = async (page: import('@playwright/test').Page, id: string) => {
  const rows: { project: { id: string; overhang?: number; proposedPlan?: object } }[] = await (await page.request.get('/api/projects')).json()
  return rows.find((r) => r.project.id === id)!.project
}

test('the Overhang is set with the Countertop tool, survives a reload, and is what new corners use', async ({ page, projectId }) => {
  // The fixture's Proposed Plan is already started: begin without one.
  const { proposedPlan: _, ...project } = await savedProject(page, projectId)
  expect((await page.request.put(`/api/projects/${projectId}`, { data: { version: 1, project } })).ok()).toBe(true)
  await page.goto(projectPath(projectId, 'proposed'))
  const tool = page.getByRole('banner').getByRole('button', { name: 'Countertop', exact: true })
  const field = page.getByRole('textbox', { name: 'Overhang' })
  const drawn = page.locator('.workspace svg g.area.countertop polygon')
  await tool.click()
  await expect(field).toHaveValue('1 1/2"')
  for (const bad of ['-1', 'wide', '']) {
    await field.fill(bad)
    await field.press('Enter')
    await expect(field).toHaveAttribute('aria-invalid', 'true')
  }
  expect(await savedProject(page, projectId)).not.toHaveProperty('overhang')

  await field.fill('3')
  await field.press('Enter')
  await expect(field).toHaveValue('3"')
  await expect(page.getByRole('status')).toHaveCount(0) // Enter there does not try to finish a Countertop
  await expect.poll(async () => (await savedProject(page, projectId)).overhang).toBe(48)
  expect(await savedProject(page, projectId)).not.toHaveProperty('proposedPlan')
  await expect(page.locator('.changes li')).toHaveCount(0)

  await page.goto(projectPath(projectId, 'existing')) // loads the page afresh
  await tool.click()
  await expect(field).toHaveValue('3"')
  await dragOut(page, [3145, 2300], [5020, 2690])
  await page.mouse.up()
  await expect(drawn).toHaveAttribute('points', '3120,2236 5088,2236 5088,2668 3120,2668')

  // 0" is flush, and what is already drawn stays as it was.
  await tool.click()
  await field.fill('0')
  await field.press('Enter')
  await expect(field).toHaveValue('0"')
  await dragOut(page, [3145, 2300], [5020, 2690])
  await page.mouse.up()
  await expect(drawn).toHaveCount(2)
  await expect(drawn.first()).toHaveAttribute('points', '3120,2236 5088,2236 5088,2668 3120,2668')
  await expect(drawn.last()).toHaveAttribute('points', '3120,2284 5040,2284 5040,2668 3120,2668')
})

test("one Project's Overhang does not affect another's", async ({ page, projectId, request }) => {
  const other = crypto.randomUUID()
  const project = await savedProject(page, projectId)
  expect((await request.put(`/api/projects/${other}`, { data: { version: 0, project: { ...project, id: other, overhang: 160 } } })).ok()).toBe(true)
  try {
    for (const [id, value] of [[other, '10"'], [projectId, '1 1/2"']]) {
      await page.goto(projectPath(id, 'existing'))
      await page.getByRole('button', { name: 'Countertop', exact: true }).click()
      await expect(page.getByRole('textbox', { name: 'Overhang' })).toHaveValue(value)
    }
  } finally {
    await deleteProject(request, other)
  }
})

test('with a wide Overhang, a click where the first corner was clicked still finishes a Countertop', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  const field = page.getByRole('textbox', { name: 'Overhang' })
  await field.fill('12')
  await field.press('Enter')
  await expect(field).toHaveValue('12"')
  for (const [x, y] of [[3120, 2284], [3504, 2284], [3504, 2668], [3120, 2668], [3120, 2284]]) {
    const at = await planToClient(page, x, y)
    await page.mouse.click(at.x, at.y)
  }
  await expect(page.locator('.workspace svg g.area.countertop polygon')).toHaveAttribute('points', '3120,2092 3504,2092 3504,2668 3120,2668')
})

// A 5' x 3' Countertop in clear plan, one as big turned as if along an angled Wall, and one that the Proposed Plan moves.
const rectangle = (x: number, y: number, w: number, h: number, angle = 0) => {
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)]
  return [[0, 0], [w, 0], [w, h], [0, h]].map(([a, b]) => ({ x: Math.round(x + a * cos - b * sin), y: Math.round(y + a * sin + b * cos) }))
}
const LEVEL = { id: 'e2e00000-0000-4000-8000-000000000011', height: 576, points: rectangle(240, 900, 960, 576) }
const TURNED = { id: 'e2e00000-0000-4000-8000-000000000012', height: 576, points: rectangle(2400, 500, 960, 576, 30) }
const MOVED = { id: 'e2e00000-0000-4000-8000-000000000013', height: 576, points: rectangle(1600, 1300, 576, 384) }
async function saveCountertops(page: import('@playwright/test').Page, id: string) {
  const project = await savedProject(page, id)
  project.existingPlan.countertops = [LEVEL, TURNED, MOVED]
  project.proposedPlan.countertops = [LEVEL, TURNED, { ...MOVED, points: rectangle(1900, 1500, 576, 384) }]
  expect((await page.request.put(`/api/projects/${id}`, { data: { version: 1, project } })).ok()).toBe(true)
}

// Where the lines cross 480 units of plan rightwards from (x, y), in plan units: the middles of the runs of dark pixels.
async function crossings(page: import('@playwright/test').Page, x: number, y: number) {
  const [a, b] = [await planToClient(page, x, y), await planToClient(page, x + 480, y)]
  const left = Math.floor(a.x)
  const png = await page.screenshot({ clip: { x: left, y: Math.floor(a.y), width: Math.ceil(b.x) - left, height: 1 } })
  const shades = await page.evaluate(async (src) => {
    const image = await createImageBitmap(await (await fetch(src)).blob())
    const context = new OffscreenCanvas(image.width, 1).getContext('2d')!
    context.drawImage(image, 0, 0)
    return [...context.getImageData(0, 0, image.width, 1).data].filter((_, i) => i % 4 === 0)
  }, `data:image/png;base64,${png.toString('base64')}`)
  const dark = (Math.min(...shades) + Math.max(...shades)) / 2
  const runs: number[][] = []
  shades.forEach((s, i) => {
    if (s > dark) return
    if (runs.at(-1)?.at(-1) === i - 1) runs.at(-1)!.push(i)
    else runs.push([i])
  })
  const unitsPerPixel = 480 / (b.x - a.x)
  return runs.map((r) => x + (left + (r[0] + r.at(-1)!) / 2 + 0.5 - a.x) * unitsPerPixel)
}

for (const screen of ['existing', 'proposed', 'change-plan'])
  test(`the lines across a Countertop on the ${screen} screen are 6" apart and slant one way, at any zoom and in print`, async ({ page, projectId }) => {
    await saveCountertops(page, projectId)
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace svg .countertop-fill').first()).toBeAttached()
    await page.addStyleTag({ content: '.grid-line { stroke: none }' }) // the grid shows through a Countertop
    const check = async (x: number, y: number) => {
      const upper = await crossings(page, x, y)
      const lower = await crossings(page, x, y + 32)
      for (const row of [upper, lower]) {
        expect(row.length).toBeGreaterThanOrEqual(3)
        // 6" (96) square to the lines is 96 x sqrt(2) along the row.
        row.slice(1).forEach((at, i) => expect(Math.abs(at - row[i] - 96 * Math.SQRT2)).toBeLessThan(10))
      }
      // 2" (32) further down, a line is 2" further left.
      expect(lower.some((at) => Math.abs(at - (upper[1] - 32)) < 10)).toBe(true)
    }
    for (const [x, y] of [[480, 1000], [2440, 900]]) {
      await page.getByRole('button', { name: 'Reset view' }).click()
      const at = await planToClient(page, x, y)
      await page.mouse.move(at.x, at.y)
      for (const delta of [-600, -250]) {
        const before = await page.locator('.workspace > svg').getAttribute('viewBox')
        await page.mouse.wheel(0, delta)
        await expect(page.locator('.workspace > svg')).not.toHaveAttribute('viewBox', before!)
        await check(x, y)
      }
    }
    await page.setViewportSize({ width: 1440, height: 900 }) // room for the sheet, whatever the window
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect(page.locator('.scale')).toBeVisible()
    await expect(page.locator('.legend .countertop-fill').first()).toBeVisible()
    await check(480, 1000)
    await check(2440, 900)
  })

test("a Countertop's fill and lines show while it is drawn, and Flooring and Spaces have none", async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const fill = page.locator('.workspace > svg .countertop-fill')
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  await dragOut(page, [3184, 2272], [3568, 2688])
  const paths = fill.locator('path')
  await expect(paths).toHaveCount(2)
  for (const path of await paths.all()) await expect(path).toHaveAttribute('d', 'M 3184 2272 L 3568 2272 L 3568 2688 L 3184 2688 Z')
  await expect(paths.last()).toHaveAttribute('fill', 'url(#countertop-lines)')
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await expect(fill).toHaveCount(0)

  const corner = async (x: number, y: number, click = true) => {
    const at = await planToClient(page, x, y)
    await page.mouse.move(at.x, at.y)
    if (click) await page.mouse.click(at.x, at.y)
  }
  for (const tool of ['Countertop', 'Flooring', 'Space']) {
    await page.getByRole('button', { name: tool, exact: true }).click()
    await corner(1840, 780)
    await corner(2640, 780, false)
    await expect(page.locator('.workspace > svg polyline.preview')).toHaveCount(1)
    await expect(fill).toHaveCount(0) // one corner and the pointer make only a line
    await corner(2640, 780)
    await corner(2640, 1280, false)
    await expect(page.locator('.workspace > svg polyline.preview')).toHaveAttribute('points', /^\S+ \S+ \S+$/)
    await expect(fill).toHaveCount(tool === 'Countertop' ? 1 : 0)
    await page.keyboard.press('Escape')
  }
})

test('a click inside a Countertop reaches the Cabinet under it, and selecting one leaves its lines grey', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await drawCountertop(page)
  const line = page.locator('#countertop-lines path')
  const grey = await line.evaluate((e) => getComputedStyle(e).stroke)
  const polygon = page.locator('.workspace > svg g.area.countertop polygon')
  const fill = page.locator('.workspace > svg g.area.countertop .countertop-fill')
  const shade = await fill.evaluate((e) => getComputedStyle(e).fill)
  const selected = await polygon.evaluate((e) => getComputedStyle(e).stroke)
  const inside = await planToClient(page, 3260, 2330) // inside the Base Cabinet, clear of the Wall Cabinet over it
  await page.mouse.click(inside.x, inside.y)
  await expect(page.locator('aside h2')).toHaveText('Base')
  expect(await polygon.evaluate((e) => getComputedStyle(e).stroke)).not.toBe(selected)
  expect(await line.evaluate((e) => getComputedStyle(e).stroke)).toBe(grey)
  expect(await fill.evaluate((e) => getComputedStyle(e).fill)).toBe(shade)
})

test("on the Change Plan a Countertop's outline has its Change Kind's colour, and its ghost's lines fade with it", async ({ page, projectId }) => {
  await saveCountertops(page, projectId)
  await page.goto(projectPath(projectId, 'change-plan'))
  const moved = page.locator('.workspace > svg g.area.countertop.relocate')
  await expect(moved).toHaveCount(2) // where it stood, and where it goes
  const relocate = await page.locator('.workspace > svg line.arrow').first().evaluate((e) => getComputedStyle(e).stroke)
  for (const g of await moved.all()) {
    await expect(g.locator('polygon')).toHaveCSS('stroke', relocate)
    for (const path of await g.locator('.countertop-fill path').all()) await expect(path).toHaveCSS('stroke', 'none')
  }
  const ghost = page.locator('.workspace > svg g.area.countertop.ghost')
  await expect(ghost).toHaveCSS('opacity', '0.75')
  await expect(ghost.locator('.countertop-fill')).toHaveCount(1)
})

test("on the Change Plan a removed Wall's ghost is dashed, with gaps its line ends do not fill, as the Legend says", async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'change-plan'))
  const wall = page.locator('.workspace > svg g.remove.ghost > .wall')
  await expect(wall).toHaveCount(1)
  await expect(wall).toHaveCSS('stroke-dasharray', '24px, 16px')
  await expect(wall).toHaveCSS('stroke-linecap', 'butt')
  await openSection(page, 'Legend')
  await expect(page.locator('.legend li', { hasText: 'Faded and dashed' })).toHaveText('Faded and dashed: where a removed, replaced or relocated item stood')
})

// The panel of the fixture's Kitchen, opened by its name on the plan.
const openKitchen = async (page: Page) => {
  await page.locator('.workspace > svg .area.space').getByText('Kitchen').last().click()
  await expect(page.locator('aside h2').first()).toHaveText('Space')
  await openSection(page, 'Size and position')
}

test('a Ceiling Height is set, warns of what is too tall for it, and is cleared', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const label = page.locator('.workspace > svg .area.space .area-label')
  const ceiling = page.getByLabel('Ceiling height')
  await expect(label).toHaveText('Kitchen')
  await openKitchen(page)
  await expect(ceiling).toHaveValue('')
  for (const bad of ['tall', '0', '-90']) {
    await ceiling.fill(bad)
    await ceiling.press('Enter')
    await expect(ceiling).toHaveAttribute('aria-invalid', 'true')
    await expect(label).toHaveText('Kitchen')
  }
  await ceiling.fill("5'")
  await ceiling.press('Enter')
  await expect(ceiling).toHaveValue('60"')
  await expect(label.locator('tspan')).toHaveText(['Kitchen', 'Ceiling 60"'])
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(label).toHaveText('Kitchen')
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(label).toContainText('Ceiling 60"')

  await page.locator('g.box.fridge rect').click()
  const tall = page.locator('aside .too-tall')
  const height = page.getByLabel('Height', { exact: true })
  await height.fill('61')
  await height.press('Enter')
  await expect(tall).toHaveText('Too tall: its top is at 61", but the Kitchen\'s ceiling is 60".')
  await height.fill('60')
  await height.press('Enter')
  await expect(height).toHaveValue('60"')
  await expect(tall).toHaveCount(0)

  await openKitchen(page)
  await ceiling.fill('')
  await ceiling.press('Enter')
  await expect(label).toHaveText('Kitchen')
})

// Selects the Wall at a place on the plan (a straight line has no size for Playwright to click).
const openWall = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, x, y)
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2').first()).toHaveText('Wall')
  await openSection(page, 'Size and position')
}

test('a Wall is given a height, drawn and listed as a Modify, and runs to the ceiling again once cleared', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  const plan = page.locator('.workspace > svg')
  const height = page.getByLabel('Height', { exact: true })
  const change = page.locator('.changes .differences li', { hasText: 'height: to the ceiling → 42"' })
  await openWall(page, 500, 1920)
  await expect(height).toHaveValue('')
  await expect(height).toHaveAttribute('placeholder', 'To the ceiling')
  for (const bad of ['tall', '0', '-42']) {
    await height.fill(bad)
    await height.press('Enter')
    await expect(height).toHaveAttribute('aria-invalid', 'true')
  }
  await expect(plan.locator('.short-wall')).toHaveCount(0)
  await height.fill(`3' 6"`)
  await height.press('Enter')
  await expect(height).toHaveValue('42"')
  await expect(plan.locator('.short-wall')).toHaveCount(1)
  await expect(plan.locator('.dim', { hasText: ' · 42" high' })).toHaveCount(1)
  await openSection(page, 'Changes')
  await expect(change).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(change).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(change).toHaveCount(1)

  await openScreen(page, 'Change Plan')
  await expect(plan.locator('.modify .short-wall')).toHaveCount(1)
  await expect(plan.locator('.modify:has(.short-wall) .wall')).toHaveCSS('stroke', 'rgb(178, 106, 0)')

  await openScreen(page, 'Proposed Plan')
  await openWall(page, 500, 1920)
  await height.fill('')
  await height.press('Enter')
  await openSection(page, 'Changes')
  await expect(change).toHaveCount(0)
  await expect(plan.locator('.short-wall')).toHaveCount(0)
})

test('a door taller than its half wall says so, beside the note about the ceiling', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const door = p.proposedPlan.openings.find((o: { kind: string }) => o.kind === 'door')
    p.proposedPlan.walls.find((w: { id: string }) => w.id === door.wallId).height = 42 * 16
    p.proposedPlan.spaces[0].ceilingHeight = 60 * 16
  })
  await page.goto(projectPath(projectId, 'proposed'))
  const gap = page.locator('.workspace > svg .opening.door .gap')
  await expect(gap).toHaveCount(1)
  const [x1, x2, y1, y2] = await gap.evaluate((line) => ['x1', 'x2', 'y1', 'y2'].map((k) => Number(line.getAttribute(k))))
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, (x1 + x2) / 2, (y1 + y2) / 2)
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2').first()).toHaveText('Door')
  const tall = page.locator('aside .too-tall')
  await expect(tall).toHaveText(['Too tall: its top is at 80", but the Kitchen\'s ceiling is 60".', 'Too tall: its top is at 80", but its Wall is 42" high.'])
  const height = page.getByLabel('Height', { exact: true })
  await height.fill('42')
  await height.press('Enter')
  await expect(height).toHaveValue('42"')
  await expect(tall).toHaveCount(0)
})

test('raising a ceiling is a Modify with Tasks, a Permit to cover it and a line in the Budget, until it is set back', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) plan.spaces[0].ceilingHeight = 90 * 16
    p.permits = [{ id: 'permit', type: 'building', changeIds: [] }]
  })
  await page.goto(projectPath(projectId, 'proposed'))
  const change = page.locator('.changes li', { hasText: /Modify\s+Ceiling/ })
  const ceiling = page.getByLabel('Ceiling height')
  await expect(page.locator('.changes li').first()).toBeVisible()
  await expect(change).toHaveCount(0)
  await openKitchen(page)
  await ceiling.fill('96')
  await ceiling.press('Enter')
  await openSection(page, 'Changes')
  await expect(change).toContainText('ceiling height: 90" → 96"')
  await expect(change.locator('xpath=ancestor::section[1]/h3')).toHaveText('Kitchen')

  await openScreen(page, 'Change Plan')
  await expect(page.locator('.workspace > svg .area-label')).toContainText('Ceiling 96"')
  const outline = page.locator('.workspace > svg .area.outline.modify polygon')
  await expect(outline).toHaveCSS('stroke', 'rgb(178, 106, 0)')
  const width = await outline.evaluate((e) => getComputedStyle(e).strokeWidth)
  await change.getByRole('button', { name: 'Ceiling' }).click()
  await expect(change).toHaveClass('active')
  await expect(outline).not.toHaveCSS('stroke-width', width)
  await expect(outline).toHaveCSS('stroke', 'rgb(178, 106, 0)')

  await openScreen(page, 'Tasks')
  const task = page.locator('.task').filter({ has: page.locator('b', { hasText: 'Change ceiling' }) })
  await expect(task).toHaveCount(1)
  await openScreen(page, 'Permits')
  await page.getByLabel('Modify Ceiling (Kitchen)').check()
  await expect(page.getByLabel('Modify Ceiling (Kitchen)')).toBeChecked()
  await openScreen(page, 'Budget')
  const allowance = page.getByLabel('Allowance for Modify Ceiling (Kitchen)')
  await allowance.fill('1200')
  await allowance.press('Tab')
  await expect(page.locator('tr', { has: allowance })).toContainText('$1,200.00')

  await openScreen(page, 'Proposed Plan')
  await openKitchen(page)
  await ceiling.fill('90')
  await ceiling.press('Enter')
  await openSection(page, 'Changes')
  await expect(change).toHaveCount(0)
  await openScreen(page, 'Tasks')
  await expect(page.locator('header h1')).toBeVisible()
  await expect(task).toHaveCount(0)
})

test('a Cabinet Code is hinted, typed, shown on the plan and kept', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const cabinet = page.locator('g.box.base-cabinet').nth(1) // the first has a Name, which would hide its code
  await page.evaluate(() => document.fonts.ready)
  const { x, y, width, height } = (await cabinet.boundingBox())!
  await page.mouse.click(x + width / 10, y + height / 10) // on a phone, a Wall's number is over most of it
  const field = page.getByLabel('Cabinet Code')
  await expect(field).toHaveValue('')
  await expect(field).toHaveAttribute('placeholder', 'B24')
  await expect(page.locator('.lettering', { hasText: /^Base$/ })).toHaveCount(1) // the hint stays off the plan
  await field.fill('SB24')
  await field.press('Enter')
  await expect(page.locator('.lettering', { hasText: 'SB24' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.locator('.lettering', { hasText: 'SB24' })).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await openScreen(page, 'Proposed Plan')
  await expect(page.locator('.lettering', { hasText: 'SB24' })).toHaveCount(1)
  // A reload drops a save still on its way, so wait for the server to have it.
  await expect.poll(async () => JSON.stringify((await (await request.get('/api/projects')).json()).find((r: { project: { id: string } }) => r.project.id === projectId))).toContain('SB24')
  await page.reload()
  await expect(page.locator('.lettering', { hasText: 'SB24' })).toHaveCount(1)
  await page.locator('g.box.fridge rect').first().click()
  await expect(page.getByLabel('Finish', { exact: true })).toBeVisible()
  await expect(field).toHaveCount(0)
})

test('a new Cabinet is bought and budgeted by its Cabinet Code', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const tall = p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet')
    p.proposedPlan.cabinets.push({ ...tall, id: 'coded', code: 'U2484' })
  })
  await page.goto(projectPath(projectId, 'purchases'))
  await expect(page.getByText('Tall U2484', { exact: true })).toBeVisible()
  await page.goto(projectPath(projectId, 'budget'))
  await expect(page.getByRole('row', { name: /Add U2484/ })).toBeVisible()
  await expect(page.locator('option', { hasText: 'Purchase: Tall U2484' })).toHaveCount(1)
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.getByRole('rowheader', { name: 'Tall U2484', exact: true })).toHaveCount(1)
  await expect(page.getByRole('rowheader', { name: /Add U2484/ })).toHaveCount(1)
})

test('changing the Cabinet Code of an ordered Cabinet warns on Purchases, Tasks and Subcontractors', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const tall = p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet')
    p.proposedPlan.cabinets.push({ ...tall, id: 'coded', code: 'U2484' })
    p.quotes.push({ ...p.quotes[0], id: 'installer', taskIds: ['add:coded/Install Tall'], accepted: true })
  })
  await page.goto(projectPath(projectId, 'tasks'))
  const task = page.getByRole('row').filter({ has: page.getByText('Its accepted Quote is from') }).filter({ has: page.getByLabel('Status of Install Tall') })
  const affected = task.getByText('Done, but its Change has changed since') // the fixture has other Tasks already flagged
  await task.getByRole('combobox', { name: 'Status of Install Tall' }).selectOption('done')
  await expect(affected).toHaveCount(0)
  await page.goto(projectPath(projectId, 'purchases'))
  await page.getByLabel('Status of Tall U2484').selectOption('ordered')
  const warning = page.getByRole('row', { name: /Tall (U|T)2484/ }).getByText('Its Change has changed since it was ordered')
  await expect(warning).toHaveCount(0)
  await openScreen(page, 'Proposed Plan')
  await page.locator('g.box.tall-cabinet').last().locator('rect').click({ position: { x: 3, y: 3 } })
  await page.getByLabel('Cabinet Code').fill('T2484')
  await page.getByLabel('Cabinet Code').press('Enter')
  await openScreen(page, 'Purchases')
  await expect(warning).toHaveCount(1)
  await openScreen(page, 'Tasks')
  await expect(affected).toHaveCount(1)
  await openScreen(page, 'Subcontractors')
  await expect(page.getByText('Covers done work the Proposed Plan has since changed')).toHaveCount(1)
})

test('Cabinet Lines are compared, and the chosen one prices the Purchases', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const tall = p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet')
    p.proposedPlan.cabinets.push({ ...tall, id: 'left', name: 'Left', code: 'U2484' }, { ...tall, id: 'right', name: 'Right', code: 'U2484' })
  })
  await page.goto(projectPath(projectId, 'cabinets'))
  const type = async (label: string, value: string, key = 'Enter') => {
    await page.getByLabel(label, { exact: true }).fill(value)
    await page.getByLabel(label, { exact: true }).press(key)
  }
  for (const [company, style] of [['RTA', 'Harbor'], ['City', 'Shaker']]) {
    await page.getByLabel('Company', { exact: true }).fill(company)
    await page.getByLabel('Style', { exact: true }).fill(style)
    await page.getByRole('button', { name: 'Add Cabinet Line' }).click()
  }
  await expect(page.getByLabel('List price of Left from RTA, Harbor')).not.toBeEditable()
  await type('SKU of Left from RTA, Harbor', 'HH-U24', 'Tab')
  await expect(page.getByLabel('Link of Left from RTA, Harbor')).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('List price of Left from RTA, Harbor')).toBeFocused()
  await page.keyboard.type('1000')
  await page.keyboard.press('Tab')
  await page.keyboard.type('600.50')
  await page.keyboard.press('Tab')
  await type('SKU of Right from RTA, Harbor', 'HH-U24') // the same SKU, so the same prices
  await expect(page.getByLabel('Sale price of Right from RTA, Harbor')).toHaveValue('600.5')
  const total = page.locator('tfoot td')
  await expect(total.nth(0)).toHaveText('1 Cabinet not priced')
  await expect(total.nth(1)).toHaveText('$2,000.00 list')
  await expect(total.nth(2)).toHaveText('$1,201.00 to pay')
  await page.getByLabel('Not supplied: Left from City, Shaker').check()
  await expect(page.getByLabel('SKU of Left from City, Shaker')).toHaveCount(0)
  await expect(total.nth(4)).toHaveText('2 Cabinets not priced, 1 not supplied')
  // A blank style is refused, and the old one put back.
  await type('Style of City, Shaker', ' ')
  await expect(page.getByLabel('Style of City, Shaker')).toHaveValue('Shaker')
  // Deleting and Undo.
  await page.getByRole('button', { name: 'Delete City, Shaker' }).click()
  await expect(page.getByLabel('Style of City, Shaker')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(page.getByLabel('Style of City, Shaker')).toHaveCount(1)
  await page.getByRole('button', { name: 'Choose RTA, Harbor' }).click()
  await expect(page.getByRole('button', { name: 'Un-choose RTA, Harbor' })).toBeVisible()

  await openScreen(page, 'Purchases')
  const price = page.getByLabel('Price of Tall U2484').first()
  await expect(price).toHaveValue('')
  await expect(price).toHaveAttribute('placeholder', '600.5')
  await expect(page.getByLabel('Item for Tall U2484').first()).toHaveAttribute('placeholder', 'HH-U24')
  await expect(page.getByLabel('Supplier for Tall U2484').first()).toHaveAttribute('placeholder', 'RTA, Harbor')
  await price.fill('550')
  await price.press('Enter')
  await page.getByLabel('Status of Tall U2484').last().selectOption('ordered')

  await openScreen(page, 'Budget')
  await expect(page.getByRole('row', { name: /Add Left/ })).toContainText('$550.00')
  await expect(page.getByRole('row', { name: /Add Right/ })).toContainText('$600.50')
  await openScreen(page, 'Cabinets')
  await type('Sale price of Left from RTA, Harbor', '700')
  await openScreen(page, 'Budget')
  await expect(page.getByRole('row', { name: /Add Right/ })).toContainText('$600.50') // ordered, so it stays
  // A reload drops a save still on its way, so wait for the server to have it.
  await expect.poll(async () => JSON.stringify((await (await request.get('/api/projects')).json()).find((r: { project: { id: string } }) => r.project.id === projectId))).toContain('70000')
  await page.reload()
  await expect(page.getByRole('row', { name: /Add Right/ })).toContainText('$600.50')
})

test("a SKU links to the company's page for it, typed once for every Cabinet with that SKU", async ({ page, projectId, request, context }) => {
  await context.route('https://rta.example/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>HH-U24</h1>' }))
  await editProject(request, projectId, (p) => {
    const tall = p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet')
    p.proposedPlan.cabinets.push({ ...tall, id: 'left', name: 'Left' }, { ...tall, id: 'right', name: 'Right' })
    Object.assign(p, { cabinetLines: [{ id: 'l', company: 'RTA', style: 'Harbor', codes: { 'add:left': 'BAD' }, prices: {}, links: { BAD: 'javascript:alert(1)' }, notSupplied: [] }] })
  })
  await page.goto(projectPath(projectId, 'cabinets'))
  const sku = (name: string) => page.getByLabel(`SKU of ${name} from RTA, Harbor`)
  const link = (name: string) => page.getByLabel(`Link of ${name} from RTA, Harbor`, { exact: true })
  const open = (name: string) => page.getByRole('link', { name: `Open the page for ${name} from RTA, Harbor` })
  const edit = (name: string) => page.getByRole('button', { name: `Edit the link of ${name} from RTA, Harbor` })
  const refused = page.locator('main').getByRole('alert')

  await expect(sku('Left')).toHaveValue('BAD')
  await expect(page.locator('main a')).toHaveCount(0) // an imported address that isn't a web address
  await expect(link('Right')).not.toBeEditable()
  await sku('Left').fill('HH-U24')
  await page.keyboard.press('Tab')
  await expect(link('Left')).toBeFocused()
  await page.keyboard.type('javascript:alert(1)')
  await page.keyboard.press('Enter')
  await expect(refused).toHaveText("Link not changed: “javascript:alert(1)” can't be used here. Type an http or https address.")
  await expect(link('Left')).toHaveValue('')
  await sku('Left').fill('HH-U30') // the message was about the other SKU
  await page.keyboard.press('Enter')
  await expect(refused).toHaveCount(0)
  await sku('Left').fill('HH-U24')
  await page.keyboard.press('Enter')
  await link('Left').fill('rta.example/hh-u24')
  await expect(refused).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(page.getByLabel('List price of Left from RTA, Harbor')).toBeFocused()
  await expect(open('Left')).toHaveAttribute('href', 'https://rta.example/hh-u24')
  const [popup] = await Promise.all([context.waitForEvent('page'), open('Left').click()])
  await expect(popup.locator('h1')).toHaveText('HH-U24')
  expect(await popup.evaluate(() => window.opener)).toBeNull()
  await popup.close()

  // The same SKU has the same page, and Tab goes on to it though it takes the place of the field.
  await sku('Right').fill('HH-U24')
  await page.keyboard.press('Tab')
  await expect(open('Right')).toBeFocused()
  await sku('Right').fill('HH-U30')
  await page.keyboard.press('Tab')
  await expect(link('Right')).toBeFocused()
  await sku('Right').fill('HH-U24')
  await page.keyboard.press('Enter')

  // Edit, refused, changed, undone and cleared.
  await edit('Right').click()
  await expect(link('Right')).toBeFocused()
  await expect(link('Right')).toHaveValue('https://rta.example/hh-u24')
  await link('Right').fill('ftp://rta.example')
  await page.keyboard.press('Enter')
  await expect(refused).toContainText('ftp://rta.example')
  await expect(open('Right')).toHaveAttribute('href', 'https://rta.example/hh-u24')
  await edit('Right').click()
  await expect(refused).toHaveCount(0)
  await link('Right').fill('http://rta.example/new')
  await page.keyboard.press('Enter')
  await expect(open('Left')).toHaveAttribute('href', 'http://rta.example/new')
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(open('Left')).toHaveAttribute('href', 'https://rta.example/hh-u24')

  await page.getByLabel('Not supplied: Right from RTA, Harbor').check()
  await expect(open('Right')).toHaveCount(0)
  await openScreen(page, 'Project Packet')
  const inPacket = page.locator('#cabinets').getByRole('link')
  await expect(inPacket).toHaveText(['HH-U24'])
  await expect(inPacket).toHaveAttribute('href', 'https://rta.example/hh-u24')
  await expect(page.locator('#cabinets')).not.toContainText('rta.example')

  await openScreen(page, 'Cabinets')
  await page.getByLabel('Not supplied: Right from RTA, Harbor').uncheck()
  await edit('Right').click()
  await link('Right').fill('')
  await page.keyboard.press('Enter')
  await expect(link('Right')).toHaveValue('')
  await expect(open('Left')).toHaveCount(0)
})

test("a Purchase shows the link of its Item's SKU, and keeps it once ordered", async ({ page, projectId, request, context }) => {
  await context.route('https://rta.example/**', (route) => route.fulfill({ contentType: 'text/html', body: '<h1>HH-U24</h1>' }))
  const [PAGE, NEW] = ['https://rta.example/hh-u24', 'https://rta.example/new']
  await editProject(request, projectId, (p) => {
    const tall = p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet')
    p.proposedPlan.cabinets = [{ ...tall, id: 'one', code: 'U2484' }, { ...tall, id: 'two', code: 'U2490' }, { ...tall, id: 'old', code: 'U2496' }]
    p.cabinetLines = [
      { id: 'l', company: 'RTA', style: 'Harbor', codes: { 'add:one': 'HH-U24', 'add:two': 'HH-U24', 'add:old': 'HH-U24' }, prices: {}, links: { 'HH-U24': PAGE }, notSupplied: [] },
      { id: 'm', company: 'City', style: 'Shaker', codes: { 'add:one': 'BAD' }, prices: {}, links: { BAD: 'javascript:alert(1)' }, notSupplied: [] },
    ]
    p.purchaseDetails = { 'add:old': { status: 'ordered', orderedFrom: { item: 'HH-U24', supplier: 'RTA, Harbor' } } } // ordered before links were kept
  })
  await page.goto(projectPath(projectId, 'purchases'))
  const links = page.locator('main table a')
  const open = (code: string) => page.getByRole('link', { name: `Open the page for Tall ${code}`, exact: true })
  const item = (code: string) => page.getByLabel(`Item for Tall ${code}`, { exact: true })
  const choose = async (name: string) => {
    await openScreen(page, 'Cabinets')
    await page.getByRole('button', { name, exact: true }).click()
    await openScreen(page, 'Purchases')
    await expect(item('U2484')).toBeVisible()
  }
  await expect(item('U2484')).toHaveAttribute('placeholder', '–')
  await expect(links).toHaveCount(0) // no Cabinet Line chosen

  await choose('Choose RTA, Harbor')
  await expect(links).toHaveText(['Open', 'Open'])
  await expect(open('U2496')).toHaveCount(0)
  await expect(page.locator('main .note')).toHaveCount(0)
  await expect(open('U2484')).toHaveAttribute('href', PAGE)
  const [popup] = await Promise.all([context.waitForEvent('page'), open('U2484').click()])
  await expect(popup.locator('h1')).toHaveText('HH-U24')
  expect(await popup.evaluate(() => window.opener)).toBeNull()
  await popup.close()

  // An Item typed has no link, and Tab from it goes on to the Supplier; cleared, it has it again.
  await item('U2484').fill('Mine')
  const [stillThere] = await Promise.all([context.waitForEvent('page', { timeout: 5000 }), open('U2484').click()]) // while it shows, it opens
  await stillThere.close()
  await item('U2484').focus()
  await page.keyboard.press('Tab')
  await expect(open('U2484')).toHaveCount(0)
  await expect(page.getByLabel('Supplier for Tall U2484')).toBeFocused()
  await item('U2484').fill('')
  await page.keyboard.press('Enter')
  await expect(open('U2484')).toHaveAttribute('href', PAGE)
  await item('U2484').focus()
  await page.keyboard.press('Tab')
  await expect(open('U2484')).toBeFocused()

  // Ordered, it keeps its address; the other follows the Cabinet Line.
  await page.getByLabel('Status of Tall U2484').selectOption('ordered')
  await openScreen(page, 'Cabinets')
  await page.getByRole('button', { name: 'Edit the link of Tall cabinet from RTA, Harbor' }).first().click()
  await page.getByLabel('Link of Tall cabinet from RTA, Harbor', { exact: true }).fill(NEW)
  await page.keyboard.press('Enter')
  await openScreen(page, 'Purchases')
  await expect(open('U2490')).toHaveAttribute('href', NEW)
  await expect(open('U2484')).toHaveAttribute('href', PAGE)
  await expect(page.locator('main .note')).toHaveCount(0)

  await openScreen(page, 'Project Packet')
  const inPacket = page.locator('#purchases td a')
  await expect(inPacket).toHaveText(['HH-U24', 'HH-U24'])
  expect(await inPacket.evaluateAll((all) => all.map((a) => a.getAttribute('href')))).toEqual([PAGE, NEW])
  await expect(page.locator('#purchases')).not.toContainText('rta.example')

  await choose('Choose City, Shaker')
  await expect(links).toHaveCount(1)
  await expect(open('U2484')).toHaveAttribute('href', PAGE)
  await page.getByLabel('Status of Tall U2484').selectOption('needed')
  await expect(item('U2484')).toHaveAttribute('placeholder', 'BAD')
  await expect(links).toHaveCount(0) // an imported address that isn't a web address
})

test("a Cabinet's Finish shows on the Cabinets page, where it is searched but not edited", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const tall = p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet')
    p.proposedPlan.cabinets.push({ ...tall, id: 'left', name: 'Left', finish: 'Navy blue' }, { ...tall, id: 'right', name: 'Right' }, { ...tall, id: 'two-tone', name: 'Two-tone', finish: 'White', insideFinish: 'Maple' })
  })
  await page.goto(projectPath(projectId, 'cabinets'))
  const finish = (name: string) => page.getByRole('row', { name }).getByRole('cell').nth(3)
  await expect(finish('Left')).toHaveText('Navy blue')
  await expect(finish('Left').locator('input')).toHaveCount(0)
  await expect(finish('Right')).toHaveText('')
  await expect(finish('Two-tone')).toHaveText('Whiteinside: Maple')
  await expect(finish('Two-tone').locator('small')).toHaveCSS('display', 'block')
  await page.getByRole('searchbox').fill('navy')
  await expect(page.locator('.cabinet-lines tbody th')).toHaveText(['Left'])
  await page.getByRole('searchbox').fill('maple')
  await expect(page.locator('.cabinet-lines tbody th')).toHaveText(['Two-tone'])
})

test('an Orphaned Task is kept or discarded, and any other Task is deleted', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const task = { trade: 'plumber', phase: 'install', status: 'done' }
    p.taskOverrides = { 'add:gone-1/install': { ...task, name: 'Fit the old sink' }, 'add:gone-2/install': { ...task, name: 'Fit the old hood' } }
  })
  await page.goto(projectPath(projectId, 'tasks'))
  const task = (name: string) => page.locator('.task').filter({ has: page.locator('b', { hasText: name }) })
  await expect(task('Fit the old sink').locator('.actions').getByRole('button')).toHaveText(['Keep', 'Discard'])
  await task('Fit the old sink').getByRole('button', { name: 'Keep' }).click()
  await expect(task('Fit the old sink').locator('.actions').getByRole('button')).toHaveText(['Delete'])
  await task('Fit the old sink').getByRole('button', { name: 'Delete' }).click()
  await expect(task('Fit the old sink')).toHaveCount(0)
  await task('Fit the old hood').getByRole('button', { name: 'Discard' }).click()
  await expect(task('Fit the old hood')).toHaveCount(0)
})

test('a Utility Point is detached from what it serves, and Undo links it again', async ({ page, projectId, request }) => {
  await saveProjectWithEveryColour(request, projectId) // links the outlet to the fridge
  await page.goto(projectPath(projectId, 'existing'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  const at = await planToClient(page, 3824, 1312) // the outlet
  await page.mouse.click(at.x, at.y)
  const serves = page.getByRole('group', { name: 'Serves' }).getByLabel('Fridge')
  await expect(serves).toBeChecked()
  await serves.uncheck()
  await expect(page.locator('.link')).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click() // which also clears the selection
  await expect(serves).toHaveCount(0)
  await page.mouse.click(at.x, at.y)
  await expect(serves).toBeChecked()
})

test('a Utility Point serves several items, and moves with the first one ticked', async ({ page, projectId, request }) => {
  await saveProjectWithEveryColour(request, projectId) // links the outlet to the fridge
  await page.goto(projectPath(projectId, 'existing'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  const at = await planToClient(page, 3824, 1312) // the outlet
  await page.mouse.click(at.x, at.y)
  const serves = page.getByRole('group', { name: 'Serves' })
  const [links, mover] = [page.locator('.link'), serves.getByText(/^Moves with/)]
  await expect(links).toHaveCount(1)
  await expect(mover).toHaveCount(0)
  await serves.getByLabel('Hood').check()
  await expect(links).toHaveCount(2)
  await expect(mover).toHaveText('Moves with Fridge')
  await serves.getByLabel('Fridge').uncheck()
  await expect(links).toHaveCount(1)
  await serves.getByLabel('Fridge').check()
  await expect(mover).toHaveText('Moves with Hood')
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded() // on a phone the panel is below the plan
  await page.locator('.workspace g.box.fridge rect').click()
  await expect(page.locator('aside p', { hasText: 'Utility Points:' })).toHaveText('Utility Points: Outlet')
  await expect(links).toHaveCount(1)
})

test("an outlet's volts and amps are typed and cleared separately, and what an old Rating said shows until both are known", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const outlet = { id: 'old', kind: 'outlet', position: { x: 3424, y: 1312 }, height: 704, rating: '20 amp' }
    p.existingPlan.utilityPoints.push(outlet)
    p.proposedPlan.utilityPoints.push(outlet)
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  const at = await planToClient(page, 3424, 1312)
  await page.mouse.click(at.x, at.y)
  await openSection(page, 'Details')
  const [volts, amps, was] = [page.getByLabel('Volts'), page.getByLabel('Amps'), page.locator('aside p', { hasText: 'Was:' })]
  const change = page.locator('.differences li', { hasText: 'circuit:' })
  await expect(volts).toHaveValue('')
  await expect(amps).toHaveValue('20')
  await expect(was).toHaveText('Was: 20 amp')
  await openSection(page, 'Changes')
  await expect(change).toHaveCount(0)
  await openSection(page, 'Details')
  for (const bad of ['0', '-120', 'lots']) {
    await volts.fill(bad)
    await volts.press('Enter')
    await expect(volts).toHaveAttribute('aria-invalid', 'true')
  }
  await volts.fill('240')
  await volts.press('Enter')
  await expect(volts).toHaveAttribute('aria-invalid', 'false')
  await expect(was).toHaveCount(0)
  await openSection(page, 'Changes')
  await expect(change).toHaveText('circuit: 20 A → 240 V 20 A')
  await openSection(page, 'Details')
  await amps.fill('')
  await amps.press('Enter')
  await expect(volts).toHaveValue('240')
  await expect(was).toHaveCount(0)
  await openSection(page, 'Changes')
  await expect(change).toHaveText('circuit: 20 A → 240 V')
  await openScreen(page, 'Permits')
  await expect(page.getByRole('row', { name: /Modify Outlet/ })).toContainText('Electrical')
})

for (const screen of ['existing', 'proposed'] as const)
  test(`an exhaust vent placed on the ${screen} screen serves a hood and moves with it`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    await pickTool(page, 'Exhaust vent')
    const at = await planToClient(page, 3712, 416) // the Wall behind the hood
    await page.mouse.click(at.x, at.y)
    await expect(page.locator('aside h2').first()).toHaveText('Exhaust vent')
    await openSection(page, 'Size and position')
    await expect(page.getByLabel('Height off floor')).toHaveValue('90"')
    await openSection(page, 'Details')
    await page.getByRole('group', { name: 'Serves' }).getByLabel(screen === 'existing' ? 'Hood' : 'Hood 1').check() // the Proposed Plan has a second one
    await expect(page.getByLabel('Volts')).toHaveCount(0)
    const vent = page.locator('.workspace > svg g.utility.hvac', { hasText: 'V' })
    await expect(vent).toHaveCount(1)
    const x = () => vent.locator('circle').evaluate((c: SVGCircleElement) => c.cx.baseVal.value)
    const before = await x()
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded() // on a phone the panel is below the plan
    const front = await planToClient(page, 3712, 640) // the hood, clear of the vent
    await page.mouse.click(front.x, front.y)
    await expect(page.locator('aside p', { hasText: 'Utility Points:' })).toHaveText('Utility Points: Exhaust vent')
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    await dragOut(page, [3560, 640], [3960, 640]) // clear of its number, which would move only that
    await page.mouse.up()
    await expect.poll(x).toBeGreaterThan(before + 300)
    if (screen === 'existing') return

    await openScreen(page, 'Elevations')
    await expect(page.locator('.elevation .utility')).toHaveText(['Exhaust ventV'])
    await openScreen(page, 'Tasks')
    await expect(page.getByText('HVAC rough-in').first()).toBeAttached()
    await openScreen(page, 'Permits')
    await expect(page.locator('main')).toContainText('Exhaust vent')
    await expect(page.locator('main')).toContainText('Mechanical')
  })

const FOOT = 192
// Walls 100' right of the sheet an empty plan opens on: 40' by 25' on the Existing Plan, of which the Proposed Plan keeps the
// 20' one along the top left. The Change Plan shows the others as removed.
const farWall = (id: string, x: number, y: number, length: number, angle: number) => ({ id, start: { x: x * FOOT, y: y * FOOT }, length: length * FOOT, angle, thickness: 72, loadBearing: false })
const saveFarWalls = (request: Parameters<typeof editProject>[0], id: string) =>
  editProject(request, id, (p) => {
    const kept = farWall('kept', 100, 10, 20, 0)
    for (const plan of [p.existingPlan, p.proposedPlan]) for (const list of Object.keys(plan)) if (Array.isArray(plan[list])) plan[list] = []
    p.existingPlan.walls = [kept, farWall('top', 120, 10, 20, 0), farWall('side', 140, 10, 25, 90)]
    p.proposedPlan.walls = [kept]
  })

for (const [screen, left, right, top, bottom] of [['existing', 100, 140, 10, 35], ['proposed', 100, 120, 10, 10], ['change-plan', 100, 140, 10, 35]] as const)
  test(`the ${screen} screen opens with its whole plan centered, wherever it is drawn`, async ({ page, projectId, request }) => {
    await saveFarWalls(request, projectId)
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace > svg .wall').first()).toBeAttached()
    const from = await planToClient(page, (left - 2) * FOOT, (top - 2) * FOOT)
    const to = await planToClient(page, (right + 2) * FOOT, (bottom + 2) * FOOT)
    const svg = (await page.locator('.workspace > svg').boundingBox())!
    expect(Math.abs((from.x + to.x) / 2 - (svg.x + svg.width / 2))).toBeLessThan(2)
    expect(Math.abs((from.y + to.y) / 2 - (svg.y + svg.height / 2))).toBeLessThan(2)
    // whole, margin and all, and as large as that allows
    const [across, down] = [(to.x - from.x) / svg.width, (to.y - from.y) / svg.height]
    expect(Math.max(across, down)).toBeLessThan(1.01)
    expect(Math.max(across, down)).toBeGreaterThan(0.98)
    // the grid covers the whole of it
    const grid = (await page.locator('.workspace > svg > rect').first().boundingBox())!
    expect(grid.x).toBeLessThan(svg.x + 2)
    expect(grid.y).toBeLessThan(svg.y + 2)
    expect(grid.x + grid.width).toBeGreaterThan(svg.x + svg.width - 2)
    expect(grid.y + grid.height).toBeGreaterThan(svg.y + svg.height - 2)
  })

test('an edit leaves the view where it is, and Reset view then fits the plan with it', async ({ page, projectId, request }) => {
  await saveFarWalls(request, projectId)
  await page.goto(projectPath(projectId, 'existing'))
  const plan = page.locator('.workspace > svg')
  const opened = `${98 * FOOT} ${8 * FOOT} ${44 * FOOT} ${29 * FOOT}`
  await expect(plan).toHaveAttribute('viewBox', opened)
  const at = await planToClient(page, 140 * FOOT, 22 * FOOT)
  await page.mouse.click(at.x, at.y)
  await openSection(page, 'Size and position')
  const length = page.locator('aside label', { hasText: 'Length' }).locator('input')
  await length.fill("35'")
  await length.press('Enter')
  await length.press('Tab')
  await page.getByRole('button', { name: 'Move the bottom end' }).press('Enter')
  await expect(plan.locator('.wall').last()).toHaveAttribute('y2', String(45 * FOOT))
  await expect(plan).toHaveAttribute('viewBox', opened)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(plan).toHaveAttribute('viewBox', `${98 * FOOT} ${8 * FOOT} ${44 * FOOT} ${39 * FOOT}`)
})

test('the lines and arrows of a length let a click through to what is under them', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace svg .dim-line').first()).toBeAttached()
  await page.evaluate(() => document.fonts.ready)
  // whether a line, arrowhead or tick is what is hit at either side of each of them on screen
  const hit = await page.evaluate(() => {
    const svg = document.querySelector('.workspace > svg')!.getBoundingClientRect()
    return [...document.querySelectorAll('.workspace > svg .dim-line path')].flatMap((path) => {
      const { x, y, width, height } = path.getBoundingClientRect()
      return [[x + 1, y + height / 2], [x + width - 1, y + height / 2]].filter(([px, py]) => px > svg.left && px < svg.right && py > svg.top && py < svg.bottom)
        .map(([px, py]) => !!document.elementFromPoint(px, py)?.closest('.dim-line'))
    })
  })
  expect(hit.length).toBeGreaterThan(0)
  expect(hit).not.toContain(true)
  // a click on the first arrowhead inside the fridge
  const fridge = (await page.locator('g.box.fridge rect').boundingBox())!
  const heads = await page.locator('.workspace > svg > .dim-line .heads').evaluateAll((all) => all.map((h) => h.getBoundingClientRect()).map(({ x, y, height }) => ({ x: x + 3, y: y + height / 2 })))
  const inside = heads.find(({ x, y }) => x > fridge.x && x < fridge.x + fridge.width && y > fridge.y && y < fridge.y + fridge.height)!
  await page.mouse.click(inside.x, inside.y)
  await expect(page.locator('g.box.fridge')).toHaveClass(/selected/)
})
