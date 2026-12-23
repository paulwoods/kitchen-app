import type { ReactNode } from 'react'
import { version } from '../package.json'
import { parseRoute, usePath } from './router.ts'
import { chooseTheme, useTheme } from './theme.ts'

// Shows the theme it switches to. U+FE0E keeps the sun a plain glyph, not an emoji.
function ThemeButton() {
  const other = useTheme() === 'dark' ? 'light' : 'dark'
  const label = `Switch to ${other} mode`
  return (
    <button className="theme" title={label} aria-label={label} onClick={() => chooseTheme(other)}>
      {other === 'dark' ? '☾' : '☀\uFE0E'}
    </button>
  )
}

// Opens Help in a new tab, so nothing on this page is lost, at the section `at`: this screen's, unless told otherwise.
function HelpLink({ at }: { at?: string }) {
  const route = parseRoute(usePath())
  const section = at ?? (route.name === 'project' ? route.screen : route.name === 'list' ? 'projects' : '')
  return <a className="help-link" href={`/help${section && `#${section}`}`} target="_blank" title="Opens in a new tab">Help</a>
}

export function LeftBar({ children, helpAt }: { children?: ReactNode; helpAt?: string }) {
  return (
    <div className="left-bar">
      {children}
      <div className="bar-foot">
        <HelpLink at={helpAt} />
        <ThemeButton />
        <small className="version">v{version}</small>
      </div>
    </div>
  )
}

// A page with no palette: an empty left bar beside its main content.
export function Page({ className, children, helpAt }: { className: string; children: ReactNode; helpAt?: string }) {
  return (
    <div className="page">
      <LeftBar helpAt={helpAt} />
      <main className={className}>{children}</main>
    </div>
  )
}
