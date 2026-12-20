import { useState } from 'react'
import { newId } from './id.ts'
import { PHASES, STATUSES, TRADES, addTask, deleteTask, editTask, keepTask, phaseOrderWarnings, tasks, type Phase, type Status, type TaskOverride, type Trade } from './domain/tasks.ts'
import type { ProjectDocument } from './domain/project.ts'
import { quoteMismatches, subcontractors } from './domain/subcontractors.ts'
import { titled, useScreen } from './useScreen.tsx'

// A date committed once the Owner-Builder leaves the field (or presses Enter), not on every keystroke: half-typed
// years would otherwise re-sort the list under them and each fill an Undo step. Keyed by value so Undo shows through.
function DateInput({ label, value, onCommit }: { label: string; value?: string; onCommit: (v: string | undefined) => void }) {
  return (
    <input
      key={value}
      type="date"
      aria-label={label}
      defaultValue={value ?? ''}
      onBlur={(e) => e.target.value !== (value ?? '') && onCommit(e.target.value || undefined)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
    />
  )
}

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// The Tasks of the Project, grouped by Phase in order and by planned start within a Phase: every Task can be
// scheduled, assigned a Subcontractor (offered those of its Trade), have its status, Trade and Phase changed or be deleted, Tasks can be added by hand, and an Orphaned Task
// can be kept or discarded. A Task scheduled out of Phase order is flagged, never refused.
export function TaskScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'tasks')
  const [draft, setDraft] = useState<TaskOverride>({ name: '', trade: 'owner-builder', phase: 'planning' })
  const all = tasks(shown)
  const warnings = phaseOrderWarnings(shown)
  const subs = subcontractors(shown)
  const mismatches = quoteMismatches(shown)

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {!all.length && <p className="hint">No Tasks yet: a Change to the Proposed Plan generates them.</p>}
        {PHASES.map((phase) => {
          // Undated Tasks go last; the sort is stable, so they keep their template order.
          const group = all.filter((t) => t.phase === phase).sort((a, b) => (a.start ?? '9999').localeCompare(b.start ?? '9999'))
          return (
            group.length > 0 && (
              <section key={phase}>
                <h2>{titled(phase)}</h2>
                <ul>
                  {group.map((t) => (
                    <li key={t.id} className={t.orphaned ? 'task orphaned' : 'task'}>
                      <b>{t.name}</b>
                      {t.orphaned && <span className="note">Orphaned: its Change is gone.</span>}
                      {warnings.has(t.id) && (
                        <span className="note warning">
                          Starts before {warnings.get(t.id)!.name} ({titled(warnings.get(t.id)!.phase)}).
                        </span>
                      )}
                      {mismatches.has(t.id) && (
                        <span className="note warning">Its accepted Quote is from {subs.find((s) => s.id === mismatches.get(t.id)!.subcontractorId)?.name}.</span>
                      )}
                      <DateInput label={`Start of ${t.name}`} value={t.start} onCommit={(start) => run((d) => editTask(d, t.id, { start }))} />
                      <DateInput label={`End of ${t.name}`} value={t.end} onCommit={(end) => run((d) => editTask(d, t.id, { end }))} />
                      <select aria-label={`Status of ${t.name}`} value={t.status} onChange={(e) => run((d) => editTask(d, t.id, { status: e.target.value as Status }))}>
                        {STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {titled(st)}
                          </option>
                        ))}
                      </select>
                      <select aria-label={`Subcontractor for ${t.name}`} value={t.subcontractorId ?? ''} onChange={(e) => run((d) => editTask(d, t.id, { subcontractorId: e.target.value || undefined }))}>
                        <option value="">Unassigned</option>
                        {subs
                          .filter((sub) => sub.trades.includes(t.trade) || sub.id === t.subcontractorId)
                          .map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.name}
                            </option>
                          ))}
                      </select>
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
