import { readFileSync } from 'node:fs'
import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { deleteProject, editProject, openScreen, OVEN_FRONT, projectPath, test } from './fixtures'

test.describe.configure({ timeout: 60_000 })

const canvas = (page: Page) => page.locator('.model canvas')
const box = (page: Page, name: string) => page.locator('.model').getByLabel(name)
const views = (page: Page) => Promise.all(['Facing', 'Down', 'Away'].map((name) => box(page, name).inputValue()))
const picture = (page: Page) => canvas(page).evaluate((c) => (c as HTMLCanvasElement).toDataURL())
const openModel = async (page: Page, id: string) => {
  await page.goto(projectPath(id, '3d-model'))
  await expect(box(page, 'Facing')).toBeVisible({ timeout: 20_000 }) // slow to draw without a graphics chip, with other tests running beside it
  // The boxes and the fonts change the room left for the picture, which is fitted again.
  await page.evaluate(async () => {
    await document.fonts.ready
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
  })
}
// Opens it once more, fitted again rather than as it was left.
const reopenFitted = async (page: Page, id: string) => {
  await openModel(page, id)
  await page.getByRole('button', { name: 'Reset view' }).click()
}
const line = (page: Page) => page.locator('.model').getByRole('status')
const still = (page: Page) => page.emulateMedia({ reducedMotion: 'reduce' })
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

test('three.js loads only when the 3D Model opens, and nothing comes from another site', async ({ page, projectId, baseURL }) => {
  const asked: string[] = []
  page.on('request', (r) => asked.push(r.url()))
  const three = () => asked.filter((url) => url.includes('modelScene'))
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace > svg')).toBeVisible()
  expect(three()).toEqual([])
  await openScreen(page, '3D Model')
  await expect(page).toHaveURL(projectPath(projectId, '3d-model'))
  await expect(canvas(page)).toBeVisible()
  expect(three()).not.toEqual([])
  expect(asked.filter((url) => ![baseURL!, 'data:', 'blob:'].some((from) => url.startsWith(from)))).toEqual([])
})

test('dragging and the wheel turn, move and zoom it, the boxes follow, and Reset view goes back', async ({ page, projectId }) => {
  await openModel(page, projectId)
  const start = await views(page)
  expect(start.slice(0, 2)).toEqual(['0', '35'])
  const first = await picture(page)
  await drag(page, 'left', 60, 30) // it follows the pointer, so the camera goes to its left and looks right of the top
  const [facing, down, away] = await views(page)
  expect(Number(facing)).toBeGreaterThan(5)
  expect(Number(facing)).toBeLessThan(180)
  expect(Number(down)).toBeGreaterThan(35)
  expect(away).toBe(start[2])
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => parseFloat((await views(page))[2])).toBeLessThan(parseFloat(away))
  const turned = await views(page)
  const before = await picture(page)
  await drag(page, 'right', 50, 0)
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

// Presses on the middle of the model and drags from there.
async function drag(page: Page, button: 'left' | 'right', dx: number, dy: number) {
  const { x, y, width, height } = (await canvas(page).boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down({ button })
  await page.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 4 })
  await page.mouse.up({ button })
}
// Gives the model so many times the room, and waits until it is drawn in it.
async function resize(page: Page, by: number) {
  const { width, height } = page.viewportSize()!
  const was = await canvas(page).evaluate((c: HTMLCanvasElement) => c.height)
  await page.setViewportSize({ width: Math.round(width * by), height: Math.round(height * by) })
  await expect.poll(() => canvas(page).evaluate((c: HTMLCanvasElement) => c.height)).not.toBe(was)
}

test('it opens as it was left, for each Project apart, after leaving, a reload and an edit to the plan', async ({ page, projectId, request }) => {
  await openModel(page, projectId)
  const fitted = await picture(page)
  await drag(page, 'left', 60, 30)
  await drag(page, 'right', 40, 20)
  const away = (await views(page))[2]
  await page.mouse.wheel(0, -300)
  await expect.poll(async () => (await views(page))[2]).not.toBe(away)
  for (const name of ['Appliances', 'Lights']) await box(page, name).uncheck()
  await box(page, 'Hide walls').check()
  const [left, seen] = [await views(page), await picture(page)]
  const same = async () => {
    expect(await views(page)).toEqual(left)
    for (const name of ['Appliances', 'Lights']) await expect(box(page, name)).not.toBeChecked()
    await expect(box(page, 'Hide walls')).toBeChecked()
    await expect.poll(() => picture(page)).toBe(seen)
  }
  await openScreen(page, 'Tasks')
  await expect(canvas(page)).toHaveCount(0)
  await openScreen(page, '3D Model')
  await expect(box(page, 'Facing')).toBeVisible()
  await same()
  await openModel(page, projectId)
  await same()

  // Another Project, here a copy of it, starts fitted and is left at a view of its own.
  await page.goto('/')
  const copied = page.waitForResponse((r) => r.request().method() === 'PUT')
  const row = page.getByRole('row').filter({ has: page.locator(`a[href="${projectPath(projectId, 'overview')}"]`) })
  await row.getByRole('button', { name: 'Duplicate' }).click()
  const copy = (await copied).url().split('/').at(-1)!.split('?')[0]
  try {
    await openModel(page, copy)
    for (const name of ['Appliances', 'Lights']) await expect(box(page, name)).toBeChecked()
    await expect(box(page, 'Hide walls')).not.toBeChecked()
    expect(await picture(page)).toBe(fitted)
    await type(page, 'Facing', '200')
    await openModel(page, projectId)
    await same()
    await openModel(page, copy)
    expect((await views(page))[0]).toBe('200')
  } finally {
    await page.goto('about:blank')
    await deleteProject(request, copy)
  }

  // Something far off would have a fitted model further away.
  await editProject(request, projectId, ({ proposedPlan: p }) => { p.cabinets.push({ ...p.cabinets[0], id: 'far', position: { x: 12000, y: 9000 } }) })
  await openModel(page, projectId)
  expect(await views(page)).toEqual(left)
  await page.getByRole('button', { name: 'Reset view' }).click()
  expect(parseFloat((await views(page))[2])).toBeGreaterThan(parseFloat(left[2]))
})

