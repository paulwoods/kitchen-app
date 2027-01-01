import { expect, type Page } from '@playwright/test'
import { editProject, LANDSCAPE, openScreen, OVEN_FRONT, openSection, pdfPages, planToClient, PORTRAIT, projectPath, stopClock, test } from './fixtures'

const SOUTH = 'a46959a9-f059-493a-895c-2ed76978e848' // the Wall with the Cabinets on it, on both plans
const MIDDLE = '1aade525-9949-435a-b13d-10cda3b7ed5c' // only on the Existing Plan
const title = (page: Page) => page.locator('.elevations h2')
const drawing = (page: Page) => page.locator('.elevation')
const keyPlan = (page: Page) => page.getByRole('group', { name: 'Key plan' })
const choice = (page: Page, label: string) => page.getByRole('combobox', { name: label, exact: true })

test('an Elevation opens from the sidebar, and the list, the key plan and Back all choose one', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'tasks'))
  await openScreen(page, 'Elevations')
  await expect(choice(page, 'Plan')).toHaveValue('proposed')
  await expect(title(page)).toHaveText('Kitchen A')
  await expect(page.locator('.elevations [role=status]')).toHaveCount(0)

  await choice(page, 'Elevation').selectOption('Kitchen D')
  await expect(title(page)).toHaveText('Kitchen D')
  await expect(page).toHaveURL(new RegExp(`elevations\\?plan=proposed&elevation=${SOUTH}\\.r0$`))
  await expect(drawing(page)).toHaveAccessibleName('Kitchen D: Tall, Wall oven, Dishwasher, Base, Plates, Wall, M. Wave, DW')
  await expect(drawing(page).locator('.cabinet')).toHaveCount(4) // and not the two standing free
  await expect(keyPlan(page).locator('[aria-current]')).toHaveAccessibleName('Kitchen D')

  // By its letter on the key plan, which lets a click through to the side it is on.
  const letter = (await keyPlan(page).getByRole('link', { name: 'Kitchen A' }).locator('text').boundingBox())!
  await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2)
  await expect(title(page)).toHaveText('Kitchen A')
  await expect(drawing(page).locator('.opening')).toHaveCount(2)
  await page.goBack()
  await expect(title(page)).toHaveText('Kitchen D')
  await page.reload()
  await expect(title(page)).toHaveText('Kitchen D')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
})

test("a Wall's panel links to each of its Elevations, on both plans", async ({ page, projectId }) => {
  for (const [screen, wall, y, names] of [['proposed', SOUTH, 3264, ['Kitchen D']], ['existing', MIDDLE, 2704, ['Kitchen D', 'Kitchen E']]] as const) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace > svg')).toBeVisible()
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded() // on a phone, its foot is below the fold
    const at = await planToClient(page, 2000, y)
    await page.mouse.click(at.x, at.y)
    const links = page.locator('aside p', { hasText: 'Elevations:' }).getByRole('link')
    await expect(links).toHaveText([...names])
    await links.last().click()
    await expect(page).toHaveURL(new RegExp(`elevations\\?plan=${screen}&elevation=${wall}`))
    await expect(title(page)).toHaveText(names.at(-1)!)
    await expect(choice(page, 'Plan')).toHaveValue(screen)
    await page.goBack()
    await expect(page.locator('.workspace > svg')).toBeVisible()
  }
})

