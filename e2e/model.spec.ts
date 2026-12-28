import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { editProject, openScreen, projectPath, test } from './fixtures'

const canvas = (page: Page) => page.locator('.model canvas')
const box = (page: Page, name: string) => page.locator('.model').getByLabel(name)
const views = (page: Page) => Promise.all(['Facing', 'Down', 'Away'].map((name) => box(page, name).inputValue()))
const picture = (page: Page) => canvas(page).evaluate((c) => (c as HTMLCanvasElement).toDataURL())
const openModel = async (page: Page, id: string) => {
  await page.goto(projectPath(id, '3d-model'))
  await expect(box(page, 'Facing')).toBeVisible()
  // The boxes and the fonts change the room left for the picture, which is fitted again.
  await page.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
  })
}
async function type(page: Page, name: string, value: string) {
  await box(page, name).fill(value)
  await box(page, name).press('Enter')
}

// An island with a sink in a Countertop, on Flooring, all with a Finish or material.
const furnish = (request: APIRequestContext, id: string) => editProject(request, id, ({ proposedPlan: p }) => {
  const rectangle = (x: number, y: number, w: number, h: number) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }]
  p.cabinets.push({ ...p.cabinets[0], id: 'island', kind: 'island', position: { x: 3300, y: 1800 }, angle: 0, width: 960, depth: 400, finish: 'Painted navy blue' })
  p.countertops.push({ id: 'top', height: 576, material: 'Butcher block', points: rectangle(2800, 1580, 1000, 440) })
  p.fixtures.push({ id: 'sink', kind: 'sink', position: { x: 3300, y: 1800 }, angle: 0, width: 528, depth: 352, height: 160, elevation: 416 })
  p.flooring.push({ id: 'floor', material: 'Walnut', points: rectangle(1408, 352, 3840, 2928) })
})

test('three.js loads only when the 3D Model opens, and nothing comes from another site', async ({ page, projectId }) => {
  const asked: string[] = []
  page.on('request', (r) => asked.push(r.url()))
  const three = () => asked.filter((url) => /modelScene|deps\/three/.test(url))
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace > svg')).toBeVisible()
  expect(three()).toEqual([])
  await openScreen(page, '3D Model')
  await expect(page).toHaveURL(projectPath(projectId, '3d-model'))
  await expect(canvas(page)).toBeVisible()
  expect(three()).not.toEqual([])
  expect(asked.filter((url) => !/^(http:\/\/localhost:5173\/|data:|blob:)/.test(url))).toEqual([])
})

test('dragging and the wheel turn, move and zoom it, the boxes follow, and Reset view goes back', async ({ page, projectId }) => {
  await openModel(page, projectId)
  const start = await views(page)
  expect(start.slice(0, 2)).toEqual(['0', '35'])
  const first = await picture(page)
  const { x, y, width, height } = (await canvas(page).boundingBox())!
  const drag = async (button: 'left' | 'right', dx: number, dy: number) => {
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down({ button })
    await page.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 4 })
    await page.mouse.up({ button })
  }
  await drag('left', 60, 30) // it follows the pointer, so the camera goes to its left and looks right of the top
  const [facing, down, away] = await views(page)
  expect(Number(facing)).toBeGreaterThan(5)
  expect(Number(facing)).toBeLessThan(180)
  expect(Number(down)).toBeGreaterThan(35)
  expect(away).toBe(start[2])
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => parseFloat((await views(page))[2])).toBeLessThan(parseFloat(away))
  const turned = await views(page)
  const before = await picture(page)
  await drag('right', 50, 0)
  expect(await views(page)).toEqual(turned)
  expect(await picture(page)).not.toBe(before)
  await page.getByRole('button', { name: 'Reset view' }).click()
  expect(await views(page)).toEqual(start)
  expect(await picture(page)).toBe(first)
})

test('typing in the boxes turns it, and what they cannot use goes back', async ({ page, projectId }) => {
  await openModel(page, projectId)
  const first = await picture(page)
  await type(page, 'Facing', '-90')
  await type(page, 'Down', '20')
  await type(page, 'Away', "12'")
  expect(await views(page)).toEqual(['270', '20', '144"'])
  expect(await picture(page)).not.toBe(first)
  await type(page, 'Down', '120')
  await expect(box(page, 'Down')).toHaveValue('90') // straight down is as far as it goes
  await type(page, 'Down', '95')
  await expect(box(page, 'Down')).toHaveValue('90')
  await type(page, 'Away', 'far')
  await expect(box(page, 'Away')).toHaveValue('144"')
  await type(page, 'Facing', '')
  await expect(box(page, 'Facing')).toHaveValue('270')
})

