import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { editProject, openScreen, projectPath, saveProjectWithEveryColour, test } from './fixtures'

const SCREENS = ['existing', 'proposed', 'change-plan', 'cabinets', 'tasks', 'subcontractors', 'purchases', 'permits', 'budget', 'packet']
const SECTIONS = ['Existing Plan', 'Proposed Plan', 'Change Plan', 'Changes', 'Cabinets', 'Tasks', 'Subcontractors', 'Purchases', 'Permits', 'Budget']
const LISTS = ['cabinets', 'tasks', 'subcontractors', 'purchases', 'permits', 'budget']
const REMINDER = 'Only a guide: your building authority decides what needs a Permit.'
const figure = (page: Page, name: string) => page.locator('.packet dt', { hasText: name }).locator('+ dd')

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2027-03-04T12:00:00'))) // the cover's date

test('the Project Packet is the last link on every Project screen, and its address reloads', async ({ page, projectId }) => {
  for (const screen of SCREENS) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.getByRole('navigation', { name: 'Screens', includeHidden: true }).getByRole('link', { includeHidden: true }).last()).toHaveText('Project Packet')
  }
  await page.goto(projectPath(projectId, 'budget'))
  await openScreen(page, 'Project Packet')
  await expect(page).toHaveURL(projectPath(projectId, 'packet'))
  await page.reload()
  await expect(page.getByRole('link', { name: 'Project Packet', includeHidden: true })).toHaveAttribute('aria-current', 'page')
  await expect(page.locator('.packet .cover')).toContainText('test 1')
  await expect(page.locator('.packet .cover')).toContainText('March 4, 2027')
})

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the packet in ${colorScheme} mode`, async ({ page, projectId, request }) => {
    await saveProjectWithEveryColour(request, projectId)
    await page.emulateMedia({ colorScheme })
    await page.goto(projectPath(projectId, 'packet'))
    await expect(page.locator('.packet .plan-drawing')).toHaveCount(3)
    await page.evaluate(() => document.fonts.ready)
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
    await expect(page).toHaveScreenshot()
  })
}

test("the cover's figures agree with the Tasks and Budget screens", async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    p.quotes[0].accepted = true // $9,000
    p.permits[0].fee = 25050
    p.contingency = 10
    p.payments = [{ id: 'pay', date: '2027-01-02', amount: 300000, payee: 'load bearing people', for: { quoteId: p.quotes[0].id } }]
  })
  await page.goto(projectPath(projectId, 'packet'))
  await expect(figure(page, 'Budget expected')).toHaveText('$10,175.55')
  await expect(figure(page, 'Budget paid')).toHaveText('$3,000.00')
  await expect(figure(page, 'Budget still owed')).toHaveText('$6,250.50')
  const changes = await figure(page, 'Changes').textContent()
  const tasksDone = await figure(page, 'Tasks done').textContent()
  await expect(page.locator('.packet .changes section > ul > li')).toHaveCount(Number(changes))

  await page.goto(projectPath(projectId, 'budget'))
  await expect(page.locator('.budget tfoot td')).toHaveText(['', '$10,175.55', '$9,250.50', '$3,000.00', '$6,250.50'])
  await expect(page.locator('.budget tbody tr')).toHaveCount(Number(changes))
  await page.goto(projectPath(projectId, 'tasks'))
  const statuses = page.getByRole('combobox', { name: /^Status of/ })
  await expect(statuses.first()).toBeVisible()
  const values = await statuses.evaluateAll((all) => all.map((s) => (s as HTMLSelectElement).value))
  expect(tasksDone).toBe(`${values.filter((v) => v === 'done').length} of ${values.length}`)
})

test('the contents jump to the plans and the Changes, and nothing can be edited', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'packet'))
  const contents = page.getByRole('navigation', { name: 'Contents' }).getByRole('link')
  await expect(contents).toHaveText(SECTIONS)
  await expect(page.locator('.packet h2')).toHaveText(['test 1', ...SECTIONS])
  for (const name of ['Existing Plan', 'Proposed Plan', 'Change Plan']) {
    const heading = page.locator('.packet').getByRole('heading', { name, exact: true })
    await expect(page.getByRole('img', { name, exact: true })).toBeVisible()
    await contents.filter({ hasText: name }).click()
    await expect.poll(async () => (await heading.boundingBox())!.y).toBeLessThan(120) // at the top of the page
    await contents.first().scrollIntoViewIfNeeded()
  }
  await contents.filter({ hasText: /^Changes$/ }).click()
  const changes = page.locator('.packet .changes')
  await expect(changes.getByRole('heading', { name: 'Changes' })).toBeInViewport()
  await expect(changes.getByRole('heading', { name: 'Kitchen' })).toBeInViewport()
  await expect(changes).toContainText('width: 30" → 42"')
  await page.reload() // an address with a section in it opens there
  await expect(changes.getByRole('heading', { name: 'Changes' })).toBeInViewport()

  await expect(page.locator('.packet').locator('button, input, select, textarea, form, [contenteditable]')).toHaveCount(0)
  await expect(page.locator('header button:not(.menu)')).toHaveText(['Print'])
})

test('a packet left open overnight prints the new date', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .cover')).toContainText('March 4, 2027')
  await page.clock.setFixedTime(new Date('2027-03-05T12:00:00'))
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('.packet .cover')).toContainText('March 5, 2027')
})

test('a Project with nothing in it still gives a packet', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    for (const key of Object.keys(p)) if (!['id', 'name', 'existingPlan'].includes(key)) delete p[key]
    for (const list of Object.values(p.existingPlan)) (list as unknown[]).length = 0
  })
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .changes')).toContainText('None yet')
  await expect(page.locator('#cabinets')).toHaveText('CabinetsNo Cabinet Lines yet.')
  await expect(page.locator('#tasks')).toHaveText('TasksNone yet.')
  await expect(page.locator('#subcontractors')).toHaveText('SubcontractorsNone yet.QuotesNone yet.')
  await expect(page.locator('#purchases')).toHaveText('PurchasesNone yet.')
  await expect(page.locator('#permits')).toHaveText(`Permits${REMINDER}SuggestedNone yet.RecordedNone yet.`)
  await expect(page.locator('#budget')).toHaveText('BudgetContingency: None yet.PaymentsNone yet.')
  await expect(figure(page, 'Changes')).toHaveText('0')
  await expect(figure(page, 'Tasks done')).toHaveText('0 of 0')
  await expect(figure(page, 'Budget expected')).toHaveText('$0.00')
  await expect(page.locator('.packet .plan-drawing')).toHaveCount(3)
})

// A Proposed Plan with a 59 foot Wall down the page, so that it and the Change Plan print portrait, as tall as a plan can
// be, and the Existing Plan landscape.
const tallProposal = (p: { proposedPlan: { walls: object[] } }) =>
  p.proposedPlan.walls.push({ id: 'tall', start: { x: 1408, y: 352 }, length: 59 * 192, angle: 90, thickness: 72, loadBearing: false })

// Letter pages, in points, as the PDF lists them.
const PORTRAIT = [612, 792]
const LANDSCAPE = [792, 612]
async function pdfPages(page: Page) {
  const pdf = (await page.pdf({ preferCSSPageSize: true })).toString('latin1')
  return [...pdf.matchAll(/\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)/g)].map((m) => [Math.round(Number(m[1])), Math.round(Number(m[2]))])
}

test('in print the cover and each plan take a page, turned and scaled as the plan printed alone', async ({ page, projectId, request }) => {
  await editProject(request, projectId, tallProposal)
  const alone = []
  for (const screen of ['existing', 'proposed', 'change-plan']) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.workspace > svg')).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
    const { width, height } = (await page.locator('.workspace > svg').boundingBox())!
    alone.push({ scale: await page.locator('.scale').textContent(), legend: await page.locator('.editor > .legend').textContent(), width: Math.round(width), height: Math.round(height) })
    await page.emulateMedia({ media: null })
  }
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('.packet .plan-drawing')).toHaveCount(3)
  await page.evaluate(() => document.fonts.ready)
  await page.emulateMedia({ media: 'print' })
  const sections = await page.locator('.packet .plan-page').all()
  const packet = await Promise.all(sections.map(async (s) => {
    const { width, height } = (await s.locator('.plan-drawing').boundingBox())!
    return { scale: await s.locator('.scale').textContent(), legend: await s.locator('.legend').textContent(), width: Math.round(width), height: Math.round(height) }
  }))
  expect(packet).toEqual(alone)
  await expect(page.locator('header')).toBeHidden()
  await expect(page.locator('.packet .cover h2')).toBeVisible()
  // The cover, the plans, then the Changes and the lists, all portrait but the Purchases.
  const pages = await pdfPages(page)
  expect(pages.slice(0, 4)).toEqual([PORTRAIT, LANDSCAPE, PORTRAIT, PORTRAIT])
  expect(pages.length).toBeGreaterThanOrEqual(4 + 1 + LISTS.length)
  expect(pages.slice(4).filter(([width]) => width !== PORTRAIT[0])).toEqual([LANDSCAPE])
  await expect(page).toHaveScreenshot()
})

const WALL = 'remove:1aade525-9949-435a-b13d-10cda3b7ed5c'
const FRIDGE = 'replace:ea1ad585-900b-4824-bc84-d3b283722534'
const HOOD = 'modify:94272488-2c83-4b3c-b7f7-0bd753c0320c'
const [ENGINEER, DEMO] = ['212bdf12-3c91-44bc-8351-13a7bd510964', 'fced1b29-86ea-485a-838a-6f8babdedfb4']
const LONG_ITEM = 'RF28R7351SR/AA_counter_depth_stainless_with_the_ice_maker_on_the_left'

const TALL = 'add:10f6d05e-5114-483f-9db5-fd108f11cf10' // the one Cabinet the fixture adds
const CABINET_LINES = [
  { id: 'hh', company: 'RTA Wood Cabinets', style: 'Haven Harbor Shaker', codes: { [TALL]: 'HH-U249024' }, prices: { 'HH-U249024': { list: 131432, sale: 84116 } }, notSupplied: [] },
  { id: 'co', company: 'Cabinets.com', style: 'Colonial', codes: {}, prices: {}, notSupplied: [TALL] },
]

// A Project with something of everything the packet can tell, every warning among it.
async function saveBusyProject(request: APIRequestContext, id: string) {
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
    for (const kind of ['outlet', 'gas']) p.proposedPlan.utilityPoints.push({ id: `new-${kind}`, kind, position: { x: 1600, y: 1400 } })
    p.permitDecisions['add:new-outlet'] = 'dismissed'
    Object.assign(p.permits[0], { number: 'B-17', applied: '2027-01-03', issued: '2027-01-10', expires: '2028-01-10', fee: 25050, changeIds: [WALL, 'add:gone'] })
    p.taskOverrides[`permit:${p.permits[0].id}/rough-in`] = { name: 'Building rough-in inspection', trade: 'building authority', phase: 'inspection', start: '2027-01-15' }
    p.taskOverrides[`permit:${p.permits[0].id}/final`] = null
    p.cabinetLines = CABINET_LINES
    p.cabinetLineId = 'hh'
    p.contingency = 10
    p.allowances = { [HOOD]: 40000 }
    p.payments = [
      { id: 'a', date: '2027-01-02', amount: 300000, payee: 'load bearing people', for: { quoteId: p.quotes[0].id } },
      { id: 'b', date: '2027-01-11', amount: 25050, payee: '', for: { permitId: p.permits[0].id } },
      { id: 'c', date: '2027-01-12', amount: 500, payee: 'Barn', for: { purchaseId: 'gone' } },
    ]
  })
}
const row = (page: Page, section: string, name: string) => page.locator(`#${section} tbody tr`, { has: page.getByRole('rowheader', { name: new RegExp(`^${name}`) }) })

