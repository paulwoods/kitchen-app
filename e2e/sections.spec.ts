import { expect, type Page } from '@playwright/test'
import { openSection, planToClient, projectPath, saveProjectWithEveryColour, test, pickTool } from './fixtures'

// The sections of the plans' side panel: one is open at a time, and the panel itself never scrolls.
const summary = (page: Page, name: string) => page.locator('aside summary', { hasText: name })
const headings = (page: Page) => page.locator('aside summary')
const open = (page: Page) => page.locator('aside details[open] > summary')
const title = (page: Page) => page.locator('aside h2').first()
const field = (page: Page, label: string) => page.locator('aside').getByLabel(label, { exact: true })
const unsaved = (page: Page) => page.getByRole('status').filter({ hasText: 'not changed' })
const COUNT = /^Changes \(\d+\) · \$[\d,]+\.\d\d( \d+ not priced)?$/

const press = async (page: Page, target: string) => {
  const at = page.locator(`.workspace > svg ${target}`).first()
  await at.dispatchEvent('pointerdown', { button: 0, pointerId: 1 })
  await at.dispatchEvent('pointerup', { button: 0, pointerId: 1 })
}
const pressEmpty = (page: Page) => page.locator('.workspace > svg').click({ position: { x: 5, y: 5 } })
// Places one from the palette in open floor.
const place = async (page: Page, name: string) => {
  await pickTool(page, name)
  const at = await planToClient(page, 700, 1000)
  await page.mouse.click(at.x, at.y)
}
const drawCrown = async (page: Page) => {
  await pickTool(page, 'Crown molding')
  for (const x of [300, 900]) {
    const at = await planToClient(page, x, 1000)
    await page.mouse.click(at.x, at.y)
  }
  await page.keyboard.press('Enter')
}
// What the open section holds: its fields by label, a group of them only by its legend, and the start of any other line or button.
const contents = (page: Page) =>
  page.locator('aside details[open]').evaluate((d) =>
    [...d.querySelectorAll('legend, :not(fieldset) > :is(label, p, button)')]
      .filter((e) => !e.parentElement!.closest('p'))
      .map((e) => (e.tagName === 'LABEL' ? [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join('') : e.textContent!).trim()))

const BOX_SIZE = ['Width', 'Depth', 'Height', 'Height off floor', 'Angle (°)']
const TYPICAL = "Only typical: check the maker's instructions."
const HOOKUPS = ['Volts', 'Amps', 'Gas', 'Water supply', 'Drain', 'Exhaust vent']
const ELEMENTS: [name: string, go: (page: Page) => Promise<void>, sections: Record<string, (string | RegExp)[]>][] = [
  ['Island', (page) => place(page, 'Island'), {
    Details: ['Name', 'Cabinet Code', 'Finish', 'Inside finish', 'Finished left side', 'Finished right side', 'Notes'],
    'Size and position': BOX_SIZE,
    Front: ['Front Layout', 'Row 1', 'Row 1 height', 'Remove row 1', 'Row 2', 'Row 2 glass', 'Row 2 roll-out trays', 'Row 2 shelves', /^Row 2 height: /, 'Remove row 2', 'Add row'],
  }],
  ['Base end panel', (page) => place(page, 'Base end panel'), { Details: ['Name', 'Cabinet Code', 'Finish', 'Notes'], 'Size and position': BOX_SIZE }],
  ['Crown molding', drawCrown, {
    Details: ['Name', 'Cabinet Code', 'Finish', 'Notes'],
    'Size and position': ['Line 1', /^Total length, with miters: /, 'Flip side', 'Depth', 'Height', 'Height off floor'],
  }],
  ['Range', (page) => place(page, 'Range'), { Details: ['Name', 'Finish', 'Utility Points: none'], 'Size and position': BOX_SIZE, Hookups: ['Usual for electricUsual for gas', TYPICAL, ...HOOKUPS] }],
  ['Sink', (page) => place(page, 'Sink'), { Details: ['Name', 'Finish', 'Utility Points: none'], 'Size and position': BOX_SIZE, Hookups: ['Fill in usual hookups', TYPICAL, ...HOOKUPS], Cutout: [/^The opening it fits into/, 'Cutout width', 'Cutout height', 'Cutout depth'] }],
  ['Outlet', (page) => place(page, 'Outlet'), { Details: ['Serves', 'Volts', 'Amps'], 'Size and position': ['Height off floor'] }],
  ['Wall', async (page) => {
    const at = await planToClient(page, 512, 1920)
    await page.mouse.click(at.x, at.y)
  }, { Details: ['Load-bearing', /^Join with in-line Wall$/], 'Size and position': ['Length', 'Angle (°)', 'Thickness', 'Height'] }],
  ['Door', (page) => press(page, '.opening.door .gap'), { 'Size and position': ['Start along Wall', 'Width', 'Height', 'Sill height'], Door: ['Door type', /^Flip hingesFlip side$/] }],
  ['Window', (page) => press(page, '.opening.window .gap'), { 'Size and position': ['Start along Wall', 'Width', 'Height', 'Sill height'] }],
  ['Cased opening', (page) => press(page, '.opening.cased-opening .gap'), { 'Size and position': ['Start along Wall', 'Width', 'Height', 'Sill height'] }],
  ['Countertop', (page) => press(page, '.countertop polygon'), { Details: ['Material', /^Spans \d Cabinet/], 'Size and position': ['Side 1', 'Side 2', 'Side 3', 'Side 4', 'Counter height'] }],
  ['Flooring', (page) => press(page, '.flooring polygon'), { Details: ['Material'] }],
  ['Space', (page) => press(page, '.space polygon'), { Details: ['Name'], 'Size and position': ['Ceiling height'] }],
]

// Nothing in the panel but the open section scrolls, and its headings and buttons are all in view.
const expectStill = async (page: Page) => {
  const overflow = (e: Element) => e.scrollHeight - e.clientHeight
  expect(await page.locator('aside').evaluate(overflow)).toBeLessThanOrEqual(0)
  for (const item of [...(await headings(page).all()), ...(await page.locator('aside .actions button').all())]) await expect(item).toBeInViewport({ ratio: 0.99 })
}

for (const screen of ['existing', 'proposed'])
  test(`each kind of element has its fields in sections, and the panel never scrolls, on the ${screen} plan`, async ({ page, projectId, request }) => {
    test.slow()
    await saveProjectWithEveryColour(request, projectId)
    const wide = page.viewportSize()!.width > 700
    if (wide) await page.setViewportSize({ width: 1440, height: 720 })
    await page.goto(projectPath(projectId, screen))
    for (const [name, go, sections] of ELEMENTS) {
      await go(page)
      await expect(title(page)).toHaveText(new RegExp(`^${name}( \\d+)?$`)) // numbered when there are several
      await expect(headings(page)).toHaveText([...Object.keys(sections), ...(screen === 'proposed' ? [COUNT] : []), 'Legend'])
      const all = Object.entries(sections)
      for (const [section, holds] of all) {
        await openSection(page, section)
        await expect(open(page)).toHaveText([section])
        const expected = screen === 'proposed' ? holds.filter((h) => !String(h).includes('Join')) : holds
        await expect.poll(() => contents(page), `${name}: ${section}`).toEqual(expected.map((h) => (typeof h === 'string' ? h : expect.stringMatching(h))))
        if (wide) await expectStill(page)
      }
      for (const section of [...(screen === 'proposed' ? ['Changes'] : []), 'Legend']) {
        await openSection(page, section)
        await expect(open(page)).toHaveCount(1)
        if (wide) await expectStill(page)
      }
      await pressEmpty(page)
    }
  })

test('a section too tall for the room left scrolls inside itself, but on a phone the page does', async ({ page, projectId }) => {
  const wide = page.viewportSize()!.width > 700
  if (wide) await page.setViewportSize({ width: 1440, height: 600 })
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, 'g.box.cabinets')
  for (const section of ['Details', 'Front', 'Changes', 'Legend']) {
    await openSection(page, section)
    const opened = page.locator('aside details[open]')
    const hidden = await opened.evaluate((d) => d.scrollHeight - d.clientHeight)
    if (wide) {
      expect(hidden).toBeGreaterThan(0)
      await opened.evaluate((d) => d.scrollTo(0, d.scrollHeight))
      expect(await opened.evaluate((d) => d.scrollTop)).toBeGreaterThan(0)
      await expectStill(page)
    } else {
      expect(hidden).toBeLessThanOrEqual(0)
      expect(await page.locator('aside').evaluate((a) => a.scrollHeight - a.clientHeight)).toBeLessThanOrEqual(0)
    }
  }
})

