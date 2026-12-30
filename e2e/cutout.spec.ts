import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, openSection, planToClient, projectPath, test } from './fixtures'

const panel = (page: Page) => page.locator('aside')
const COOKTOP = { x: 0, y: -1000 } // clear of everything else
const select = async (page: Page) => {
  await expect(page.locator('.workspace svg').first()).toBeVisible()
  await page.evaluate(() => window.scrollTo(0, 0)) // the panel is below the plan on a phone
  const { x, y } = await planToClient(page, COOKTOP.x, COOKTOP.y)
  await page.mouse.click(x, y)
}

test('a cutout is typed in the panel, changes nothing drawn, and shows on Purchases and in the packet', async ({ page, request, projectId }) => {
  await editProject(request, projectId, (p) => {
    p.proposedPlan.appliances.push({ id: 'hob', kind: 'cooktop', name: 'Hob', position: COOKTOP, angle: 0, width: 480, depth: 336, height: 64, elevation: 512 })
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await select(page)
  const changes = await panel(page).locator('.count').textContent()
  await openSection(page, 'Cutout')
  const [width, depth] = [panel(page).getByLabel('Cutout width'), panel(page).getByLabel('Cutout depth')]
  const type = async (field: typeof width, value: string) => {
    await field.fill(value)
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
    await field.press('Enter')
    await saved
  }
  await type(width, '28 1/2')
  await expect(width).toHaveValue('28 1/2"')
  await type(depth, '20 1/2')
  await expect(panel(page).locator('.count')).toHaveText(changes!)
  await openSection(page, 'Size and position')
  await expect(panel(page).getByLabel('Width', { exact: true })).toHaveValue('30"')

  await openScreen(page, 'Purchases')
  const said = 'Cutout: 28 1/2" wide, 20 1/2" deep'
  await expect(page.locator('.purchase-table .cutout')).toHaveText([said])
  await expect(page.locator('.purchase-table tr', { hasText: said })).toContainText('Cooktop')

  await openScreen(page, 'Project Packet')
  await expect(page.locator('#purchases .cutout')).toHaveText([said])
  await expect(page.locator('#hookups tbody :is(th, td)')).toHaveText(['Hob', '28 1/2" wide, 20 1/2" deep', '', '', ''])

  await openScreen(page, 'Proposed Plan')
  await select(page)
  await openSection(page, 'Cutout')
  await type(width, '')
  await openScreen(page, 'Purchases')
  await expect(page.locator('.purchase-table .cutout')).toHaveText(['Cutout: 20 1/2" deep'])
})
