import { expect, type Page } from '@playwright/test'
import { dropOnPlan, editProject, openSection, pickTool, planToClient, projectPath, saveProjectWithEveryColour, test } from './fixtures'

// What becomes of a value typed in the side panel when the next press is on the plan.
const cabinet = (page: Page, i: number) => page.locator('.workspace svg g.box.cabinets').nth(i) // not 1: on a phone, a Wall's number is over it
const PRESS = { force: true } // once a Cabinet is selected, its outline over it takes the press for it, which Playwright would otherwise wait out
const field = (page: Page, label: string) => page.locator('aside').getByLabel(label, { exact: true })
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' })

async function drag(page: Page, i: number) {
  await cabinet(page, i).scrollIntoViewIfNeeded() // on a phone the panel is below the plan
  const { x, y, width, height } = (await cabinet(page, i).boundingBox())!
  await page.mouse.move(x + width / 2, y + height / 2)
  await page.mouse.down()
  await page.mouse.move(x + width / 2 + 60, y + height / 2 + 60, { steps: 5 })
  await page.mouse.up()
}
const place = (page: Page, i: number) => cabinet(page, i).locator('g').getAttribute('transform')

for (const screen of ['existing', 'proposed'])
  test(`a value typed in the panel is saved when another Cabinet is pressed on the ${screen} plan`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    for (const [section, label, typed, saved] of [['Size and position', 'Width', '20', '20"'], ['Details', 'Finish', 'oak', 'oak']]) {
      await cabinet(page, 0).click(PRESS)
      await openSection(page, section)
      const before = await field(page, label).inputValue()
      await field(page, label).fill(typed)
      await cabinet(page, 2).click(PRESS)
      await expect(field(page, label)).toHaveValue(before) // the other Cabinet's, which was never typed in
      await cabinet(page, 0).click(PRESS)
      await expect(field(page, label)).toHaveValue(saved)
      await undo(page).click()
      await expect(undo(page)).toBeDisabled() // the value was the only step
      await cabinet(page, 0).click(PRESS)
      await expect(field(page, label)).toHaveValue(before)
    }
  })

test('a value typed in the panel is kept when the same Cabinet is pressed', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Size and position')
  await field(page, 'Width').fill('20')
  await cabinet(page, 0).click(PRESS)
  await expect(field(page, 'Width')).toHaveValue('20"')
  await undo(page).click()
  await expect(undo(page)).toBeDisabled()
})

for (const [which, i] of [['the same', 0], ['another', 2]] as const)
  test(`a value typed in the panel and a drag of ${which} Cabinet are both kept, an Undo step each`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, 'existing'))
    await cabinet(page, 0).click(PRESS)
    await field(page, 'Finish').fill('oak')
    const from = await place(page, i)
    await drag(page, i)
    expect(await place(page, i)).not.toBe(from)
    await cabinet(page, 0).click(PRESS)
    await expect(field(page, 'Finish')).toHaveValue('oak')
    await undo(page).click()
    expect(await place(page, i)).toBe(from)
    await cabinet(page, 0).click(PRESS)
    await expect(field(page, 'Finish')).toHaveValue('oak')
    await undo(page).click()
    await expect(undo(page)).toBeDisabled()
  })

const unsaved = (page: Page) => page.getByRole('status').filter({ hasText: 'not changed' })
const WAYS: [name: string, go: (page: Page) => Promise<void>][] = [
  ['another Cabinet is pressed', (page) => cabinet(page, 2).click(PRESS)],
  ['empty plan is pressed', (page) => page.locator('.workspace svg').first().click({ position: { x: 5, y: 5 } })],
  ['a tool is picked', (page) => page.getByRole('button', { name: 'Draw Walls' }).click()],
  ['a Change is clicked', async (page) => {
    await openSection(page, 'Changes')
    await page.locator('aside button.pick', { hasText: 'Hood' }).first().click()
  }],
]
for (const [name, go] of WAYS)
  test(`a value that can't be saved is named when ${name}, until the next press on the plan`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, 'proposed'))
    await cabinet(page, 0).click(PRESS)
    await openSection(page, 'Size and position')
    await field(page, 'Width').fill('abc')
    await go(page)
    await expect(unsaved(page)).toHaveText('Width not changed: “abc” can\'t be used here.')
    await expect(undo(page)).toBeDisabled()
    await page.locator('.workspace svg').first().click({ position: { x: 5, y: 5 } })
    await expect(unsaved(page)).toHaveCount(0)
  })

