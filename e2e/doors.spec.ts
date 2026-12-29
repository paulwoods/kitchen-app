import { expect, type Page } from '@playwright/test'
import { editProject, openScreen, planToClient, projectPath, test, openSection } from './fixtures.ts'

const door = (page: Page) => page.locator('.workspace > svg .opening.door')
// How the fixture's one door is drawn: its leaf and arc.
const drawn = async (page: Page) => {
  await expect(door(page)).toHaveCount(1)
  return door(page).locator('.mark').evaluateAll((marks) => marks.map((m) => m.outerHTML).join())
}
const change = (page: Page) => page.locator('.changes li', { hasText: /Modify\s+Door/ })
// Selects the first Opening of a kind, by the middle of its gap (a straight line has no size for Playwright to click).
const openOpening = async (page: Page, kind: string, title: string) => {
  const gap = page.locator(`.workspace > svg .opening.${kind} .gap`).first()
  const [x1, x2, y1, y2] = await gap.evaluate((line) => ['x1', 'x2', 'y1', 'y2'].map((k) => Number(line.getAttribute(k))))
  await page.locator('.workspace > svg').scrollIntoViewIfNeeded()
  const at = await planToClient(page, (x1 + x2) / 2, (y1 + y2) / 2)
  await page.mouse.click(at.x, at.y)
  await expect(page.locator('aside h2').first()).toHaveText(title)
}
const openDoor = async (page: Page) => {
  await openOpening(page, 'door', 'Door')
  await openSection(page, 'Door')
}

test('flipping a door on the Proposed Plan is a Modify with its Task, until it is flipped back', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  const was = await drawn(page)
  await openDoor(page)
  await page.getByRole('button', { name: 'Flip hinges' }).click()
  await openSection(page, 'Changes')
  await expect(change(page).locator('.differences li')).toHaveText([/^hinges: (left|right|top|bottom) → (left|right|top|bottom)$/])
  const hinged = await drawn(page)
  expect(hinged).not.toBe(was)
  await openSection(page, 'Door')
  await page.getByRole('button', { name: 'Flip side' }).click()
  await openSection(page, 'Changes')
  await expect(change(page).locator('.differences li')).toHaveCount(2)
  await expect(change(page)).toContainText(/opens to: (left|right|top|bottom) → (left|right|top|bottom)/)
  expect(await drawn(page)).not.toBe(hinged)

  await page.getByRole('button', { name: 'Undo' }).click()
  expect(await drawn(page)).toBe(hinged)
  await page.getByRole('button', { name: 'Redo' }).click()
  await expect(change(page).locator('.differences li')).toHaveCount(2)
  await openScreen(page, 'Tasks')
  await expect(page.locator('.task', { hasText: 'Change Door' })).toHaveCount(1)

  await openScreen(page, 'Proposed Plan')
  await openDoor(page)
  await page.getByRole('button', { name: 'Flip hinges' }).click()
  await page.getByRole('button', { name: 'Flip side' }).click()
  await openSection(page, 'Changes')
  await expect(change(page)).toHaveCount(0)
  expect(await drawn(page)).toBe(was)
})

test('flipping a door on the Existing Plan corrects both plans, and only doors can be flipped', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'existing'))
  await openDoor(page)
  await page.getByRole('button', { name: 'Flip hinges' }).click()
  await page.getByRole('button', { name: 'Flip side' }).click()
  const flipped = await drawn(page)
  for (const [kind, title] of [['window', 'Window'], ['cased-opening', 'Cased opening']]) {
    await openOpening(page, kind, title)
    await expect(page.locator('aside summary')).toHaveText(['Size and position', 'Legend']) // no Door section
    await expect(page.getByRole('button', { name: /^Flip/ })).toHaveCount(0)
  }
  await openScreen(page, 'Proposed Plan')
  await expect(page.locator('.changes li').first()).toBeVisible()
  expect(await drawn(page)).toBe(flipped)
  await expect(change(page)).toHaveCount(0)
})

test('a Door Type is chosen in the panel, with only the flips it has a use for', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'proposed'))
  await openDoor(page)
  const type = page.getByLabel('Door type')
  const flips = page.getByRole('button', { name: /^Flip/ })
  await expect(type).toHaveValue('swing')
  await expect(flips).toHaveText(['Flip hinges', 'Flip side'])
  const seen = new Set([await drawn(page)])
  for (const [name, buttons] of [
    ['Double Swing', ['Flip side']], ['Saloon', []], ['Pocket', ['Flip slide']], ['Barn', ['Flip slide', 'Flip side']],
  ] as const) {
    await openSection(page, 'Door')
    await type.selectOption(name)
    await expect(flips).toHaveText([...buttons])
    await openSection(page, 'Changes')
    await expect(change(page)).toContainText(`Door type: Swing → ${name}`)
    await openSection(page, 'Size and position')
    await expect(page.getByLabel('Width')).toHaveValue('32"')
    seen.add(await drawn(page))
  }
  expect(seen.size).toBe(5)
  await openSection(page, 'Door')
  await type.selectOption('Saloon')
  await openScreen(page, 'Change Plan')
  await expect(page.locator('.workspace > svg .opening.door.modify path.swing')).toHaveCount(4)
  const stroke = (part: string) => page.locator(`.workspace > svg .opening.door.modify ${part}`).first().evaluate((e) => getComputedStyle(e).stroke)
  expect(await stroke('line.mark')).toBe('rgb(178, 106, 0)')
  expect(await stroke('.gap')).not.toBe('rgb(178, 106, 0)') // or its leaves could not be seen
  await openScreen(page, 'Proposed Plan')
  await openDoor(page)
  await type.selectOption('Swing')
  await openSection(page, 'Changes')
  await expect(change(page)).toHaveCount(0)
})

test('a sliding door with no room says why, until it is flipped, and is saved all the same', async ({ page, projectId, request }) => {
  // The fixture's door, 20" from the start of its Wall and with all the rest of it free the other way.
  await editProject(request, projectId, (p) => {
    for (const plan of [p.existingPlan, p.proposedPlan]) {
      const o = plan.openings.find((o: { kind: string }) => o.kind === 'door')
      Object.assign(o, { offset: 20 * 16 })
    }
  })
  await page.goto(projectPath(projectId, 'proposed'))
  await openDoor(page)
  const note = page.locator('aside .no-room')
  await expect(page.getByLabel('Door type')).toHaveValue('swing')
  await expect(note).toHaveCount(0)
  for (const name of ['Pocket', 'Barn']) {
    await page.getByLabel('Door type').selectOption(name)
    await expect(note).toHaveText(/^No room to slide this way: the Wall ends (20|17 3\/4)" from the door\.$/)
    await page.getByRole('button', { name: 'Flip slide' }).click()
    await expect(note).toHaveCount(0)
    await page.getByRole('button', { name: 'Flip slide' }).click()
    await expect(note).toHaveCount(1)
  }
  await openSection(page, 'Size and position')
  await page.getByLabel('Width').fill('12')
  await page.getByLabel('Width').press('Enter')
  await openSection(page, 'Door')
  await expect(note).toHaveCount(0)
  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(change(page)).toContainText('Door type: Swing → Barn')
  await expect.poll(async () => {
    const rows = await (await request.get('/api/projects')).json()
    const saved = rows.find((r: { project: { id: string } }) => r.project.id === projectId).project
    return saved.proposedPlan.openings.find((o: { kind: string }) => o.kind === 'door')
  }).toMatchObject({ doorType: 'barn', hinge: 'start', width: 512 })
  await page.reload()
  await openDoor(page)
  await expect(note).toHaveCount(1)
})
