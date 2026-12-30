import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test, openSection } from './fixtures'

const SAID = 'DW is 40" from Main sink, the nearest. The guideline is 36" at most.'
// Those but of landing areas, which the sinks, ranges and cooktops here, with no counter beside them, all lack; the legend has one too, without a role.
const LANDING = 'Too little landing area'
// Nor of walkways, which have a test of their own: the fridge of the sample kitchen is 24 3/4" from the Wall it faces.
const WALKWAY = 'Walkway too narrow'
const marker = (page: Page) => page.locator(`.clearance[role=img]:not([aria-label^="${LANDING}"]):not([aria-label^="${WALKWAY}"])`)
const panel = (page: Page) => page.locator('aside .clearance-note').filter({ hasNotText: LANDING }).filter({ hasNotText: WALKWAY })
const button = (page: Page, name: 'Accept' | 'Undo') => page.locator('aside .clearance-item').filter({ hasNotText: LANDING }).filter({ hasNotText: new RegExp(WALKWAY, 'i') }).getByRole('button', { name })
// Where the test puts the two, clear of everything else: the dishwasher 24" by 24", the sink 33" by 22", 40" to its right.
const DW = { x: 1000, y: -1000 }
const SINK = { x: DW.x + (12 + 40 + 16.5) * 16, y: DW.y }

test.beforeEach(async ({ request, projectId }) => {
  await editProject(request, projectId, (p) => {
    const plan = p.proposedPlan
    const [{ wall: _, ...dishwasher }] = plan.appliances.filter((a: { kind: string }) => a.kind === 'dishwasher')
    plan.appliances = [...plan.appliances.filter((a: { kind: string }) => a.kind !== 'dishwasher'), { ...dishwasher, position: DW, angle: 0, name: 'DW' }]
    plan.fixtures = [{ ...plan.fixtures[0], position: SINK, name: 'Main sink' }]
  })
})

test('a dishwasher too far from the sink is marked on the Proposed Plan, said in the panel of each, and listed on the Overview', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'overview'))
  const line = page.getByRole('list', { name: 'Less serious' }).getByRole('link').filter({ hasText: 'Dishwasher too far from sink' })
  await expect(line).toContainText(SAID)
  await line.click()
  await expect(page).toHaveURL(/\/proposed$/)
  await expect(page.getByRole('img', { name: `Dishwasher too far from sink: ${SAID}` })).toBeVisible()
  const size = (await marker(page).boundingBox())!
  expect(Math.min(size.width, size.height)).toBeGreaterThan(20) // whatever the width of the screen
  await expect(panel(page)).toHaveCount(0)
  for (const at of [DW, SINK]) {
    const { x, y } = await planToClient(page, at.x, at.y)
    await page.mouse.click(x, y)
    await expect(panel(page)).toHaveText(`Dishwasher too far from sink: ${SAID}`)
  }

  // Closer, and it goes; Undo brings it back.
  const from = await planToClient(page, SINK.x, SINK.y)
  const to = await planToClient(page, SINK.x - 20 * 16, SINK.y)
  await page.mouse.move(from.x, from.y)
  await page.mouse.down()
  await page.mouse.move(to.x, to.y, { steps: 5 })
  await page.mouse.up()
  await expect(marker(page)).toHaveCount(0)
  await expect(panel(page)).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(marker(page)).toHaveCount(1)

  for (const title of ['Existing Plan', 'Change Plan']) {
    await openScreen(page, title)
    await expect(page.locator('.workspace svg').first()).toBeVisible()
    await expect(marker(page)).toHaveCount(0)
  }
})