test('a length the plan refuses is named in the same words', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  const pressWindow = async () => {
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    const at = await planToClient(page, 3072, 352)
    await page.mouse.click(at.x, at.y)
    await expect(page.locator('aside h2')).toHaveText('Window')
  }
  await pressWindow()
  const before = await field(page, 'Width').inputValue()
  await field(page, 'Width').fill('900')
  await cabinet(page, 0).click(PRESS)
  await expect(unsaved(page)).toHaveText('Width not changed: “900” can\'t be used here.')
  await pressWindow()
  await expect(unsaved(page)).toHaveCount(0)
  await expect(field(page, 'Width')).toHaveValue(before)
})

test("a value that can't be saved stays, in red and with no message, while its panel is open", async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Size and position')
  const before = await field(page, 'Width').inputValue()
  for (const leave of [() => page.keyboard.press('Tab'), () => page.keyboard.press('Enter'), () => cabinet(page, 0).click(PRESS)]) {
    await field(page, 'Width').fill('abc')
    await leave()
    await expect(field(page, 'Width')).toHaveAttribute('aria-invalid', 'true')
    await expect(field(page, 'Width')).toHaveValue('abc')
    await expect(page.getByRole('status')).toHaveCount(0)
  }
  // Typed back as it was, there is nothing left to say.
  await field(page, 'Width').fill(before)
  await cabinet(page, 2).click(PRESS)
  await expect(page.locator('aside h2')).toBeVisible()
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('no message follows deleting the Cabinet whose field held the value', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Size and position')
  await field(page, 'Width').fill('abc')
  await page.locator('aside').getByRole('button', { name: 'Delete' }).click()
  await expect(undo(page)).toBeEnabled()
  await expect(page.getByRole('status')).toHaveCount(0)
})

for (const [name, go] of WAYS.filter(([name]) => name !== 'empty plan is pressed'))
  test(`a Side length its Countertop refuses says why when ${name}, in place of that message`, async ({ page, projectId, request }) => {
    await saveProjectWithEveryColour(request, projectId)
    await page.goto(projectPath(projectId, 'proposed'))
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    const at = await planToClient(page, 2496, 3000) // on its outline
    await page.mouse.click(at.x, at.y)
    await expect(page.locator('aside h2').first()).toHaveText('Countertop')
    await openSection(page, 'Size and position')
    await field(page, 'Side 1').fill('900')
    await go(page)
    await expect(field(page, 'Side 1')).toHaveCount(0)
    await expect(page.getByRole('status')).toHaveText(/^Side 1 can be at most/)
  })

test('the message about one Cabinet stays when another is deleted', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Size and position')
  await field(page, 'Width').fill('abc')
  await cabinet(page, 2).click(PRESS)
  await page.locator('aside').getByRole('button', { name: 'Delete' }).click()
  await expect(undo(page)).toBeEnabled()
  await expect(unsaved(page)).toHaveCount(1)
})

test('the same value typed another way adds no Undo step', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Size and position')
  await field(page, 'Width').fill('24')
  await cabinet(page, 2).click(PRESS)
  await expect(undo(page)).toBeDisabled()
  await expect(page.getByRole('status')).toHaveCount(0)
})

test('double-clicking a Cabinet after typing in its panel saves the value and duplicates it', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  const count = await page.locator('.workspace svg g.box.cabinets').count()
  await field(page, 'Finish').fill('oak')
  await cabinet(page, 0).dblclick(PRESS)
  await expect(page.locator('.workspace svg g.box.cabinets')).toHaveCount(count + 1)
  await expect(field(page, 'Finish')).toHaveValue('oak') // the copy's
})

