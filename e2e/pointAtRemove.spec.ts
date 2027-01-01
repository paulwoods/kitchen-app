import { expect, type Page } from '@playwright/test'
import { editProject, openSection, planToClient, projectPath, test } from './fixtures.ts'

// The fixture's Proposed Plan has a Wall removed. These take out more: the hood, by which the tests go, and the north Wall with its
// window and cased opening.
const HOOD = '94272488-2c83-4b3c-b7f7-0bd753c0320c'
const NORTH_WALL = 'c61d8a40-2937-4bb4-a471-5088e111f2fa'
type Plan = Record<string, { id: string; wallId?: string }[]>

test.beforeEach(({ request, projectId }) =>
  editProject(request, projectId, (p) => {
    const plan: Plan = p.proposedPlan
    plan.appliances = plan.appliances.filter((a) => a.id !== HOOD)
    plan.walls = plan.walls.filter((w) => w.id !== NORTH_WALL)
    plan.openings = plan.openings.filter((o) => o.wallId !== NORTH_WALL)
  }))

const open = async (page: Page, projectId: string, screen: 'proposed' | 'change-plan') => {
  await page.goto(projectPath(projectId, screen))
  await openSection(page, 'Changes')
}
const svg = (page: Page) => page.locator('.workspace > svg')
const ghosts = (page: Page) => svg(page).locator('g.ghost:not(.dim-line)')
const row = (page: Page, name: RegExp) => page.locator('.changes li').filter({ hasText: name })
const hoodRow = (page: Page) => row(page, /Remove\s*(Vent )?Hood/i)
const away = (page: Page) => page.mouse.move(1, 1)
const saved = async (page: Page, id: string) => (await (await page.request.get('/api/projects')).json()).find((r: { project: { id: string } }) => r.project.id === id)

test('pointing at a Remove on the Proposed Plan shows its ghost, where Restore then puts it', async ({ page, projectId }) => {
  await open(page, projectId, 'proposed')
  await expect(ghosts(page)).toHaveCount(0)
  const view = await svg(page).getAttribute('viewBox')
  const before = await saved(page, projectId)
  const names = () => svg(page).locator('.lettering:not(.ghost)').evaluateAll((all) => all.map((t) => `${t.textContent} ${t.getAttribute('x')} ${t.getAttribute('y')}`))
  const usual = await names()
  // How everything else is drawn, which the ghost must not change.
  const looks = () => svg(page).evaluate((root) => [...root.querySelectorAll('line, rect, polygon, path, circle, text')].filter((e) => !e.closest('.ghost, defs')).map((e) => {
    const { stroke, strokeWidth, strokeDasharray, fill, opacity } = getComputedStyle(e)
    return [e.tagName, stroke, strokeWidth, strokeDasharray, fill, opacity].join(' ')
  }))
  const plain = await looks()

  await hoodRow(page).hover()
  await expect(ghosts(page)).toHaveCount(1)
  const ghost = svg(page).locator('g.box.hood.remove.ghost')
  await expect(ghost).toHaveCSS('opacity', '0.75')
  await expect(ghost.locator('rect')).toHaveCSS('stroke-dasharray', '24px, 16px')
  await expect(svg(page).locator('.lettering.ghost').filter({ hasText: 'Hood' })).toHaveCount(1)
  await expect(svg(page).locator('.lettering.ghost').filter({ hasText: '"' })).not.toHaveCount(0)
  expect(await names()).toEqual(usual)
  expect(await looks()).toEqual(plain)
  const place = await ghost.locator('> g').first().getAttribute('transform')
  expect(await svg(page).getAttribute('viewBox')).toBe(view)
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()

  await away(page)
  await expect(ghosts(page)).toHaveCount(0)
  expect(await saved(page, projectId)).toEqual(before)

  await hoodRow(page).getByRole('button', { name: 'Restore' }).click()
  await expect(hoodRow(page)).toHaveCount(0)
  await expect(svg(page).locator('g.hood.ghost')).toHaveCount(0)
  await expect(svg(page).locator(`g.box.hood > g[transform="${place}"]`)).toHaveCount(1)
})

test('a removed Wall shows with its Openings, and one of those alone though its Restore is disabled', async ({ page, projectId }) => {
  await open(page, projectId, 'proposed')
  await row(page, /Remove\s*Wall/).last().hover()
  const walls = svg(page).locator('g.ghost > .wall')
  await expect(walls).toHaveCount(1)
  const other = await ghosts(page).count()
  await row(page, /Remove\s*Wall/).first().hover()
  await expect.poll(() => ghosts(page).count()).not.toBe(other)
  const counts = [other, await ghosts(page).count()].sort()
  expect(counts).toEqual([1, 3]) // the Wall alone, and the one with a window and a cased opening
  await expect(walls).toHaveCount(1)

  const window = row(page, /Remove\s*Window/)
  const restore = window.getByRole('button', { name: 'Restore' })
  await expect(restore).toBeDisabled()
  for (const at of [window.locator('b'), restore]) {
    await at.hover({ force: true })
    await expect(svg(page).locator('.opening.window.ghost')).toHaveCount(1)
    await expect(ghosts(page)).toHaveCount(1)
    await expect(walls).toHaveCount(0)
    await away(page)
    await expect(ghosts(page)).toHaveCount(0)
  }
})

test('a selected Pocket door looks selected while the ghost of something else shows', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) plan.openings.find((o: { kind: string }) => o.kind === 'door').doorType = 'pocket'
  })
  await open(page, projectId, 'proposed')
  const door = svg(page).locator('.opening.pocket')
  await door.locator('.gap').click({ force: true }) // its leaf lies over its middle
  await expect(door).toHaveClass(/selected/)
  await openSection(page, 'Changes')
  const colour = () => door.locator('.gap').evaluate((e) => getComputedStyle(e).stroke)
  const selected = await colour()
  await hoodRow(page).hover()
  await expect(ghosts(page)).toHaveCount(1)
  expect(await colour()).toBe(selected)
  await expect(door).toHaveClass(/selected/)
})