test('a warning accepted leaves the plan and the Overview, but not the panels, until that is undone', async ({ page, projectId }) => {
  const select = async (at: { x: number; y: number }) => {
    await expect(page.locator('.workspace svg').first()).toBeVisible()
    const { x, y } = await planToClient(page, at.x, at.y)
    await page.mouse.click(x, y)
  }
  const accepted = page.locator('aside').getByText('Accepted: dishwasher too far from sink, 40"', { exact: true })
  await page.goto(projectPath(projectId, 'proposed'))
  await select(DW)
  await button(page, 'Accept').click()
  await expect(marker(page)).toHaveCount(0)
  await expect(panel(page)).toHaveCount(0)
  await expect(accepted).toBeVisible()

  // The editor's own undo and redo go back and forth over it.
  await page.locator('header').getByRole('button', { name: 'Undo' }).click()
  await expect(marker(page)).toHaveCount(1)
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  await page.locator('header').getByRole('button', { name: 'Redo' }).click()
  await expect(marker(page)).toHaveCount(0)
  await saved

  await openScreen(page, 'Overview')
  await expect(page.getByRole('heading', { name: 'Needs attention' })).toBeVisible()
  await expect(page.getByText('Dishwasher too far from sink')).toHaveCount(0)
  await openScreen(page, 'Proposed Plan')
  await page.reload()
  await select(SINK)
  await expect(accepted).toBeVisible()
  await expect(marker(page)).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(accepted).toHaveCount(0)
  await expect(panel(page)).toHaveText(`Dishwasher too far from sink: ${SAID}`)
  await expect(marker(page)).toHaveCount(1)
  await openScreen(page, 'Overview')
  await expect(page.getByRole('link').filter({ hasText: 'Dishwasher too far from sink' })).toBeVisible()
})

test('the mark prints with the Proposed Plan, and in the Project Packet', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(marker(page)).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.scale')).toBeVisible()
  await expect(marker(page)).toBeVisible()
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('#proposed').locator(marker(page))).toBeVisible()
  await expect(marker(page)).toHaveCount(1)
})