for (const [typed, message] of [['3', []], ['wide', ['Overhang not changed: “wide” can\'t be used here.']]] as const)
  test(`an Overhang of ${typed}, being typed when a Countertop is dragged out by touch, is ${message.length ? 'named' : 'saved'}`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, 'existing'))
    const tool = page.getByRole('banner').getByRole('button', { name: 'Countertop', exact: true })
    await tool.click()
    await field(page, 'Overhang').fill(typed)
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    const [a, b] = [await planToClient(page, 3184, 2272), await planToClient(page, 3568, 2688)]
    const cdp = await page.context().newCDPSession(page) // a finger, unlike a mouse, moves no focus while it drags
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [a] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [b] })
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page.locator('aside h2')).toHaveText('Countertop')
    await expect(page.getByRole('status')).toHaveText([...message])
    await tool.click()
    await expect(field(page, 'Overhang')).toHaveValue(message.length ? '1 1/2"' : '3"')
  })

// By role: the text in a textarea counts as part of the label around it.
const notes = (page: Page) => page.locator('aside').getByRole('textbox', { name: 'Notes', exact: true })
for (const screen of ['existing', 'proposed'])
  test(`a Cabinet's Notes take several lines and are saved on leaving the field on the ${screen} plan`, async ({ page, projectId }) => {
    await page.goto(projectPath(projectId, screen))
    await expect(cabinet(page, 0)).toBeVisible()
    const changes = await page.locator('aside .changes li').count()
    await cabinet(page, 0).click(PRESS)
    await notes(page).click()
    await page.keyboard.type('  soft-close hinges')
    await page.keyboard.press('Enter')
    await expect(undo(page)).toBeDisabled() // Enter only started a new line
    await page.keyboard.type('filler strip on left ')
    const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
    await page.keyboard.press('Tab')
    await expect(notes(page)).toHaveValue('soft-close hinges\nfiller strip on left')
    await saved
    await page.reload()
    await expect(cabinet(page, 0)).toBeVisible()
    await expect(page.locator('aside .changes li')).toHaveCount(changes)
    await cabinet(page, 0).click(PRESS)
    await expect(notes(page)).toHaveValue('soft-close hinges\nfiller strip on left')

    await notes(page).fill('push to open')
    await cabinet(page, 2).click(PRESS)
    await expect(notes(page)).toHaveValue('')
    await undo(page).click()
    await cabinet(page, 0).click(PRESS)
    await expect(notes(page)).toHaveValue('soft-close hinges\nfiller strip on left')

    await page.locator('aside').getByRole('button', { name: /^Duplicate/ }).click()
    await expect(undo(page)).toBeEnabled()
    await expect(notes(page)).toHaveValue('') // the copy's
  })

test('a replacement Cabinet starts with no Notes, and the original keeps its own on the Existing Plan', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  const saved = page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  await notes(page).fill('soft-close hinges')
  await page.keyboard.press('Tab')
  await saved
  await page.goto(projectPath(projectId, 'proposed'))
  await cabinet(page, 0).click(PRESS)
  await expect(notes(page)).toHaveValue('soft-close hinges') // carried there
  await page.locator('aside').getByRole('button', { name: /^Replace/ }).click()
  await expect(notes(page)).toHaveValue('')
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await expect(notes(page)).toHaveValue('soft-close hinges')
})

test('an Appliance or Fixture has no Notes field', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const kind of ['appliances', 'fixtures']) {
    await page.locator(`.workspace svg g.box.${kind}`).first().click()
    await expect(field(page, 'Finish')).toBeVisible()
    await expect(notes(page)).toHaveCount(0)
  }
})