test('a view typed in is remembered and stays as the window changes size, until Reset view forgets it', async ({ page, projectId }) => {
  await openModel(page, projectId)
  const start = await views(page)
  await type(page, 'Facing', '-90')
  await type(page, 'Down', '20')
  await type(page, 'Away', "12'")
  await box(page, 'Lights').uncheck()
  await openModel(page, projectId)
  expect(await views(page)).toEqual(['270', '20', '144"'])
  await resize(page, 0.8)
  expect(await views(page)).toEqual(['270', '20', '144"'])
  await resize(page, 1.25)
  await page.getByRole('button', { name: 'Reset view' }).click()
  expect(await views(page)).toEqual(start)
  await openModel(page, projectId)
  expect(await views(page)).toEqual(start)
  await expect(box(page, 'Lights')).not.toBeChecked()
  await expect(box(page, 'Appliances')).toBeChecked()
  await resize(page, 0.8)
  await expect.poll(() => views(page)).not.toEqual(start)
})

test('a click with either button, a wheel turned sideways, or typing where it is already, remembers no view: the model stays fitted', async ({ page, projectId }) => {
  await still(page)
  await openModel(page, projectId)
  const start = await views(page)
  const { x, y, width, height } = (await canvas(page).boundingBox())!
  const fits = async () => {
    await resize(page, 0.8)
    await expect.poll(() => views(page)).not.toEqual(start)
    await resize(page, 1.25)
    await expect.poll(() => views(page)).toEqual(start)
  }
  for (const button of ['left', 'right'] as const) {
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down({ button })
    await page.mouse.move(x + width / 2 + 3, y + height / 2) // the hand shakes a little
    await page.mouse.up({ button })
    await fits()
  }
  await expect(line(page)).not.toHaveText('Click a door to open it, or any item for its size.')
  await canvas(page).evaluate((c) => c.addEventListener('wheel', () => (c.dataset.wheeled = 'yes')))
  await page.mouse.wheel(100, 0)
  await expect(canvas(page)).toHaveAttribute('data-wheeled', 'yes')
  await type(page, 'Facing', '360') // where it is already
  await expect(box(page, 'Facing')).toHaveValue('0')
  await openModel(page, projectId)
  expect(await views(page)).toEqual(start)
  await fits()
  // After a view is remembered, a click leaves it as it is.
  await drag(page, 'left', 61, 33)
  const left = await picture(page)
  for (let i = 0; i < 2; i++) { // the second closes what the first opens
    await page.mouse.move(x + width / 2, y + height / 2)
    await page.mouse.down()
    await page.mouse.move(x + width / 2 + 3, y + height / 2)
    await page.mouse.up()
  }
  await openModel(page, projectId)
  expect(await picture(page)).toBe(left)
})

