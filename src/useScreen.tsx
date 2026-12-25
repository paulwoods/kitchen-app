import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { commit, redo, startHistory, undo } from './domain/history.ts'
import type { Change } from './domain/changes.ts'
import type { ProjectDocument } from './domain/project.ts'
import { label } from './domain/tasks.ts'
import { Link, projectPath, SCREENS, SCREEN_TITLES, type Screen } from './router.ts'

// A Trade, Phase or status as a heading or option reads it.
export const titled = (s: string) => (s === 'owner-builder' ? 'Owner-Builder' : s === 'hvac' ? 'HVAC' : s[0].toUpperCase() + s.slice(1))
// e.g. "Remove Wall (Kitchen)", or "Modify Main DW (Kitchen)" for a box the Owner-Builder named, or "Add B24 (Kitchen)" for a Cabinet by its code
export const changeName = (c: Change) => `${titled(c.kind)} ${c.name ?? c.code ?? label(c.elementKind)}${c.space ? ` (${c.space})` : ''}`
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const dollars = (c: number) => money.format(c / 100)
// Dollars typed in, to cents, shifting the decimal in the string: as a float, 1.005 * 100 rounds to 100.
export const cents = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(`${v}e2`))))
// Cents as a field for dollars holds them.
export const dollarsTyped = (c?: number) => (c === undefined ? undefined : String(c / 100))

// An <option> for each of a list of Trades, Phases or statuses.
export const Options = ({ of }: { of: readonly string[] }) => of.map((x) => <option key={x} value={x}>{titled(x)}</option>)

// A screen's header: the screen links, then its own buttons, if any, then Print.
export function ScreenHeader({ project, screen, printTitle, children }: { project: ProjectDocument; screen: Screen; printTitle?: string; children?: ReactNode }) {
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
      {children}
      <button onClick={() => print()} title={printTitle}>Print</button>
    </header>
  )
}

// An undo history of the Project document: `record` saves an edit so it can be undone, `buttons` are Undo and Redo, and
// Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) work outside form fields. `onTravel` hears of each Undo or Redo.
export function useUndo(project: ProjectDocument, onChange: (p: ProjectDocument) => void, onTravel?: () => void) {
  const [history, setHistory] = useState(() => startHistory(project))
  const record = (next: ProjectDocument) => {
    if (next === history.present) return
    setHistory(commit(history, next))
    onChange(next)
  }
  const travel = (step: typeof undo) => {
    const h = step(history)
    if (h === history) return
    setHistory(h)
    onTravel?.()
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

  const buttons = (
    <>
      <button disabled={!history.past.length} onClick={() => travel(undo)} title="Undo (Ctrl+Z)">
        Undo
      </button>
      <button disabled={!history.future.length} onClick={() => travel(redo)} title="Redo (Ctrl+Shift+Z)">
        Redo
      </button>
    </>
  )
  return { shown: history.present, record, buttons }
}

// The props of a list screen.
export type ScreenProps = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// What a screen that isn't a Plan shares: the undo history, and the header with the screen links, Undo/Redo and Print.
// `run` applies a command and saves it.
export function useScreen(project: ProjectDocument, onChange: (p: ProjectDocument) => void, screen: Screen) {
  const { shown, record, buttons } = useUndo(project, onChange)
  const run = (cmd: (d: ProjectDocument) => ProjectDocument) => record(cmd(shown))
  const header = (
    <ScreenHeader project={project} screen={screen}>
      <span className="gap" />
      {buttons}
    </ScreenHeader>
  )
  return { shown, run, header }
}