test('a work aisle too narrow is marked, said in the panel of both items, and can be accepted', async ({ page, request, projectId }) => {
  const AISLE = 'Work aisle too narrow: Prep and Range are 38" apart between the counter edge of one and the front of the other. The guideline is 42" at least.'
  // Clear of everything else: an Island whose back faces a range, 39 1/2" from it.
  const ISLAND = { x: 0, y: -1000 }
  const RANGE = { x: 0, y: ISLAND.y - (18 + 39.5 + 13) * 16 }
  await editProject(request, projectId, (p) => {
    p.proposedPlan.fixtures = []
    p.proposedPlan.cabinets.push({ id: 'aisle-a', kind: 'island', name: 'Prep', position: ISLAND, angle: 0, width: 768, depth: 576, height: 552, elevation: 0 })
    p.proposedPlan.appliances.push({ id: 'aisle-b', kind: 'range', position: RANGE, angle: 0, width: 480, depth: 416, height: 576, elevation: 0 })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.getByRole('img', { name: AISLE })).toBeVisible()
  const select = async (at: { x: number; y: number }) => {
    const { x, y } = await planToClient(page, at.x, at.y)
    await page.mouse.click(x, y)
  }
  for (const at of [ISLAND, RANGE]) {
    await select(at)
    await expect(panel(page)).toHaveText(AISLE)
  }
  await button(page, 'Accept').click()
  await expect(marker(page)).toHaveCount(0)
  await select(ISLAND)
  await expect(page.locator('aside').getByText('Accepted: work aisle too narrow, 38"', { exact: true })).toBeVisible()
  await button(page, 'Undo').click()
  await expect(marker(page)).toHaveCount(1)
  await expect(panel(page)).toHaveText(AISLE)
})

test('a door that hits something, and a range under a window, are marked, said in the panel of both items, and can be accepted', async ({ page, request, projectId }) => {
  const box = (id: string, kind: string, name: string, x: number, y: number, width: number, depth: number, height: number, more = {}) =>
    ({ id, kind, name, position: { x, y }, angle: 0, width: width * 16, depth: depth * 16, height: height * 16, elevation: 0, ...more })
  // Clear of everything else: a Wall with a window over half of a range, and a door that opens into a fridge.
  const [X, Y] = [0, -2400]
  const RANGE = { x: X + 78 * 16, y: Y + 15.25 * 16 }
  const WINDOW = { x: X + 50 * 16, y: Y }
  const FRIDGE = { x: X + 160 * 16, y: Y + 45 * 16 }
  const HINGE = { x: X + 150 * 16, y: Y }
  await editProject(request, projectId, (p) => {
    p.proposedPlan.fixtures = []
    p.proposedPlan.walls.push({ id: 'w', start: { x: X, y: Y }, length: 200 * 16, angle: 0, thickness: 72, loadBearing: false })
    const opening = { wallId: 'w', kind: 'window', offset: 42 * 16, width: 36 * 16, height: 48 * 16, sillHeight: 36 * 16 }
    p.proposedPlan.openings.push({ id: 'win', ...opening }, { ...opening, id: 'd', kind: 'door', offset: 144 * 16, width: 32 * 16, height: 80 * 16, sillHeight: 0, doorType: 'swing', hinge: 'start', side: 1 })
    p.proposedPlan.appliances.push(box('r', 'range', 'Stove', RANGE.x, RANGE.y, 30, 26, 36, { wall: { wallId: 'w', along: 78 * 16, side: 1 } }), box('f', 'fridge', 'Icebox', FRIDGE.x, FRIDGE.y, 36, 30, 70))
  })
  const RULES = [
    { name: 'Range or cooktop under a window', said: 'Stove has 15" of its width under Window. The guideline is that none of it is.', accepted: 'range or cooktop under a window, 15"', items: [RANGE, WINDOW] },
    { name: 'Door conflict', said: 'Door, open, reaches 2" into Icebox. The guideline is that an open door hits no Cabinet, Appliance or other door.', accepted: 'door conflict, 2"', items: [FRIDGE, HINGE] },
  ]
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(marker(page)).toHaveCount(2)
  for (const { name, said, accepted, items } of RULES) {
    for (const at of items) {
      await page.evaluate(() => window.scrollTo(0, 0)) // the buttons are below the plan on a phone
      const { x, y } = await planToClient(page, at.x, at.y)
      await page.mouse.click(x, y)
      await expect(panel(page)).toHaveText(`${name}: ${said}`)
    }
    const mark = page.getByRole('img', { name: `${name}: ${said}` })
    await expect(mark).toBeVisible()
    await button(page, 'Accept').click()
    await expect(mark).toHaveCount(0)
    await expect(page.locator('aside').getByText(`Accepted: ${accepted}`, { exact: true })).toBeVisible()
    await button(page, 'Undo').click()
    await expect(mark).toBeVisible()
  }
  // The door is still selected.
  await openSection(page, 'Door')
  await page.locator('aside').getByRole('button', { name: 'Flip side' }).click()
  await expect(marker(page)).toHaveCount(1)
  await expect(panel(page)).toHaveCount(0)
})

test('too little room beside a dishwasher is marked, said in the panel of both items, and can be accepted', async ({ page, request, projectId }) => {
  const SAID = 'Too little room beside dishwasher: There is 6" to stand between DW and Prep. The guideline is 21" at least.'
  // Round an inside corner: its counter edge is 1 1/2" out from its front, 6" from the dishwasher's side.
  const PREP = { x: DW.x + (12 + 6 + 1.5 + 12) * 16, y: DW.y + 26 * 16 }
  await editProject(request, projectId, (p) => {
    p.proposedPlan.fixtures = []
    p.proposedPlan.cabinets.push({ id: 'beside', kind: 'base-cabinet', name: 'Prep', position: PREP, angle: 90, width: 384, depth: 384, height: 552, elevation: 0 })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  const mark = page.getByRole('img', { name: SAID })
  await expect(mark).toBeVisible()
  for (const at of [DW, PREP]) {
    await page.evaluate(() => window.scrollTo(0, 0)) // the buttons are below the plan on a phone
    const { x, y } = await planToClient(page, at.x, at.y)
    await page.mouse.click(x, y)
    await expect(panel(page)).toHaveText(SAID)
  }
  await button(page, 'Accept').click()
  await expect(marker(page)).toHaveCount(0)
  await expect(page.locator('aside').getByText('Accepted: too little room beside dishwasher, 6"', { exact: true })).toBeVisible()
  await button(page, 'Undo').click()
  await expect(mark).toBeVisible()
})

test('too little landing area beside a range is marked, said in its panel and on the Overview, and can be accepted until a length changes', async ({ page, request, projectId }) => {
  const SAID = 'Stove: 18" of counter on the left and 9" on the right; it needs 15" on one side and 12" on the other.'
  // Clear of everything else: a range between a Cabinet of 18" and one of 9".
  const [X, Y] = [0, -2400]
  const box = (id: string, kind: string, x: number, width: number, more = {}) =>
    ({ id, kind, position: { x: X + x * 16, y: Y }, angle: 0, width: width * 16, depth: 384, height: 552, elevation: 0, ...more })
  await editProject(request, projectId, (p) => {
    p.proposedPlan.cabinets.push(box('left', 'base-cabinet', -24, 18), box('right', 'base-cabinet', 19.5, 9))
    p.proposedPlan.appliances.push(box('stove', 'range', 0, 30, { name: 'Stove' }))
  })
  await page.goto(projectPath(projectId, 'overview'))
  await page.getByRole('list', { name: 'Less serious' }).getByRole('link').filter({ hasText: SAID }).click()
  await expect(page).toHaveURL(/\/proposed$/)
  const mark = page.getByRole('img', { name: `${LANDING}: ${SAID}` })
  await expect(mark).toBeVisible()
  const select = async (x: number) => {
    await page.evaluate(() => window.scrollTo(0, 0)) // the buttons are below the plan on a phone
    const at = await planToClient(page, X + x * 16, Y)
    await page.mouse.click(at.x, at.y)
  }
  const aside = page.locator('aside')
  await select(-24)
  await expect(aside.getByRole('heading').first()).toBeVisible()
  await expect(aside.locator('.clearance-note')).toHaveCount(0) // it names only the range
  await select(0)
  await expect(aside.locator('.clearance-note')).toHaveText(`${LANDING}: ${SAID}`)
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  await aside.getByRole('button', { name: 'Accept' }).click()
  await saved
  await expect(mark).toHaveCount(0)
  await page.reload() // both lengths are kept
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  await expect(mark).toHaveCount(0)
  await select(0)
  await expect(aside.getByText('Accepted: too little landing area, 18" on the left and 9" on the right', { exact: true })).toBeVisible()

  await select(-24)
  await openSection(page, 'Size and position')
  await aside.getByLabel('Width').fill('17')
  await aside.getByLabel('Width').press('Enter')
  await expect(page.getByRole('img', { name: new RegExp(`^${LANDING}: Stove: 17`) })).toBeVisible()
})

test('too little landing area for a fridge, microwave and wall oven is marked, said in the panel of each, and can be accepted', async ({ page, request, projectId }) => {
  // Clear of everything else, and far enough apart: a fridge with 6" of counter on its handle side, and two Tall Cabinets with nothing beside them.
  const Y = -2400
  const box = (id: string, kind: string, x: number, width: number, height: number, more = {}) =>
    ({ id, kind, position: { x: x * 16, y: Y }, angle: 0, width: width * 16, depth: 384, height: height * 16, elevation: 0, ...more })
  await editProject(request, projectId, (p) => {
    p.proposedPlan.cabinets.push(box('c', 'base-cabinet', 17, 6, 34.5), box('t1', 'tall-cabinet', 80, 33, 84), box('t2', 'tall-cabinet', 160, 33, 84))
    p.proposedPlan.appliances.push(box('f', 'fridge', 0, 28, 70, { name: 'Icebox' }), box('m', 'microwave', 80, 30, 17, { name: 'Zapper', elevation: 640 }), box('o', 'wall-oven', 160, 30, 50, { name: 'Baker', elevation: 320 }))
  })
  await page.goto(projectPath(projectId, 'proposed'))
  const select = async (x: number) => {
    await page.evaluate(() => window.scrollTo(0, 0)) // the buttons are below the plan on a phone
    const at = await planToClient(page, x * 16, Y)
    await page.mouse.click(at.x, at.y)
  }
  const aside = page.locator('aside')
  for (const [x, said, accepted] of [
    [0, 'Icebox: 6" of counter beside its handle; it needs 15" there or across from it.', '6" beside its handle'],
    [80, 'Zapper: 0" of counter beside its handle; it needs 15" there or above or below it.', '0" beside its handle'],
    [160, 'Baker: 0" of counter beside it; it needs 15" on one side, across from it, or above or below it.', '0" beside it'],
  ] as const) {
    const mark = page.getByRole('img', { name: `${LANDING}: ${said}` })
    await expect(mark).toBeVisible()
    await select(x + (x ? 0 : -8)) // off the mark
    await expect(aside.locator('.clearance-note')).toHaveText(`${LANDING}: ${said}`)
    await aside.getByRole('button', { name: 'Accept' }).click()
    await expect(mark).toHaveCount(0)
    await expect(aside.getByText(`Accepted: too little landing area, ${accepted}`, { exact: true })).toBeVisible()
    await aside.locator('.clearance-item').getByRole('button', { name: 'Undo' }).click()
    await expect(mark).toBeVisible()
  }

  // Hinged on the other side, its handle has no counter beside it.
  await select(-8)
  await openSection(page, 'Details')
  await aside.getByLabel('Doors').selectOption({ label: 'Hinged right' })
  await expect(page.getByRole('img', { name: `${LANDING}: Icebox: 0" of counter beside its handle` })).toBeVisible()
})

test('a walkway too narrow is marked, said in the panel of the Island and of the Wall, and can be accepted until its width changes', async ({ page, request, projectId }) => {
  const SAID = `${WALKWAY}: There is 30" to walk through between Prep and Wall. The guideline is 36" at least.`
  // Clear of everything else: a room 144" by 240" with a door at one end and a range at the other, and an Island across it, its counter 30" from the Wall on the left.
  const [X, Y] = [0, -6000]
  const at = (x: number, y: number) => ({ x: X + x * 16, y: Y + y * 16 })
  const ISLAND = at(87, 120)
  const LEFT = at(-2, 60)
  await editProject(request, projectId, (p) => {
    const plan = p.proposedPlan
    const wall = (id: string, start: { x: number; y: number }, length: number, angle: number) => ({ id, start, length: length * 16, angle, thickness: 64, loadBearing: false })
    plan.walls.push(wall('wt', at(-2, -2), 148, 0), wall('wr', at(146, -2), 244, 90), wall('wb', at(146, 242), 148, 180), wall('wl', at(-2, 242), 244, 270))
    plan.openings.push({ id: 'wd', kind: 'door', wallId: 'wt', offset: 58 * 16, width: 512, height: 1280, sillHeight: 0, doorType: 'swing', hinge: 'start', side: -1 })
    plan.cabinets.push({ id: 'walk-i', kind: 'island', name: 'Prep', position: ISLAND, angle: 0, width: 111 * 16, depth: 592, height: 552, elevation: 0 })
    plan.appliances.push({ id: 'walk-r', kind: 'range', name: 'Stove', position: at(72, 227), angle: 180, width: 480, depth: 416, height: 576, elevation: 0 })
  })
  await page.goto(projectPath(projectId, 'overview'))
  await page.getByRole('list', { name: 'Less serious' }).getByRole('link').filter({ hasText: 'between Prep and Wall' }).click()
  await expect(page).toHaveURL(/\/proposed$/)
  const mark = page.getByRole('img', { name: SAID })
  await expect(mark).toBeVisible()
  const aside = page.locator('aside')
  const select = async (p: { x: number; y: number }) => {
    await page.evaluate(() => window.scrollTo(0, 0)) // the buttons are below the plan on a phone
    const { x, y } = await planToClient(page, p.x, p.y)
    await page.mouse.click(x, y)
  }
  await select(ISLAND)
  await expect(aside.locator('.clearance-note')).toHaveText(SAID)
  await select(LEFT)
  await expect(aside.getByRole('heading', { name: 'Wall', exact: true })).toBeVisible()
  await expect(aside.locator('.clearance-note')).toHaveText(SAID)
  await aside.getByRole('button', { name: 'Accept' }).click()
  await expect(mark).toHaveCount(0)
  await expect(aside.getByText('Accepted: walkway too narrow, 30"', { exact: true })).toBeVisible()
  await aside.locator('.clearance-item').getByRole('button', { name: 'Undo' }).click()
  await expect(mark).toBeVisible()
  await aside.getByRole('button', { name: 'Accept' }).click()
  await expect(mark).toHaveCount(0)

  // An inch narrower at the Wall, and it is back.
  await select(ISLAND)
  await openSection(page, 'Size and position')
  await aside.getByLabel('Width').fill('113')
  await aside.getByLabel('Width').press('Enter')
  await expect(page.getByRole('img', { name: `${WALKWAY}: There is 29" to walk through between Prep and Wall.` })).toBeVisible()
})