test('a Project deleted and imported again starts fitted', async ({ page, projectId, request }) => {
  const rows: { project: { id: string; name: string } }[] = await (await request.get('/api/projects')).json()
  const project = { ...rows.find((r) => r.project.id === projectId)!.project, name: `Again ${projectId}` }
  await openModel(page, projectId)
  const start = await views(page)
  await type(page, 'Facing', '40')
  await page.goto('about:blank')
  await deleteProject(request, projectId)
  await page.goto('/')
  await page.getByLabel('Import JSON…').setInputFiles({ name: 'again.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(project)) })
  await page.getByRole('link', { name: project.name }).click()
  await expect(page).toHaveURL(projectPath(projectId, 'overview')) // under the id it had
  await openScreen(page, '3D Model')
  await expect(box(page, 'Facing')).toBeVisible({ timeout: 20_000 })
  await expect.poll(() => views(page)).toEqual(start)
})

for (const storage of ['blocked', 'damaged'] as const)
  test(`with what is stored ${storage}, it opens fitted`, async ({ page, projectId }) => {
    await openModel(page, projectId)
    const start = await views(page)
    await type(page, 'Facing', '40')
    await box(page, 'Lights').uncheck()
    await page.addInitScript((blocked) => {
      if (blocked) Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied', 'SecurityError') } })
      else for (const key of Object.keys(localStorage)) localStorage.setItem(key, '{"camera":{"position":{"x":null}}')
    }, storage === 'blocked')
    await openModel(page, projectId)
    expect(await views(page)).toEqual(start)
    await expect(box(page, 'Lights')).toBeChecked()
    await type(page, 'Facing', '40')
    await box(page, 'Lights').uncheck()
    await page.getByRole('button', { name: 'Reset view' }).click()
    expect(await views(page)).toEqual(start)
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
  const left = await picture(page)
  await openModel(page, projectId)
  expect(await picture(page)).toBe(left)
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

// Only these items, all standing level along the page and facing down it, in inches. `x` and `y` are an item's middle.
type Item = { kind: string; x: number; y?: number; w: number; d: number; h: number; up?: number; front?: object[]; finish?: string; insideFinish?: string }
const stand = (request: APIRequestContext, id: string, items: Record<string, Item>, more: (p: { walls: object[]; openings: object[] }) => void = () => {}) =>
  editProject(request, id, ({ proposedPlan: p }) => {
    for (const list of Object.values(p)) if (Array.isArray(list)) list.length = 0
    for (const [id, { kind, x, y = 0, w, d, h, up = 0, ...rest }] of Object.entries(items)) {
      const list = /cabinet/.test(kind) ? p.cabinets : p.appliances
      list.push({ id, kind, position: { x: x * 16, y: y * 16 }, angle: 0, width: w * 16, depth: d * 16, height: h * 16, elevation: up * 16, ...rest })
    }
    more(p)
  })
// Looks level at the model, and tells where on the screen a place is, in inches from its middle: right, up and nearer.
async function level(page: Page) {
  await type(page, 'Down', '0')
  const away = parseFloat((await views(page))[2])
  return async (right: number, up: number, near: number) => {
    const { x, y, width, height } = (await canvas(page).boundingBox())!
    const scale = height / 2 / Math.tan(Math.PI / 8) / (away - near)
    return [x + width / 2 + right * scale, y + height / 2 - up * scale] as const
  }
}

test('a click opens each kind of door and drawer, another closes it, and it tells its name and size', async ({ page, projectId, request }) => {
  await still(page)
  // 156" by 36" by 84", its middle at 66" along and 42" up.
  await stand(request, projectId, {
    drawers: { kind: 'base-cabinet', x: 0, w: 24, d: 24, h: 36, front: [{ kind: 'drawer', height: 96 }, { kind: 'door', hinge: 'right' }] },
    plain: { kind: 'base-cabinet', x: 24, w: 24, d: 24, h: 36, front: [{ kind: 'false', height: 288 }, { kind: 'shelf' }] },
    pair: { kind: 'wall-cabinet', x: 12, w: 36, d: 24, h: 30, up: 54 },
    range: { kind: 'range', x: 51, w: 30, d: 24, h: 36 },
    microwave: { kind: 'microwave', x: 51, w: 30, d: 24, h: 17, up: 60 },
    dishwasher: { kind: 'dishwasher', x: 78, w: 24, d: 24, h: 34 },
    oven: { kind: 'wall-oven', x: 105, w: 30, d: 24, h: 50, up: 20 },
    fridge: { kind: 'fridge', x: 138, w: 36, d: 24, h: 70 },
  })
  await openModel(page, projectId)
  await expect(line(page)).toHaveText('Click a door to open it, or any item for its size.')
  const shut = await picture(page)
  const at = await level(page)
  const click = async (x: number, up: number) => page.mouse.click(...(await at(x - 72, up - 42, 12)))
  const first = await picture(page)
  for (const [x, up, says, opens] of [
    [24, 30, 'Base: 24" wide, 24" deep, 36" high', false], // the false front
    [24, 10, 'Base: 24" wide, 24" deep, 36" high', false], // the open shelf
    [0, 33, 'Base: 24" wide, 24" deep, 36" high', true],
    [0, 15, 'Base: 24" wide, 24" deep, 36" high', true],
    [3, 70, 'Wall: 36" wide, 24" deep, 30" high', true],
    [21, 70, 'Wall: 36" wide, 24" deep, 30" high', true],
    [51, 20, 'Range: 30" wide, 24" deep, 36" high', true],
    [46, 68, 'Microwave: 30" wide, 24" deep, 17" high', true],
    [78, 15, 'Dishwasher: 24" wide, 24" deep, 34" high', true],
    [105, 40, 'Wall oven: 30" wide, 24" deep, 50" high', true],
    [130, 50, 'Fridge: 36" wide, 24" deep, 70" high', true], // each of its French doors
    [146, 50, 'Fridge: 36" wide, 24" deep, 70" high', true],
    [138, 10, 'Fridge: 36" wide, 24" deep, 70" high', true],
  ] as const) {
    const before = await picture(page)
    await click(x, up)
    await expect(line(page)).toHaveText(says)
    expect((await picture(page)) !== before, `${says} at ${x}", ${up}" up`).toBe(opens)
  }
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(canvas(page)).toHaveScreenshot('model-opened.png')
  // Paper gets them open too.
  const onPaper = await page.evaluate(() => {
    const c = document.querySelector<HTMLCanvasElement>('.model canvas')!
    const before = c.toDataURL()
    window.dispatchEvent(new Event('beforeprint'))
    window.dispatchEvent(new Event('afterprint'))
    return c.toDataURL() === before
  })
  expect(onPaper).toBe(true)
  await reopenFitted(page, projectId) // leaving closes them
  expect(await picture(page)).toBe(shut)
  await level(page)
  // A drawer comes straight out, so it is still where it was clicked.
  await click(0, 33)
  expect(await picture(page)).not.toBe(first)
  await click(0, 33)
  expect(await picture(page)).toBe(first)
  const { x, y } = (await canvas(page).boundingBox())!
  await page.mouse.click(x + 5, y + 5) // past everything
  await expect(line(page)).toHaveText('Click a door to open it, or any item for its size.')
})

test('an Oven opening is a dark hole that stays shut, and an oven set into one covers it and opens', async ({ page, projectId, request }) => {
  await still(page)
  // 69" by 24" by 93", its middle at 18" along.
  await stand(request, projectId, {
    empty: { kind: 'tall-cabinet', x: 0, w: 33, d: 24, h: 93, front: OVEN_FRONT },
    fitted: { kind: 'tall-cabinet', x: 36, w: 33, d: 24, h: 93, front: OVEN_FRONT },
    oven: { kind: 'wall-oven', x: 36, w: 30, d: 24, h: 29.5, up: 35.5 },
  })
  await openModel(page, projectId)
  await expect(canvas(page)).toHaveScreenshot('model-ovens.png')
  const at = await level(page)
  const click = async (x: number, up: number) => {
    const before = await picture(page)
    await page.mouse.click(...(await at(x - 18, up - 46.5, 12)))
    return (await picture(page)) !== before
  }
  expect(await click(0, 50)).toBe(false)
  await expect(line(page)).toHaveText('Tall: 33" wide, 24" deep, 93" high')
  expect(await click(36, 50)).toBe(true)
  await expect(line(page)).toHaveText('Wall oven: 30" wide, 24" deep, 29 1/2" high')
  for (const x of [-8, 8]) expect(await click(x, 75), `the door at ${x}"`).toBe(true)
  for (const up of [31, 22, 10]) expect(await click(0, up), `the drawer ${up}" up`).toBe(true)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect(canvas(page)).toHaveScreenshot('model-ovens-opened-dark.png')
})

test('roll-out trays slide out only once every door in front of them is open, and in before one closes', async ({ page, projectId, request }) => {
  await still(page)
  const front = (trays: number) => [{ kind: 'drawer', height: 96 }, { kind: 'doors', trays }]
  // 126" by 24" by 36", its middle at 45" along. The low one's trays are lower; the last has a sink in it, which leaves only the lowest.
  await stand(request, projectId, {
    pair: { kind: 'base-cabinet', x: 0, w: 36, d: 24, h: 36, front: front(2) },
    narrow: { kind: 'base-cabinet', x: 34.5, w: 9, d: 24, h: 36, front: [{ kind: 'door', trays: 3 }] },
    low: { kind: 'base-cabinet', x: 60, w: 24, d: 24, h: 16, front: [{ kind: 'door', trays: 3 }] },
    under: { kind: 'base-cabinet', x: 94.5, w: 27, d: 24, h: 36, front: [{ kind: 'false', height: 96 }, { kind: 'doors', trays: 3 }] },
  })
  await editProject(request, projectId, ({ proposedPlan: p }) => p.fixtures.push({ id: 'sink', kind: 'sink', position: { x: 94.5 * 16, y: 0 }, angle: 0, width: 352, depth: 288, height: 288, elevation: 288 }))
  await openModel(page, projectId)
  const at = await level(page)
  const click = async (x: number, up: number, near = 12) => {
    const before = await picture(page)
    await page.mouse.click(...(await at(x - 45, up - 18, near)))
    return (await picture(page)) !== before
  }
  const shut = await picture(page)
  // The lower tray is from 10" to 13 1/2" off the floor, and its front 10" out from the middle.
  const tray = () => click(-4, 11.5, 10)
  const leftDoor = [-9, 20] as const
  expect(await click(...leftDoor)).toBe(true)
  expect(await tray()).toBe(false) // the other door is shut
  await expect(line(page)).toHaveText('Base: 36" wide, 24" deep, 36" high')
  expect(await click(9, 20)).toBe(true)
  const open = await picture(page)
  expect(await tray()).toBe(true)
  expect(await tray()).toBe(true)
  expect(await picture(page)).toBe(open)
  expect(await tray()).toBe(true)
  for (const x of [34.5, 60, 88, 101]) expect(await click(x, 9), `the door at ${x}"`).toBe(true)
  await expect(canvas(page)).toHaveScreenshot('model-trays.png')
  await reopenFitted(page, projectId)
  await level(page)
  expect(await picture(page)).toBe(shut)
  await click(...leftDoor)
  const left = await picture(page)
  await click(9, 20)
  await tray()
  // The right door, open: its inner side is seen past the end of the Cabinet, over the other one.
  expect(await click(20, 24, 21)).toBe(true)
  expect(await picture(page)).toBe(left) // its tray went in
})

test('a pantry has the shelves set for it behind its upper doors, and trays behind the lower', async ({ page, projectId, request }) => {
  await still(page)
  const tall = (x: number, shelves?: number) => ({ kind: 'tall-cabinet', x, w: 30, d: 24, h: 93, front: [{ kind: 'doors', height: 624, ...(shelves !== undefined && { shelves }) }, { kind: 'doors', trays: 4 }] })
  // 126" by 24" by 93", its middle at 48" along: 3 shelves, none, and as many as it draws by itself.
  await stand(request, projectId, { pantry: tall(0, 3), none: tall(48, 0), automatic: tall(96) })
  await openModel(page, projectId)
  const at = await level(page)
  for (const x of [0, 48, 96]) for (const [side, up] of [[-7, 75], [7, 75], [-7, 30], [7, 30]]) {
    const before = await picture(page)
    await page.mouse.click(...(await at(x + side - 48, up - 46.5, 12)))
    expect(await picture(page), `the door at ${x + side}", ${up}" up`).not.toBe(before)
  }
  await expect(canvas(page)).toHaveScreenshot('model-pantry.png')
})

test('the inside of a Cabinet is in its Inside finish, or natural wood, and all else in its Finish, shut and open', async ({ page, projectId, request }) => {
  await still(page)
  const base = (x: number, w: number, front: object[], more: object = {}) => ({ kind: 'base-cabinet', x, w, d: 24, h: 36, front, finish: 'white', insideFinish: 'maple', ...more })
  // 153" by 24" by 36", its middle at 64.5" along. The narrow and low ones are as thin as boards get; the sink is over the last, which has no top.
  await stand(request, projectId, {
    drawers: base(0, 24, [{ kind: 'drawer', height: 192 }, { kind: 'drawer' }]),
    trays: base(24, 24, [{ kind: 'false', height: 96 }, { kind: 'door', trays: 2 }]),
    open: base(48, 24, [{ kind: 'shelf', height: 256 }, { kind: 'shelf' }], { insideFinish: 'painted navy' }),
    glass: base(72, 24, [{ kind: 'door', glass: true }], { insideFinish: undefined }),
    narrow: base(88.5, 9, [{ kind: 'door' }]),
    low: base(102, 18, [{ kind: 'door' }], { h: 12 }),
    under: base(126, 30, [{ kind: 'doors' }]),
  })
  await editProject(request, projectId, ({ proposedPlan: p }) => p.fixtures.push({ id: 'sink', kind: 'sink', position: { x: 126 * 16, y: 0 }, angle: 0, width: 352, depth: 288, height: 144, elevation: 432 }))
  await openModel(page, projectId)
  await expect(canvas(page)).toHaveScreenshot('model-inside-shut.png')
  const at = await level(page)
  for (const [x, up] of [[0, 30], [24, 18], [72, 18], [88.5, 18], [102, 8], [119, 18], [133, 18]]) {
    const before = await picture(page)
    await page.mouse.click(...(await at(x - 64.5, up - 18, 12)))
    expect(await picture(page), `what is at ${x}", ${up}" up`).not.toBe(before)
  }
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(canvas(page)).toHaveScreenshot('model-inside-open.png')
})

// A Wall 300" long with one of every Appliance and Fixture, a Molding, an End Panel, and Utility Points in front of it.
const showroom = (request: APIRequestContext, id: string) => editProject(request, id, ({ proposedPlan: p }) => {
  for (const list of Object.values(p)) if (Array.isArray(list)) list.length = 0
  p.walls.push({ id: 'w', start: { x: 0, y: 0 }, length: 4800, angle: 0, thickness: 72, loadBearing: false })
  const against = (id: string, kind: string, x: number, w: number, d: number, h: number, up = 0, more = {}) => ({ id, kind, position: { x: x * 16, y: 36 + d * 8 }, angle: 0, width: w * 16, depth: d * 16, height: h * 16, elevation: up * 16, ...more })
  p.cabinets.push(
    against('upper', 'wall-cabinet', 60, 40, 12, 30, 54), against('crown', 'crown-molding', 60, 40, 3, 3, 84, { position: { x: 960, y: 252 }, returnRight: 192 }),
    against('base', 'base-cabinet', 60, 40, 24, 34.5), against('panel', 'base-end-panel', 80.5, 0.75, 24, 34.5), against('under', 'base-cabinet', 170, 30, 24, 34.5),
  )
  p.appliances.push(
    against('range', 'range', 100, 30, 26, 36, 0, { finish: 'Black' }), against('hood', 'hood', 100, 30, 20, 18, 60), against('dishwasher', 'dishwasher', 130, 24, 24, 34), against('microwave', 'microwave', 130, 24, 15, 17, 60),
    against('cooktop', 'cooktop', 170, 30, 21, 4, 34.5), against('oven', 'wall-oven', 205, 30, 24, 50, 20), against('fridge', 'fridge', 240, 36, 30, 70), against('narrow', 'fridge', 275, 28, 28, 66),
  )
  p.fixtures.push(against('sink', 'sink', 60, 33, 22, 9, 27), against('faucet', 'faucet', 60, 2, 8, 14, 36, { finish: 'Brass' }))
  for (const [kind, x, y, height] of [['outlet', 30, 4, 44], ['switch', 20, 4, 48], ['hvac-register', 20, 30, 0], ['light', 60, 26, 96], ['light', 150, 26, 96], ['drain', 60, 4, 18], ['gas', 100, 40, 6]] as const)
    p.utilityPoints.push({ id: `${kind}${x}`, kind, position: { x: x * 16, y: y * 16 }, height: height * 16 })
})

test('it shows every Appliance and Fixture, Moldings, outlets, switches, registers and lights, which can be hidden', async ({ page, projectId, request }) => {
  await showroom(request, projectId)
  await openModel(page, projectId)
  await type(page, 'Down', '20')
  await expect(canvas(page)).toHaveScreenshot('model-details.png')
  const lit = await picture(page)
  await box(page, 'Lights').uncheck()
  const dark = await picture(page)
  expect(dark).not.toBe(lit)
  await box(page, 'Lights').check()
  expect(await picture(page)).toBe(lit)
  await editProject(request, projectId, ({ proposedPlan: p }) => { p.utilityPoints = p.utilityPoints.filter((u: { kind: string }) => u.kind !== 'light') })
  await reopenFitted(page, projectId)
  await type(page, 'Down', '20')
  expect(await picture(page)).toBe(dark) // only they went, and the rest is no darker
})

test('outlets, switches and registers on a hidden Wall hide with it, and one clicked tells its height', async ({ page, projectId, request }) => {
  const room = (points: object[]) => stand(request, projectId, {}, (p) => {
    const corners = [[0, 0], [120, 0], [120, 120], [0, 120]].map(([x, y]) => ({ x: x * 16, y: y * 16 }))
    corners.forEach((start, i) => p.walls.push({ id: `w${i}`, start, length: 1920, angle: i * 90, thickness: 72, loadBearing: false }))
    ;(p as unknown as { utilityPoints: object[] }).utilityPoints.push(...points)
  })
  const points = [['outlet', 60, 48], ['switch', 40, 48], ['hvac-register', 80, 48]].map(([kind, x, height]) => ({ id: kind, kind, position: { x: Number(x) * 16, y: 48 }, height: Number(height) * 16 })) // on the top Wall
  await room(points)
  await openModel(page, projectId)
  const seen = await picture(page)
  const at = await level(page)
  await page.mouse.click(...(await at(0, 0, -57.5)))
  await expect(line(page)).toHaveText('Outlet: 48" off the floor')
  await type(page, 'Facing', '180')
  const behind = await picture(page)
  await room([])
  await reopenFitted(page, projectId)
  expect(await picture(page)).not.toBe(seen)
  await level(page)
  await type(page, 'Facing', '180')
  expect(await picture(page)).toBe(behind)
})

test('an exhaust vent shows on a Wall and in the ceiling, and one clicked tells its height', async ({ page, projectId, request }) => {
  const room = (height?: number, y = 48) => stand(request, projectId, {}, (p) => {
    const corners = [[0, 0], [120, 0], [120, 120], [0, 120]].map(([x, y]) => ({ x: x * 16, y: y * 16 }))
    corners.forEach((start, i) => p.walls.push({ id: `w${i}`, start, length: 1920, angle: i * 90, thickness: 72, loadBearing: false }))
    if (height) (p as unknown as { utilityPoints: object[] }).utilityPoints.push({ id: 'vent', kind: 'exhaust-vent', position: { x: 960, y }, height: height * 16 })
  })
  const seen = async (down: string) => {
    await reopenFitted(page, projectId)
    await type(page, 'Down', down)
    return picture(page)
  }
  await room()
  const [bare, below] = [await seen('0'), await seen('-30')]
  await room(48)
  expect(await seen('0')).not.toBe(bare)
  const at = await level(page)
  await page.mouse.click(...(await at(0, 0, -57.5)))
  await expect(line(page)).toHaveText('Exhaust vent: 48" off the floor')
  await room(96, 960)
  expect(await seen('-30')).not.toBe(below)
})

test('it opens every Door Type, and none by a drag', async ({ page, projectId, request }) => {
  await still(page)
  const types = ['swing', 'double-swing', 'saloon', 'pocket', 'barn']
  await stand(request, projectId, {}, (p) => {
    p.walls.push({ id: 'w', start: { x: 0, y: 0 }, length: 480 * 16, angle: 0, thickness: 72, loadBearing: false })
    types.forEach((doorType, i) => p.openings.push({ id: doorType, kind: 'door', wallId: 'w', doorType, hinge: 'start', side: 1, offset: (48 + i * 90) * 16, width: 32 * 16, height: 80 * 16, sillHeight: 0 }))
  })
  await openModel(page, projectId)
  const at = await level(page)
  const places = await Promise.all(types.flatMap((_, i) => (i === 1 || i === 2 ? [56, 72] : [64]).map((x) => at(x + i * 90 - 240, -20, 0)))) // each leaf of a pair
  const first = await picture(page)
  const [x, y] = places[0]
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x + 40, y, { steps: 4 })
  await page.mouse.move(x, y, { steps: 4 }) // back to where it began
  await page.mouse.up()
  await expect(line(page)).toHaveText('Click a door to open it, or any item for its size.')
  await page.getByRole('button', { name: 'Reset view' }).click()
  await type(page, 'Down', '0')
  expect(await picture(page)).toBe(first)
  for (const place of places) {
    const before = await picture(page)
    // A hand that shakes a little still clicks, and doesn't turn the model.
    await page.mouse.move(...place)
    await page.mouse.down()
    await page.mouse.move(place[0] + 3, place[1])
    await page.mouse.up()
    await expect(line(page)).toHaveText('Door: 32" wide, 80" high')
    expect((await views(page))[0]).toBe('0')
    expect(await picture(page)).not.toBe(before)
  }
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(canvas(page)).toHaveScreenshot('model-doors-opened.png')
})

test('a click goes past a hidden Wall and hidden Appliances to what is seen', async ({ page, projectId, request }) => {
  await still(page)
  await stand(request, projectId, { dishwasher: { kind: 'dishwasher', x: 60, y: 60, w: 24, d: 24, h: 34 }, cabinet: { kind: 'base-cabinet', x: 60, y: 30, w: 24, d: 24, h: 34 } }, (p) => {
    const corners = [[0, 0], [120, 0], [120, 120], [0, 120]].map(([x, y]) => ({ x: x * 16, y: y * 16 }))
    corners.forEach((start, i) => p.walls.push({ id: `w${i}`, start, length: 1920, angle: i * 90, thickness: 72, loadBearing: false }))
    p.openings.push({ id: 'door', kind: 'door', wallId: 'w2', doorType: 'swing', hinge: 'start', side: 1, offset: 44 * 16, width: 32 * 16, height: 80 * 16, sillHeight: 0 }) // in front of them
  })
  await openModel(page, projectId)
  const place = await (await level(page))(0, 15 - 48, 12)
  await page.mouse.click(...place)
  await expect(line(page)).toHaveText('Dishwasher: 24" wide, 24" deep, 34" high')
  await box(page, 'Appliances').uncheck()
  const before = await picture(page)
  await page.mouse.click(...place)
  await expect(line(page)).toHaveText('Base: 24" wide, 24" deep, 34" high')
  expect(await picture(page)).not.toBe(before)
})

test('Hide walls hides every Wall and what is on it from any side, until unticked', async ({ page, projectId, request }) => {
  await still(page)
  // Two Cabinets as high as the Walls stand outside the room, so the model is as big without it. The Walls have heights, or a line saying they don't would shrink the picture.
  const room = (walls: boolean) => stand(request, projectId, {
    behind: { kind: 'base-cabinet', x: 60, y: -30, w: 24, d: 24, h: 96 }, before: { kind: 'base-cabinet', x: 100, y: 150, w: 24, d: 24, h: 96 }, fridge: { kind: 'fridge', x: -30, y: 60, w: 30, d: 30, h: 70 }, dishwasher: { kind: 'dishwasher', x: 150, y: 60, w: 24, d: 24, h: 34 },
  }, (p) => {
    if (!walls) return
    const corners = [[0, 0], [120, 0], [120, 120], [0, 120]].map(([x, y]) => ({ x: x * 16, y: y * 16 }))
    corners.forEach((start, i) => p.walls.push({ id: `w${i}`, start, length: 1920, angle: i * 90, thickness: 72, height: 1536, loadBearing: false }))
    p.openings.push({ id: 'door', kind: 'door', wallId: 'w0', doorType: 'swing', hinge: 'start', side: 1, offset: 44 * 16, width: 32 * 16, height: 80 * 16, sillHeight: 0 })
    ;(p as unknown as { utilityPoints: object[] }).utilityPoints.push({ id: 'outlet', kind: 'outlet', position: { x: 20 * 16, y: 48 }, height: 768 })
  })
  const round = async () => {
    const seen: string[] = []
    for (const facing of ['0', '90', '180', '270']) {
      await type(page, 'Facing', facing)
      seen.push(await picture(page))
    }
    return seen
  }
  await room(false)
  await openModel(page, projectId)
  const start = await views(page)
  const bare = await round()

  await room(true)
  await reopenFitted(page, projectId)
  expect(await views(page)).toEqual(start)
  const hide = box(page, 'Hide walls')
  await expect(hide).not.toBeChecked()
  const usual = await round()
  usual.forEach((seen, i) => expect(seen).not.toBe(bare[i]))
  await type(page, 'Facing', '0')
  await hide.check()
  expect(await round()).toEqual(bare)
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(hide).toBeChecked()
  expect(await picture(page)).toBe(bare[0])
  await hide.uncheck()
  expect(await round()).toEqual(usual)

  // A click goes past the hidden door to the Cabinet behind it.
  await page.getByRole('button', { name: 'Reset view' }).click()
  const place = await (await level(page))(0, 40 - 48, -75)
  await page.mouse.click(...place)
  await expect(line(page)).toHaveText('Door: 32" wide, 80" high')
  await hide.check()
  await page.mouse.click(...place)
  await expect(line(page)).toHaveText('Base: 24" wide, 24" deep, 96" high')
})

test('Cabinets and Appliances cast soft shadows, which go with what is hidden and come back with it', async ({ page, projectId, request }) => {
  await still(page)
  // The Cabinets at the ends are the largest things, so the model is as big without the fridge.
  const room = (fridge: boolean) => stand(request, projectId, {
    left: { kind: 'base-cabinet', x: -80, y: 20, w: 24, d: 60, h: 96 }, right: { kind: 'base-cabinet', x: 200, y: 20, w: 24, d: 60, h: 96 }, upper: { kind: 'wall-cabinet', x: 100, y: 9, w: 30, d: 12, h: 30, up: 54 },
    ...(fridge && { fridge: { kind: 'fridge', x: 30, y: 18, w: 30, d: 30, h: 70 } }),
  }, (p) => p.walls.push({ id: 'w', start: { x: -1600, y: 0 }, length: 5120, angle: 0, thickness: 72, height: 1536, loadBearing: false }))
  // How bright the Wall is at a place, in inches as `level` has them.
  const wall = async (at: Awaited<ReturnType<typeof level>>, x: number, up: number) => {
    const [px, py] = await at(x - 60, up - 48, -20)
    return canvas(page).evaluate((c, [px, py]) => {
      const { left, top, width, height } = c.getBoundingClientRect()
      const copy = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
      copy.drawImage(c as HTMLCanvasElement, 0, 0, width, height)
      return copy.getImageData(px - left, py - top, 1, 1).data[0]
    }, [px, py])
  }
  await room(false)
  await openModel(page, projectId)
  await level(page)
  const bare = await picture(page)

  await room(true)
  await reopenFitted(page, projectId)
  const at = await level(page)
  expect(await wall(at, 100, 50)).toBeLessThan((await wall(at, 150, 80)) - 8) // under the Wall Cabinet, and away from everything
  const shut = await picture(page)
  await box(page, 'Appliances').uncheck()
  expect(await picture(page)).toBe(bare)
  await box(page, 'Appliances').check()
  expect(await picture(page)).toBe(shut)
})

test('a tap opens a door on a phone', async ({ page, projectId, request }) => {
  await still(page)
  await stand(request, projectId, { cabinet: { kind: 'wall-cabinet', x: 0, w: 24, d: 12, h: 30, up: 54 } })
  await openModel(page, projectId)
  const before = await picture(page)
  const { x, y, width, height } = (await canvas(page).boundingBox())!
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x + width / 2, y: y + height / 2 }] })
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await expect(line(page)).toHaveText('Wall: 24" wide, 12" deep, 30" high')
  expect(await picture(page)).not.toBe(before)
})