test('the packet lists the Tasks as the Tasks screen does, with every warning', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(page.locator('.task').first()).toBeVisible()
  const onScreen = { phases: await page.locator('.tasks h2').allTextContents(), names: await page.locator('.task b').allTextContents(), notes: await page.locator('.task .note').allTextContents() }

  await page.goto(projectPath(projectId, 'packet'))
  const section = page.locator('#tasks')
  await expect(section.locator('thead th')).toHaveText(['Task', 'Start', 'End', 'Status', 'Trade', 'Subcontractor'])
  await expect(section.locator('.group')).toHaveText(onScreen.phases)
  await expect(section.locator('tbody b')).toHaveText(onScreen.names)
  await expect(section.locator('.note')).toHaveText(onScreen.notes)
  for (const [task, note] of [
    ['Remove Wall', 'Done, but its Change has changed since: this work may be wrong now.'],
    ['Remove Wall', 'Its accepted Quote is from load bearing people.'],
    ['Close up', 'Starts before Remove Wall (Demo).'],
    ['Close up', 'Starts before the rough-in inspection of its Building Permit has passed.'],
    ['Install Fridge', 'Starts before its Fridge is expected (2027-02-19).'],
    ['Install Sink', 'Orphaned: its Change is gone.'],
    ['Install Sink', 'Done, but its Change has gone since: this work may be wrong now.'],
    ['Building rough-in inspection', 'Failed: Header too short'],
  ]) await expect(row(page, 'tasks', task).filter({ hasText: note }), `${task}: ${note}`).toHaveCount(1)
  await expect(row(page, 'tasks', 'Remove Wall').locator('td')).toHaveText(['2027-01-01', '2027-01-02', 'Done', 'Demo', 'demo guys'])
  await expect(row(page, 'tasks', 'Install Fridge').locator('td')).toHaveText(['2027-02-01', '', 'In progress', 'Appliance installer', ''])
})

