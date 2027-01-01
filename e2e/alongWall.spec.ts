import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { editProject, openSection, pickTool, planToClient, projectPath, test } from './fixtures.ts'

const IN = 16
const WALL = { start: { x: 1200, y: 800 }, length: 2400, angle: 35 }
const [COS, SIN] = [Math.cos((WALL.angle * Math.PI) / 180), Math.sin((WALL.angle * Math.PI) / 180)]
const WIDTH = 30 * IN
const START = 40 * IN + 5 // 40 5/16"

const title = (page: Page) => page.locator('aside h2').first()
const field = (page: Page, label = 'Start along Wall') => page.getByRole('textbox', { name: label, exact: true })
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })
const type = async (page: Page, label: string, value: string) => {
  await field(page, label).fill(value)
  await field(page, label).press('Enter')
}
// What the field says, such as 40 5/16", in sixteenths.
const shown = async (page: Page) => {
  const [, whole, part, of] = /^(\d+)?(?: ?(\d+)\/(\d+))?"$/.exec(await field(page).inputValue())!
  return Number(whole ?? 0) * IN + (part ? (Number(part) * IN) / Number(of) : 0)
}
// Where the slanted Wall is on the screen, `along` it and `across` its middle.
const at = async (page: Page, along: number, across = 0) => {
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  return planToClient(page, WALL.start.x + along * COS - across * SIN, WALL.start.y + along * SIN + across * COS)
}
const unitsPerPixel = (page: Page) => page.locator('.workspace > svg').evaluate((s) => 1 / (s as SVGSVGElement).getScreenCTM()!.d)

// One slanted Wall and nothing else, but for what `add` puts on it.
const slanted = (request: APIRequestContext, id: string, add: Record<string, unknown> = {}) =>
  editProject(request, id, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) {
      for (const key of Object.keys(plan)) if (Array.isArray(plan[key])) plan[key] = []
      Object.assign(plan, structuredClone({ walls: [{ id: 'w', ...WALL, thickness: 72, loadBearing: false }], ...add }))
    }
    p.ownLengths = true
  })
const saved = async (request: APIRequestContext, id: string, list: 'openings' | 'backsplashes'): Promise<number[]> => {
  const rows: { project: { id: string; existingPlan: Record<string, { offset: number }[]> } }[] = await (await request.get('/api/projects')).json()
  return rows.find((r) => r.project.id === id)!.project.existingPlan[list].map((o) => o.offset)
}

const WINDOW = { id: 'o', kind: 'window', wallId: 'w', offset: START, width: WIDTH, height: 48 * IN, sillHeight: 36 * IN }
const SPLASH = { id: 'b', wallId: 'w', side: 1, offset: START, width: WIDTH, elevation: 36 * IN, height: 18 * IN }

for (const [name, list, item, across] of [['Window', 'openings', WINDOW, 0], ['Backsplash', 'backsplashes', SPLASH, 48]] as const)
  test(`a ${name} keeps up with the pointer to 1/16" along a slanted Wall, and a click that slips leaves it`, async ({ page, projectId, request }) => {
    await slanted(request, projectId, { [list]: [item] })
    await page.goto(projectPath(projectId, 'existing'))
    const middle = START + WIDTH / 2
    const first = await at(page, middle, across)
    await page.mouse.click(first.x, first.y)
    await expect(title(page)).toHaveText(name)
    await openSection(page, 'Size and position')
    await expect(field(page)).toHaveValue('40 5/16"')

    const from = await at(page, middle, across)
    const press = async () => {
      await page.mouse.move(from.x, from.y)
      await page.mouse.down()
    }
    await press()
    await page.mouse.move(from.x + 2, from.y + 2)
    await page.mouse.up()
    await expect(undo(page)).toBeDisabled()
    await expect(field(page)).toHaveValue('40 5/16"')

    const perPixel = await unitsPerPixel(page)
    await press()
    for (const pixels of [20, 21, 22, 23]) {
      await page.mouse.move(from.x + pixels, from.y + pixels)
      await expect.poll(async () => Math.abs((await shown(page)) - START - pixels * perPixel * (COS + SIN))).toBeLessThanOrEqual(1)
    }
    await page.mouse.up()
    const dragged = await shown(page)
    await expect.poll(() => saved(request, projectId, list)).toEqual([dragged])
    await undo(page).click()
    await expect.poll(() => saved(request, projectId, list)).toEqual([START])
  })

test('a new Opening lands where the Wall is clicked or it is dropped, to 1/16"', async ({ page, projectId, request }) => {
  await slanted(request, projectId)
  await page.goto(projectPath(projectId, 'existing'))
  // A click is at a whole pixel, so what it is along the Wall is worked out from that.
  const along = (p: { x: number; y: number }) => page.locator('.workspace > svg').evaluate((svg, [x, y, x0, y0, cos, sin]) => {
    const q = new DOMPoint(x, y).matrixTransform((svg as SVGSVGElement).getScreenCTM()!.inverse())
    return (q.x - x0) * cos + (q.y - y0) * sin
  }, [p.x, p.y, WALL.start.x, WALL.start.y, COS, SIN])
  const wanted: number[] = []
  for (const where of [500, 1207]) {
    await pickTool(page, 'Door')
    const to = await at(page, where)
    wanted.push((await along(to)) - 16 * IN) // half its 32"
    await page.mouse.click(to.x, to.y)
    await expect(title(page)).toHaveText('Door')
  }
  const to = await at(page, 1900)
  wanted.push((await along(to)) - 16 * IN)
  await page.locator('.workspace > svg').evaluate((svg, { x, y }) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.setData('text/plain', 'door')
    svg.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer }))
  }, to)
  await expect.poll(async () => (await saved(request, projectId, 'openings')).length).toBe(3)
  const offsets = await saved(request, projectId, 'openings')
  offsets.forEach((offset, i) => {
    expect(Number.isInteger(offset)).toBe(true)
    expect(Math.abs(offset - wanted[i])).toBeLessThanOrEqual(0.51)
  })
})

test('where an Opening starts is typed to 1/16", refused past the end of its Wall, and undone', async ({ page, projectId, request }) => {
  await slanted(request, projectId, { openings: [WINDOW] })
  await page.goto(projectPath(projectId, 'existing'))
  const middle = await at(page, START + WIDTH / 2)
  await page.mouse.click(middle.x, middle.y)
  await openSection(page, 'Size and position')
  await type(page, 'Start along Wall', '50 3/16')
  await expect(field(page)).toHaveValue('50 3/16"')
  await type(page, 'Start along Wall', '120 1/16') // the Wall is 150" long, and the window 30" wide
  await expect(page.getByRole('status')).toHaveText('An Opening must stay within its Wall: this one can start from 0" to 120" along it.')
  await expect(field(page)).toHaveValue('50 3/16"')
  await type(page, 'Width', '36') // about its middle
  await expect(field(page)).toHaveValue('47 3/16"')
  await type(page, 'Start along Wall', '114')
  await expect(field(page)).toHaveValue('114"')
  await expect.poll(() => saved(request, projectId, 'openings')).toEqual([114 * IN])
  await undo(page).click()
  await expect.poll(() => saved(request, projectId, 'openings')).toEqual([47 * IN + 3])
})
