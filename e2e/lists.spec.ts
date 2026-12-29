import { expect, type Page } from '@playwright/test'
import { editProject, saveBusyProject, test, projectPath } from './fixtures'

// The lists other than Tasks (tasks.spec.ts), which share its table, quiet fields, badges and cards.
const CLEAR = 'rgba(0, 0, 0, 0)'
const LISTS = ['subcontractors', 'selections', 'purchases', 'permits', 'cabinets', 'budget']
const [GREY, INDIGO, GREEN, RED, AMBER] = ['rgb(241, 245, 249)', 'rgb(238, 242, 255)', 'rgb(232, 245, 233)', 'rgb(253, 236, 234)', 'rgb(255, 248, 225)']
const row = (page: Page, name: string) => page.locator('.quiet tbody tr', { has: page.locator('th', { hasText: name }) })

test('each list has its columns, with money to the right', async ({ page, projectId, request }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await saveBusyProject(request, projectId)
  const columns = (table: string) => page.getByRole('table', { name: table }).locator('thead tr').last().locator('th')
  await page.goto(projectPath(projectId, 'subcontractors'))
  await expect(columns('Subcontractors')).toHaveText(['Subcontractor', 'Contact', 'Trades', 'Actions'])
  await page.goto(projectPath(projectId, 'purchases'))
  await expect(columns('Purchases')).toHaveText(['Purchase', 'Item (model/SKU)', 'Supplier', 'Price ($)', 'Status', 'Ordered', 'Lead Time (days)', 'Expected', 'Delivered', 'Covered by Quote'])
  await expect(page.getByLabel('Price of Fridge')).toHaveCSS('text-align', 'right')
  await page.goto(projectPath(projectId, 'permits'))
  await expect(columns('Suggested')).toHaveText(['Change', 'Permit', 'Decision', 'Actions'])
  await expect(page.locator('.permit-table').first().locator('th').first()).toHaveText('Type')
  await expect(page.getByLabel('Fee of Building Permit B-17')).toHaveCSS('text-align', 'right')
  await page.goto(projectPath(projectId, 'cabinets'))
  await expect(columns('Cabinets')).toHaveText(['Cabinet', 'Cabinet Code', 'Width', 'Height', 'Finish', 'Finished sides', 'Notes', ...Array(2).fill(['SKU', 'Link', 'List price ($)', 'Sale price ($)', 'Not supplied']).flat()])
  await expect(columns('Cabinets').nth(9)).toHaveCSS('text-align', 'right')
  const left = async (name: string, i: number) => (await page.locator(`.cabinet-lines thead ${name}`).nth(i).boundingBox())!.x
  for (const i of [0, 1]) expect(await left('th[scope=colgroup]', i)).toBe(await left('tr:last-child .line', i)) // each Cabinet Line's name is over its own columns
  await page.goto(projectPath(projectId, 'budget'))
  await expect(columns('Payments')).toHaveText(['Paid for', 'Date', 'Amount', 'Payee', 'Actions'])
  await expect(columns('Budget')).toHaveText(['Change', 'Allowance ($)', 'Expected', 'Committed', 'Paid', 'Still owed'])
  for (const cell of await page.getByRole('table', { name: 'Budget' }).locator(':is(th, td):nth-child(n + 2)').all()) await expect(cell).toHaveCSS('text-align', 'right')
  await expect(page.locator('.budget tfoot td').nth(1)).toHaveCSS('font-variant-numeric', 'tabular-nums')
})

test('a field looks like text until its row is pointed at or it has the focus, and one never filled in shows a dash', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  for (const [screen, label] of [
    ['purchases', 'Supplier for Cooktop'], ['purchases', 'Quote covering Cooktop'], ['permits', 'Number of Plumbing Permit'], ['permits', 'Notes on the final inspection of Plumbing Permit'],
    ['cabinets', 'SKU of Tall cabinet from RTA Wood Cabinets, Haven Harbor Shaker'], ['cabinets', 'Notes on Tall cabinet'], ['cabinets', 'Style of Cabinets.com, Colonial'], ['budget', 'Allowance for Remove Wall (Kitchen)'],
  ]) {
    await page.goto(projectPath(projectId, screen))
    const field = page.getByLabel(label, { exact: true })
    await expect(field).toHaveCSS('border-top-color', CLEAR)
    if (['Supplier', 'Number', 'Notes', 'Allowance'].some((l) => label.startsWith(l))) await expect(field).toHaveAttribute('placeholder', '–')
    await field.hover()
    await expect(field).not.toHaveCSS('border-top-color', CLEAR)
    await page.mouse.move(0, 0)
    await expect(field).toHaveCSS('border-top-color', CLEAR)
    await field.focus()
    await expect(field).not.toHaveCSS('border-top-color', CLEAR)
  }
})