const side = (page: Page, which: 'left' | 'right') => page.locator('aside').getByRole('checkbox', { name: `Finished ${which} side` })
test("a Cabinet's Finished Sides are ticked in its panel, carried to the Proposed Plan, and a Modify when changed there", async ({ page, projectId }) => {
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await expect(side(page, 'left')).not.toBeChecked()
  await expect(side(page, 'right')).not.toBeChecked()
  let done = saved()
  await side(page, 'left').check()
  await done
  await page.reload()
  await cabinet(page, 0).click(PRESS)
  await expect(side(page, 'left')).toBeChecked()
  await expect(side(page, 'right')).not.toBeChecked()

  await page.goto(projectPath(projectId, 'proposed'))
  const differences = page.locator('aside .changes .differences li', { hasText: 'finished' })
  await cabinet(page, 0).click(PRESS)
  await expect(side(page, 'left')).toBeChecked() // carried there
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)
  await openSection(page, 'Details')
  await side(page, 'left').uncheck()
  await side(page, 'right').check()
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['finished left side: yes → no', 'finished right side: no → yes'])
  await undo(page).click()
  await expect(differences).toHaveText(['finished left side: yes → no'])
  await cabinet(page, 0).click(PRESS)
  await expect(side(page, 'right')).not.toBeChecked()
  await side(page, 'left').check()
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)

  await page.locator('aside').getByRole('button', { name: /^Replace/ }).click()
  await expect(side(page, 'left')).toBeChecked()
  await page.locator('aside').getByRole('button', { name: /^Duplicate/ }).click()
  await expect(side(page, 'left')).not.toBeChecked() // the copy's
})

test("a Cabinet's Front is set in its panel, carried to the Proposed Plan, and a Modify when changed there", async ({ page, projectId }) => {
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const choice = (name: string) => page.locator('aside').getByRole('combobox', { name, exact: true })
  const button = (name: string | RegExp) => page.locator('aside').getByRole('button', { name })
  const differences = page.locator('aside .changes .differences li', { hasText: 'front' })
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Front')
  await expect(choice('Front Layout')).toHaveValue('')
  const usual = await choice('Front Layout').locator('option').first().textContent()
  const done = saved()
  await choice('Front Layout').selectOption('4 drawers')
  await done
  await page.reload()
  await cabinet(page, 0).click(PRESS)
  await expect(choice('Front Layout')).toHaveValue('drawers-4')

  await page.goto(projectPath(projectId, 'proposed'))
  await cabinet(page, 0).click(PRESS)
  await expect(choice('Front Layout')).toHaveValue('drawers-4') // carried there
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)
  await openSection(page, 'Front')
  await choice('Front Layout').selectOption('3 drawers')
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['front: 4 drawers → 3 drawers'])
  await openSection(page, 'Front')
  await button('Remove row 2').click()
  await choice('Row 2').selectOption('Single door')
  await choice('Row 2 hinges').selectOption('Right')
  await page.locator('aside').getByRole('checkbox', { name: 'Row 2 glass' }).check()
  await field(page, 'Row 1 height').fill('7')
  await field(page, 'Row 1 height').press('Enter')
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['front: 4 drawers → 7" drawer, single glass door hinged right'])
  await openSection(page, 'Front')
  await expect(choice('Front Layout')).toHaveValue('rows')
  await field(page, 'Row 1 height').fill('200')
  await field(page, 'Row 1 height').press('Enter')
  await expect(field(page, 'Row 1 height')).toHaveAttribute('aria-invalid', 'true')
  await field(page, 'Row 1 height').fill('7')
  await field(page, 'Row 1 height').press('Enter')
  await button('Add row').click()
  await expect(choice('Row 3')).toHaveValue('door')
  await undo(page).click()
  await cabinet(page, 0).click(PRESS)
  await expect(choice('Row 3')).toHaveCount(0)
  await page.getByRole('button', { name: 'Redo' }).click()
  await cabinet(page, 0).click(PRESS)
  await expect(choice('Row 3')).toHaveValue('door')

  await button(/^Duplicate/).click()
  await expect(choice('Row 3 hinges')).toHaveValue('right') // the copy's
  await undo(page).click()
  await cabinet(page, 0).click(PRESS)
  await button(/^Replace/).click()
  await expect(choice('Row 3 hinges')).toHaveValue('right')
  await undo(page).click()
  await cabinet(page, 0).click(PRESS)
  await choice('Front Layout').selectOption(usual!)
  await expect(choice('Front Layout')).toHaveValue('')
  await choice('Front Layout').selectOption('Full-height doors')
  await expect(choice('Front Layout')).toHaveValue('doors')
  await choice('Front Layout').selectOption('4 drawers')
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)
})