test('a phone turns it with one finger, and zooms with two', async ({ page, projectId }) => {
  await openModel(page, projectId)
  const start = await views(page)
  const { x, y, width, height } = (await canvas(page).boundingBox())!
  const [cx, cy] = [x + width / 2, y + height / 2]
  const cdp = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...at: number[][]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: at.map(([x, y], id) => ({ x, y, id })) })
  await touch('touchStart', [cx, cy])
  for (const d of [10, 30, 60]) await touch('touchMove', [cx + d, cy])
  await touch('touchEnd')
  await expect.poll(async () => Number((await views(page))[0])).toBeGreaterThan(5)
  expect(Number((await views(page))[0])).toBeLessThan(180)
  expect((await views(page))[2]).toBe(start[2])
  await touch('touchStart', [cx - 20, cy], [cx + 20, cy])
  for (const d of [30, 50, 80]) await touch('touchMove', [cx - d, cy], [cx + d, cy])
  await touch('touchEnd')
  await expect.poll(async () => parseFloat((await views(page))[2])).toBeLessThan(parseFloat(start[2]))
  expect(await page.evaluate(() => [scrollX, scrollY])).toEqual([0, 0])
})

test('it shows the kitchen from the back too, and without its Appliances', async ({ page, projectId, request }) => {
  await furnish(request, projectId)
  await openModel(page, projectId)
  await type(page, 'Facing', '200')
  await page.evaluate(() => document.fonts.ready)
  await expect(canvas(page)).toHaveScreenshot('model-from-the-back.png')
  await box(page, 'Appliances').uncheck()
  await expect(canvas(page)).toHaveScreenshot('model-without-appliances.png')
  await box(page, 'Appliances').check()
  await expect(canvas(page)).toHaveScreenshot('model-from-the-back.png')
})

test('it draws the Fronts as set, glass and open shelves included', async ({ page, projectId, request }) => {
  await editProject(request, projectId, ({ proposedPlan: p }) => {
    const fronts = {
      drawers: [{ kind: 'drawer', height: 96 }, { kind: 'drawer', height: 196 }, { kind: 'drawer' }],
      hinged: [{ kind: 'false', height: 96 }, { kind: 'door', hinge: 'right' }],
      glass: [{ kind: 'doors', glass: true }],
      shelves: [{ kind: 'drawer', height: 96 }, { kind: 'shelf', height: 196 }, { kind: 'shelf' }],
    }
    for (const list of Object.values(p)) if (Array.isArray(list)) list.length = 0
    p.cabinets = Object.entries(fronts).map(([id, front], i) => ({ id, kind: 'base-cabinet', position: { x: i * 480, y: 0 }, angle: 0, width: 480, depth: 384, height: 552, elevation: 0, front }))
  })
  await openModel(page, projectId)
  await type(page, 'Down', '15')
  await expect(canvas(page)).toHaveScreenshot('model-fronts.png')
})

test('it says when no Ceiling Height is measured, and stops once one is', async ({ page, projectId, request }) => {
  const note = page.getByText("Ceiling Height not measured: Walls drawn 8' high")
  await openModel(page, projectId)
  await expect(note).toBeVisible()
  await note.getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'proposed'))
  await editProject(request, projectId, (p) => { for (const s of p.proposedPlan.spaces) s.ceilingHeight = 1728 })
  await openModel(page, projectId)
  await expect(note).toHaveCount(0)
})

test('an empty plan and a browser that cannot show 3D each get a message', async ({ page, projectId, request }) => {
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
      return kind.startsWith('webgl') ? null : Reflect.apply(real, this, [kind, ...rest])
    } as typeof real
  })
  await page.goto(projectPath(projectId, '3d-model'))
  await expect(page.getByText("This browser can't show 3D pictures.")).toBeVisible()
  await expect(canvas(page)).toHaveCount(0)
  await editProject(request, projectId, (p) => { for (const list of Object.values(p.proposedPlan)) if (Array.isArray(list)) list.length = 0 })
  await page.reload()
  const message = page.getByText('There is nothing to show yet')
  await expect(message).toBeVisible()
  await message.getByRole('link', { name: 'Proposed Plan' }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'proposed'))
})

test('leaving frees what the browser drew it with', async ({ page, projectId }) => {
  await page.addInitScript(() => {
    const made: WebGL2RenderingContext[] = []
    Object.assign(window, { made })
    const real = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: unknown[]) {
      const context = Reflect.apply(real, this, args)
      if (context instanceof WebGL2RenderingContext && !made.includes(context)) made.push(context)
      return context
    } as typeof real
  })
  const lost = () => page.evaluate(() => (window as unknown as { made: WebGL2RenderingContext[] }).made.map((c) => c.isContextLost()))
  await openModel(page, projectId)
  expect((await lost()).at(-1)).toBe(false)
  await openScreen(page, 'Tasks')
  await expect(canvas(page)).toHaveCount(0)
  await expect.poll(async () => (await lost()).every(Boolean)).toBe(true)
})

test('it prints as it is on screen, on one landscape page', async ({ page, projectId, request }) => {
  await page.setViewportSize({ width: 960, height: 720 }) // 10in by 7.5in, inside the margins
  await furnish(request, projectId)
  await openModel(page, projectId)
  await type(page, 'Facing', '30')
  const pdf = (await page.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1')
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1)
  expect(pdf).toMatch(/\/MediaBox\s*\[0 0 792 612\]/)
  expect((await views(page))[0]).toBe('30')
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('header h1')).toBeVisible()
  for (const hidden of [box(page, 'Facing'), box(page, 'Appliances'), page.getByText('Ceiling Height not measured'), page.getByRole('button', { name: 'Reset view' })]) await expect(hidden).toBeHidden()
  await expect(page).toHaveScreenshot()
})