test('every letter on the key plan opens its own Elevation', async ({ page, projectId }) => {
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=existing`) // where two of them face each other across a narrow strip
  await expect(title(page)).toHaveText('Kitchen A')
  const names = await choice(page, 'Elevation').locator('option').allTextContents()
  expect(names.length).toBeGreaterThan(6)
  for (const name of names) {
    await keyPlan(page).scrollIntoViewIfNeeded()
    const letter = (await keyPlan(page).getByRole('link', { name, exact: true }).locator('text').boundingBox())!
    await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2)
    await expect(title(page)).toHaveText(name)
  }
})

test('an Elevation shows what is over its Cabinets, dashes what they hide, and outlines what stands in the corner', async ({ page, projectId, request }) => {
  await editProject(request, projectId, ({ proposedPlan: p }) => {
    Object.assign(p.fixtures[0], { position: { x: 3072, y: 3036 }, angle: 180 }) // the sink, over the Base Cabinet with no name
    p.countertops.push({ id: 'top', points: [[2496, 2836], [3264, 2836], [3264, 3228], [2496, 3228]].map(([x, y]) => ({ x, y })), height: 576 })
    p.utilityPoints.push(
      { id: 'drain', kind: 'drain', position: { x: 3072, y: 3036 }, height: 18 * 16 },
      { id: 'outlet', kind: 'outlet', position: { x: 2860, y: 3210 }, height: 44 * 16 },
      { id: 'far', kind: 'light', position: { x: 3000, y: 1600 }, height: 96 * 16 }, // in the middle of the room
    )
  })
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
  await expect(drawing(page)).toHaveAccessibleName('Kitchen D: Tall, Wall oven, Dishwasher, Sink, Base, Countertop, Drain (hidden), Outlet, Plates, Wall, M. Wave, DW')
  await expect(drawing(page).locator('.countertop')).toHaveCount(1)
  await expect(drawing(page).locator('.utility')).toHaveText(['Drain (hidden)D', 'OutletO'])
  await expect(drawing(page).locator('.utility.behind')).toHaveText('Drain (hidden)D')
  await expect(drawing(page).locator('.corner')).toHaveCount(0)

  await choice(page, 'Elevation').selectOption('Kitchen E') // 3 3/4" from the end of the run
  await expect(drawing(page)).toHaveAccessibleName('Kitchen E: DW (in the corner)')
  await expect(drawing(page).locator('.corner')).toHaveCount(1)
  await expect(drawing(page).locator('.corner rect')).not.toHaveCSS('fill', 'none') // or a Backsplash would show through it
})

test('an Elevation has its widths, heights, and where its Utility Points are, in a list where they crowd', async ({ page, projectId, request }) => {
  const row = (name: string) => drawing(page).locator(`.dimensions.${name} text`)
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
  await expect(row('above')).toHaveText(['43 3/4"', '24"', '30"', '48"', '24"', '6"', '30"', '29 3/4"'])
  await expect(row('below')).toHaveText(['43 3/4"', '24"', '30"', '24"', '24"', '24"', '38"', '24"', '3 3/4"'])
  await expect(row('total')).toHaveText(['235 1/2"'])
  await expect(row('heights')).toHaveText(['20"', '34"', '54"', '66"', '70"', '83"', '84"', 'not measured'])
  await expect(page.locator('.elevation-list')).toHaveCount(0)

  await editProject(request, projectId, ({ proposedPlan: p }) => {
    p.spaces[0].ceilingHeight = 100 * 16
    const u = (id: string, kind: 'outlet' | 'drain' | 'water-supply', x: number, height: number) => ({ id, kind, position: { x, y: 3210 }, height: height * 16 })
    p.utilityPoints.push(u('outlet', 'outlet', 4400, 44), u('drain', 'drain', 3072, 18), u('hot', 'water-supply', 2976, 20), u('cold', 'water-supply', 3168, 20))
  })
  await page.reload()
  await expect(row('heights').last()).toHaveText('100"')
  await expect(drawing(page).locator('.locates:not(.number)')).toHaveText([/^Outlet \d+( \d+\/\d+)?" from left, 44" up$/])
  await expect(drawing(page).locator('.number')).toHaveText(['1', '2', '3'])
  await expect(page.locator('.elevation-list li')).toHaveText([/^Water supply .* 20" up$/, /^Drain .* 18" up$/, /^Water supply .* 20" up$/])
  // Nothing written on it runs into anything else written on it, as the browser draws it.
  const clashes = await drawing(page).evaluate((svg) => {
    const all = [...svg.querySelectorAll('text')].map((t) => ({ says: t.textContent, box: t.getBoundingClientRect() }))
    const inside = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > (a.height + b.height) / 8 // a line's box is higher than its letters
    return all.flatMap((a, i) => all.slice(i + 1).filter((b) => inside(a.box, b.box)).map((b) => `${a.says} / ${b.says}`))
  })
  expect(clashes).toEqual([])
})

test('the height comes from the Ceiling Height, and a note says when none is measured', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'elevations'))
  await expect(page.getByText("Ceiling Height not measured: Walls drawn 8' high")).toBeVisible()
  const height = async () => Number(await drawing(page).locator('.wall-face').getAttribute('height'))
  expect(await height()).toBe(96 * 16)
  await editProject(request, projectId, (p) => { p.proposedPlan.spaces[0].ceilingHeight = 100 * 16 })
  await page.reload()
  await expect(title(page)).toBeVisible()
  await expect(page.getByText('Ceiling Height not measured')).toHaveCount(0)
  expect(await height()).toBe(100 * 16)
})

test('an Elevation that is gone gives way to another, and a plan with none says what to do', async ({ page, projectId, request }) => {
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${MIDDLE}.r0`)
  await expect(page.getByRole('status')).toHaveText('The Elevation you asked for is not on the Proposed Plan. This is Kitchen A.')
  await expect(drawing(page)).toBeVisible()
  await editProject(request, projectId, (p) => { Object.assign(p.proposedPlan, { walls: [], openings: [], cabinets: [], appliances: [], fixtures: [], moldings: [] }) })
  await page.reload()
  await expect(page.getByText('There are no Elevations to show yet')).toBeVisible()
  await expect(drawing(page)).toHaveCount(0)
  await page.locator('.elevations').getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'proposed'))
})

