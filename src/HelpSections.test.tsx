import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { BOXES, OPENINGS, UTILITIES } from './domain/project.ts'
import { HelpSections } from './HelpSections.tsx'
import { SCREENS, SCREEN_TITLES } from './router.ts'

const html = renderToStaticMarkup(<HelpSections />)
const sections = new Map([...html.matchAll(/<section id="([^"]+)"><h2>([^<]+)<\/h2>(.*?)<\/section>/gs)].map(([, id, title, body]) => [id, { title, body }]))

it.each(SCREENS)('explains the %s screen in a section of its own', (screen) => {
  expect(sections.get(screen)?.title).toBe(SCREEN_TITLES[screen])
  expect(sections.get(screen)?.body).toMatch(/<p>[^<]{20,}/) // what the screen is for
})

it('opens with getting started, then the Project list', () => {
  expect([...sections.keys()].slice(0, 2)).toEqual(['start', 'projects'])
})

it('links only to places on the page', () => {
  const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])
  expect(new Set(ids).size).toBe(ids.length)
  for (const [, target] of html.matchAll(/href="#([^"]+)"/g)) expect(ids).toContain(target)
})

const text = (id: string) => sections.get(id)!.body.replace(/<[^>]+>/g, '').replace(/&quot;/g, '"')

it('names everything the palette can place, and shows the legend itself', () => {
  for (const { label } of [...Object.values(OPENINGS), ...Object.values(BOXES), ...Object.values(UTILITIES)]) expect(text('existing')).toContain(label)
  expect(sections.get('existing')?.body).toContain('<ul class="legend">')
})

it('explains every Change Kind on the Proposed Plan and the Change Plan', () => {
  for (const kind of ['Add', 'Remove', 'Relocate', 'Replace', 'Modify']) {
    expect(text('proposed')).toContain(kind)
    expect(text('change-plan')).toContain(kind)
  }
})