test('a Purchase, a Permit suggestion, an Inspection and an accepted Quote each show their status as a badge with its word', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'purchases'))
  const status = page.getByLabel('Status of Cooktop')
  for (const [value, colour] of [['needed', GREY], ['ordered', INDIGO], ['delivered', GREEN], ['returned', GREY]]) {
    await status.selectOption(value)
    await expect(status).toHaveCSS('background-color', colour)
  }
  await page.goto(projectPath(projectId, 'permits'))
  for (const [change, word, colour] of [['Remove Wall', 'Needs one', INDIGO], ['Add Outlet', 'Dismissed', GREY], ['Add Gas', 'Undecided', AMBER]]) {
    await expect(row(page, change).locator('.badge')).toHaveText(word)
    await expect(row(page, change).locator('.badge')).toHaveCSS('background-color', colour)
  }
  const result = page.getByLabel('Result of the rough-in inspection of Building Permit B-17')
  for (const [value, colour] of [['failed', RED], ['passed', GREEN], ['pending', GREY]]) {
    await result.selectOption(value)
    await expect(result).toHaveCSS('background-color', colour)
  }
  await page.goto(projectPath(projectId, 'subcontractors'))
  await expect(page.locator('.quotes .badge')).toHaveText('Accepted')
})

test('a Permit suggestion is decided with one click or key, and the same one undoes it', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.goto(projectPath(projectId, 'permits'))
  const gas = row(page, 'Add Gas')
  await gas.getByRole('button', { name: 'Needs one' }).click()
  await expect(gas.locator('.badge')).toHaveText('Needs one')
  await page.keyboard.press('Tab')
  await expect(gas.getByRole('button', { name: 'Dismiss' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(gas.locator('.badge')).toHaveText('Dismissed')
  await page.keyboard.press('Enter')
  await expect(gas.locator('.badge')).toHaveText('Undecided')
})

test('a Purchase and a Permit are edited with the keyboard alone', async ({ page, projectId }) => {
  const tabTo = (label: string) => expect(async () => {
    const field = page.getByLabel(label, { exact: true })
    if (!(await field.evaluate((e) => e === document.activeElement))) await page.keyboard.press('Tab') // a date takes a Tab for each part
    await expect(field).toBeFocused({ timeout: 50 })
  }).toPass()
  const fill = async (fields: [string, string, string][]) => {
    await page.getByLabel(fields[0][0], { exact: true }).focus()
    for (const [label, keys] of fields) { await tabTo(label); await page.keyboard.type(keys) }
    await page.keyboard.press('Enter')
    for (const [label, , value] of fields) await expect(page.getByLabel(label, { exact: true })).toHaveValue(value)
  }
  await page.goto(projectPath(projectId, 'purchases'))
  await fill([
    ['Item for Cooktop', 'CT-30', 'CT-30'], ['Supplier for Cooktop', 'Barn', 'Barn'], ['Price of Cooktop', '899.50', '899.5'], ['Status of Cooktop', 'Ordered', 'ordered'],
    ['Order date of Cooktop', '03042027', '2027-03-04'], ['Lead Time of Cooktop', '10', '10'], ['Expected delivery of Cooktop', '03152027', '2027-03-15'], ['Delivery of Cooktop', '03162027', '2027-03-16'],
  ])
  await page.goto(projectPath(projectId, 'permits'))
  await fill([
    ['Application date of Plumbing Permit', '01032027', '2027-01-03'], ['Issue date of Plumbing Permit', '01102027', '2027-01-10'], ['Expiry date of Plumbing Permit', '01102028', '2028-01-10'], ['Fee of Plumbing Permit', '250.50', '250.5'],
  ])
  await tabTo('Delete Plumbing Permit')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { name: 'Plumbing Permit' })).toHaveCount(0)
})