// Every length on paper against the scale line: the Wall's face and what is on it, at `inchesPerFoot`, on one page.
async function expectToScale(page: Page, label: string, inchesPerFoot: number, turned: number[]) {
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.scale')).toHaveText(`Scale ${label} when printed at 100% (actual size). Dimensions are in inches.`)
  const off = await drawing(page).evaluate((svg, inches) => Math.max(...[...svg.querySelectorAll('rect')].map((r) => {
    const { a, d } = r.getScreenCTM()! // CSS pixels, 96 to an inch of paper, for each 1/16"
    return Math.max(...[a, d].map((each) => Math.abs(each * 16 * 12 - inches * 96)))
  })), inchesPerFoot)
  expect(off).toBeLessThan(0.01)
  // Nothing written over anything else, or off the page's own part of the paper.
  const boxes = await page.evaluate(() => ['.scale', '.unmeasured', '.elevation', '.key-plan', '.elevation-list'].flatMap((s) => {
    const r = document.querySelector(s)?.getBoundingClientRect()
    return r ? [{ s, left: r.left, right: r.right, top: r.top, bottom: r.bottom }] : []
  }))
  const over = (a: (typeof boxes)[number], b: (typeof boxes)[number]) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
  expect(boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => over(a, b)).map((b) => `${a.s} / ${b.s}`))).toEqual([])
  expect(await pdfPages(page)).toEqual([turned])
}

test('an Elevation prints to scale on one page, with its names, date, key plan and note', async ({ page, projectId }) => {
  await stopClock(page)
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
  await expect(title(page)).toHaveText('Kitchen D')
  await expect(page.locator('.scale')).toBeHidden() // only on paper
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width: 960, height: 720 }) // 10in by 7.5in, inside the margins
  await expectToScale(page, `1/4" = 1'-0"`, 0.25, LANDSCAPE)
  await expect(title(page)).toBeVisible()
  for (const text of ['test 1', 'Proposed Plan, February 5, 2027']) await expect(page.getByText(text, { exact: true })).toBeVisible()
  await expect(page.locator('.unmeasured')).toContainText("Ceiling Height not measured: Walls drawn 8' high.")
  await expect(page.locator('.unmeasured')).toBeVisible()
  await expect(page.getByText('Measure it on')).toBeHidden()
  await expect(keyPlan(page)).toBeVisible()
  await expect(page.locator('.filters')).toBeHidden()
  await expect(page).toHaveScreenshot()
})

