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

// Opens a section of a plan's side panel, unless it is open already.
export async function openSection(page: Page, name: string) {
  const section = page.locator('aside details').filter({ has: page.locator('summary', { hasText: name }) })
  if (!(await section.evaluate((d: HTMLDetailsElement) => d.open))) await section.locator('summary').click()
  await expect(section).toHaveAttribute('open')
}

// Picks a tool from the palette, opening its group unless that is open already.
export async function pickTool(page: Page, name: string) {
  const tool = page.getByRole('button', { name, exact: true, includeHidden: true })
  const group = page.locator('.palette details').filter({ has: tool })
  if (!(await group.evaluate((d: HTMLDetailsElement) => d.open))) await group.locator('summary').click()
  await group.getByRole('button', { name, exact: true }).click()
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
  existingPlan.utilityPoints.find((u: { kind: string }) => u.kind === 'outlet').servedIds = [fridge.id]
  proposedPlan.appliances = proposedPlan.appliances.map((a: { id: string }) => (a.id === fridge.id ? { ...a, id: 'new-fridge', replaces: fridge.id } : a))
  expect((await request.put(`/api/projects/${id}`, { data: { version: 1, project: { ...rest, id, existingPlan, proposedPlan } } })).ok()).toBe(true)
}

// Drops one of `kind` from the palette at a place on the screen.
export const dropOnPlan = (page: Page, kind: string, at: { x: number; y: number }) =>
  page.locator('.workspace > svg').evaluate((svg, { kind, x, y }) => {
    const dataTransfer = new DataTransfer()
    dataTransfer.setData('text/plain', kind)
    svg.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer }))
  }, { kind, ...at })

// The Front of a 93" Tall Cabinet with the Front Layout Single Oven 2 Door, 3 Drawer.
export const OVEN_FRONT = [{ kind: 'doors', height: 432 }, { kind: 'oven', height: 504 }, { kind: 'drawer', height: 96 }, { kind: 'drawer', height: 196 }, { kind: 'drawer' }]

// Changes the saved Project before the page opens it. `edit` alters the document in place.
export async function editProject(request: APIRequestContext, id: string, edit: (project: typeof fixture) => void) {
  const rows: { version: number; project: typeof fixture }[] = await (await request.get('/api/projects')).json()
  const { version, project } = rows.find((r) => r.project.id === id)!
  edit(project)
  expect((await request.put(`/api/projects/${id}`, { data: { version, project } })).ok()).toBe(true)
}

const WALL = 'remove:1aade525-9949-435a-b13d-10cda3b7ed5c'
const FRIDGE = 'replace:ea1ad585-900b-4824-bc84-d3b283722534'
export const COOKTOP = 'add:87ae733d-3f48-42d3-a638-b1a704f16c37'
const HOOD = 'modify:94272488-2c83-4b3c-b7f7-0bd753c0320c'
const [ENGINEER, DEMO] = ['212bdf12-3c91-44bc-8351-13a7bd510964', 'fced1b29-86ea-485a-838a-6f8babdedfb4']
export const LONG_ITEM = 'RF28R7351SR/AA_counter_depth_stainless_with_the_ice_maker_on_the_left'

const TALL = 'add:10f6d05e-5114-483f-9db5-fd108f11cf10' // the one Cabinet the fixture adds
const CABINET_LINES = [
  { id: 'hh', company: 'RTA Wood Cabinets', style: 'Haven Harbor Shaker', codes: { [TALL]: 'HH-U249024' }, prices: { 'HH-U249024': { list: 131432, sale: 84116 } }, links: { 'HH-U249024': 'https://rta.example/hh-u249024' }, notSupplied: [] },
  { id: 'co', company: 'Cabinets.com', style: 'Colonial', codes: {}, prices: {}, notSupplied: [TALL] },
]

