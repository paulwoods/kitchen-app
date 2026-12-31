import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { editProject, openSection, planToClient, projectPath, test } from './fixtures.ts'

const IN = 16
const ASKS = 'Click the end of the Wall that should move. Esc cancels.'
const TOP = 'e2e00000-0000-4000-8000-0000000000a1'
const LOW = 'e2e00000-0000-4000-8000-0000000000a2'
const DOOR = 'e2e00000-0000-4000-8000-0000000000a3'

// A Wall 120" long with a door on it, from 200" across and 100" down, and another 60" below it.
const saveWalls = (request: APIRequestContext, id: string) =>
  editProject(request, id, (p) => {
    p.ownLengths = true
    delete p.proposedPlan
    for (const list of Object.keys(p.existingPlan)) if (Array.isArray(p.existingPlan[list])) p.existingPlan[list] = []
    const wall = (id: string, y: number) => ({ id, start: { x: 200 * IN, y: y * IN }, length: 120 * IN, angle: 0, thickness: 72, loadBearing: false })
    p.existingPlan.walls = [wall(TOP, 100), wall(LOW, 160)]
    p.existingPlan.openings = [{ id: DOOR, kind: 'door', wallId: TOP, offset: 40 * IN, width: 32 * IN, height: 80 * IN, sillHeight: 0, doorType: 'swing', hinge: 'start', side: 1 }]
  })

const lengthField = (page: Page) => page.getByRole('textbox', { name: 'Length', exact: true })
const markers = (page: Page) => page.locator('.wall-end')
const wallEnds = (page: Page) => page.locator('.workspace > svg line.wall').first().evaluate((l) => [Number(l.getAttribute('x1')) / 16, Number(l.getAttribute('x2')) / 16])
const outline = (page: Page) => page.locator('.resized.preview').evaluate((p) => {
  const xs = p.getAttribute('points')!.split(' ').map((q) => Number(q.split(',')[0]) / 16)
  return [Math.min(...xs), Math.max(...xs)]
})
const click = async (page: Page, x: number, y: number) => {
  const at = await planToClient(page, x * IN, y * IN)
  await page.mouse.click(at.x, at.y)
}
// Opens the plan with the top Wall selected.
const open = async (page: Page, request: APIRequestContext, id: string, screen = 'existing') => {
  await saveWalls(request, id)
  await page.goto(projectPath(id, screen))
  await expect(page.locator('.workspace > svg line.wall')).toHaveCount(2)
  await click(page, 220, 100)
  await openSection(page, 'Size and position')
  await expect(lengthField(page)).toHaveValue('120"')
}
const type = async (page: Page, text: string, key = 'Enter') => {
  await lengthField(page).fill(text)
  await lengthField(page).press(key)
  await expect(markers(page)).toHaveCount(2)
}
const undo = (page: Page) => page.getByRole('button', { name: 'Undo', exact: true })

test('a typed Length waits for a click on the end that should move, and is one Undo step', async ({ page, projectId, request }) => {
  await open(page, request, projectId)
  await type(page, '130')
  await expect(page.getByText(ASKS)).toBeVisible()
  await expect(lengthField(page)).toHaveValue('130')
  await expect(lengthField(page)).toHaveAttribute('aria-invalid', 'false')
  expect(await wallEnds(page)).toEqual([200, 320])
  await expect(undo(page)).toBeDisabled()

  // pointing at an end shows the Wall as it would become
  const [left, right] = [await planToClient(page, 200 * IN, 100 * IN), await planToClient(page, 320 * IN, 100 * IN)]
  await page.mouse.move(right.x, right.y)
  expect(await outline(page)).toEqual([200, 330])
  await page.mouse.move(left.x, left.y)
  expect(await outline(page)).toEqual([190, 320])
  await page.mouse.click(left.x, left.y)
  await expect(markers(page)).toHaveCount(0)
  await expect(page.getByText(ASKS)).toHaveCount(0)
  expect(await wallEnds(page)).toEqual([190, 320])
  await expect(lengthField(page)).toHaveValue('130"')

  await undo(page).click()
  expect(await wallEnds(page)).toEqual([200, 320])
  await expect(undo(page)).toBeDisabled()

  await click(page, 220, 100)
  await type(page, '110')
  await click(page, 320, 100)
  expect(await wallEnds(page)).toEqual([200, 310])
})

