import { matches } from './filters.ts'

// Searching Help. A place is a section of it, or a heading in one, with all it says and the headings under it.
export type Place = { id: string; title: string; text: string; parts: Place[] }

const ENTITIES: Record<string, string> = { '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#x27;': "'", '&nbsp;': ' ', '&amp;': '&' }
// The words of some HTML that React wrote. Only what stands within a line, such as the keys of Ctrl+Z, is run together.
const textOf = (html: string) =>
  html.replace(/<\/?(?:a|b|kbd)\b[^>]*>/g, '').replace(/<[^>]+>/g, ' ').replace(/&[#\w]+;/g, (e) => ENTITIES[e] ?? e)

function place(id: string, title: string, html: string, level: 2 | 3): Place {
  const [, ...split] = level > 3 ? [] : html.split(new RegExp(`<h${level} id="([^"]+)">(.*?)</h${level}>`, 's'))
  const parts: Place[] = []
  for (let i = 0; i < split.length; i += 3) parts.push(place(split[i], textOf(split[i + 1]), split[i + 2], 3))
  return { id, title, text: `${title} ${textOf(html)}`, parts }
}
export const sectionPlace = (id: string, title: string, html: string) => place(id, title, html, 2)

// The places that say every word of the search `q`, each with only those of its headings that do too.
export const search = (places: Place[], q: string): Place[] =>
  places.filter(({ id, text }) => matches({ id, words: [text] }, { q })).map((p) => ({ ...p, parts: search(p.parts, q) }))
