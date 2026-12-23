import type { ReactNode } from 'react'
import { version } from '../package.json'

export function LeftBar({ children }: { children?: ReactNode }) {
  return (
    <div className="left-bar">
      {children}
      <small className="version">v{version}</small>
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