test('focusing Restore by keyboard shows the ghost, which a press goes through', async ({ page, projectId }) => {
  await open(page, projectId, 'proposed')
  const restore = hoodRow(page).getByRole('button', { name: 'Restore' })
  await page.locator('aside summary', { hasText: 'Changes' }).focus()
  for (let i = 0; i < 40 && !(await restore.evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab')
  const hood = svg(page).locator('g.box.hood.ghost')
  await expect(hood).toHaveCount(1)
  const middle = await planToClient(page, 3712, 548)
  const hit = await page.evaluate(({ x, y }) => !!document.elementFromPoint(x, y)?.closest('.ghost'), middle)
  expect(hit).toBe(false)
  await expect(hood.locator('rect')).toHaveCSS('pointer-events', 'none')
  await restore.blur()
  await expect(ghosts(page)).toHaveCount(0)
  await restore.focus()
  await page.keyboard.press('Enter')
  await expect(hoodRow(page)).toHaveCount(0)
  await expect(hood).toHaveCount(0)
})

test('a Remove that goes while it is pointed at, restored or with the list, leaves no ghost behind', async ({ page, projectId }) => {
  await open(page, projectId, 'proposed')
  await page.keyboard.press('Tab')
  await hoodRow(page).getByRole('button', { name: 'Restore' }).focus()
  await hoodRow(page).hover()
  await expect(ghosts(page)).toHaveCount(1)
  await page.locator('aside summary', { hasText: 'Legend' }).evaluate((s: HTMLElement) => s.click())
  await expect(page.locator('.changes')).toHaveCount(0)
  await expect(ghosts(page)).toHaveCount(0)

  await away(page)
  await openSection(page, 'Changes')
  await hoodRow(page).getByRole('button', { name: 'Restore' }).click()
  await expect(hoodRow(page)).toHaveCount(0)
  await away(page)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(hoodRow(page)).toHaveCount(1)
  await expect(ghosts(page)).toHaveCount(0)
})

test('on the Change Plan, pointing at or focusing a Remove highlights its ghost and leaves the selection', async ({ page, projectId }) => {
  await open(page, projectId, 'change-plan')
  await row(page, /Add\s*Cooktop/).getByRole('button').click()
  const picked = svg(page).locator('g.box.cooktop.selected')
  const active = page.locator('.changes li.active')
  await expect(picked).toHaveCount(1)
  await expect(active).toHaveText(/Cooktop/)
  const hood = svg(page).locator('g.box.hood.ghost')
  const outline = svg(page).locator('.selected-outline')
  await expect(hood).not.toHaveClass(/selected/)
  const pointed = async () => {
    await expect(hood).toHaveClass(/selected/)
    await expect(outline).toHaveCount(2)
    await expect(picked).toHaveCount(1)
    await expect(active).toHaveText(/Cooktop/)
  }
  await hoodRow(page).hover()
  await pointed()
  await expect(hoodRow(page).getByRole('button', { name: 'Restore' })).toHaveCount(0)
  await away(page)
  await expect(hood).not.toHaveClass(/selected/)
  await expect(picked).toHaveCount(1)
  await page.keyboard.press('Shift')
  await hoodRow(page).getByRole('button').focus()
  await pointed()
  await page.locator(':focus').blur()
  await expect(outline).toHaveCount(1)

  // the Walls: the one with Openings takes them in
  const lit = async (i: number) => {
    await row(page, /Remove\s*Wall/).nth(i).hover()
    await expect(svg(page).locator('g.ghost > .wall.selected')).toHaveCount(1)
    const openings = await svg(page).locator('.opening.ghost.selected').count()
    // each has an outline that shows, as its colour alone would not
    const outlines = svg(page).locator('.selected-outline.on-wall polygon')
    await expect(outlines).toHaveCount(1 + openings)
    await expect(outlines.first()).toHaveCSS('stroke-dasharray', 'none')
    return openings
  }
  expect([await lit(0), await lit(1)].sort()).toEqual([0, 2])
})

for (const screen of ['proposed', 'change-plan'] as const)
  test(`the ${screen} prints without what is pointed at, even with its row focused`, async ({ page, projectId }) => {
    await open(page, projectId, screen)
    const button = hoodRow(page).getByRole('button')
    await page.keyboard.press('Shift')
    await button.focus()
    await hoodRow(page).hover()
    const shown = svg(page).locator(screen === 'proposed' ? '.ghost' : '.selected')
    await expect(shown).not.toHaveCount(0)
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    await expect(shown).toHaveCount(0)
  })

test.describe('by touch', () => {
  test.use({ hasTouch: true })
  test('a tap shows no ghost, and one on Restore restores at once', async ({ page, projectId }) => {
    await open(page, projectId, 'proposed')
    await page.evaluate(() => {
      const seen = () => document.querySelector('.workspace > svg .ghost') && document.body.setAttribute('data-ghost', '')
      new MutationObserver(seen).observe(document.querySelector('.workspace > svg')!, { subtree: true, childList: true })
    })
    await hoodRow(page).locator('b').tap()
    await hoodRow(page).getByRole('button', { name: 'Restore' }).tap()
    await expect(hoodRow(page)).toHaveCount(0)
    await expect(svg(page).locator('g.box.hood')).not.toHaveCount(0)
    await expect(page.locator('body')).not.toHaveAttribute('data-ghost')
  })
})
