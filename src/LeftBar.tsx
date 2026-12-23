import type { ReactNode } from 'react'
import { version } from '../package.json'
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

export function LeftBar({ children }: { children?: ReactNode }) {
  return (
    <div className="left-bar">
      {children}
      <div className="bar-foot">
        <ThemeButton />
        <small className="version">v{version}</small>
      </div>
    </div>
  )
}

// A page with no palette: an empty left bar beside its main content.
export function Page({ className, children }: { className: string; children: ReactNode }) {
  return (
    <div className="page">
      <LeftBar />
      <main className={className}>{children}</main>
    </div>
  )
}