test('an end is picked by keyboard: Tab goes to the markers and between them, and Enter picks', async ({ page, projectId, request }) => {
  await open(page, request, projectId)
  const [left, right] = [page.getByRole('button', { name: 'Move the left end' }), page.getByRole('button', { name: 'Move the right end' })]
  await type(page, '130', 'Tab') // straight from typing
  await expect(left).toBeFocused()
  expect(await outline(page)).toEqual([190, 320])
  await page.keyboard.press('Tab')
  await expect(right).toBeFocused()
  expect(await outline(page)).toEqual([200, 330])
  await page.keyboard.press('Tab')
  await expect(left).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(markers(page)).toHaveCount(0)
  await expect(lengthField(page)).toBeFocused()
  await expect(lengthField(page)).toHaveValue('120"')

  await type(page, '130') // or after Enter
  await expect(lengthField(page)).toBeFocused()
  await page.keyboard.press('Tab')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(markers(page)).toHaveCount(0)
  expect(await wallEnds(page)).toEqual([200, 330])
  await expect(lengthField(page)).toBeFocused()
  await expect(lengthField(page)).toHaveValue('130"')

  // a screen reader's click, which has no place on the screen
  await type(page, '140')
  await right.dispatchEvent('click')
  expect(await wallEnds(page)).toEqual([200, 340])
})

test('Esc, a click elsewhere on the plan, another item or a tool cancels, and the Wall keeps its Length', async ({ page, projectId, request }) => {
  await open(page, request, projectId)
  const cancelled = async () => {
    await expect(markers(page)).toHaveCount(0)
    await expect(page.getByText(ASKS)).toHaveCount(0)
    await expect(undo(page)).toBeDisabled()
    expect(await wallEnds(page)).toEqual([200, 320])
  }
  await type(page, '130')
  await page.keyboard.press('Escape')
  await cancelled()
  await expect(lengthField(page)).toHaveValue('120"')

  // a click that misses only cancels: the Wall under it isn't selected instead
  for (const [x, y] of [[260, 130], [260, 160]]) {
    await type(page, '130')
    await click(page, x, y)
    await cancelled()
    await expect(lengthField(page)).toHaveValue('120"')
    await expect(page.locator('line.wall.selected')).toHaveAttribute('y1', String(100 * IN))
  }

  await type(page, '130')
  await page.getByRole('button', { name: 'Select', exact: true }).click() // on already
  await cancelled()
  await expect(lengthField(page)).toHaveValue('120"')

  await type(page, '130')
  await page.getByRole('button', { name: 'Draw Walls' }).click()
  await cancelled()
  await page.getByRole('button', { name: 'Select', exact: true }).click()
  await click(page, 220, 100)
  await expect(markers(page)).toHaveCount(0)

  // back to the old Length, typed
  await type(page, '130')
  await lengthField(page).fill('120')
  await lengthField(page).press('Enter')
  await cancelled()
  // one that is no length is refused, as ever
  await type(page, '130')
  await lengthField(page).fill('nonsense')
  await lengthField(page).press('Enter')
  await cancelled()
  await expect(lengthField(page)).toHaveValue('nonsense')
  await expect(lengthField(page)).toHaveAttribute('aria-invalid', 'true')
})