test('selecting opens the field section last used, or the first one, across reloads', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await expect(open(page)).toHaveText([COUNT])
  await press(page, 'g.box.cabinets')
  await expect(open(page)).toHaveText(['Details'])
  await summary(page, 'Front').click()
  await expect(open(page)).toHaveText(['Front'])
  await press(page, 'g.box.appliances') // it has no Front
  await expect(open(page)).toHaveText(['Details'])
  for (const other of ['Changes', 'Legend']) {
    await openSection(page, other)
    await press(page, 'g.box.cabinets') // even the same one again
    await expect(open(page)).toHaveText(['Front'])
  }
  await page.reload()
  await expect(open(page)).toHaveText([COUNT])
  await press(page, 'g.box.cabinets')
  await expect(open(page)).toHaveText(['Front'])
  await openSection(page, 'Legend')
  await page.locator('aside').getByRole('button', { name: /^Duplicate/ }).click()
  await expect(open(page)).toHaveText(['Front']) // the copy's
  await openSection(page, 'Legend')
  await place(page, 'Island')
  await expect(open(page)).toHaveText(['Front'])
  await pressEmpty(page)
  await expect(open(page)).toHaveText([COUNT])
  await page.goto(projectPath(projectId, 'existing')) // which shares it
  await expect(open(page)).toHaveCount(0)
  await expect(page.locator('aside .hint')).toBeVisible()
  await press(page, 'g.box.cabinets')
  await expect(open(page)).toHaveText(['Front'])
})