test('the packet lists the Subcontractors, then their Quotes side by side', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'packet'))
  await expect(row(page, 'subcontractors', 'load bearing people').locator('td')).toHaveText(['555-0100', 'Engineer, Framer'])
  await expect(row(page, 'subcontractors', 'sparky').locator('td')).toHaveText(['', 'Electrician'])
  const quotes = page.locator('#subcontractors .quotes')
  await expect(quotes.locator('caption')).toHaveText(['Covers Remove Wall', 'Covers a Task that no longer exists and Framing'])
  await expect(quotes.first().locator('td')).toHaveText([
    'load bearing people$9,000.00AcceptedCovers done work the Proposed Plan has since changed: renegotiate?', 'demo guys$7,500.50',
  ])
})

test('the packet lists the Purchases as the Purchases screen does, flagging those ordered for a Change since altered or gone', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'purchases'))
  await expect(page.locator('.purchases tbody tr').first()).toBeVisible()
  const notes = await page.locator('.purchases .note').allTextContents()
  const count = await page.locator('.purchases tbody tr').count()

  await page.goto(projectPath(projectId, 'packet'))
  const section = page.locator('#purchases')
  await expect(section.locator('thead th')).toHaveText(['Purchase', 'Item (model/SKU)', 'Supplier', 'Price', 'Status', 'Ordered', 'Lead Time (days)', 'Expected', 'Delivered', 'Covered by Quote'])
  await expect(section.locator('tbody tr')).toHaveCount(count)
  await expect(section.locator('.note')).toHaveText(notes)
  await expect(row(page, 'purchases', 'Fridge')).toContainText('Its Change has changed since it was ordered: cancel or return it?')
  await expect(row(page, 'purchases', 'Farm sink')).toContainText('Its Change is gone since it was ordered: cancel or return it?')
  await expect(row(page, 'purchases', 'Fridge').locator('td')).toHaveText([LONG_ITEM, 'Appliance Barn', '$1,899.99', 'Ordered', '2027-01-20', '30', 'due 2027-02-19', '', 'load bearing people, $9,000.00 (accepted)'])
  await expect(row(page, 'purchases', 'Farm sink').locator('td')).toHaveText(['Farm sink', '', '', 'Delivered', '', '', '2027-01-05', '2027-01-04', ''])
  await expect(row(page, 'purchases', 'Cooktop').locator('td')).toHaveText(['', '', '', 'Needed', '', '', '', '', ''])
})

