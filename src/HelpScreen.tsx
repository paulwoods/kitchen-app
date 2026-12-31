import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { readFilters, writeFilters } from './filters.ts'
import { search, sectionPlace, type Place } from './helpSearch.ts'
import { HELP, helpTitle } from './HelpSections.tsx'
import { HELP_SECTIONS, Link, helpPath, navigate, useSearch, type HelpSection } from './router.ts'
import { Page } from './Sidebar.tsx'

// How to use the app, a page for each section, such as /help/tasks, and their Contents at /help.
export const HelpScreen = ({ section }: { section?: HelpSection }) => (section ? <SectionPage section={section} /> : <Contents />)

function SectionPage({ section }: { section: HelpSection }) {
  // The browser looks for the heading an address names before the page is drawn.
  useEffect(() => {
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  const { title, Body } = HELP.find(({ id }) => id === section)!
  return (
    <Page title={title} className="help">
      <HelpNav section={section} label="Help pages, at the top" />
      <Body />
      <HelpNav section={section} label="Help pages, at the bottom" />
    </Page>
  )
}

// The links to the sections before and after this one, and to the Contents.
function HelpNav({ section, label }: { section: HelpSection; label: string }) {
  const at = HELP_SECTIONS.indexOf(section)
  const [previous, next] = [HELP_SECTIONS[at - 1], HELP_SECTIONS[at + 1]]
  return (
    <nav className="help-nav" aria-label={label}>
      <span>{previous && <Link href={helpPath(previous)}>Previous: {helpTitle(previous)}</Link>}</span>
      <Link href="/help">Contents</Link>
      <span>{next && <Link href={helpPath(next)}>Next: {helpTitle(next)}</Link>}</span>
    </nav>
  )
}

// Every section, never shown, for the search to read as it is drawn.
const ALL = HELP.map(({ id, Body }) => <div key={id}><Body /></div>)

function Contents() {
  const { q = '' } = readFilters(useSearch(), [])
  const all = useRef<HTMLDivElement>(null)
  const [places, setPlaces] = useState<Place[]>([])
  useLayoutEffect(() => setPlaces(HELP.map(({ id, title }, i) => sectionPlace(id, title, all.current!.children[i].innerHTML))), [])
  const searching = q.trim() !== ''
  const found = searching ? search(places, q) : places
  return (
    <Page title="Help" className="help">
      <div className="filters" role="search">
        {/* Typing replaces the address, so Back doesn't undo it a letter at a time. */}
        <input type="search" aria-label="Search Help" placeholder="Search Help" value={q} onChange={(e) => navigate(location.pathname + writeFilters({ q: e.target.value }), { replace: true })} />
        <p role="status">{searching ? `${found.length} of ${HELP.length} sections` : `${HELP.length} sections`}</p>
      </div>
      <nav aria-label="Contents">
        <h2>Contents</h2>
        {searching && !found.length && <p>No sections match.</p>}
        <ul>
          {found.map(({ id, title, parts }) => (
            <li key={id}>
              <Link href={`/help/${id}`}>{title}</Link>
              {searching && <Headings page={`/help/${id}`} parts={parts} />}
            </li>
          ))}
        </ul>
      </nav>
      <div hidden ref={all}>{ALL}</div>
    </Page>
  )
}

const Headings = ({ page, parts }: { page: string; parts: Place[] }) =>
  parts.length > 0 && (
    <ul>
      {parts.map(({ id, title, parts }) => (
        <li key={id}>
          <Link href={`${page}#${id}`}>{title}</Link>
          <Headings page={page} parts={parts} />
        </li>
      ))}
    </ul>
  )
