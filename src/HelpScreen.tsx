import { useEffect } from 'react'
import { HELP, HelpSections } from './HelpSections.tsx'
import { Page } from './LeftBar.tsx'

// How to use the app, one section per screen. Each section's id is its address: the Help link opens /help#tasks from Tasks.
export function HelpScreen() {
  // The browser looks for the section an address names before the page is drawn.
  useEffect(() => {
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  return (
    <Page className="home help">
      <h1>Help</h1>
      <nav aria-label="Contents">
        <h2>Contents</h2>
        <ul>
          {HELP.map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}
        </ul>
      </nav>
      <HelpSections />
    </Page>
  )
}
