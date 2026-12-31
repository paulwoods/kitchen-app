import { expect, type Locator, type Page } from '@playwright/test'
import { test, editProject, openScreen, planToClient, projectPath } from './fixtures'

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true })
const svg = (page: Page) => page.locator('.workspace > svg')
const joins = (page: Page) => svg(page).locator('.joins')
const grip = (page: Page) => svg(page).locator('.length-grip path')
const middleOf = async (of: Locator) => {
  const { x, y, width, height } = (await of.boundingBox())!
  return { x: x + width / 2, y: y + height / 2 }
}
async function press(page: Page, x: number, y: number) {
  await expect(svg(page)).toBeVisible()
  const at = await planToClient(page, x, y)
  await page.mouse.click(at.x, at.y)
}
// Drags the number of the selected item's length by so many plan units.
async function pull(page: Page, dx: number, dy: number) {
  const from = await middleOf(grip(page))
  const [a, b] = [await planToClient(page, 0, 0), await planToClient(page, dx, dy)]
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(from.x + b.x - a.x, from.y + b.y - a.y, { steps: 4 })
  await page.mouse.up()
}

// Items on clear floor, right of the plan's rooms, on both plans: a Wall with a window in it, a Cabinet, a fridge and a sink, and one too narrow for its arrows.
const X = 6000
test.beforeEach(async ({ request, projectId }) => {
  const box = (id: string, kind: string, x: number, y: number, width: number) => ({ id, kind, position: { x, y }, angle: 0, width, depth: 384, height: 552, elevation: 0 })
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) {
      plan.walls.push({ id: 'wall', start: { x: X, y: 0 }, length: 2400, angle: 0, thickness: 72, loadBearing: false })
      plan.openings.push({ id: 'window', kind: 'window', wallId: 'wall', offset: 800, width: 800, height: 768, sillHeight: 576 })
      plan.cabinets.push(box('island', 'island', X + 400, 1200, 640), box('narrow', 'island', X + 2100, 1200, 128))
      plan.appliances.push(box('fridge', 'fridge', X + 1200, 1200, 576))
      plan.fixtures.push(box('sink', 'sink', X + 1760, 1200, 480))
    }
  })
})
// Where to press each to select it, clear of its number.
const ITEMS: [name: string, x: number, y: number][] = [['wall', X + 200, 0], ['window', X + 1200, 0], ['island', X + 400, 1100], ['fridge', X + 1200, 1100], ['sink', X + 1760, 1100], ['narrow', X + 2100, 1100]]

for (const screen of ['existing', 'proposed', 'change-plan'])
  test(`the length of each kind of item is dragged to either side on the ${screen} page, and kept`, async ({ page, projectId, request }) => {
    const saved = async () => (await (await request.get('/api/projects')).json()).find((r: { project: { id: string } }) => r.project.id === projectId).project
    await page.goto(projectPath(projectId, screen))
    await expect(svg(page)).toBeVisible()
    const before = await saved()
    let moved = 0
    for (const [name, x, y] of ITEMS) {
      await press(page, x, y)
      await expect(grip(page), name).toHaveCount(1)
      await pull(page, 90, 640)
      await expect(joins(page), name).toHaveCount(++moved)
    }
    await expect.poll(async () => (await saved()).movedLengths?.length).toBe(ITEMS.length)
    const after = await saved()
    expect([after.existingPlan, after.proposedPlan]).toEqual([before.existingPlan, before.proposedPlan])
    for (const m of after.movedLengths) expect([m.page, m.side, Number.isInteger(m.off / 16)]).toEqual([screen, 1, true])
    await page.reload()
    await expect(joins(page)).toHaveCount(ITEMS.length)
    for (const [name, x, y] of ITEMS) {
      await press(page, x, y)
      await expect(grip(page), name).toHaveCount(1)
      await pull(page, 0, -1700)
    }
    await expect.poll(async () => (await saved()).movedLengths.map((m: { side: number }) => m.side)).toEqual(ITEMS.map(() => -1))
  })

test('a press on the number changes nothing, a drag is one step of Undo, and it snaps back', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await press(page, X + 400, 1100)
  const at = await middleOf(grip(page))
  await page.mouse.click(at.x, at.y)
  await expect(svg(page).locator('g.box.selected')).toHaveCount(1)
  await expect(button(page, 'Undo')).toBeDisabled()
  await pull(page, 0, 640)
  await expect(joins(page)).toHaveCount(1)
  await expect(svg(page).locator('g.box.selected')).toHaveCount(1)
  await button(page, 'Undo').click()
  await expect(joins(page)).toHaveCount(0)
  await expect(button(page, 'Undo')).toBeDisabled()
  await button(page, 'Redo').click()
  await expect(joins(page)).toHaveCount(1)
  await press(page, X + 400, 1100)
  await pull(page, 0, -640)
  await expect(joins(page)).toHaveCount(0)
})

