import { useEffect, useEffectEvent, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { commit, redo, startHistory, undo } from './domain/history.ts'
import type { Change } from './domain/changes.ts'
import { withShownAs } from './domain/measurements.ts'
import type { ProjectDocument } from './domain/project.ts'
import { label } from './domain/tasks.ts'
import { MenuButton } from './MenuButton.tsx'
import { SCREEN_TITLES, type Screen } from './router.ts'

// A Trade, Phase or status as a heading or option reads it.
export const titled = (s: string) => (s === 'owner-builder' ? 'Owner-Builder' : s === 'hvac' ? 'HVAC' : s[0].toUpperCase() + s.slice(1))
// e.g. "Remove Wall (Kitchen)", or "Modify Main DW (Kitchen)" for a box the Owner-Builder named, or "Add B24 (Kitchen)" for a Cabinet by its code
export const changeName = (c: Change) => `${titled(c.kind)} ${c.name ?? c.code ?? label(c.elementKind)}${c.space ? ` (${c.space})` : ''}`
const money = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' })
export const dollars = (c: number) => money.format(c / 100)
// The same with a + on what is more, such as "+$120.00".
const signed = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', signDisplay: 'exceptZero' })
export const signedDollars = (c: number) => signed.format(c / 100)
// Dollars typed in, to cents, shifting the decimal in the string: as a float, 1.005 * 100 rounds to 100.
export const cents = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(`${v}e2`))))
// Cents as a field for dollars holds them.
export const dollarsTyped = (c?: number) => (c === undefined ? undefined : String(c / 100))

// Days typed in, as a whole number of them.
export const whole = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(v))))

// An <option> for each of a list of Trades, Phases or statuses.
export const Options = ({ of }: { of: readonly string[] }) => of.map((x) => <option key={x} value={x}>{titled(x)}</option>)

// A link to someone else's page, in a new tab that can't reach this one.
export const WebLink = ({ href, label, children }: { href: string; label?: string; children: ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" title="Opens in a new tab" aria-label={label}>{children}</a>

// A screen's header: on a phone the menu button, then the Project's name, the screen's, its own buttons, if any, and Print.
export function ScreenHeader({ project, screen, printTitle, children }: { project: ProjectDocument; screen: Screen; printTitle?: string; children?: ReactNode }) {
  return (
    <header>
      <MenuButton />
      <h1>{project.name}</h1>
      <span className="screen-name">{SCREEN_TITLES[screen]}</span>
      {children}
      <button onClick={() => print()} title={printTitle}>Print</button>
    </header>
  )
}

// Today, read again as the page prints or is come back to, in case it was left open overnight.
export function useToday() {
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const read = () => flushSync(() => setToday(new Date()))
    window.addEventListener('beforeprint', read)
    document.addEventListener('visibilitychange', read)
    return () => {
      window.removeEventListener('beforeprint', read)
      document.removeEventListener('visibilitychange', read)
    }
  }, [])
  return today
}
// A Date's day on this device, as `YYYY-MM-DD`.
export const localDay = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)

// An undo history of the Project document: `record` saves an edit so it can be undone, `buttons` are Undo and Redo, and
// Ctrl+Z / Ctrl+Shift+Z (or Ctrl+Y) work outside form fields. `onTravel` hears of each Undo or Redo. `amend` saves what is no
// step of its own, which pages show their Measurements, and neither Undo nor Redo changes.
export function useUndo(project: ProjectDocument, onChange: (p: ProjectDocument) => void, onTravel?: () => void) {
  const [history, setHistory] = useState(() => startHistory(project))
  const record = (next: ProjectDocument) => {
    if (next === history.present) return
    setHistory(commit(history, next))
    onChange(next)
  }
  const amend = (next: ProjectDocument) => {
    setHistory({ ...history, present: next })
    onChange(next)
  }
  const travel = (step: typeof undo) => {
    const stepped = step(history)
    if (stepped === history) return
    const h = { ...stepped, present: withShownAs(stepped.present, history.present) }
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
  return { shown: history.present, record, amend, buttons }
}

// The props of a list screen.
export type ScreenProps = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// What a screen that isn't a Plan shares: the undo history, and the header with Undo/Redo and Print.
// `run` applies a command and saves it.
export function useScreen(project: ProjectDocument, onChange: (p: ProjectDocument) => void, screen: Screen) {
  const { shown, record, buttons } = useUndo(project, onChange)
  const run = (cmd: (d: ProjectDocument) => ProjectDocument) => record(cmd(shown))
  const header = (
    <ScreenHeader project={project} screen={screen}>{buttons}</ScreenHeader>
  )
  return { shown, run, header }
}