test('roll-out trays are set by Drawer + 2 ROT or by number, on Cabinets that can have them', async ({ page, projectId }) => {
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const layout = page.locator('aside').getByRole('combobox', { name: 'Front Layout', exact: true })
  const differences = page.locator('aside .changes .differences li', { hasText: 'front' })
  const trays = field(page, 'Row 2 roll-out trays')
  const type = async (text: string) => {
    await trays.fill(text)
    await trays.press('Enter')
  }
  await page.goto(projectPath(projectId, 'proposed'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Front')
  await expect(trays).toHaveValue('0')
  await type('') // the same as the 0 it shows, so nothing is set
  await expect(trays).toHaveValue('0')
  await expect(trays).toHaveAttribute('aria-invalid', 'false')
  await expect(layout).toHaveValue('')
  await expect(undo(page)).toBeDisabled()
  const done = saved()
  await layout.selectOption('Drawer + 2 ROT')
  await done
  await page.reload()
  await cabinet(page, 0).click(PRESS)
  await expect(layout.locator('option:checked')).toHaveText('Drawer + 2 ROT')
  await expect(trays).toHaveValue('2')
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['front: drawer over doors → drawer + 2 ROT'])
  await openSection(page, 'Front')
  for (const bad of ['5', '-1', '1.5', 'two']) {
    await type(bad)
    await expect(trays, bad).toHaveAttribute('aria-invalid', 'true')
  }
  await type('3')
  await expect(trays).toHaveValue('3')
  await expect(layout).toHaveValue('rows')
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['front: drawer over doors → 6" drawer, single door hinged left with 3 roll-out trays'])
  await openSection(page, 'Front')
  await type('') // none
  await expect(trays).toHaveValue('0')
  await expect(layout).toHaveValue('drawer-doors')
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)

  await page.locator('.workspace svg g.box.tall-cabinet').first().click(PRESS)
  await openSection(page, 'Front')
  await expect(trays).toHaveValue('0')
  await expect(layout.locator('option', { hasText: 'ROT' })).toHaveCount(0)
  await page.locator('.workspace svg g.box.wall-cabinet').first().click(PRESS)
  await expect(field(page, 'Row 1 glass')).toBeVisible()
  await expect(field(page, 'Row 1 roll-out trays')).toHaveCount(0)
  await expect(layout.locator('option', { hasText: 'ROT' })).toHaveCount(0)
})

test('shelves behind doors are set by number or by Pantry, and give way to roll-out trays', async ({ page, projectId }) => {
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const layout = page.locator('aside').getByRole('combobox', { name: 'Front Layout', exact: true })
  const differences = page.locator('aside .changes .differences li', { hasText: 'front' })
  const shelves = (row: number) => field(page, `Row ${row} shelves`)
  const trays = (row: number) => field(page, `Row ${row} roll-out trays`)
  const type = async (box: ReturnType<typeof field>, text: string) => {
    await box.fill(text)
    await box.press('Enter')
  }
  const reopen = async (kind: string) => {
    await page.reload()
    await page.locator(`.workspace svg g.box.${kind}`).first().click(PRESS)
  }
  await page.goto(projectPath(projectId, 'proposed'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Front')
  await expect(shelves(1)).toHaveCount(0) // a drawer
  await expect(shelves(2)).toHaveValue('')
  await type(shelves(2), '') // automatic already, so nothing is set
  await expect(undo(page)).toBeDisabled()
  for (const bad of ['9', '-1', '1.5', 'two']) {
    await type(shelves(2), bad)
    await expect(shelves(2), bad).toHaveAttribute('aria-invalid', 'true')
  }
  let done = saved()
  await type(shelves(2), '0')
  await done
  await reopen('base-cabinet')
  await expect(shelves(2)).toHaveValue('0')
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['front: drawer over doors → 6" drawer, single door hinged left with no shelves'])
  await openSection(page, 'Front')
  done = saved()
  await type(shelves(2), '')
  await done
  await reopen('base-cabinet')
  await expect(shelves(2)).toHaveValue('')
  await expect(layout).toHaveValue('drawer-doors')
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)
  await openSection(page, 'Front')
  await type(shelves(2), '3')
  await type(trays(2), '2')
  await expect(shelves(2)).toHaveCount(0)
  await type(trays(2), '0')
  await expect(shelves(2)).toHaveValue('')
  await expect(layout.locator('option', { hasText: 'Pantry' })).toHaveCount(0)

  await page.locator('.workspace svg g.box.tall-cabinet').first().click(PRESS)
  done = saved()
  await layout.selectOption('Pantry')
  await done
  await reopen('tall-cabinet')
  await expect(layout.locator('option:checked')).toHaveText('Pantry')
  await expect(shelves(1)).toHaveValue('3')
  await expect(trays(1)).toHaveValue('0')
  await expect(shelves(2)).toHaveCount(0)
  await expect(trays(2)).toHaveValue('4')
  await type(trays(2), '0')
  await type(shelves(2), '2')
  await page.getByRole('button', { name: 'Add row' }).click()
  await expect(shelves(3)).toHaveValue('2')
  const kind = page.locator('aside').getByRole('combobox', { name: 'Row 3', exact: true })
  await kind.selectOption('Drawer')
  await expect(shelves(3)).toHaveCount(0)
  await kind.selectOption('Single door')
  await expect(shelves(3)).toHaveValue('')

  await page.locator('.workspace svg g.box.wall-cabinet').first().click(PRESS)
  await expect(shelves(1)).toHaveValue('')
  await expect(layout.locator('option', { hasText: 'Pantry' })).toHaveCount(0)
})

