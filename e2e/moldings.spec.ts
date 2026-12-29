import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test, openSection } from './fixtures.ts'

const moldings = (page: Page) => page.locator('.workspace > svg g.molding')
const field = (page: Page, label: string) => page.locator('aside').getByLabel(label, { exact: true })
const selected = (page: Page) => page.locator('aside h2').first()
const press = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, x, y)
  await page.mouse.click(at.x, at.y)
}
const pick = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const draw = async (page: Page, name: string, ...points: (readonly [number, number])[]) => {
  await pick(page, name)
  for (const [x, y] of points) await press(page, x, y)
  await page.keyboard.press('Enter')
  await expect(selected(page)).toHaveText(name)
}
const total = (page: Page) => page.locator('aside').getByText(/^Total length, with miters: /)
const dragTo = async (page: Page, from: readonly [number, number], to: readonly [number, number]) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded() // on a phone the panel is below the plan
  const [a, b] = [await planToClient(page, ...from), await planToClient(page, ...to)]
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2)
  await page.mouse.move(b.x, b.y)
  await page.mouse.up()
}
const type = async (page: Page, label: string, text: string) => {
  await field(page, label).fill(text)
  await field(page, label).press('Enter')
}
// A free-standing row of two 30" Wall Cabinets, from x = 1760 to 2720, whose fronts are at y = 1596.
const wallCabinet = (id: string, x: number) => ({ id, kind: 'wall-cabinet', angle: 0, width: 480, depth: 192, height: 480, elevation: 864, position: { x, y: 1500 } })
const row = [wallCabinet('left', 2000), wallCabinet('right', 2480)]

const AROUND = [[1770, 1415], [1752, 1604], [2712, 1604]] as const // near the back left corner, and both front ones

