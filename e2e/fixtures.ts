import { test as base, expect, type Page } from '@playwright/test'
import { readFileSync } from 'node:fs'

// JSON import attributes aren't passed through consistently, so read the fixture the plain way.
const fixture = JSON.parse(readFileSync(new URL('./kitchen-project.json', import.meta.url), 'utf-8')) as object

// The Project document under test: the real "test 1" plan plus a gapped in-line Wall pair
// (864 + 48-unit gap + 384 on the same centreline at y=1920) that the Join button offers on.
export const GAP_A = 'e2e00000-0000-4000-8000-000000000001'
export const GAP_B = 'e2e00000-0000-4000-8000-000000000002'
export const projectPath = (screen = '') => `/projects/${fixture.id}/${screen}`.replace(/\/$/, '')

// Puts the fixture into the app's IndexedDB store; call before `goto`, so loadProjects sees it at once.
export async function seedProject(page: Page) {
  await page.goto('/')
  await page.evaluate((doc) => {
    return new Promise<void>((resolve, reject) => {
      const req = indexedDB.open('kitchen-app', 1)
      req.onupgradeneeded = () => req.result.createObjectStore('projects', { keyPath: 'id' })
      req.onsuccess = () => {
        const tx = req.result.transaction('projects', 'readwrite')
        tx.objectStore('projects').put(doc)
        tx.oncomplete = () => resolve()
        tx.onerror = tx.onabort = () => reject(tx.error)
      }
      req.onerror = () => reject(req.error)
    })
  }, fixture)
}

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

// Fails every test that hit a console error or an uncaught exception.
export const test = base.extend<{ errors: string[] }>({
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