for (const reducedMotion of ['reduce', 'no-preference'] as const)
  test(`a door ${reducedMotion === 'reduce' ? 'opens at once with reduced motion asked for' : 'takes a moment to open'}`, async ({ page, projectId, request }) => {
    await page.emulateMedia({ reducedMotion })
    await stand(request, projectId, { cabinet: { kind: 'wall-cabinet', x: 0, w: 24, d: 12, h: 30, up: 54 } })
    await openModel(page, projectId)
    const before = await picture(page)
    // The picture as the click leaves it, before the next frame.
    const clicked = page.evaluate(() => new Promise<string>((done) => {
      const c = document.querySelector<HTMLCanvasElement>('.model canvas')!
      c.addEventListener('click', () => done(c.toDataURL()))
    }))
    const { x, y, width, height } = (await canvas(page).boundingBox())!
    await page.mouse.click(x + width / 2, y + height / 2)
    if (reducedMotion === 'reduce') {
      expect(await clicked).not.toBe(before)
      expect(await picture(page)).toBe(await clicked)
    } else {
      expect(await clicked).toBe(before)
      await expect.poll(() => picture(page)).not.toBe(before)
    }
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
  await expect(page.getByRole('button', { name: 'Save image' })).toHaveCount(0)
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
  for (const hidden of [box(page, 'Facing'), box(page, 'Appliances'), box(page, 'Lights'), box(page, 'Hide walls'), page.getByText('Ceiling Height not measured'), page.getByRole('button', { name: 'Reset view' }), page.getByRole('button', { name: 'Save image' })]) await expect(hidden).toBeHidden()
  await expect(page).toHaveScreenshot()
})

