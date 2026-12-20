import { useEffect, useEffectEvent, useState } from 'react'
import { newId } from './id.ts'
import { commit, redo, startHistory, undo } from './domain/history.ts'
import { PHASES, TRADES, addTask, deleteTask, editTask, keepTask, tasks, type Phase, type TaskOverride, type Trade } from './domain/tasks.ts'
import type { ProjectDocument } from './domain/project.ts'
import { Link, projectPath, SCREENS, SCREEN_TITLES } from './router.ts'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }
const titled = (s: string) => (s === 'owner-builder' ? 'Owner-Builder' : s[0].toUpperCase() + s.slice(1))

// The Tasks of the Project, grouped by Phase in order: every Task can have its Trade and Phase changed or be
// deleted, Tasks can be added by hand, and an Orphaned Task can be kept or discarded.
export function TaskScreen({ project, onChange }: Props) {
  const [history, setHistory] = useState(() => startHistory(project))
  const [draft, setDraft] = useState<TaskOverride>({ name: '', trade: 'owner-builder', phase: 'planning' })
  const shown = history.present
  const all = tasks(shown)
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

  return (
    <div className="editor">
      <header>
        <Link href="/">← Projects</Link>
        <h1>
          {project.name} — {SCREEN_TITLES.tasks}
        </h1>
        <nav aria-label="Plans">
          {SCREENS.map((s) => (
            <Link key={s} href={projectPath(project.id, s)} aria-current={s === 'tasks' ? 'page' : undefined}>
              {SCREEN_TITLES[s]}
            </Link>
          ))}
        </nav>
        <span className="gap" />
        <button disabled={!history.past.length} onClick={() => travel(undo)} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button disabled={!history.future.length} onClick={() => travel(redo)} title="Redo (Ctrl+Shift+Z)">
          Redo
        </button>
      </header>
      <main className="tasks">
        {!all.length && <p className="hint">No Tasks yet: a Change to the Proposed Plan generates them.</p>}
        {PHASES.map((phase) => {
          const group = all.filter((t) => t.phase === phase)
          return (
            group.length > 0 && (
              <section key={phase}>
                <h2>{titled(phase)}</h2>
                <ul>
                  {group.map((t) => (
                    <li key={t.id} className={t.orphaned ? 'task orphaned' : 'task'}>
                      <b>{t.name}</b>
                      {t.orphaned && <span className="note">Orphaned: its Change is gone.</span>}
                      <select aria-label={`Trade for ${t.name}`} value={t.trade} onChange={(e) => run((d) => editTask(d, t.id, { trade: e.target.value as Trade }))}>
                        {TRADES.map((trade) => (
                          <option key={trade} value={trade}>
                            {titled(trade)}
                          </option>
                        ))}
                      </select>
                      <select aria-label={`Phase for ${t.name}`} value={t.phase} onChange={(e) => run((d) => editTask(d, t.id, { phase: e.target.value as Phase }))}>
                        {PHASES.map((p) => (
                          <option key={p} value={p}>
                            {titled(p)}
                          </option>
                        ))}
                      </select>
                      {t.orphaned ? (
                        <>
                          <button onClick={() => run((d) => keepTask(d, t.id))} title="Keep it as a Task in its own right">
                            Keep
                          </button>
                          <button className="danger" onClick={() => run((d) => deleteTask(d, t.id))}>
                            Discard
                          </button>
                        </>
                      ) : (
                        <button className="danger" onClick={() => run((d) => deleteTask(d, t.id))}>
                          Delete
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )
          )
        })}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!draft.name.trim()) return
            run((d) => addTask(d, newId(), { ...draft, name: draft.name.trim() }))
            setDraft({ name: '', trade: 'owner-builder', phase: 'planning' })
          }}
        >
          <input aria-label="Task name" placeholder="Add a Task by hand" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          <select aria-label="Trade for the new Task" value={draft.trade} onChange={(e) => setDraft({ ...draft, trade: e.target.value as Trade })}>
            {TRADES.map((trade) => (
              <option key={trade} value={trade}>
                {titled(trade)}
              </option>
            ))}
          </select>
          <select aria-label="Phase for the new Task" value={draft.phase} onChange={(e) => setDraft({ ...draft, phase: e.target.value as Phase })}>
            {PHASES.map((p) => (
              <option key={p} value={p}>
                {titled(p)}
              </option>
            ))}
          </select>
          <button>Add Task</button>
        </form>
      </main>
    </div>
  )
}