// A Project with something of everything the lists can tell, every warning among it.
export async function saveBusyProject(request: APIRequestContext, id: string) {
  await saveProjectWithEveryColour(request, id) // makes the Wall removed load-bearing after it was taken out, and replaces the fridge
  await editProject(request, id, (p) => {
    p.subcontractors[0].contact = '555-0100'
    p.quotes[0].accepted = true // for the Wall, which is assigned to the demo guys
    p.quotes.push({ id: 'rival', subcontractorId: DEMO, price: 750050, taskIds: p.quotes[0].taskIds })
    p.quotes.push({ id: 'other', subcontractorId: ENGINEER, price: 10000, taskIds: ['manual:gone', `${WALL}/Framing`] })
    p.permits[0].inspections = { 'rough-in': { result: 'failed', notes: 'Header too short' } }
    Object.assign(p.taskOverrides, {
      [`${WALL}/Close up`]: { name: 'Close up', trade: 'drywall', phase: 'close-up', status: 'blocked', start: '2026-12-30', end: '2026-12-31' },
      [`${FRIDGE}/Install Fridge`]: { name: 'Install Fridge', trade: 'appliance installer', phase: 'install', status: 'in progress', start: '2027-02-01' },
      'add:gone/Install Sink': { name: 'Install Sink', trade: 'plumber', phase: 'install', status: 'done', doneFor: 'as it was' },
    })
    p.purchaseDetails = {
      [FRIDGE]: { status: 'ordered', item: LONG_ITEM, supplier: 'Appliance Barn', price: 189999, ordered: '2027-01-20', leadTime: 30, quoteId: p.quotes[0].id, orderedFor: 'as it was' },
      'add:gone': { status: 'delivered', item: 'Farm sink', expected: '2027-01-05', delivered: '2027-01-04' },
    }
    for (const kind of ['outlet', 'gas']) p.proposedPlan.utilityPoints.push({ id: `new-${kind}`, kind, position: { x: 1600, y: 1400 }, height: 18 * 16 })
    p.permitDecisions['add:new-outlet'] = 'dismissed'
    Object.assign(p.permits[0], { number: 'B-17', applied: '2027-01-03', issued: '2027-01-10', expires: '2028-01-10', fee: 25050, changeIds: [WALL, 'add:gone'] })
    p.taskOverrides[`permit:${p.permits[0].id}/rough-in`] = { name: 'Building rough-in inspection', trade: 'building authority', phase: 'inspection', start: '2027-01-15' }
    p.taskOverrides[`permit:${p.permits[0].id}/final`] = null
    p.proposedPlan.cabinets.find((c: { id: string }) => `add:${c.id}` === TALL).finish = 'Painted navy blue'
    p.cabinetLines = CABINET_LINES
    p.cabinetLineId = 'hh'
    p.selections = [
      {
        id: 'cooktop', changeId: COOKTOP, name: 'Cooktop', needed: '2027-06-01',
        options: [
          { id: 'bosch', name: 'NGM8058UC', maker: 'Bosch', link: 'https://bosch.example/ngm8058uc', price: 129900, leadTime: 21, notes: 'Five burners' },
          { id: 'ge', name: 'PGP7030SLSS', maker: 'GE Profile', price: 109900, leadTime: 35 },
        ],
      },
      { id: 'fridge', changeId: FRIDGE, name: 'Fridge', chosenId: 'lg', options: [{ id: 'lg', name: 'LF25S6330S', maker: 'LG', price: 210000, leadTime: 14 }] },
      { id: 'gone', changeId: 'add:gone', name: 'Sink', options: [] },
    ]
    p.contingency = 10
    p.allowances = { [HOOD]: 40000 }
    p.payments = [
      { id: 'a', date: '2027-01-02', amount: 300000, payee: 'load bearing people', for: { quoteId: p.quotes[0].id } },
      { id: 'b', date: '2027-01-11', amount: 25050, payee: '', for: { permitId: p.permits[0].id } },
      { id: 'c', date: '2027-01-12', amount: 500, payee: 'Barn', for: { purchaseId: 'gone' } },
    ]
  })
}

// The day on which the busy Project has things overdue and things coming up. The Overview goes by today's date, so a test
// that shows it stops the clock here first.
export const stopClock = (page: Page) => page.clock.setFixedTime(new Date('2027-02-05T12:00:00'))

// Letter pages, in points, as the PDF lists them.
export const PORTRAIT = [612, 792]
export const LANDSCAPE = [792, 612]
export async function pdfPages(page: Page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)].map((m) => [Math.round(Number(m[1])), Math.round(Number(m[2]))])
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