// Presses Save image, and gives what it downloads as a data URL.
async function saveImage(page: Page, name = 'test 1 3D Model.png') {
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save image' }).click()])
  expect(download.suggestedFilename()).toBe(name)
  return `data:image/png;base64,${readFileSync(await download.path(), 'base64')}`
}
// The size of a picture, and the red, green, blue and opacity of each of its corners.
const measure = (page: Page, url: string) => page.evaluate(async (url) => {
  const image = new Image()
  image.src = url
  await image.decode()
  const { width, height } = image
  const c = Object.assign(document.createElement('canvas'), { width, height }).getContext('2d')!
  c.drawImage(image, 0, 0)
  return { width, height, corners: [[0, 0], [width - 1, 0], [0, height - 1], [width - 1, height - 1]].map(([x, y]) => [...c.getImageData(x, y, 1, 1).data]) }
}, url)
// How far apart two pictures are on white, whatever their sizes: the mean difference of their pixels, of 255.
const apart = (page: Page, one: string, other: string) => page.evaluate(async (urls) => {
  const [a, b] = await Promise.all(urls.map(async (url) => {
    const image = new Image()
    image.src = url
    await image.decode()
    const c = Object.assign(document.createElement('canvas'), { width: 300, height: 300 }).getContext('2d')!
    c.fillStyle = '#ffffff'
    c.fillRect(0, 0, 300, 300)
    c.imageSmoothingQuality = 'high'
    c.drawImage(image, 0, 0, 300, 300)
    return c.getImageData(0, 0, 300, 300).data
  }))
  return a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length
}, [one, other])
const WHITE = [255, 255, 255, 255]