test('picking from Stacked here opens the field section last used, even from Legend', async ({ page, projectId, request }) => {
  await saveProjectWithEveryColour(request, projectId)
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, 'g.box.cabinets')
  await openSection(page, 'Size and position')
  await openSection(page, 'Legend')
  await page.getByRole('region', { name: 'Stacked here' }).getByRole('button', { name: 'Countertop' }).click()
  await expect(title(page)).toHaveText('Countertop')
  await expect(open(page)).toHaveText(['Size and position'])
})

test('picking a Change selects its element and leaves Changes open, until it is pressed on the plan', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const name of ['Hood', 'Tall']) {
    await page.locator('aside button.pick', { hasText: name }).first().click()
    await expect(title(page)).toContainText(name)
    await expect(open(page)).toHaveText([COUNT])
    await expect(headings(page).first()).toHaveText('Details')
  }
  await press(page, 'g.box.cabinets')
  await expect(open(page)).toHaveText(['Details'])
})

test('the Change Plan has only Changes, counted, and Legend, and pressing an element shows its Change', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'change-plan'))
  await expect(headings(page)).toHaveText([COUNT, 'Legend'])
  await expect(open(page)).toContainText([`Changes (${await page.locator('aside .changes li:has(> .change)').count()})`])
  await expect(page.locator('aside .hint')).toBeVisible()
  const wide = page.viewportSize()!.width > 700
  if (wide) await expectStill(page)
  await openSection(page, 'Legend')
  if (wide) await expectStill(page)
  await press(page, 'g.box.cabinets')
  await expect(open(page)).toHaveText([COUNT])
  await expect(page.locator('aside li.active')).toHaveCount(1)
})

