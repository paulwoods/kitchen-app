import { expect } from '@playwright/test'
import { test, projectPath, planToClient, saveProjectWithEveryColour } from './fixtures'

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
    await expect(wall).toHaveCSS('stroke', colorScheme === 'dark' ? 'rgb(79, 176, 255)' : 'rgb(21, 101, 192)')
    await page.getByRole('link', { name: 'Change Plan' }).click() // where a removed one is drawn as removed
    await expect(page.locator('.workspace svg .remove .wall.load-bearing')).toHaveCSS('stroke', colorScheme === 'dark' ? 'rgb(255, 138, 128)' : 'rgb(198, 40, 40)')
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

// A Countertop drawn over the Existing Plan's Base Cabinet centred at (3312, 2476): 24" (384) by 26" (416), its corners
// clear of the cabinets' own so that none snaps. The clicks are 1/2" right of x 3216 and 3600, where they land: a click falls
// on a whole pixel, about an inch on the phone.
async function drawCountertop(page: import('@playwright/test').Page) {
  await page.getByRole('button', { name: 'Countertop', exact: true }).click()
  for (const [x, y] of [[3224, 2272], [3608, 2272], [3608, 2688], [3224, 2688]]) {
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
  const tool = page.getByRole('button', { name: 'Countertop', exact: true })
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
  await expect(page.getByRole('status')).toHaveText('A Countertop must cover a Base Cabinet or Island.')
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
  await page.getByRole('button', { name: 'Base', exact: true }).click()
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
  const tool = page.getByRole('button', { name: 'Countertop', exact: true })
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
    await request.delete(`/api/projects/${other}?version=1`)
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