test('the number of an item that is not selected, and the joining lines, let a press through', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await press(page, X + 400, 1100)
  const inside = await middleOf(grip(page))
  await pull(page, 0, 640)
  const number = await middleOf(grip(page))
  const line = await planToClient(page, X + 80, 1700) // on the left joining line
  await page.mouse.click(line.x, line.y)
  await expect(svg(page).locator('.selected')).toHaveCount(0)
  await page.mouse.click(number.x, number.y) // on the empty plan
  await expect(svg(page).locator('.selected')).toHaveCount(0)
  await button(page, 'Undo').click()
  // on the Cabinet: it drags that, not the number
  await page.mouse.move(inside.x, inside.y)
  await page.mouse.down()
  await page.mouse.move(inside.x + 60, inside.y, { steps: 4 })
  await page.mouse.up()
  await expect(joins(page)).toHaveCount(0)
  await expect(button(page, 'Undo')).toBeEnabled()
  await button(page, 'Undo').click()
  // a double-click on the number still duplicates the item
  await page.mouse.dblclick(inside.x, inside.y)
  await expect(svg(page).locator('g.box.island')).toHaveCount(3)
})

test("a ghost's length is moved apart from its item's, and the packet and fitted view take moved lengths in", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.proposedPlan.cabinets.find((c: { id: string }) => c.id === 'island').position.y = 2400 })
  await page.goto(projectPath(projectId, 'change-plan'))
  const bottom = async (of: Locator) => { const [, y, , h] = (await of.getAttribute('viewBox'))!.split(' ').map(Number); return y + h }
  await press(page, X + 400, 1100) // the ghost
  await pull(page, 0, 480)
  await expect(svg(page).locator('.joins.relocate.ghost')).toHaveCount(1)
  await expect(joins(page)).toHaveCount(1)
  const before = await bottom(svg(page))
  await press(page, X + 200, 2300)
  await pull(page, 0, 640)
  await expect(joins(page)).toHaveCount(2)
  await openScreen(page, 'Project Packet')
  await expect(page.locator('#change-plan .joins')).toHaveCount(2)
  await expect(page.locator('#proposed .joins')).toHaveCount(0)
  const packet = await bottom(page.locator('#change-plan svg.plan-drawing'))
  await editProject(request, projectId, (p) => { p.movedLengths[1].off = 4800 })
  await page.reload()
  await expect.poll(() => bottom(page.locator('#change-plan svg.plan-drawing'))).toBeGreaterThan(packet)
  await openScreen(page, 'Change Plan')
  await expect.poll(() => bottom(svg(page))).toBeGreaterThan(before)
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`moved lengths in ${colorScheme} mode, and in print`, async ({ page, projectId, request }) => {
    await editProject(request, projectId, (p) => {
      const at = (id: string, side: number, off: number, of: string | undefined = id) => ({ page: 'change-plan', on: { id, ...(of && { of }) }, side, off })
      p.proposedPlan.cabinets.find((c: { id: string }) => c.id === 'island').position.y = 2400
      p.movedLengths = [at('wall', -1, 640), at('window', 1, 320), at('island', 1, 320), { ...at('island@was', -1, 160), on: { id: 'island@was' } }, at('fridge', 1, -240), at('sink', -1, 160), at('narrow', 1, 320)]
      // nothing else, so that it is large enough to see
      for (const plan of [p.existingPlan, p.proposedPlan]) for (const [k, all] of Object.entries(plan) as [string, { id: string }[]][]) plan[k] = all.filter((e) => ['wall', 'window', 'island', 'fridge', 'sink', 'narrow'].includes(e.id))
    })
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'change-plan'))
    await expect(joins(page)).toHaveCount(6)
    await press(page, X + 200, 2300)
    await page.mouse.move(0, 0)
    await page.evaluate(() => document.fonts.ready)
    await expect(svg(page)).toHaveScreenshot()
    if (colorScheme === 'dark') return // it prints as in light mode
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect(page.locator('.scale')).toContainText('Scale')
    await expect(svg(page)).toHaveScreenshot()
  })