for (const colorScheme of ['light', 'dark'] as const)
  test(`Save image downloads the view, large and on white, and leaves the model as it was, in ${colorScheme} mode`, async ({ page, projectId, request, baseURL }) => {
    const asked: string[] = []
    page.on('request', (r) => asked.push(r.url()))
    await page.emulateMedia({ colorScheme })
    await editProject(request, projectId, (p) => { p.name = 'Smith/Jones: kitchen' })
    await furnish(request, projectId)
    await openModel(page, projectId)
    await type(page, 'Facing', '30')
    const size = () => canvas(page).evaluate((c: HTMLCanvasElement) => [c.width, c.height])
    const [before, turned, was] = [await picture(page), await views(page), await size()]
    const [w, h] = was

    const saved = await saveImage(page, 'Smith_Jones_ kitchen 3D Model.png')
    const { width, height, corners } = await measure(page, saved)
    expect(Math.max(width, height)).toBe(3840)
    expect(Math.abs(Math.min(width, height) - (3840 * Math.min(w, h)) / Math.max(w, h))).toBeLessThanOrEqual(1)
    expect(width > height).toBe(w > h)
    expect(corners).toEqual([WHITE, WHITE, WHITE, WHITE])
    expect(await apart(page, saved, before)).toBeLessThan(1)

    expect(await picture(page)).toBe(before)
    expect(await views(page)).toEqual(turned)
    expect(await size()).toEqual(was)
    expect(asked.filter((url) => ![baseURL!, 'data:', 'blob:'].some((from) => url.startsWith(from)))).toEqual([])
  })