test('a Tall Cabinet is set up for a wall oven, which starts in its Oven opening by click and by drag', async ({ page, projectId, request }) => {
  const TALL = { x: 4320, y: 3036 } // where the Tall Cabinet is, clear of the wall oven that was beside it
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) plan.appliances = plan.appliances.filter((a: { kind: string }) => a.kind !== 'wall-oven')
  })
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const choice = (name: string) => page.locator('aside').getByRole('combobox', { name, exact: true })
  const ovens = page.locator('.workspace svg g.box.wall-oven')
  const type = async (label: string, text: string) => {
    await field(page, label).fill(text)
    await field(page, label).press('Enter')
  }
  const sized = async (width: string, height: string, up: string) => {
    await openSection(page, 'Size and position')
    await expect(field(page, 'Width')).toHaveValue(width)
    await expect(field(page, 'Height')).toHaveValue(height)
    await expect(field(page, 'Height off floor')).toHaveValue(up)
  }
  const client = async (x: number, y: number) => {
    await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
    return planToClient(page, x, y)
  }
  const press = async () => {
    const { x, y } = await client(TALL.x, TALL.y)
    await page.mouse.click(x, y)
  }
  await page.goto(projectPath(projectId, 'proposed'))
  await press()
  await openSection(page, 'Size and position')
  await type('Width', '33')
  await type('Height', '93')
  await openSection(page, 'Front')
  let done = saved()
  await choice('Front Layout').selectOption('Single Oven 2 Door, 3 Drawer')
  await done
  await page.reload()
  await press()
  await expect(choice('Front Layout').locator('option:checked')).toHaveText('Single Oven 2 Door, 3 Drawer')
  await expect(field(page, 'Row 1 height')).toHaveValue('27"')
  await expect(choice('Row 2').locator('option:checked')).toHaveText('Oven opening')
  await expect(field(page, 'Row 2 height')).toHaveValue('31 1/2"')

  await pickTool(page, 'Wall oven')
  await press()
  await expect(ovens).toHaveCount(1)
  await sized('30"', '29 1/2"', '35 1/2"')
  await undo(page).click() // one step
  await expect(ovens).toHaveCount(0)
  const at = await client(TALL.x, TALL.y)
  await dropOnPlan(page, 'wall-oven', at)
  await sized('30"', '29 1/2"', '35 1/2"')

  // Its top row made an opening too: the next oven goes there, and one after that starts as it does elsewhere.
  await undo(page).click()
  await press()
  await openSection(page, 'Front')
  await choice('Row 1').selectOption('Oven opening')
  await expect(choice('Front Layout')).toHaveValue('rows')
  for (const [height, up] of [['25"', '67"'], ['29 1/2"', '35 1/2"']]) {
    await pickTool(page, 'Wall oven')
    await press()
    await sized('30"', height, up)
  }
  await pickTool(page, 'Wall oven')
  await press()
  await sized('30"', '50"', '20"')
  await expect(ovens).toHaveCount(3)
  done = saved()
  await pickTool(page, 'Wall oven')
  const clear = await client(3000, 1700)
  await page.mouse.click(clear.x, clear.y)
  await sized('30"', '50"', '20"')
  await done
})