test('the packet lists each Cabinet Line, the chosen one marked, and its Purchase', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'packet'))
  const section = page.locator('#cabinets')
  await expect(section.locator('h3')).toHaveText(['RTA Wood Cabinets, Haven Harbor Shaker (chosen)', 'Cabinets.com, Colonial'])
  await expect(section.locator('tbody tr')).toHaveText(['Tall cabinet24"84"HH-U249024$1,314.32$841.16', 'Tall cabinet24"84"Not supplied'])
  await expect(section.locator('tfoot tr').first().locator('td')).toHaveText(['', '$1,314.32 list', '$841.16 to pay'])
  await expect(section.locator('tfoot tr').last().locator('td')).toHaveText(['1 Cabinet not supplied', '$0.00 list', '$0.00 to pay'])
  await expect(row(page, 'purchases', 'Tall').locator('td')).toHaveText(['HH-U249024', 'RTA Wood Cabinets, Haven Harbor Shaker', '$841.16', 'Needed', '', '', '', '', ''])
})

test('the packet lists the Permits suggested, then each Permit with only the Changes it covers', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'packet'))
  const section = page.locator('#permits')
  await expect(section).toContainText(REMINDER)
  await expect(row(page, 'permits', 'Remove Wall').locator('td')).toHaveText(['Building', 'Needs one'])
  await expect(row(page, 'permits', 'Add Outlet').locator('td')).toHaveText(['Electrical', 'Dismissed'])
  await expect(row(page, 'permits', 'Add Gas').locator('td')).toHaveText(['Plumbing', 'Undecided'])
  await expect(section.locator('.permit h4')).toHaveText(['Building Permit B-17', 'Plumbing Permit', 'Electrical Permit', 'Mechanical Permit'])
  const [building, plumbing] = [section.locator('.permit').nth(0), section.locator('.permit').nth(1)]
  await expect(building.locator('.details td')).toHaveText(['Building', 'B-17', '2027-01-03', '2027-01-10', '2028-01-10', '$250.50', 'Remove Wall (Kitchen)add:gone (gone)'])
  await expect(building.locator('.details li')).toHaveCount(2)
  await expect(plumbing.locator('.details td')).toHaveText(['Plumbing', '', '', '', '', '', ''])
  await expect(building.locator('.inspections tbody tr')).toHaveText(['Rough-in2027-01-15FailedHeader too short', 'FramingPending', 'FinalTask deletedPending'])
})

