import { randomUUID } from 'node:crypto'
import { expect, type Page } from '@playwright/test'
import { deleteProject, editProject, openMenu, pdfPages, projectPath, test as base } from './fixtures'

const TALL = '10f6d05e-5114-483f-9db5-fd108f11cf10' // the one Cabinet the fixture adds

// `copyId`: a Duplicate of the Project without the Cabinet it adds, which has an Allowance of $400 and a Contingency of 10%.
const test = base.extend<{ copyId: string }>({
  copyId: async ({ request, projectId }, provide) => {
    const id = randomUUID()
    await editProject(request, projectId, (p) => {
      Object.assign(p, { name: `Original ${projectId}`, contingency: 10, allowances: { [`add:${TALL}`]: 40000 } })
    })
    const rows: { project: Record<string, any> }[] = await (await request.get('/api/projects')).json()
    const copy = structuredClone(rows.find((r) => r.project.id === projectId)!.project)
    Object.assign(copy, { id, name: `Copy ${projectId}` })
    copy.proposedPlan.cabinets = copy.proposedPlan.cabinets.filter((c: { id: string }) => c.id !== TALL)
    expect((await request.put(`/api/projects/${id}`, { data: { version: 0, project: copy } })).ok()).toBe(true)
    await provide(id)
    await deleteProject(request, id)
  },
})
const address = (...ids: string[]) => `/compare/${ids.join('/')}`
const rows = (page: Page) => page.getByRole('table', { name: 'Changes' }).locator('tbody tr')

test('two ticked Projects are compared, the first ticked on the left, at an address that reloads', async ({ page, projectId, copyId }) => {
  await page.goto('/')
  const tick = (name: string) => page.getByRole('checkbox', { name: `Compare ${name} ${projectId}`, exact: true })
  const compare = page.getByRole('button', { name: 'Compare' })
  await expect(compare).toBeDisabled()
  await tick('Original').check()
  await expect(compare).toBeDisabled()
  await tick('Copy').check()
  await expect(compare).toBeEnabled()
  await tick('Original').uncheck()
  await expect(compare).toBeDisabled()
  await tick('Original').check() // now the second ticked, though it is the first in the list
  await compare.click()
  await expect(page).toHaveURL(address(copyId, projectId))
  for (const reload of [false, true]) {
    if (reload) await page.reload()
    await expect(page.getByRole('heading', { level: 1, name: 'Comparison' })).toBeVisible()
    await expect(page.getByRole('table', { name: 'Budgets' }).getByRole('columnheader')).toHaveText([`Copy ${projectId}`, `Original ${projectId}`, 'Difference'])
    await expect(rows(page).first().getByRole('cell')).toHaveText(['None', /^Add .*\$440\.00$/, '+$440.00'])
    await expect(rows(page).last().getByRole('cell').last()).toHaveText('$0.00')
  }
  await openMenu(page)
  await expect(page.getByRole('link', { name: 'Help', exact: true })).toHaveAttribute('href', '/help/projects#compare')
})

test('a Comparison has nothing to edit, fits the window and prints as it reads', async ({ page, projectId, copyId }) => {
  await page.goto(address(projectId, copyId))
  await expect(rows(page).first().getByRole('cell').last()).toHaveText('-$440.00')
  await expect(page.locator('main').locator('input, select, textarea, button')).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width)
  await page.evaluate(() => { window.print = () => { document.title = 'printed' } })
  await page.getByRole('button', { name: 'Print' }).click()
  await expect(page).toHaveTitle('printed')
  const read = await page.locator('main').innerText()
  await page.setViewportSize({ width: 720, height: 960 }) // 7.5in by 10in, inside the margins
  await page.emulateMedia({ media: 'print' })
  expect(await page.locator('main').innerText()).toBe(read)
  await expect(page.getByRole('button', { name: 'Print' })).toBeHidden()
  await expect(page.locator('.sidebar')).toBeHidden()
  expect(await page.locator('main').evaluate((e) => e.scrollWidth - e.clientWidth)).toBe(0)
  expect(await pdfPages(page)).not.toHaveLength(0)
  await expect(page.getByRole('heading', { level: 1, name: 'Comparison' })).toBeVisible()
})

test('a Comparison that names a deleted Project says so, and links to the Project list', async ({ page, projectId }) => {
  for (const ids of [[projectId, 'gone'], ['gone', projectId]]) {
    await page.goto(address(...ids))
    await expect(page.getByRole('heading', { name: 'Project not found' })).toBeVisible()
    await expect(page.locator('main')).toContainText('has been deleted')
  }
  await page.getByRole('link', { name: 'All Projects' }).click()
  await expect(page).toHaveURL('/')
})

test('Projects with no Change in common say so, on paper too', async ({ page, projectId, request }) => {
  const id = randomUUID()
  const plan = { walls: [], openings: [], cabinets: [], appliances: [], fixtures: [], countertops: [], flooring: [], spaces: [], utilityPoints: [] }
  expect((await request.put(`/api/projects/${id}`, { data: { version: 0, project: { id, name: 'Bare', existingPlan: plan } } })).ok()).toBe(true)
  await page.goto(address(projectId, id))
  await page.emulateMedia({ media: 'print' })
  await expect(page.getByText('These Projects share no Changes.')).toBeVisible()
  await page.goto(projectPath(id)) // so that nothing is loading while it goes
  await deleteProject(request, id)
})
