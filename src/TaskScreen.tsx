import { useState } from 'react'
import { newId } from './id.ts'
import { PHASES, STATUSES, TRADES, addTask, deleteTask, editTask, keepTask, phaseOrderWarnings, tasks, type Phase, type Status, type TaskOverride, type Trade } from './domain/tasks.ts'
import type { ProjectDocument } from './domain/project.ts'
import { quoteMismatches, subcontractors } from './domain/subcontractors.ts'
import { BlurInput } from './BlurInput.tsx'
import { deliveryWarnings, expectedDelivery } from './domain/purchases.ts'
import { gateWarnings } from './domain/permits.ts'
import { affectedTasks } from './domain/affected.ts'
import { Page } from './LeftBar.tsx'
import { titled, useScreen } from './useScreen.tsx'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// The Tasks of the Project, grouped by Phase in order and by planned start within a Phase: every Task can be
// scheduled, assigned a Subcontractor (offered those of its Trade), have its status, Trade and Phase changed or be deleted, Tasks can be added by hand, and an Orphaned Task
// can be kept or discarded. A Task scheduled out of Phase order, before its Purchase arrives or before the rough-in
// Inspection it waits on has passed is flagged, never refused. An Inspection shows its result. A done Task whose
// Change has changed or gone since is flagged prominently.
export function TaskScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'tasks')
  const [draft, setDraft] = useState<TaskOverride>({ name: '', trade: 'owner-builder', phase: 'planning' })
  const all = tasks(shown)
  const warnings = phaseOrderWarnings(shown)
  const subs = subcontractors(shown)
  const mismatches = quoteMismatches(shown)
  const late = deliveryWarnings(shown)
  const gated = gateWarnings(shown)
  const affected = affectedTasks(shown)

  return (
    <div className="editor">
      {header}
      <Page className="tasks">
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
                    <li key={t.id} className={`task${t.orphaned ? ' orphaned' : ''}${affected.has(t.id) ? ' affected' : ''}`}>
                      <b>{t.name}</b>
                      {t.orphaned && <span className="note">Orphaned: its Change is gone.</span>}
                      {affected.has(t.id) && <span className="note affected">Done, but its Change has {t.orphaned ? 'gone' : 'changed'} since: this work may be wrong now.</span>}
                      {warnings.has(t.id) && (
                        <span className="note warning">
                          Starts before {warnings.get(t.id)!.name} ({titled(warnings.get(t.id)!.phase)}).
                        </span>
                      )}
                      {late.has(t.id) && <span className="note warning">Starts before its {late.get(t.id)!.name} is expected ({expectedDelivery(late.get(t.id)!)}).</span>}
                      {gated.has(t.id) && <span className="note warning">Starts before the rough-in inspection of its {titled(gated.get(t.id)!.type)} Permit has passed.</span>}
                      {t.inspection && <span className={`note ${t.inspection.result}`}>{titled(t.inspection.result)}{t.inspection.notes && `: ${t.inspection.notes}`}</span>}
                      {mismatches.has(t.id) && (
                        <span className="note warning">Its accepted Quote is from {subs.find((s) => s.id === mismatches.get(t.id)!.subcontractorId)?.name}.</span>
                      )}
                      <BlurInput type="date" label={`Start of ${t.name}`} value={t.start} onCommit={(start) => run((d) => editTask(d, t.id, { start }))} />
                      <BlurInput type="date" label={`End of ${t.name}`} value={t.end} onCommit={(end) => run((d) => editTask(d, t.id, { end }))} />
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
      </Page>
    </div>
  )
}