test('a tall, narrow Elevation prints upright, with its numbered list on the same page', async ({ page, projectId, request }) => {
  await editProject(request, projectId, ({ proposedPlan: p }) => {
    const wall = (id: string, x: number, y: number, length: number, angle: number) => ({ id, start: { x: 10000 + x * 16, y: y * 16 }, length: length * 16, angle, thickness: 64, loadBearing: false })
    p.walls.push(wall('n', 0, 0, 124, 0), wall('e', 124, 0, 124, 90), wall('s', 124, 124, 124, 180), wall('w', 0, 124, 124, 270)) // 120" between its faces
    p.spaces.push({ id: 'shaft', name: 'Shaft', ceilingHeight: 156 * 16, points: [[0, 0], [124, 0], [124, 124], [0, 124]].map(([x, y]) => ({ x: 10000 + x * 16, y: y * 16 })) })
    for (let i = 0; i < 12; i++) p.utilityPoints.push({ id: `u${i}`, kind: 'water-supply', position: { x: 10000 + (30 + 4 * i) * 16, y: 3 * 16 }, height: 20 * 16 })
  })
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=n.r0`)
  await expect(title(page)).toHaveText('Shaft A')
  await expect(page.locator('.elevation-list li')).toHaveCount(12)
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width: 720, height: 960 })
  await expectToScale(page, `1/2" = 1'-0"`, 0.5, PORTRAIT)
  await expect(page.locator('.elevation-list')).toBeVisible()
  await expect(page.locator('.unmeasured')).toHaveCount(0)
})

test('an Elevation in dark mode', async ({ page, projectId }) => {
  await stopClock(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
  await expect(title(page)).toHaveText('Kitchen D')
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot()
})

for (const colorScheme of ['light', 'dark'] as const)
  test(`an empty Oven opening and one with an oven in it show on an Elevation in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await editProject(request, projectId, ({ proposedPlan: p }) => {
      const start = p.walls.find((w: { id: string }) => w.id === SOUTH).start.x
      const on = (along: number) => ({ angle: 180, position: { x: start - along, y: 3036 }, wall: { wallId: SOUTH, along, side: 1 } })
      const tall = { kind: 'tall-cabinet', width: 528, depth: 384, height: 1488, elevation: 0, front: OVEN_FRONT }
      p.cabinets = [{ id: 'empty', name: 'Empty', ...tall, ...on(300) }, { id: 'fitted', name: 'Fitted', ...tall, ...on(828) }]
      p.appliances = [{ id: 'oven', kind: 'wall-oven', width: 480, depth: 384, height: 472, elevation: 568, ...on(828) }]
      p.utilityPoints = []
    })
    await page.emulateMedia({ colorScheme })
    await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
    await expect(drawing(page)).toHaveAccessibleName('Kitchen D: Empty, Fitted, Wall oven')
    await expect(drawing(page).locator('.hole')).toHaveCount(2)
    await page.evaluate(() => document.fonts.ready)
    await expect(page.locator('.elevation-view')).toHaveScreenshot(`oven-openings-${colorScheme}.png`)
  })

const box = (id: string, kind: string, x: number, y: number, angle: number, more = {}) => ({ id, kind, position: { x, y }, angle, width: 384, depth: 384, height: 552, elevation: 0, ...more })
// In place of what stands free on the Proposed Plan: 72" of Base Cabinets facing south and two facing north with a dishwasher
// between, under a Countertop 1 1/2" past them, with an outlet in the west end, a drain in the middle and a light over it.
const withIsland = (request: Parameters<typeof editProject>[0], projectId: string) => editProject(request, projectId, ({ proposedPlan: p }) => {
  for (const key of ['cabinets', 'appliances'] as const) p[key] = p[key].filter((b: { wall?: object }) => b.wall)
  p.fixtures = []
  p.cabinets.push(box('s1', 'base-cabinet', 2600, 1900, 0), box('s2', 'base-cabinet', 2984, 1900, 0), box('s3', 'base-cabinet', 3368, 1900, 0), box('n1', 'base-cabinet', 2600, 1516, 180), box('n3', 'base-cabinet', 3368, 1516, 180))
  p.appliances.push(box('dw', 'dishwasher', 2984, 1516, 180, { height: 544 }))
  p.countertops.push({ id: 'top', height: 576, points: [[2384, 1300], [3584, 1300], [3584, 2116], [2384, 2116]].map(([x, y]) => ({ x, y })) })
  p.utilityPoints.push(
    { id: 'outlet', kind: 'outlet', position: { x: 2408, y: 1900 }, height: 20 * 16 },
    { id: 'drain', kind: 'drain', position: { x: 2984, y: 1880 }, height: 18 * 16 },
    { id: 'light', kind: 'light', position: { x: 2984, y: 1700 }, height: 90 * 16 },
  )
})

