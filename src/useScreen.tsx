import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { commit, redo, startHistory, undo } from './domain/history.ts'
import type { Change } from './domain/changes.ts'
import type { ProjectDocument } from './domain/project.ts'
import { label } from './domain/tasks.ts'
import { Link, projectPath, SCREENS, SCREEN_TITLES, type Screen } from './router.ts'

// A Trade, Phase or status as a heading or option reads it.
export const titled = (s: string) => (s === 'owner-builder' ? 'Owner-Builder' : s === 'hvac' ? 'HVAC' : s[0].toUpperCase() + s.slice(1))
// e.g. "Remove Wall (Kitchen)", or "Modify Main DW (Kitchen)" for a box the Owner-Builder named
export const changeName = (c: Change) => `${titled(c.kind)} ${c.name ?? label(c.elementKind)}${c.space ? ` (${c.space})` : ''}`
export const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
// Dollars typed in, to cents, shifting the decimal in the string: as a float, 1.005 * 100 rounds to 100.
export const cents = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(`${v}e2`))))

// The header of a screen that isn't a Plan: the screen links, then its own buttons, if any, then Print.
export function ScreenHeader({ project, screen, children }: { project: ProjectDocument; screen: Screen; children?: ReactNode }) {
  return (
    <header>
      <Link href="/">← Projects</Link>
      <h1>
        {project.name}
      </h1>
      <nav aria-label="Plans">
        {SCREENS.map((s) => (
          <Link key={s} href={projectPath(project.id, s)} aria-current={s === screen ? 'page' : undefined}>
            {SCREEN_TITLES[s]}
          </Link>
        ))}
      </nav>
      <span className="gap" />
      {children}
      <button onClick={() => print()}>Print</button>
    </header>
  )
}

// What a screen that isn't a Plan shares: an undo history of the Project document, Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y)
// outside form fields, and the header with the screen links, Undo/Redo and Print. `run` applies a command and saves it.
export function useScreen(project: ProjectDocument, onChange: (p: ProjectDocument) => void, screen: Screen) {
  const [history, setHistory] = useState(() => startHistory(project))
  const shown = history.present
  const run = (cmd: (d: ProjectDocument) => ProjectDocument) => {
    const next = cmd(shown)
    if (next === shown) return
    setHistory(commit(history, next))
    onChange(next)
  }
  const travel = (step: typeof undo) => {
    const h = step(history)
    if (h === history) return
    setHistory(h)
    onChange(h.present)
  }
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select')
    if ((e.metaKey || e.ctrlKey) && !typing && ['z', 'y'].includes(e.key.toLowerCase())) {
      e.preventDefault()
      travel(e.key.toLowerCase() === 'y' || e.shiftKey ? redo : undo)
    }
  })
  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const header = (
    <ScreenHeader project={project} screen={screen}>
      <button disabled={!history.past.length} onClick={() => travel(undo)} title="Undo (Ctrl+Z)">
        Undo
      </button>
      <button disabled={!history.future.length} onClick={() => travel(redo)} title="Redo (Ctrl+Shift+Z)">
        Redo
      </button>
    </ScreenHeader>
  )
  return { shown, run, header }
}
