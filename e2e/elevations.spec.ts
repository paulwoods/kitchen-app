import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, stopClock, test } from './fixtures'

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

test('an Elevation in dark mode', async ({ page, projectId }) => {
  await stopClock(page)
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto(`${projectPath(projectId, 'elevations')}?plan=proposed&elevation=${SOUTH}.r0`)
  await expect(title(page)).toHaveText('Kitchen D')
  await page.evaluate(() => document.fonts.ready)
  await expect(page).toHaveScreenshot()
})
