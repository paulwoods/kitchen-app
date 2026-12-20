import { test as base, expect, type Page } from '@playwright/test'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

// JSON import attributes aren't passed through consistently, so read the fixture the plain way.
const fixture = JSON.parse(readFileSync(new URL('./kitchen-project.json', import.meta.url), 'utf-8')) as object

// The Project document under test: the real "test 1" plan plus a gapped in-line Wall pair
// (864 + 48-unit gap + 384 on the same centreline at y=1920) that the Join button offers on.
export const GAP_A = 'e2e00000-0000-4000-8000-000000000001'
export const GAP_B = 'e2e00000-0000-4000-8000-000000000002'
export const projectPath = (id: string, screen = '') => `/projects/${id}/${screen}`.replace(/\/$/, '')

// A position on the app's plan, in plan units, as viewport coordinates (getScreenCTM reads user units —
// a plan point straight to client pixels; the app's own toSvg() does the reverse). Fonts are awaited first:
// a late font swap shifts the header and the plan with it.
export async function planToClient(page: Page, x: number, y: number) {
  await page.evaluate(() => document.fonts.ready)
  return page.evaluate(
    ([px, py]) => {
      const svg = document.querySelector('.workspace svg')!
      return new DOMPoint(px, py).matrixTransform(svg.getScreenCTM()!)
    },
    [x, y],
  )
}

// `projectId`: the fixture saved through the API under a fresh id, so parallel tests never share a Project; deleted after.
// `errors` fails every test that hit a console error or an uncaught exception.
export const test = base.extend<{ projectId: string; errors: string[] }>({
  projectId: async ({ request }, provide) => {
    const id = randomUUID()
    expect((await request.put(`/api/projects/${id}`, { data: { version: 0, project: { ...fixture, id } } })).ok()).toBe(true)
    await provide(id)
    const rows: { version: number; project: { id: string } }[] = await (await request.get('/api/projects')).json()
    const version = rows.find((r) => r.project.id === id)?.version
    if (version) await request.delete(`/api/projects/${id}?version=${version}`)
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