test('selecting another item cancels', async ({ page, projectId, request }) => {
  await saveWalls(request, projectId)
  await editProject(request, projectId, (p) => {
    p.proposedPlan = structuredClone(p.existingPlan)
    p.proposedPlan.walls[1].height = 42 * IN
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(page.locator('.workspace > svg line.wall')).toHaveCount(2)
  await click(page, 220, 100)
  await openSection(page, 'Size and position')
  await type(page, '130')
  await openSection(page, 'Changes')
  await expect(markers(page)).toHaveCount(2) // closing its section doesn't
  await page.locator('.changes li').first().getByRole('button').first().click()
  await expect(markers(page)).toHaveCount(0)
  await expect(page.locator('line.wall.selected')).toHaveAttribute('y1', String(160 * IN))
  expect(await wallEnds(page)).toEqual([200, 320])
})

test('zooming and panning while an end is to be picked don\'t cancel', async ({ page, projectId, request }) => {
  await open(page, request, projectId)
  await type(page, '130')
  const plan = page.locator('.workspace > svg')
  const box = async () => (await plan.getAttribute('viewBox'))!
  const over = await planToClient(page, 260 * IN, 160 * IN) // on the other Wall
  const reach = () => page.locator('.wall-end .reach').first().evaluate((c) => Math.round(c.getBoundingClientRect().width))
  const wide = await reach()
  expect(wide).toBeGreaterThanOrEqual(44)
  let was = await box()
  await page.mouse.move(over.x, over.y)
  await page.mouse.wheel(0, -300)
  await expect.poll(box).not.toBe(was)
  await expect.poll(reach).toBe(wide)
  was = await box()
  for (const button of ['left', 'middle'] as const) {
    await page.mouse.move(over.x, over.y)
    await page.mouse.down({ button })
    await page.mouse.move(over.x + 30, over.y + 20, { steps: 3 })
    await page.mouse.up({ button })
    await expect.poll(box).not.toBe(was)
    was = await box()
  }
  await page.getByRole('button', { name: 'Reset view' }).click()
  await expect(markers(page)).toHaveCount(2)
  await expect(lengthField(page)).toHaveValue('130')
  await click(page, 320, 100)
  expect(await wallEnds(page)).toEqual([200, 330])
  await expect(page.locator('.workspace > svg line.wall').nth(1)).toHaveAttribute('x1', String(200 * IN)) // it was not dragged
})

test('the click that leaves the field for the plan only brings up the markers', async ({ page, projectId, request }) => {
  await open(page, request, projectId)
  for (const [x, y] of [[320, 100], [260, 160], [260, 130]]) { // on an end, another Wall, and nothing
    await lengthField(page).fill('130')
    await click(page, x, y)
    await expect(markers(page)).toHaveCount(2)
    await expect(lengthField(page)).toHaveValue('130')
    expect(await wallEnds(page)).toEqual([200, 320])
    await expect(page.locator('line.wall.selected')).toHaveAttribute('y1', String(100 * IN))
    await page.keyboard.press('Escape')
    await expect(markers(page)).toHaveCount(0)
  }
  await lengthField(page).fill('130')
  await click(page, 320, 100)
  await click(page, 320, 100)
  expect(await wallEnds(page)).toEqual([200, 330])
})

test('on the Proposed Plan it is one Modify, whichever end moves, with the door where it was', async ({ page, projectId, request }) => {
  await open(page, request, projectId, 'proposed')
  await type(page, '130')
  await click(page, 200, 100)
  expect(await wallEnds(page)).toEqual([190, 320])
  await openSection(page, 'Changes')
  await expect(page.locator('.changes b.change')).toHaveText(['Modify'])
  await expect(page.locator('.changes .differences li')).toHaveText(['length: 120" → 130"'])
})

test.describe('by touch', () => {
  test.use({ hasTouch: true })
  test('a tap picks the end, with no preview', async ({ page, projectId, request }) => {
    await open(page, request, projectId)
    await type(page, '130')
    const at = await planToClient(page, 200 * IN, 100 * IN)
    await page.evaluate(() => {
      const seen = window as unknown as { previews: number }
      seen.previews = 0
      new MutationObserver(() => { if (document.querySelector('.resized')) seen.previews++ }).observe(document.querySelector('.workspace svg')!, { childList: true, subtree: true })
    })
    await page.touchscreen.tap(at.x, at.y)
    await expect(markers(page)).toHaveCount(0)
    expect(await wallEnds(page)).toEqual([190, 320])
    expect(await page.evaluate(() => (window as unknown as { previews: number }).previews)).toBe(0)
  })
})