test('sections open and close from the keyboard, one at a time', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, 'g.box.cabinets')
  await summary(page, 'Details').focus()
  await page.keyboard.press('Enter')
  await expect(open(page)).toHaveCount(0)
  await page.keyboard.press('Tab')
  await expect(summary(page, 'Size and position')).toBeFocused()
  await page.keyboard.press('Space')
  await expect(open(page)).toHaveText(['Size and position'])
  await page.keyboard.press('Tab')
  await expect(field(page, 'Width')).toBeFocused()
  await summary(page, 'Legend').focus()
  await page.keyboard.press('Enter')
  await expect(open(page)).toHaveText(['Legend'])
})

test("closing a section on a value that can't be saved names it and puts the saved one back; one that can is saved", async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await press(page, 'g.box.cabinets')
  await openSection(page, 'Size and position')
  const before = await field(page, 'Width').inputValue()
  for (const other of ['Size and position', 'Details', 'Legend']) {
    await field(page, 'Width').fill('abc')
    await summary(page, other).click()
    await expect(unsaved(page)).toHaveText('Width not changed: “abc” can\'t be used here.')
    await openSection(page, 'Size and position')
    await expect(field(page, 'Width')).toHaveValue(before)
    await expect(field(page, 'Width')).toHaveAttribute('aria-invalid', 'false')
    await press(page, 'g.box.cabinets')
    await expect(unsaved(page)).toHaveCount(0)
  }
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled()
  await field(page, 'Width').fill('20')
  await summary(page, 'Details').click()
  await openSection(page, 'Size and position')
  await expect(field(page, 'Width')).toHaveValue('20"')
  await expect(page.getByRole('status')).toHaveCount(0)
})

test("a tool's hint and field stay above the sections", async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const [tool, label] of [['Countertop', 'Overhang'], ['Flooring', 'Material'], ['Space', 'Name']]) {
    await page.getByRole('banner').getByRole('button', { name: tool, exact: true }).click()
    await expect(headings(page)).toHaveText([COUNT, 'Legend'])
    for (const section of ['Changes', 'Legend']) {
      await openSection(page, section)
      await expect(field(page, label)).toBeVisible()
      await expect(page.locator('aside .hint').first()).toContainText('Esc cancels')
    }
  }
})

test('the Changes print whichever section is open', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await press(page, 'g.box.cabinets')
  await openSection(page, 'Legend')
  await pressEmpty(page)
  await openSection(page, 'Legend')
  await page.emulateMedia({ media: 'print' })
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')))
  await expect(page.locator('aside').getByRole('heading', { name: 'Changes' })).toBeVisible()
  await expect(page.locator('aside .changes li').first()).toBeVisible()
  await expect(page.locator('aside .legend')).toBeHidden()
  await page.evaluate(() => window.dispatchEvent(new Event('afterprint')))
  await expect(open(page)).toHaveText(['Legend'])
})

test('Enter on a heading opens its section, and does not finish what is being drawn', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const tool of ['Flooring', 'Crown molding']) {
    if (tool === 'Flooring') await page.getByRole('button', { name: tool, exact: true }).click()
    else await pickTool(page, tool)
    for (const x of [300, 900]) {
      const at = await planToClient(page, x, 1000)
      await page.mouse.click(at.x, at.y)
    }
    await summary(page, 'Legend').focus()
    await page.keyboard.press('Enter')
    await expect(open(page)).toHaveText(['Legend'])
    await expect(page.getByRole('status')).toHaveCount(0)
    await expect(headings(page)).toHaveText([COUNT, 'Legend']) // nothing was placed, so nothing is selected
    await page.keyboard.press('Escape')
    await openSection(page, 'Changes')
  }
})