test('at any width nothing is cut off or scrolls sideways but a table to compare across, and without headings every field shows its label', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, (p) => { for (let i = 0; i < 5; i++) p.quotes.push({ ...p.quotes[1], id: `rival ${i}` }) })
  for (const screen of LISTS) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.quiet').first()).toBeVisible()
    for (const width of [390, 768, 1024, 1280, 1366, 1440]) {
      await page.setViewportSize({ width, height: 900 })
      const at = `${screen} at ${width}`
      expect(await page.locator('.tasks').evaluate((e) => e.scrollWidth - e.clientWidth), at).toBe(0)
      const cells = page.locator('.quiet:not(.cabinet-lines) :is(tbody, tfoot) :is(td, th)')
      expect(await cells.evaluateAll((all) => all.filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent)), at).toEqual([])
      const unlabelled = await page.locator('.quiet:not(.cabinet-lines)').evaluateAll((tables) => tables
        .filter((t) => !(t as HTMLTableElement).tHead!.checkVisibility())
        .flatMap((t) => [...t.querySelectorAll('td:not(.actions, :empty)')].filter((c) => getComputedStyle(c, '::before').content === 'none').map((c) => c.textContent)))
      expect(unlabelled, at).toEqual([])
    }
  }
})

test('a list stays a table in any window its columns fit', async ({ page, projectId }) => {
  for (const [screen, width] of [['budget', 1024], ['subcontractors', 1024], ['purchases', 1366]] as const) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.quiet thead').first(), screen).toBeVisible()
  }
})

test('on a phone the Cabinet Lines and rival Quotes stay side by side and scroll within themselves', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await editProject(request, projectId, (p) => { for (let i = 0; i < 5; i++) p.quotes.push({ ...p.quotes[1], id: `rival ${i}` }) })
  await page.setViewportSize({ width: 390, height: 844 })
  for (const [screen, table] of [['cabinets', '.cabinet-lines'], ['subcontractors', '.quotes']]) {
    await page.goto(projectPath(projectId, screen))
    const box = page.locator('.table-scroll', { has: page.locator(table) }).first()
    await expect(box).toBeVisible()
    expect(await box.evaluate((e) => e.scrollWidth > e.clientWidth), screen).toBe(true)
    await expect(box.locator('table')).toHaveCSS('display', 'table')
  }
})

test('each list prints whole on a letter page', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.setViewportSize({ width: 720, height: 960 }) // 7.5in by 10in, inside the margins
  for (const screen of LISTS) {
    await page.goto(projectPath(projectId, screen))
    await expect(page.locator('.quiet').first()).toBeVisible()
    await page.emulateMedia({ media: 'print' })
    expect(await page.evaluate(() => document.documentElement.scrollWidth), screen).toBeLessThanOrEqual(720)
    for (const heading of await page.locator('.quiet thead th:not(.actions, .sku-link)').all()) await expect(heading, screen).toBeVisible()
    for (const link of await page.locator('.sku-link > *, .purchase-table a').all()) await expect(link).toBeHidden() // nothing to open on paper
    for (const actions of await page.locator('.quiet .actions').all()) await expect(actions, screen).toBeHidden()
    await page.emulateMedia({ media: 'screen' })
  }
})

test('a Permit prints only the Changes it covers', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  await page.emulateMedia({ media: 'print' })
  await page.goto(projectPath(projectId, 'permits'))
  await expect(page.locator('article.permit').first().locator('fieldset label:visible')).toHaveText(['Remove Wall (Kitchen)', 'add:gone (gone)'])
})

