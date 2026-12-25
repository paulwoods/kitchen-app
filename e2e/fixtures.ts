import { test as base, expect, type APIRequestContext, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

// The Project document under test: the real "test 1" plan plus a gapped in-line Wall pair
// (864 + 48-unit gap + 384 on the same centreline at y=1920) that the Join button offers on.
// JSON import attributes aren't passed through consistently, so read the fixture the plain way.
const fixture = JSON.parse(readFileSync(new URL('./kitchen-project.json', import.meta.url), 'utf-8'))

const NORTH_WALL = 'c61d8a40-2937-4bb4-a471-5088e111f2fa'
const REMOVED_WALL = '1aade525-9949-435a-b13d-10cda3b7ed5c' // only on the Existing Plan
export const projectPath = (id: string, screen = '') => `/projects/${id}/${screen}`.replace(/\/$/, '')

// Opens the menu that holds the sidebar on a phone; a wide window always shows it.
export async function openMenu(page: Page) {
  const menu = page.getByRole('button', { name: 'Menu' })
  await expect(page.locator('.sidebar')).toBeAttached()
  if (page.viewportSize()!.width <= 700 && !(await page.locator('.sidebar').isVisible())) await menu.click()
  await expect(page.locator('.sidebar')).toBeVisible()
}

// Goes to a screen by its link in the sidebar.
export async function openScreen(page: Page, title: string) {
  await openMenu(page)
  await page.getByRole('navigation', { name: 'Screens' }).getByRole('link', { name: title, exact: true }).click()
}

// A position on the app's plan, in plan units, as viewport coordinates (getScreenCTM reads user units —
// a plan point straight to client pixels; the app's own toSvg() does the reverse). Fonts are awaited first:
// a late font swap shifts the header and the plan with it.
// Whole pixels, as the browser cuts a click's position down to them but not a move's: on a phone that is nearly a grid step.
export async function planToClient(page: Page, x: number, y: number) {
  await page.evaluate(() => document.fonts.ready)
  return page.evaluate(
    ([px, py]) => {
      const svg = document.querySelector('.workspace svg')!
      const { x, y } = new DOMPoint(px, py).matrixTransform(svg.getScreenCTM()!)
      return { x: Math.round(x), y: Math.round(y) }
    },
    [x, y],
  )
}

// Adds what the fixture has none of, so its plans use every plan colour: load-bearing Walls (one of
// them removed), Flooring, a Countertop, a served Appliance and a Replace. Call it before the page opens the Project.
export async function saveProjectWithEveryColour(request: APIRequestContext, id: string) {
  const { existingPlan, proposedPlan, ...rest } = structuredClone(fixture)
  const fridge = existingPlan.appliances.find((a: { kind: string }) => a.kind === 'fridge')
  const rectangle = (id: string, x: number, y: number, w: number, h: number) => ({ id, points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }] })
  for (const plan of [existingPlan, proposedPlan]) {
    for (const w of plan.walls) w.loadBearing = [NORTH_WALL, REMOVED_WALL].includes(w.id)
    plan.flooring.push({ ...rectangle('flooring', 1472, 432, 1024, 832), material: 'Oak' })
  }
  existingPlan.countertops.push({ ...rectangle('countertop', 3120, 2272, 768, 416), height: 576 })
  proposedPlan.countertops.push({ ...rectangle('countertop', 2496, 2832, 1152, 400), height: 576 })
  existingPlan.utilityPoints.find((u: { kind: string }) => u.kind === 'outlet').servedId = fridge.id
  proposedPlan.appliances = proposedPlan.appliances.map((a: { id: string }) => (a.id === fridge.id ? { ...a, id: 'new-fridge', replaces: fridge.id } : a))
  expect((await request.put(`/api/projects/${id}`, { data: { version: 1, project: { ...rest, id, existingPlan, proposedPlan } } })).ok()).toBe(true)
}

// Changes the saved Project before the page opens it. `edit` alters the document in place.
export async function editProject(request: APIRequestContext, id: string, edit: (project: typeof fixture) => void) {
  const rows: { version: number; project: typeof fixture }[] = await (await request.get('/api/projects')).json()
  const { version, project } = rows.find((r) => r.project.id === id)!
  edit(project)
  expect((await request.put(`/api/projects/${id}`, { data: { version, project } })).ok()).toBe(true)
}

// Deletes a Project a test made. The page may still be saving it, which makes the version just read stale (409), so this
// tries again until it is gone, and fails the test if it never is.
export async function deleteProject(request: APIRequestContext, id: string) {
  await expect(async () => {
    const rows: { version: number; project: { id: string } }[] = await (await request.get('/api/projects')).json()
    const version = rows.find((r) => r.project.id === id)?.version
    if (version) expect((await request.delete(`/api/projects/${id}?version=${version}`)).status()).toBe(204)
  }).toPass({ timeout: 10_000 })
}

// `projectId`: the fixture saved through the API under a fresh id, so parallel tests never share a Project; deleted after.
// `errors` fails every test that hit a console error or an uncaught exception.
export const test = base.extend<{ projectId: string; errors: string[] }>({
  projectId: async ({ request }, provide) => {
    const id = randomUUID()
    expect((await request.put(`/api/projects/${id}`, { data: { version: 0, project: { ...fixture, id } } })).ok()).toBe(true)
    await provide(id)
    await deleteProject(request, id)
  },
  errors: [
    async ({ page }, use) => {
      const errors: string[] = []
      page.on('console', (m) => m.type() === 'error' && errors.push(`console: ${m.text()}`))
      page.on('pageerror', (e) => errors.push(`pageerror: ${e}`))
      await use(errors)
    },
    { auto: true, title: 'console errors' },
  ],
})

test.afterEach(async ({ errors }) => {
  expect(errors, 'console errors and uncaught exceptions').toEqual([])
})