test('the image has the doors open, the Walls hidden and the Appliances left out as on screen', async ({ page, projectId, request }) => {
  await still(page)
  await stand(request, projectId, { cabinet: { kind: 'wall-cabinet', x: 60, y: 60, w: 36, d: 24, h: 60, up: 18 }, fridge: { kind: 'fridge', x: 95, y: 60, w: 30, d: 24, h: 70 } }, (p) => {
    p.walls.push({ id: 'w', start: { x: 0, y: 0 }, length: 1920, angle: 0, thickness: 72, height: 1536, loadBearing: false })
  })
  await openModel(page, projectId)
  const at = await level(page)
  let before = await picture(page)
  for (const change of [
    async () => page.mouse.click(...(await at(-8, 0, 12))),
    () => box(page, 'Hide walls').check(),
    () => box(page, 'Appliances').uncheck(),
  ]) {
    await change()
    const now = await picture(page)
    const saved = await saveImage(page)
    const off = await apart(page, saved, now)
    expect(off).toBeLessThan(1)
    expect(await apart(page, saved, before)).toBeGreaterThan(off)
    before = now
  }
})

for (const limit of ['says it can draw', 'turns out to draw'] as const)
  test(`a device that ${limit} no more than 1500 pixels saves the same shape, smaller`, async ({ page, projectId }) => {
    await page.addInitScript((says) => {
      const gl = WebGL2RenderingContext.prototype
      if (says) {
        const real = gl.getParameter
        gl.getParameter = function (this: WebGL2RenderingContext, what: number) {
          return what === gl.MAX_RENDERBUFFER_SIZE ? 1500 : Reflect.apply(real, this, [what])
        }
      } else for (const [buffer, side] of [['drawingBufferWidth', 'width'], ['drawingBufferHeight', 'height']] as const)
        Object.defineProperty(gl, buffer, { get(this: WebGL2RenderingContext) { return Math.min(this.canvas[side], 1500) } })
    }, limit === 'says it can draw')
    await openModel(page, projectId)
    const before = await picture(page)
    const { width: w, height: h } = await measure(page, before)
    const saved = await saveImage(page)
    const { width, height } = await measure(page, saved)
    expect(Math.max(width, height)).toBe(1500)
    expect(Math.abs(Math.min(width, height) - (1500 * Math.min(w, h)) / Math.max(w, h))).toBeLessThanOrEqual(1)
    expect(await apart(page, saved, before)).toBeLessThan(1)
  })

test('it says when the image cannot be made, until one is', async ({ page, projectId }) => {
  await openModel(page, projectId)
  await page.evaluate(() => {
    const real = HTMLCanvasElement.prototype.toBlob
    HTMLCanvasElement.prototype.toBlob = function (done) {
      HTMLCanvasElement.prototype.toBlob = real
      done(null)
    }
  })
  const message = page.getByRole('alert')
  await page.getByRole('button', { name: 'Save image' }).click()
  await expect(message).toHaveText('The image could not be made. Reload the page, then try again.')
  await saveImage(page)
  await expect(message).toHaveCount(0)
})