test('a Single Oven layout is for Tall Cabinets, and a Change tells it in lowercase', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.existingPlan.cabinets.push({ ...p.proposedPlan.cabinets.find((c: { kind: string }) => c.kind === 'tall-cabinet'), id: 'kept', position: { x: 3000, y: 1700 }, wall: undefined }) })
  await editProject(request, projectId, (p) => { p.proposedPlan.cabinets.push(p.existingPlan.cabinets.find((c: { id: string }) => c.id === 'kept')) })
  const layout = page.locator('aside').getByRole('combobox', { name: 'Front Layout', exact: true })
  const row = page.locator('aside').getByRole('combobox', { name: 'Row 1', exact: true })
  await page.goto(projectPath(projectId, 'proposed'))
  await cabinet(page, 0).click(PRESS)
  await openSection(page, 'Front')
  await expect(layout.locator('option', { hasText: 'Oven' })).toHaveCount(0)
  await row.selectOption('Oven opening') // any Cabinet can have the row
  await expect(row).toHaveValue('oven')
  await field(page, 'Row 1 height').fill('20')
  await field(page, 'Row 1 height').press('Enter')
  await expect(field(page, 'Row 1 height')).toHaveValue('20"')
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const { x, y } = await planToClient(page, 3000, 1700)
  await page.mouse.click(x, y)
  await layout.selectOption('Single Oven 2 Door, 3 Drawer')
  await openSection(page, 'Changes')
  await expect(page.locator('aside .changes .differences li', { hasText: 'front' })).toHaveText(['front: drawer over doors → 20" oven opening, single door hinged left', 'front: upper and lower doors → single oven 2 door, 3 drawer'])
})

test("a Cabinet's Inside finish is typed in its panel, kept after a reload, and a Modify when changed on the Proposed Plan", async ({ page, projectId }) => {
  const saved = () => page.waitForResponse((r) => r.request().method() === 'PUT' && r.ok())
  const type = async (text: string) => {
    const done = saved()
    await field(page, 'Inside finish').fill(text)
    await field(page, 'Inside finish').press('Enter')
    await done
  }
  await page.goto(projectPath(projectId, 'existing'))
  await cabinet(page, 0).click(PRESS)
  await expect(field(page, 'Inside finish')).toHaveValue('')
  await type(' maple ')
  await page.reload()
  await cabinet(page, 0).click(PRESS)
  await expect(field(page, 'Inside finish')).toHaveValue('maple')

  await page.goto(projectPath(projectId, 'proposed'))
  const differences = page.locator('aside .changes .differences li', { hasText: 'inside finish' })
  await cabinet(page, 0).click(PRESS)
  await expect(field(page, 'Inside finish')).toHaveValue('maple') // carried there
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)
  await openSection(page, 'Details')
  await type('white')
  await openSection(page, 'Changes')
  await expect(differences).toHaveText(['inside finish: maple → white'])
  await openSection(page, 'Details')
  await type('maple')
  await openSection(page, 'Changes')
  await expect(differences).toHaveCount(0)
  for (const kind of ['wall-cabinet', 'tall-cabinet']) {
    await page.locator(`.workspace svg g.box.${kind}`).first().click(PRESS)
    await openSection(page, 'Details')
    await expect(field(page, 'Inside finish')).toBeVisible()
  }
  for (const kind of ['appliances', 'fixtures']) {
    await page.locator(`.workspace svg g.box.${kind}`).first().click()
    await expect(field(page, 'Finish')).toBeVisible()
    await expect(field(page, 'Inside finish')).toHaveCount(0)
  }
})

test('an Appliance or Fixture has no Finished Sides', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  for (const kind of ['appliances', 'fixtures']) {
    await page.locator(`.workspace svg g.box.${kind}`).first().click()
    await expect(field(page, 'Finish')).toBeVisible()
    await expect(page.locator('aside').getByRole('checkbox')).toHaveCount(0)
  }
})
