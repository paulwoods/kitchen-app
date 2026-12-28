import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test } from './fixtures.ts'

const moldings = (page: Page) => page.locator('.workspace > svg g.molding')
const field = (page: Page, label: string) => page.locator('aside').getByLabel(label, { exact: true })
const selected = (page: Page) => page.locator('aside h2').first()
const press = async (page: Page, x: number, y: number) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, x, y)
  await page.mouse.click(at.x, at.y)
}
const place = async (page: Page, name: string, x: number, y: number) => {
  await page.getByRole('button', { name, exact: true }).click()
  await press(page, x, y)
  await expect(selected(page)).toHaveText(name)
}
const type = async (page: Page, label: string, text: string) => {
  await field(page, label).fill(text)
  await field(page, label).press('Enter')
}
// A free-standing row of two 30" Wall Cabinets, from x = 1760 to 2720, whose fronts are at y = 1596.
const wallCabinet = (id: string, x: number) => ({ id, kind: 'wall-cabinet', angle: 0, width: 480, depth: 192, height: 480, elevation: 864, position: { x, y: 1500 } })
const row = [wallCabinet('left', 2000), wallCabinet('right', 2480)]

test('moldings fit the row they are dropped on, take Returns, and are fitted again by the button', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => p.proposedPlan.cabinets.push(...row))
  await page.goto(projectPath(projectId, 'proposed'))
  await place(page, 'Riser molding', 2000, 1500)
  for (const [label, value] of [['Width', '60"'], ['Depth', '3/4"'], ['Height', '3"'], ['Height off floor', '84"']]) await expect(field(page, label)).toHaveValue(value)
  await expect(page.getByLabel(/^Finished (left|right) side$/)).toHaveCount(0)
  await expect(page.getByRole('group', { name: 'Front' })).toHaveCount(0)
  await place(page, 'Crown molding', 2480, 1500)
  await expect(field(page, 'Width')).toHaveValue('60"')
  await expect(field(page, 'Height off floor')).toHaveValue('87"') // on the riser
  await expect(moldings(page).locator('text')).toHaveCount(0)

  await type(page, 'Left return', '12')
  await expect(field(page, 'Left return')).toHaveValue('12"')
  await expect(moldings(page).nth(1).locator('polygon')).toHaveAttribute('points', /^1760,1596 1760,1404 1712,1404 1712,1644 /)
  await type(page, 'Left return', '')
  await expect(field(page, 'Left return')).toHaveValue('')

  await type(page, 'Width', '20')
  await type(page, 'Height', '4')
  await page.getByRole('button', { name: 'Fit to cabinets' }).click()
  await expect(field(page, 'Width')).toHaveValue('60"')
  await expect(field(page, 'Height')).toHaveValue('4"')
  await page.getByRole('button', { name: 'Fit to cabinets' }).click()
  await expect(page.getByRole('status')).toContainText('Nothing to change: it already fits its Cabinets')
})

test('a riser and the crown before it can each be pressed, a few pixels to its own side of the fronts', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => p.existingPlan.cabinets.push(...row))
  await page.goto(projectPath(projectId, 'existing'))
  await place(page, 'Riser molding', 2000, 1500)
  await place(page, 'Crown molding', 2000, 1500)
  for (const [name, y] of [['Riser molding', 1575], ['Crown molding', 1620], ['Wall', 1450]] as const) {
    await press(page, 1700, 1800)
    await expect(field(page, 'Width')).toHaveCount(0)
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
  await expect(tr.locator('.stock')).toContainText('2 ×')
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
  await expect(page.locator('.packet .cabinet-lines').getByRole('row', { name: /Crown molding/ })).toContainText('3 × 48"')
  await expect(page.locator('.packet svg g.molding').first()).toBeAttached()
  await openScreen(page, 'Change Plan')
  await expect(moldings(page)).toHaveClass(/ add/)
  await openScreen(page, 'Purchases')
  await expect(page.getByLabel(/^Price .*Crown molding/)).toHaveAttribute('placeholder', '60')
})