test("the packet's Budget agrees with the Budget screen and the cover", async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'budget'))
  await expect(page.locator('.budget tbody tr').first()).toBeVisible()
  // Each row less its Allowance, which is typed in on that screen.
  const rows = () => page.locator('.budget tr').evaluateAll((all) => all.slice(1).map((tr) => [...tr.children].filter((_, i) => i !== 1).map((c) => c.textContent)))
  const onScreen = await rows()

  await page.goto(projectPath(projectId, 'packet'))
  const section = page.locator('#budget')
  await expect(section).toContainText('Contingency: 10%')
  await expect(section.locator('.budget thead th')).toHaveText(['Change', 'Allowance', 'Expected', 'Committed', 'Paid', 'Still owed'])
  expect(await rows()).toEqual(onScreen)
  await expect(row(page, 'budget', 'Modify Hood').locator('td')).toHaveText(['$400.00', '$440.00', '$0.00', '$0.00', '$0.00'])
  await expect(row(page, 'budget', 'Not tied to a Change').locator('td').nth(2)).toHaveText('$125.25') // half the Permit's fee
  const total = section.locator('.budget tfoot td')
  await expect(total.nth(2)).toHaveText('$10,091.66') // the Quote's $9,000, the Permit's $250.50 and the chosen Cabinet Line's $841.16
  for (const [i, name] of [[1, 'Budget expected'], [3, 'Budget paid'], [4, 'Budget still owed']] as const) await expect(figure(page, name)).toHaveText((await total.nth(i).textContent())!)
  await expect(section.locator('.payments tbody tr')).toHaveText([
    '2027-01-02$3,000.00load bearing peopleQuote: load bearing people, $9,000.00', '2027-01-11$250.50Permit: Building B-17', '2027-01-12$5.00Barnsomething since deleted',
  ])
})

test("on screen, a table too wide for the page scrolls within itself", async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('#tasks table')).toBeVisible()
  await page.evaluate(() => document.fonts.ready)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  const main = await page.locator('.packet').evaluate((e) => [e.scrollWidth, e.clientWidth])
  expect(main[0]).toBe(main[1])
  const table = await page.locator('#tasks .table-scroll').evaluate((e) => e.scrollWidth > e.clientWidth)
  expect(table).toBe(page.viewportSize()!.width < 700)
  await page.setViewportSize({ width: page.viewportSize()!.width, height: 6000 }) // so no list runs off the end of the page
  for (const id of LISTS) await expect(page.locator(`#${id}`)).toHaveScreenshot()
})

test('in print each list starts a page, its headings repeat and its rows stay whole', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, (p) => { // more rivals than fit side by side at their width on screen
    for (let i = 0; i < 5; i++) p.quotes.push({ ...p.quotes[1], id: `rival ${i}` })
  })
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('#tasks table')).toBeVisible()
  await page.emulateMedia({ media: 'print' })
  for (const id of LISTS) {
    const section = page.locator(`#${id}`)
    await expect(section).toHaveCSS('break-before', 'page')
    for (const scroll of await section.locator('.table-scroll').all()) await expect(scroll).toHaveCSS('overflow-x', 'visible') // or it prints clipped, and never breaks
    // A browser repeats a table's headings only if they can't be split.
    for (const head of await section.locator('thead').all()) await expect(head).toHaveCSS('break-inside', 'avoid')
    for (const tr of await section.locator('tr').all()) await expect(tr).toHaveCSS('break-inside', 'avoid')
    // Within the page's half inch margins: Letter, landscape for the Purchases.
    const width = id === 'purchases' ? 960 : 720
    await page.setViewportSize({ width, height: 900 })
    expect(await section.evaluate((e) => e.scrollWidth), `${id} fits its page`).toBeLessThanOrEqual(width)
  }
  // Repeated on every page, a total would read as that page's.
  await expect(page.locator('#budget tfoot')).toHaveCSS('display', 'table-row-group')
})
