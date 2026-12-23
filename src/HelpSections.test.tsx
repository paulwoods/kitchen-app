import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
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
