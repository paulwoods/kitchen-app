import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { deleteProject, editProject, openScreen, projectPath, saveBusyProject, test } from './fixtures'

const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF')
const pdf = (name: string, buffer = PDF) => ({ name, mimeType: 'application/pdf', buffer })
type Row = { id: string; record: string; name: string; type: string; added: string }
const api = (project: string, id = '') => `/api/projects/${project}/attachments${id && `/${id}`}`
const list = async (request: APIRequestContext, project: string): Promise<Row[]> => (await request.get(api(project))).json()
// Adds one through the API, and returns its id.
async function attach(request: APIRequestContext, project: string, record: string, name: string, data = PDF) {
  const id = randomUUID()
  const response = await request.put(`${api(project, id)}?${new URLSearchParams({ record, name })}`, { data, headers: { 'Content-Type': 'application/octet-stream' } })
  expect(response.status()).toBe(200)
  return id
}
const permitId = async (request: APIRequestContext, project: string): Promise<string | undefined> => {
  const rows = await (await request.get('/api/projects')).json()
  return rows.find((r: { project: { id: string } }) => r.project.id === project).project.permits[0]?.id
}

const clip = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^Attachments of ${name}(: \\d+)?$`) })
const panel = (page: Page) => page.getByRole('dialog', { name: /^Attachments of/ })
const chooser = (page: Page) => panel(page).getByLabel('Add photos or PDFs…')
// A photo of plain colours, `width` by `height`, its left half red and its right half blue.
const photo = async (page: Page, width: number, height: number, type = 'image/jpeg') => {
  const url = await page.evaluate(([w, h, t]) => {
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h })
    const context = canvas.getContext('2d')!
    context.fillStyle = 'red'
    context.fillRect(0, 0, w as number, h as number)
    context.fillStyle = 'blue'
    context.fillRect((w as number) / 2, 0, w as number, h as number)
    return canvas.toDataURL(t as string)
  }, [width, height, type])
  return Buffer.from(url.split(',')[1], 'base64')
}
// The same JPEG with an EXIF note that it is to be turned a quarter clockwise, as a phone held upright writes.
const turned = (jpeg: Buffer) => {
  const exif = Buffer.from('ffe100224578696600004d4d002a00000008000101120003000000010006000000000000', 'hex')
  return Buffer.concat([jpeg.subarray(0, 2), exif, jpeg.subarray(2)])
}

test('a PDF is attached to a Permit, opened, still there after a reload, and deleted for good', async ({ page, projectId, request, context }) => {
  await page.goto(projectPath(projectId, 'permits'))
  await expect(clip(page, 'Building Permit')).toHaveText('')
  await clip(page, 'Building Permit').click()
  await expect(panel(page)).toContainText('None yet.')
  await chooser(page).setInputFiles(pdf('approval.pdf'))
  await expect(panel(page).getByLabel('Name of approval.pdf')).toHaveValue('approval.pdf')
  await page.keyboard.press('Escape')
  await expect(clip(page, 'Building Permit')).toHaveText('1')
  await expect(clip(page, 'Building Permit')).toBeFocused()

  await page.reload()
  await expect(clip(page, 'Building Permit')).toHaveText('1')
  await clip(page, 'Building Permit').click()
  const link = panel(page).getByRole('link', { name: 'Open approval.pdf' })
  await expect(link).toHaveText('PDF')
  const href = (await link.getAttribute('href'))!
  const asked = context.waitForEvent('request', (r) => r.url().includes('/attachments/'))
  await link.click()
  expect(new URL((await asked).url()).pathname).toBe(href)
  const opened = await request.get(href)
  expect(opened.headers()).toMatchObject({ 'content-type': 'application/pdf', 'x-content-type-options': 'nosniff', 'content-disposition': "inline; filename*=UTF-8''approval.pdf" })
  expect((await opened.body()).equals(PDF)).toBe(true)

  await page.bringToFront()
  await panel(page).getByRole('button', { name: 'Delete approval.pdf' }).click()
  await panel(page).getByRole('button', { name: 'Keep approval.pdf' }).click()
  expect(await list(request, projectId)).toHaveLength(1)
  await panel(page).getByRole('button', { name: 'Delete approval.pdf' }).click()
  await panel(page).getByRole('button', { name: 'Delete approval.pdf for good' }).click()
  await expect(panel(page)).toContainText('None yet.')
  expect(await list(request, projectId)).toEqual([])
  expect((await request.get(href)).status()).toBe(404)
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await expect(clip(page, 'Building Permit')).toHaveText('')
})

test('each kind of record has its own Attachments, and an Inspection the same on both its screens', async ({ page, projectId, request }) => {
  await saveBusyProject(request, projectId)
  for (const [screen, name] of [
    ['tasks', 'Remove Wall'], ['permits', 'Building Permit B-17'], ['permits', 'the rough-in inspection of Building Permit B-17'],
    ['subcontractors', 'the Quote from load bearing people, \\$9,000.00'], ['purchases', 'Fridge'], ['budget', 'the Payment of \\$3,000.00 on 2027-01-02'],
  ]) {
    await page.goto(projectPath(projectId, screen))
    await clip(page, name).click()
    await chooser(page).setInputFiles([pdf(`${screen} one.pdf`), pdf(`${screen} two.pdf`)])
    await expect(panel(page).getByRole('listitem')).toHaveCount(2)
    await panel(page).getByRole('button', { name: 'Close' }).click()
    await expect(clip(page, name)).toHaveText('2')
    await expect(page.locator('.clip', { hasText: /\d/ })).toHaveCount(screen === 'permits' && name.startsWith('the') ? 2 : 1)
  }
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(clip(page, 'Building rough-in inspection')).toHaveText('2')
  await page.goto(projectPath(projectId, 'attachments'))
  await expect(page.getByRole('status')).toHaveText('12 Attachments')
  for (const to of [
    'Task: Remove Wall (Demo)', 'Permit: Building B-17', 'Inspection: Rough-in, Building Permit B-17', 'Quote: load bearing people, $9,000.00', 'Purchase: Fridge (', 'Payment: $3,000.00 on 2027-01-02 to load bearing people',
  ]) await expect(page.locator('.attachment-table tbody tr', { hasText: to })).toHaveCount(2)
})

test('a photo is stored as a JPEG of at most 2,560 pixels, the right way up, and one already small is not enlarged', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'permits'))
  const files = [
    { name: 'wall.jpg', mimeType: 'image/jpeg', buffer: turned(await photo(page, 4000, 3000)) },
    { name: 'small.png', mimeType: 'image/png', buffer: await photo(page, 300, 200, 'image/png') },
  ]
  await clip(page, 'Building Permit').click()
  await chooser(page).setInputFiles(files)
  await expect(panel(page).getByRole('listitem')).toHaveCount(2)
  await expect(panel(page).locator('.thumbnail img')).toHaveCount(2)
  const rows = await list(request, projectId)
  expect(rows.map((r) => [r.name, r.type])).toEqual([['wall.jpg', 'image/jpeg'], ['small.png', 'image/jpeg']])
  const seen = await page.evaluate(async (urls) => Promise.all(urls.map(async (url) => {
    const image = await createImageBitmap(await (await fetch(url)).blob())
    const context = new OffscreenCanvas(image.width, image.height).getContext('2d')!
    context.drawImage(image, 0, 0)
    const at = (x: number, y: number) => { const [r, , b] = context.getImageData(x, y, 1, 1).data; return r > b ? 'red' : 'blue' }
    return [image.width, image.height, at(10, 10), at(image.width - 10, 10), at(10, image.height - 10)]
  })), rows.map((r) => api(projectId, r.id)))
  // Turned a quarter clockwise, what was on the left is at the top.
  expect(seen).toEqual([[1920, 2560, 'red', 'red', 'blue'], [300, 200, 'red', 'blue', 'red']])
})

test('a file that is too big or not a photo or PDF is refused with a message, and the others are still added', async ({ page, projectId, request }) => {
  await page.goto(projectPath(projectId, 'permits'))
  await clip(page, 'Building Permit').click()
  const sent: string[] = []
  page.on('request', (r) => r.method() === 'PUT' && sent.push(r.url()))
  await chooser(page).setInputFiles([
    pdf('plans.pdf', Buffer.concat([PDF, Buffer.alloc(12_340_000)])),
    { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9"/>') },
    { name: 'broken.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('\xff\xd8\xff nothing more', 'latin1') },
    pdf('receipt.pdf'),
  ])
  await expect(panel(page).getByLabel('Name of receipt.pdf')).toBeVisible()
  const alerts = panel(page).getByRole('alert')
  await expect(alerts).toHaveCount(3)
  await expect(alerts.nth(0)).toContainText('plans.pdf was not added: it is 12.4 MB, and the limit is 10 MB.')
  await expect(alerts.nth(1)).toContainText('logo.svg was not added: it is not a PDF, or a photo this browser can read.')
  await expect(alerts.nth(2)).toContainText('broken.jpg was not added: it is not a PDF, or a photo this browser can read.')
  await expect(panel(page).getByRole('button', { name: /^Retry/ })).toHaveCount(0)
  expect(sent).toHaveLength(1)
  await alerts.nth(0).getByRole('button', { name: 'Dismiss plans.pdf' }).click()
  await expect(alerts).toHaveCount(2)
  expect((await list(request, projectId)).map((r) => r.name)).toEqual(['receipt.pdf'])
})

test('the server refuses what is too big, not a photo or PDF, or for no Project, whatever it says it is', async ({ projectId, request }) => {
  const put = async (data: Buffer, project = projectId, type = 'application/pdf') =>
    (await request.put(`${api(project, randomUUID())}?record=permit:x&name=x.pdf`, { data, headers: { 'Content-Type': type } })).status()
  expect(await put(Buffer.concat([PDF, Buffer.alloc(10_000_000)]))).toBe(413)
  expect(await put(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'), projectId, 'image/png')).toBe(415)
  expect(await put(PDF, 'no-such-project')).toBe(404)
  expect(await list(request, projectId)).toEqual([])
  const big = Buffer.concat([PDF, Buffer.alloc(10_000_000 - PDF.length, 'x')]) // exactly the limit, which is sent in parts
  const id = await attach(request, projectId, 'permit:x', 'x.pdf', big)
  const opened = await request.get(api(projectId, id))
  expect((await opened.body()).equals(big)).toBe(true)
  expect((await request.get(api(projectId, id), { headers: { 'If-None-Match': opened.headers().etag } })).status()).toBe(304)
  expect((await request.patch(api(projectId, id), { data: { name: ' ' } })).status()).toBe(400)
})

test('changing an Attachment leaves the version of its Project alone', async ({ projectId, request }) => {
  const version = async () => (await (await request.get('/api/projects')).json()).find((r: { project: { id: string } }) => r.project.id === projectId).version
  const before = await version()
  const id = await attach(request, projectId, 'permit:x', 'x.pdf')
  await request.patch(api(projectId, id), { data: { name: 'y.pdf' } })
  await request.delete(api(projectId, id))
  expect(await version()).toBe(before)
})

test('a failed upload can be retried', async ({ page, projectId, errors }) => {
  await page.goto(projectPath(projectId, 'permits'))
  await clip(page, 'Building Permit').click()
  let failures = 0
  await page.route('**/attachments/*', (route) => (route.request().method() === 'PUT' && !failures++ ? route.abort() : route.continue()))
  await chooser(page).setInputFiles([pdf('one.pdf'), pdf('two.pdf')])
  await expect(panel(page).getByLabel('Name of two.pdf')).toBeVisible()
  await expect(panel(page).getByRole('alert')).toContainText('one.pdf was not added: the server could not be reached, or did not take it.')
  await panel(page).getByRole('button', { name: 'Retry one.pdf' }).click()
  await expect(panel(page).getByLabel('Name of one.pdf')).toBeVisible()
  await expect(panel(page).getByRole('alert')).toHaveCount(0)
  expect(errors.splice(0)).toEqual([expect.stringContaining('net::ERR_FAILED')])
})

test('deleting a Permit keeps its Attachments, first on the Attachments screen, and Undo puts them back on it', async ({ page, projectId, request }) => {
  await attach(request, projectId, 'task:manual:none', 'other.pdf') // its Task was never there
  const id = await permitId(request, projectId)
  await editProject(request, projectId, (p) => { p.payments = [{ id: 'pay', date: '2027-01-02', amount: 500, payee: '', for: { permitId: id! } }] })
  await attach(request, projectId, 'payment:pay', 'receipt.pdf')
  await attach(request, projectId, `permit:${id}`, 'approval.pdf')
  await attach(request, projectId, `task:permit:${id}/final`, 'card.pdf')
  await page.goto(projectPath(projectId, 'permits'))
  await expect(clip(page, 'Building Permit')).toHaveText('1')
  await page.getByRole('button', { name: 'Delete Building Permit' }).click()
  await expect(clip(page, 'Building Permit')).toHaveCount(0)

  const other = await page.context().newPage()
  await expect.poll(() => permitId(request, projectId)).not.toBe(id) // saved
  await other.goto(projectPath(projectId, 'attachments'))
  await expect(other.locator('.attachment-table tbody th input').first()).toBeVisible()
  expect(await other.locator('.attachment-table tbody th input').evaluateAll((all) => all.map((i) => (i as HTMLInputElement).value))).toEqual(['other.pdf', 'approval.pdf', 'card.pdf', 'receipt.pdf'])
  await expect(other.locator('.attachment-table td[data-label="Attached to"]')).toHaveText(['Its Task is gone.', 'Its Permit is gone.', 'Its Inspection is gone.', 'Payment: $5.00 on 2027-01-02'])
  await other.close()

  await page.getByRole('button', { name: 'Undo' }).click()
  await expect(clip(page, 'Building Permit')).toHaveText('1')
  await expect(clip(page, 'the final inspection of Building Permit')).toHaveText('1')
  await openScreen(page, 'Attachments')
  await expect(page.locator('.attachment-table tr', { hasText: 'Permit: Building' })).toHaveCount(1)
})

test('an Orphaned Task keeps its Attachments when it is kept', async ({ page, projectId, request }) => {
  await editProject(request, projectId, (p) => { p.taskOverrides['add:gone/install'] = { name: 'Fit the old sink', trade: 'plumber', phase: 'install' } })
  await attach(request, projectId, 'task:add:gone/install', 'sink.pdf')
  await page.goto(projectPath(projectId, 'tasks'))
  await expect(clip(page, 'Fit the old sink')).toHaveText('1')
  await page.getByRole('button', { name: 'Keep Fit the old sink' }).click()
  await expect(page.getByRole('button', { name: 'Keep Fit the old sink' })).toHaveCount(0)
  await expect(clip(page, 'Fit the old sink')).toHaveText('1')
})

test('an Attachment is renamed, and found by its new name', async ({ page, projectId, request }) => {
  await attach(request, projectId, 'permit:x', 'IMG_0001.pdf')
  await attach(request, projectId, 'permit:x', 'IMG_0002.pdf')
  await page.goto(projectPath(projectId, 'attachments'))
  await page.getByLabel('Name of IMG_0001.pdf').fill('Plumbing before close-up')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Name of Plumbing before close-up')).toBeVisible()
  await expect.poll(async () => (await list(request, projectId)).map((r) => r.name)).toContain('Plumbing before close-up')
  await page.getByLabel('Name of IMG_0002.pdf').fill('')
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('Name of IMG_0002.pdf')).toHaveValue('IMG_0002.pdf')
  await page.reload()
  await page.getByRole('searchbox').fill('close-up plumbing')
  await expect(page.getByRole('status')).toHaveText('1 of 2 Attachments')
  await expect(page.locator('.attachment-table tbody tr')).toHaveCount(1)
  await page.getByRole('button', { name: 'Delete Plumbing before close-up' }).click()
  await page.getByRole('button', { name: 'Delete Plumbing before close-up for good' }).click()
  await expect(page.getByRole('status')).toHaveText('0 of 1 Attachment')
})

test('pressing outside the panel closes it, but selecting text out of it does not', async ({ page, projectId, request }) => {
  await attach(request, projectId, `permit:${await permitId(request, projectId)}`, 'approval.pdf')
  await page.goto(projectPath(projectId, 'permits'))
  await clip(page, 'Building Permit').click()
  const name = (await panel(page).getByLabel('Name of approval.pdf').boundingBox())!
  await page.mouse.move(name.x + 40, name.y + name.height / 2)
  await page.mouse.down()
  await page.mouse.move(3, 3, { steps: 4 })
  await page.mouse.up()
  await expect(panel(page)).toBeVisible()
  await page.mouse.click(3, 3)
  await expect(panel(page)).toHaveCount(0)
})

test('Ctrl+Z in the panel leaves the screen behind it alone', async ({ page, projectId }) => {
  await page.goto(projectPath(projectId, 'permits'))
  await page.getByRole('button', { name: 'Add Permit' }).click()
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
  await clip(page, 'Plumbing Permit').click()
  await panel(page).getByRole('button', { name: 'Close' }).focus()
  await page.keyboard.press('Control+z')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled()
})

test('a duplicated Project has copies of its own, even if the first is deleted at once', async ({ page, projectId, request }) => {
  const name = `Duplicated ${projectId}`
  await editProject(request, projectId, (p) => { p.name = name })
  await attach(request, projectId, 'permit:x', 'one.pdf')
  await attach(request, projectId, 'permit:x', 'two.pdf')
  const original = await list(request, projectId)
  await page.goto('/')
  const copyId = async (n: string) => (await (await request.get('/api/projects')).json()).find((r: { project: { name: string } }) => r.project.name === n)?.project.id
  const row = page.locator('tr', { has: page.getByRole('link', { name, exact: true }) })
  await row.getByRole('button', { name: 'Duplicate' }).click()
  await expect.poll(() => copyId(`${name} (copy)`)).toBeTruthy()
  const copy = await copyId(`${name} (copy)`)
  await expect.poll(async () => (await list(request, copy)).map(({ record, name, type, added }) => ({ record, name, type, added }))).toEqual(original.map(({ record, name, type, added }) => ({ record, name, type, added })))
  const [first] = await list(request, copy)
  expect((await (await request.get(api(copy, first.id))).body()).equals(PDF)).toBe(true)
  await request.delete(api(copy, first.id))
  expect(await list(request, projectId)).toEqual(original)

  await page.getByRole('link', { name: `${name} (copy)`, exact: true }).click()
  await openScreen(page, 'Projects')
  const copyRow = page.locator('tr', { has: page.getByRole('link', { name: `${name} (copy)`, exact: true }) })
  await copyRow.getByRole('button', { name: 'Duplicate' }).click()
  await copyRow.getByRole('button', { name: 'Delete' }).click()
  await copyRow.getByRole('button', { name: 'Delete for good' }).click()
  await expect.poll(() => copyId(`${name} (copy)`)).toBeUndefined()
  const second = await copyId(`${name} (copy) (copy)`)
  expect(await list(request, second)).toHaveLength(1)
  expect(await list(request, copy)).toEqual([]) // deleted with its Project
  await deleteProject(request, second)
})

const projectRow = (page: Page, name: string) => page.locator('tr', { has: page.getByRole('link', { name, exact: true }) })
const exportDialog = (page: Page) => page.getByRole('dialog', { name: /^Export / })
const importFile = (page: Page, name: string, text: string) => page.getByLabel('Import JSON…').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) })
// What pressing a button downloads, as text.
async function downloaded(page: Page, press: () => Promise<void>) {
  const [download] = await Promise.all([page.waitForEvent('download'), press()])
  return readFileSync(await download.path(), 'utf-8')
}
// The Attachments of a Project as they should come back: all but their ids, with their bytes.
const contents = async (request: APIRequestContext, project: string) =>
  Promise.all((await list(request, project)).map(async ({ id, ...rest }) => ({ ...rest, bytes: createHash('sha256').update(await (await request.get(api(project, id))).body()).digest('hex') })))
const projectsNamed = async (request: APIRequestContext, name: string): Promise<Record<string, unknown>[]> =>
  (await (await request.get('/api/projects')).json()).map((r: { project: { name: string } }) => r.project).filter((p: { name: string }) => p.name === name)

test('an export asks whether to include the Attachments, and only if there are any', async ({ page, projectId, request }) => {
  const name = `Exported ${projectId}`
  await editProject(request, projectId, (p) => { p.name = name })
  const [saved] = await projectsNamed(request, name)
  await page.goto('/')
  const press = () => projectRow(page, name).getByRole('button', { name: 'Export' }).click()
  expect(JSON.parse(await downloaded(page, press))).toEqual(saved)
  await expect(exportDialog(page)).toHaveCount(0)

  await attach(request, projectId, 'permit:x', 'one.pdf')
  await attach(request, projectId, 'permit:x', 'two.pdf', Buffer.concat([PDF, Buffer.alloc(3_000_000)]))
  await press()
  await expect(exportDialog(page)).toContainText('It has 2 Attachments, 3.1 MB in all. Include them in the file?')
  await exportDialog(page).getByRole('button', { name: 'Cancel' }).click()
  await expect(exportDialog(page)).toHaveCount(0)
  await press()
  expect(JSON.parse(await downloaded(page, () => exportDialog(page).getByRole('button', { name: 'Leave them out' }).click()))).toEqual(saved)
  await expect(exportDialog(page)).toHaveCount(0)
  await expect(page.locator('.notice')).toHaveCount(0)
})

test('a Project exported with over 5 MB of Attachments, deleted and imported has them all again, and a second import has its own', async ({ page, projectId, request }) => {
  const name = `Moved ${projectId}`
  const permit = await permitId(request, projectId)
  await editProject(request, projectId, (p) => { p.name = name })
  await attach(request, projectId, `permit:${permit}`, 'plans é & more.pdf', Buffer.concat([PDF, randomBytes(4_000_000)]))
  await attach(request, projectId, 'permit:gone', 'old.pdf', Buffer.concat([PDF, randomBytes(4_000_000)]))
  await page.goto('/')
  const photoId = await attach(request, projectId, `permit:${permit}`, 'wall.jpg', await photo(page, 300, 200))
  expect((await request.patch(api(projectId, photoId), { data: { name: 'Wall before close-up' } })).ok()).toBe(true)
  await projectRow(page, name).getByRole('link', { name }).click() // so what this tab knows of them has to go with the Project
  await openScreen(page, 'Attachments')
  await expect(page.getByRole('status')).toHaveText('3 Attachments')
  await openScreen(page, 'Projects')
  const before = await contents(request, projectId)
  const [saved] = await projectsNamed(request, name)

  await projectRow(page, name).getByRole('button', { name: 'Export' }).click()
  const file = await downloaded(page, () => exportDialog(page).getByRole('button', { name: 'Include Attachments' }).click())
  await expect(exportDialog(page)).toHaveCount(0)
  await projectRow(page, name).getByRole('button', { name: 'Delete' }).click()
  await projectRow(page, name).getByRole('button', { name: 'Delete for good' }).click()
  await expect.poll(() => projectsNamed(request, name)).toEqual([])
  expect(await list(request, projectId)).toEqual([])

  await importFile(page, 'moved.json', file)
  await expect(page.locator('.notice')).toContainText(`Importing ${name}: adding Attachment`)
  await expect(page.locator('.notice')).toHaveCount(0)
  await expect(page.getByRole('alert')).toHaveCount(0)
  await projectRow(page, name).getByRole('link', { name }).click()
  await openScreen(page, 'Attachments')
  await expect(page.getByRole('status')).toHaveText('3 Attachments')
  await openScreen(page, 'Projects')
  expect(await projectsNamed(request, name)).toEqual([saved]) // the same id, and no Attachment data
  expect(await contents(request, projectId)).toEqual(before)

  await importFile(page, 'moved.json', file)
  await expect(projectRow(page, name)).toHaveCount(2)
  await expect(page.locator('.notice')).toHaveCount(0)
  const second = (await projectsNamed(request, name)).find((p) => p.id !== projectId)!.id as string
  expect(await contents(request, second)).toEqual(before)
  await request.delete(api(second, (await list(request, second))[0].id))
  expect(await contents(request, projectId)).toEqual(before)
  await deleteProject(request, second)

  await page.goto(projectPath(projectId, 'permits'))
  await expect(clip(page, 'Building Permit')).toHaveText('2')
})

test('an export waits for the Attachments still being added', async ({ page, projectId, request }) => {
  const name = `Hasty ${projectId}`
  await editProject(request, projectId, (p) => { p.name = name })
  await page.goto(projectPath(projectId, 'permits'))
  let send = () => {}
  const held = new Promise<void>((done) => { send = done })
  await page.route('**/attachments/*', async (route) => { await held; await route.continue() })
  await clip(page, 'Building Permit').click()
  await chooser(page).setInputFiles([pdf('one.pdf'), pdf('two.pdf')])
  await panel(page).getByRole('button', { name: 'Close' }).click()
  await openScreen(page, 'Projects')
  await projectRow(page, name).getByRole('button', { name: 'Export' }).click()
  await expect(page.locator('.notice')).toHaveText(`Waiting for the Attachments still being added to ${name}, to export it…`)
  await expect(exportDialog(page)).toHaveCount(0)
  send()
  await expect(exportDialog(page)).toContainText('It has 2 Attachments')
  await expect(page.locator('.notice')).toHaveCount(0)
})

test('an import names the Attachments it could not add, and keeps the Project and the others', async ({ page, projectId, request, errors }) => {
  const name = `Partly ${projectId}`
  await editProject(request, projectId, (p) => { p.name = name })
  const [project] = await projectsNamed(request, name)
  const one = (name: string, data: Buffer) => ({ record: 'permit:x', name, type: 'application/pdf', added: '2026-05-06T07:08:09.123Z', size: data.length, bytes: data.toString('base64') })
  const attachments = [
    { ...one('torn.pdf', PDF), bytes: PDF.toString('base64').slice(0, -8) }, { name: 'half.pdf' }, one('logo.svg', Buffer.from('<svg/>')),
    one('huge.pdf', Buffer.concat([PDF, Buffer.alloc(10_000_000)])), one('good.pdf', PDF),
  ]
  await page.goto('/')
  await importFile(page, 'partly.json', JSON.stringify({ project, attachments }))
  await expect(page.getByRole('alert')).toHaveText(
    `${name} was imported without these 4 Attachments: half.pdf (it is damaged), torn.pdf (it is damaged), logo.svg (it is not a photo or PDF the app can keep), huge.pdf (it is over the limit of 10 MB).`,
    { timeout: 20_000 }, // 10 MB takes a while on a busy CI machine
  )
  const copy = (await projectsNamed(request, name)).find((p) => p.id !== projectId)!.id as string
  expect((await list(request, copy)).map((a) => [a.name, a.added])).toEqual([['good.pdf', '2026-05-06T07:08:09.123Z']])
  await deleteProject(request, copy)
  expect(errors.splice(0)).toEqual([expect.stringContaining('415'), expect.stringContaining('413')])
  expect((await request.put(`${api(projectId, randomUUID())}?record=permit:x&name=x.pdf&added=someday`, { data: PDF, headers: { 'Content-Type': 'application/pdf' } })).status()).toBe(400)
})

test('a Project too large to export with its Attachments, or with one that cannot be read, can still be exported without them', async ({ page, projectId, request, errors }) => {
  const name = `Large ${projectId}`
  await editProject(request, projectId, (p) => { p.name = name })
  await attach(request, projectId, 'permit:x', 'one.pdf')
  await page.goto('/')
  await page.route('**/attachments', async (route) => {
    const response = await route.fetch()
    await route.fulfill({ json: (await response.json()).map((a: Row) => ({ ...a, size: 400_000_000 })) })
  })
  const row = projectRow(page, name)
  await row.getByRole('button', { name: 'Export' }).click()
  await exportDialog(page).getByRole('button', { name: 'Include Attachments' }).click()
  await expect(exportDialog(page).getByRole('alert')).toHaveText('With its Attachments, this Project is too large for one file. You can still export it without them.')
  expect(JSON.parse(await downloaded(page, () => exportDialog(page).getByRole('button', { name: 'Leave them out' }).click())).name).toBe(name)

  await page.unroute('**/attachments')
  await page.route('**/attachments/*', (route) => route.abort())
  await row.getByRole('button', { name: 'Export' }).click()
  await exportDialog(page).getByRole('button', { name: 'Include Attachments' }).click()
  await expect(exportDialog(page).getByRole('alert')).toHaveText('The Attachments could not be read from the server. Leave them out, or press Cancel and export again.')
  await exportDialog(page).getByRole('button', { name: 'Cancel' }).click()

  await page.route('**/attachments', (route) => route.abort())
  expect(JSON.parse(await downloaded(page, () => row.getByRole('button', { name: 'Export' }).click())).name).toBe(name)
  await expect(page.locator('.notice')).toHaveText(`${name} was exported. If it has Attachments, they aren't in the file.`)
  expect(errors.splice(0)).toHaveLength(2)
})

test('the Project Packet lists the Attachments, without the files', async ({ page, projectId, request }) => {
  const id = await permitId(request, projectId)
  await attach(request, projectId, `permit:${id}`, 'approval.pdf')
  await attach(request, projectId, 'permit:gone', 'old.pdf')
  await page.goto(projectPath(projectId, 'packet'))
  const rows = page.locator('#attachments tbody tr')
  await expect(rows).toHaveText([/^old\.pdf\d{4}-\d\d-\d\dIts Permit is gone\.$/, /^approval\.pdf\d{4}-\d\d-\d\dPermit: Building$/])
  await expect(page.locator('#attachments :is(a, img)')).toHaveCount(0)
})

test('a touch screen offers the camera', async ({ browser, projectId }) => {
  const context = await browser.newContext({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } })
  const page = await context.newPage()
  await page.goto(projectPath(projectId, 'permits'))
  await clip(page, 'Building Permit').click()
  await expect(panel(page).locator('.camera')).toBeVisible()
  await expect(panel(page).getByLabel('Take a photo…')).toHaveAttribute('capture', 'environment')
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
  await context.close()
})