test("an Island Group's Elevations open from the key plan and the list, and the address keeps the choice", async ({ page, projectId, request }) => {
  await withIsland(request, projectId)
  await page.goto(projectPath(projectId, 'elevations'))
  await expect(title(page)).toHaveText('Kitchen A')
  const names = await choice(page, 'Elevation').locator('option').allTextContents()
  expect(names.slice(-4)).toEqual(['Kitchen Island A', 'Kitchen Island B', 'Kitchen Island C', 'Kitchen Island D'])
  await expect(keyPlan(page).locator('.box.selected')).toHaveCount(0)

  const letter = (await keyPlan(page).getByRole('link', { name: 'Kitchen Island C' }).locator('text').boundingBox())!
  await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2)
  await expect(title(page)).toHaveText('Kitchen Island C')
  await expect(page).toHaveURL(/elevations\?plan=proposed&elevation=s1\.i0$/)
  await expect(keyPlan(page).locator('.box.selected')).toHaveCount(6)
  await expect(keyPlan(page).locator('.wall.selected')).toHaveCount(0)
  await expect(drawing(page)).toHaveAccessibleName('Kitchen Island C: Countertop, Base, Base, Drain (hidden), Light, Base')
  await expect(drawing(page).locator('.wall-face')).toHaveCount(0)
  await expect(drawing(page).locator('.floor-line')).toHaveCount(1)
  await expect(page.locator('.unmeasured')).toHaveCount(0)
  await expect(drawing(page).locator('.dimensions.total text')).toHaveText(['1 1/2"', '72"', '1 1/2"'])
  await expect(drawing(page).locator('.dimensions.heights text')).toHaveText(['36"'])

  await choice(page, 'Elevation').selectOption('Kitchen Island D')
  await expect(drawing(page)).toHaveAccessibleName('Kitchen Island D: Countertop, Base, Light, Base, Outlet')
  await expect(drawing(page).locator('.row')).toHaveCount(0) // two ends
  await page.reload()
  await expect(title(page)).toHaveText('Kitchen Island D')
  await page.goBack()
  await expect(title(page)).toHaveText('Kitchen Island C')

  await choice(page, 'Plan').selectOption('existing') // which has no such group
  await expect(title(page)).toHaveText('Kitchen A')
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=existing&elevation=s1.i0`)
  await expect(page.getByRole('status')).toHaveText('The Elevation you asked for is not on the Existing Plan. This is Kitchen A.')
})

test("an Island's panel links to its group's Elevations, and the Packet has the sides with something on them", async ({ page, projectId, request }) => {
  await withIsland(request, projectId)
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace > svg')).toBeVisible()
  const at = await planToClient(page, 2600, 1900)
  await page.mouse.click(at.x, at.y)
  await openSection(page, 'Details')
  const links = page.locator('aside').getByRole('link', { name: /^Kitchen Island/ })
  await expect(links).toHaveText(['Kitchen Island A', 'Kitchen Island B', 'Kitchen Island C', 'Kitchen Island D'])
  await links.nth(2).click()
  await expect(page).toHaveURL(/elevations\?plan=proposed&elevation=s1\.i0$/)
  await expect(title(page)).toHaveText('Kitchen Island C')

  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .elevation-page h2')).toHaveText(['Kitchen A', 'Kitchen D', 'Kitchen F', 'Kitchen Island A', 'Kitchen Island C', 'Kitchen Island D'])
  await expect(page.getByRole('navigation', { name: 'Contents' }).locator('p')).toHaveText('Nothing on Kitchen B, Kitchen C, Kitchen E, Kitchen Island B')
})

test('every letter on the key plan opens its own Elevation, with two Island Groups close together', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'elevations'))
  await expect(title(page)).toHaveText('Kitchen A')
  const names = await choice(page, 'Elevation').locator('option').allTextContents()
  expect(names.filter((n) => n.includes('Island'))).toEqual([1, 2].flatMap((n) => ['A', 'B', 'C', 'D'].map((l) => `Kitchen Island ${n} ${l}`)))
  for (const name of names) {
    await keyPlan(page).scrollIntoViewIfNeeded()
    const letter = (await keyPlan(page).getByRole('link', { name, exact: true }).locator('text').boundingBox())!
    await page.mouse.click(letter.x + letter.width / 2, letter.y + letter.height / 2)
    await expect(title(page)).toHaveText(name)
  }
})

test("an Island Group's Elevation prints to scale on one page", async ({ page, projectId, request }) => {
  await withIsland(request, projectId)
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=s1.i0`)
  await expect(title(page)).toHaveText('Kitchen Island C')
  await page.evaluate(() => document.fonts.ready)
  await page.setViewportSize({ width: 960, height: 720 })
  await expectToScale(page, `1/2" = 1'-0"`, 0.5, LANDSCAPE)
})