test('a crown is drawn around a corner, a point of it dragged, and its total is on Cabinets', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.cabinetLines = [{ id: 'hh', company: 'Acme', style: 'Shaker', codes: {}, prices: {}, notSupplied: [] }]
    p.existingPlan.cabinets.push(...row)
    p.proposedPlan.cabinets.push(...row)
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await pick(page, 'Crown molding')
  await press(page, ...AROUND[0])
  await press(page, ...AROUND[1])
  await expect(total(page)).toContainText(/ 12"$/)
  const end = await planToClient(page, ...AROUND[2])
  await page.mouse.move(end.x, end.y)
  await expect(total(page)).toContainText(/ 78"$/) // 12 + 3 and 60 + 3
  await expect(page.locator('.workspace > svg > .dim')).toHaveText('60"') // the line being drawn
  await press(page, ...AROUND[2])
  await page.keyboard.press('Enter')

  await expect(selected(page)).toHaveText('Crown molding')
  await openSection(page, 'Size and position')
  for (const [label, value] of [['Line 1', '12"'], ['Line 2', '60"'], ['Depth', '3"'], ['Height', '3"'], ['Height off floor', '84"']]) await expect(field(page, label)).toHaveValue(value)
  for (const label of ['Width', 'Angle (°)', 'Left return']) await expect(field(page, label)).toHaveCount(0)
  await expect(total(page)).toContainText(/ 78"$/)
  await expect(moldings(page).locator('polygon')).toHaveAttribute('points', '1760,1404 1760,1596 2720,1596 2720,1644 1712,1644 1712,1404')
  await expect(moldings(page).locator('text')).toHaveCount(0)

  await dragTo(page, [2720, 1596], [2250, 1590]) // to where the Cabinets meet
  await expect(field(page, 'Line 2')).toHaveValue('30"')
  await expect(total(page)).toContainText(/ 48"$/)
  await type(page, 'Line 2', '100')
  await expect(total(page)).toContainText(/ 118"$/)

  await openScreen(page, 'Cabinets')
  const tr = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Crown molding', exact: true }) })
  await expect(tr.locator('.size').first()).toHaveText('118"')
  await expect(tr.locator('.stock')).toContainText('118" · 2 ×')
})

test('a line between an outside and an inside corner counts by its whole board in the panel, on Cabinets and in the Packet', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.cabinetLines = [{ id: 'hh', company: 'Acme', style: 'Shaker', codes: { 'add:crown': 'CM8' }, prices: {}, notSupplied: [] }]
    p.cabinetLineId = 'hh'
    // Lines of 45", 94" and 48", its room side outside the first corner and inside the second.
    p.proposedPlan.cabinets.push({ id: 'crown', kind: 'crown-molding', angle: 0, width: 1344, depth: 48, height: 48, elevation: 1344, position: { x: 1000, y: 1700 }, path: [{ x: 0, y: 0 }, { x: 720, y: 0 }, { x: 720, y: -1504 }, { x: 1488, y: -1504 }], roomSide: 1 })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, 1744, 1000)
  await openSection(page, 'Size and position')
  await expect(field(page, 'Line 2')).toHaveValue('94"')
  await expect(total(page)).toContainText(/ 193"$/)
  await openScreen(page, 'Cabinets')
  const tr = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Crown molding', exact: true }) })
  await expect(tr.locator('.size').first()).toHaveText('193"')
  await expect(tr.locator('.stock')).toContainText('193" · 3 ×')
  await openScreen(page, 'Project Packet')
  await expect(page.locator('.packet .cabinet-lines').getByRole('row', { name: /Crown molding/ })).toContainText('193" · 3 × 96"')
})

test('Backspace takes back a point, Esc cancels, the last point again or the first finishes, and one Undo takes it all back', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => p.existingPlan.cabinets.push(...row))
  await page.goto(projectPath(projectId, 'existing'))
  await pick(page, 'Riser molding')
  for (const at of AROUND) await press(page, ...at)
  await page.keyboard.press('Backspace')
  await press(page, 2240, 1604)
  await page.keyboard.press('Escape')
  await expect(moldings(page)).toHaveCount(0)

  await pick(page, 'Riser molding')
  await press(page, ...AROUND[1])
  await press(page, ...AROUND[1]) // one point is not a line yet
  await page.keyboard.press('Enter')
  await expect(page.getByRole('status')).toHaveText('A riser molding needs at least two points.')
  await press(page, ...AROUND[2])
  await press(page, 2240, 1604)
  await expect(page.getByRole('status')).toHaveText("A molding can't fold back on itself.")
  await page.keyboard.press('Backspace')
  const end = await planToClient(page, ...AROUND[2])
  await page.mouse.dblclick(end.x, end.y)
  await openSection(page, 'Size and position')
  await expect(field(page, 'Line 1')).toHaveValue('60"')
  await expect(field(page, 'Line 2')).toHaveCount(0)
  await expect(moldings(page)).toHaveCount(1)

  await pick(page, 'Crown molding')
  for (const at of [[1760, 1760], [2240, 1760], [2720, 1776], [1760, 1760]] as const) await press(page, ...at)
  await expect(page.getByRole('status')).toHaveText("A molding can't fold back on itself: close it from another point.")
  await page.keyboard.press('Escape')

  await pick(page, 'Crown molding')
  for (const at of [...AROUND, [2712, 1415], AROUND[0]] as const) await press(page, ...at)
  await expect(field(page, 'Line 4')).toHaveValue('60"')
  await expect(total(page)).toContainText(/ 168"$/) // 66 + 18 + 66 + 18
  await expect(field(page, 'Height off floor')).toHaveValue('87"') // on the riser
  await dragTo(page, [2240, 1620], [2240, 1716]) // all of it, by its strip
  await expect(moldings(page).nth(1).locator('polygon')).toHaveAttribute('points', /^1760,1500 1760,1692 2720,1692 2720,1500 /)
  await page.getByRole('button', { name: 'Undo' }).click()
  await press(page, 2240, 1620)
  const room = await moldings(page).nth(1).locator('polygon').getAttribute('points')
  await page.getByRole('button', { name: 'Flip side' }).click()
  await expect(total(page)).toContainText(/ 144"$/)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(moldings(page).nth(1).locator('polygon')).toHaveAttribute('points', room!)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(moldings(page)).toHaveCount(1)
})

test('a riser and the crown before it can each be pressed, a few pixels to its own side of the fronts', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => p.existingPlan.cabinets.push(...row))
  await page.goto(projectPath(projectId, 'existing'))
  await draw(page, 'Riser molding', AROUND[1], AROUND[2])
  await draw(page, 'Crown molding', AROUND[1], AROUND[2])
  for (const [name, y] of [['Riser molding', 1575], ['Crown molding', 1620], ['Wall', 1450]] as const) {
    await press(page, 1700, 1800)
    await expect(selected(page)).toHaveCount(0)
    await press(page, 2300, y)
    await expect(selected(page)).toHaveText(name)
  }
})

for (const theme of ['light', 'dark'] as const)
  test(`moldings in ${theme} mode`, async ({ page, projectId, request }) => {
    const molding = { angle: 0, width: 960, height: 48, elevation: 1344, returnLeft: 192, returnRight: 192 }
    await editProject(request, projectId, (p) => p.existingPlan.cabinets.push(
      ...row,
      { ...molding, id: 'riser', kind: 'riser-molding', depth: 12, position: { x: 2240, y: 1590 } },
      { ...molding, id: 'crown', kind: 'crown-molding', depth: 48, elevation: 1392, position: { x: 2240, y: 1620 } },
    ))
    await page.emulateMedia({ colorScheme: theme })
    await page.goto(projectPath(projectId, 'existing'))
    await expect(moldings(page)).toHaveCount(2)
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    const [from, to] = [await planToClient(page, 1680, 1360), await planToClient(page, 2800, 1700)]
    await expect(page).toHaveScreenshot({ clip: { x: from.x, y: from.y, width: to.x - from.x, height: to.y - from.y } })
  })

test('a molding is priced by the stock length on Cabinets, in the Packet and on Purchases', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.cabinetLines = [{ id: 'hh', company: 'Acme', style: 'Shaker', codes: {}, prices: {}, notSupplied: [] }] // as saved before stock lengths
    p.cabinetLineId = 'hh'
    p.proposedPlan.cabinets.push({ id: 'crown', kind: 'crown-molding', angle: 0, width: 1920, depth: 48, height: 48, elevation: 1344, position: { x: 2400, y: 1620 } })
  })
  await page.goto(projectPath(projectId, 'cabinets'))
  const cell = 'Crown molding from Acme, Shaker'
  const tr = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: 'Crown molding', exact: true }) })
  const stock = page.getByLabel(`Stock length of ${cell}`)
  await expect(tr.locator('.size').first()).toHaveText('120"')
  await expect(tr.locator('.stock')).toContainText('120" · 2 ×')
  await expect(stock).toHaveValue('96"')
  await expect(stock).not.toBeEditable()
  await expect(page.getByLabel(/^Stock length of /)).toHaveCount(1) // no other Cabinet has one

  const commit = async (label: string, text: string) => {
    await page.getByLabel(`${label} of ${cell}`).fill(text)
    await page.getByLabel(`${label} of ${cell}`).press('Enter')
  }
  await commit('SKU', 'CM8')
  await commit('List price', '20')
  await expect(page.locator('tfoot')).toContainText('$40.00 to pay')
  await commit('Stock length', 'abc')
  await expect(stock).toHaveValue('96"')
  await commit('Stock length', '48')
  await expect(stock).toHaveValue('48"')
  await expect(tr.locator('.stock')).toContainText('3 ×')
  await expect(page.locator('tfoot')).toContainText('$60.00 to pay')

  await openScreen(page, 'Project Packet')
  await expect(page.locator('.packet .cabinet-lines').getByRole('row', { name: /Crown molding/ })).toContainText('120" · 3 × 48"')
  await expect(page.locator('.packet svg g.molding').first()).toBeAttached()
  await openScreen(page, 'Change Plan')
  await expect(moldings(page)).toHaveClass(/ add/)
  await openScreen(page, 'Purchases')
  await expect(page.getByLabel(/^Price .*Crown molding/)).toHaveAttribute('placeholder', '60')
})