test("a Cabinet's Notes are the same on the Cabinets page and in the plan editor, take several lines, and can be undone", async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const notes = page.getByLabel('Notes on Tall cabinet')
  const undo = page.getByRole('button', { name: 'Undo' })
  const inPanel = page.locator('aside').getByRole('textbox', { name: 'Notes', exact: true })
  const tall = page.locator('.workspace svg g.box.tall-cabinet').first()

  await page.goto(projectPath(projectId, 'change-plan'))
  await page.locator('.changes li').first().waitFor() // allTextContents doesn't wait
  const changes = await page.locator('.changes li').allTextContents()
  await page.goto(projectPath(projectId, 'cabinets'))
  await notes.click()
  await page.keyboard.type(' ask about soft-close')
  await page.keyboard.press('Enter')
  await expect(undo).toBeDisabled() // Enter only started a new line
  await page.keyboard.type('filler strip on left ')
  let done = saved()
  await page.keyboard.press('Tab')
  await expect(page.getByLabel(/^SKU of Tall cabinet from RTA/)).toBeFocused()
  await done
  await expect(notes).toHaveValue('ask about soft-close\nfiller strip on left')
  expect(await notes.evaluate((e) => e.scrollHeight - e.clientHeight)).toBeLessThanOrEqual(1) // both lines show

  await page.goto(projectPath(projectId, 'change-plan'))
  await expect(page.locator('.changes li')).toHaveText(changes)
  await page.goto(projectPath(projectId, 'proposed'))
  await tall.click()
  await expect(inPanel).toHaveValue('ask about soft-close\nfiller strip on left')
  await inPanel.fill('push to open')
  done = saved()
  await page.keyboard.press('Tab')
  await done
  await page.goto(projectPath(projectId, 'cabinets'))
  await expect(notes).toHaveValue('push to open')

  await notes.fill('  push to open\n')
  await page.keyboard.press('Tab')
  await expect(notes).toHaveValue('push to open') // nothing new, so nothing to undo
  await expect(undo).toBeDisabled()
  await notes.fill('')
  await page.keyboard.press('Tab')
  await undo.click()
  await expect(notes).toHaveValue('push to open')
  await page.getByRole('searchbox').fill('push open')
  await expect(page.getByRole('status')).toHaveText('1 of 1 Cabinet')
})

test('a Countertop is priced by its area and the Unit Price of its material, until a real price is typed', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => {
    const points = (y: number, w: number, h: number) => [[0, y], [w, y], [w, y + h], [0, y + h]].map(([x, y]) => ({ x: x * 16, y: y * 16 }))
    p.proposedPlan.countertops.push({ id: 'top', points: points(0, 240, 25.5), height: 576, material: 'Quartz' }, { id: 'bare', points: points(60, 120, 24), height: 576 })
    p.proposedPlan.flooring.push({ id: 'floor', points: points(0, 120, 120), material: 'quartz' })
    p.allowances = { ...p.allowances, 'add:top': 100000 }
  })
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const unit = page.getByLabel('Unit Price of Quartz Countertop')
  const price = page.getByLabel('Price of Countertop', { exact: true }).first()
  const units = page.getByRole('table', { name: 'Unit Prices' })
  const inBudget = page.locator('.budget tbody tr', { hasText: 'Add Countertop' }).first()
  const SUM = '42.5 sq ft × $65.00 = $2,762.50'

  await page.goto(projectPath(projectId, 'purchases'))
  await expect(units.locator('tbody tr')).toHaveCount(3)
  await expect(units.locator('tbody tr', { hasText: 'no material set' })).toContainText('20 sq ft')
  await expect(units.locator('tbody tr', { hasText: 'no material set' }).locator('input')).toHaveCount(0)
  await unit.fill('-5')
  await unit.press('Enter')
  await expect(unit).toHaveValue('')
  await expect(price).toHaveAttribute('placeholder', '–')
  let done = saved()
  await unit.fill('65')
  await unit.press('Enter')
  await done
  await expect(price).toHaveAttribute('placeholder', '2762.5')
  await expect(page.locator('.purchase-table small')).toHaveText(['42.5 sq ft × $65.00'])
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)

  await page.goto(projectPath(projectId, 'budget'))
  await expect(inBudget.locator('small')).toHaveText(SUM)
  await expect(inBudget.locator('td').nth(1)).toHaveText('$2,762.50')
  await expect(inBudget.locator('td').nth(2)).toHaveText('$0.00')
  await expect(inBudget.locator('input')).toHaveValue('1000') // the Allowance it stands in for is kept
  await page.goto(projectPath(projectId, 'packet'))
  await expect(page.locator('#purchases tbody tr', { hasText: SUM })).toHaveCount(1)
  await expect(page.locator('#budget tbody tr', { hasText: SUM })).toHaveCount(1)
  await expect(page.locator('#purchases tr', { hasText: 'Quartz' }).filter({ hasText: '$65.00' }).last()).toContainText('42.5 sq ft')

  await page.goto(projectPath(projectId, 'purchases'))
  await expect(unit).toHaveValue('65')
  done = saved()
  await price.fill('2500')
  await price.press('Enter')
  await done
  await expect(page.locator('.purchase-table small')).toHaveCount(0)
  await page.goto(projectPath(projectId, 'budget'))
  await expect(inBudget.locator('td').nth(2)).toHaveText('$2,500.00')
  await expect(inBudget.locator('small')).toHaveCount(0)
})
