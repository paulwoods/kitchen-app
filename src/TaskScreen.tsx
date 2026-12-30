import { useEffect, useRef, useState } from 'react'
import { newId } from './id.ts'
import { PHASES, STATUSES, TRADES, addTask, deleteTask, editTask, keepTask, tasks, tasksIn, type Phase, type Status, type TaskOverride, type Trade } from './domain/tasks.ts'
import { AttachmentsButton } from './AttachmentsButton.tsx'
import { DateInput } from './BlurInput.tsx'
import { Notes } from './PacketLists.tsx'
import { affectedTasks } from './domain/affected.ts'
import { timeline } from './domain/timeline.ts'
import { PunchList, SubcontractorOptions } from './PunchList.tsx'
import { TimelineDrawing } from './TimelineDrawing.tsx'
import { useFilters } from './useFilters.tsx'
import { localDay, Options, titled, useScreen, useToday, type ScreenProps } from './useScreen.tsx'
import { taskNotes, taskRecord } from './wording.ts'

// The Tasks of the Project, a table for each Phase in order, by planned start within a Phase: every Task can be
// scheduled, assigned a Subcontractor (offered those of its Trade), have its status, Trade and Phase changed or be deleted, Tasks can be added by hand, and an Orphaned Task
// can be kept or discarded. A Task scheduled out of Phase order, before its Purchase arrives or before the rough-in
// Inspection it waits on has passed is flagged, never refused. An Inspection shows its result. A done Task whose
// Change has changed or gone since is flagged prominently. The search and filters choose which Tasks are listed.
// The punch list has a table and a form of its own, below them all. The Timeline shows the same Tasks by date, less the
// Punch Items, only to read: picking a bar goes to that Task's row in the table.
export function TaskScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'tasks')
  const { bar, shows, add } = useFilters('tasks', shown, run)
  const [draft, setDraft] = useState<TaskOverride>({ name: '', trade: 'owner-builder', phase: 'planning' })
  const [view, setView] = useState<'table' | 'timeline'>('table')
  const [picked, setPicked] = useState<string>() // the Task whose bar was picked
  const pickedRow = useRef<HTMLTableRowElement>(null)
  useEffect(() => {
    if (!picked) return
    pickedRow.current?.focus({ preventScroll: true })
    pickedRow.current?.scrollIntoView({ block: 'center' })
  }, [picked])
  const show = (next: typeof view, pick?: string) => {
    setView(next)
    setPicked(pick)
  }
  const today = localDay(useToday())
  const all = tasks(shown)
  const ordinary = all.filter((t) => !t.punch)
  const onTimeline = view === 'timeline' && ordinary.length > 0 // Undo can take the last Task away
  const notes = taskNotes(shown)
  const affected = affectedTasks(shown)

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {ordinary.length > 0 && (
          <div className="views" role="group" aria-label="View">
            <button aria-pressed={view === 'table'} onClick={() => show('table')}>Table</button>
            <button aria-pressed={view === 'timeline'} onClick={() => show('timeline')}>Timeline</button>
          </div>
        )}
        {bar}
        {!all.length && <p className="hint">No Tasks yet: a Change to the Proposed Plan generates them.</p>}
        {onTimeline && !ordinary.some((t) => shows(t.id)) && all.some((t) => shows(t.id)) && <p>Punch Items are not on the Timeline: press Table to see them.</p>}
        {onTimeline && ordinary.some((t) => shows(t.id)) && (
          <>
            <style>{'@page { size: letter landscape }'}</style>
            <TimelineDrawing timeline={timeline(shown, today, shows)} onPick={(id) => show('table', id)} />
          </>
        )}
        {!onTimeline && PHASES.map((phase) => {
          const group = tasksIn(phase, all).filter((t) => shows(t.id))
          return (
            group.length > 0 && (
              <section key={phase}>
                <h2 id={`phase-${phase}`}>{titled(phase)}</h2>
                <table className="purchases quiet task-table" aria-labelledby={`phase-${phase}`}>
                  <thead>
                    <tr><th>Task</th><th>Phase</th><th>Trade</th><th>Subcontractor</th><th>Status</th><th>Start</th><th>End</th><th className="actions">Actions</th></tr>
                  </thead>
                  <tbody>
                    {group.map((t) => (
                      <tr key={t.id} {...(t.id === picked && { ref: pickedRow, tabIndex: -1 })} className={`task${t.orphaned ? ' orphaned' : ''}${affected.has(t.id) ? ' affected' : ''}`}>
                        <th scope="row"><div className="named"><b>{t.name}</b><AttachmentsButton projectId={project.id} record={taskRecord(t.id)} name={t.name} /></div><Notes notes={notes(t)} /></th>
                        <td data-label="Phase">
                          <select aria-label={`Phase for ${t.name}`} value={t.phase} onChange={(e) => run((d) => editTask(d, t.id, { phase: e.target.value as Phase }))}>
                            <Options of={PHASES} />
                          </select>
                        </td>
                        <td data-label="Trade">
                          <select aria-label={`Trade for ${t.name}`} value={t.trade} onChange={(e) => run((d) => editTask(d, t.id, { trade: e.target.value as Trade }))}>
                            <Options of={TRADES} />
                          </select>
                        </td>
                        <td data-label="Subcontractor">
                          <select aria-label={`Subcontractor for ${t.name}`} value={t.subcontractorId ?? ''} onChange={(e) => run((d) => editTask(d, t.id, { subcontractorId: e.target.value || undefined }))}>
                            <SubcontractorOptions project={shown} trade={t.trade} assigned={t.subcontractorId} />
                          </select>
                        </td>
                        <td data-label="Status">
                          <select className={`badge ${t.status.replace(' ', '-')}`} aria-label={`Status of ${t.name}`} value={t.status} onChange={(e) => run((d) => editTask(d, t.id, { status: e.target.value as Status }))}>
                            <Options of={STATUSES} />
                          </select>
                        </td>
                        <td data-label="Start"><DateInput label={`Start of ${t.name}`} value={t.start} onCommit={(start) => run((d) => editTask(d, t.id, { start }))} /></td>
                        <td data-label="End"><DateInput label={`End of ${t.name}`} value={t.end} onCommit={(end) => run((d) => editTask(d, t.id, { end }))} /></td>
                        <td className="actions">
                          {t.orphaned && (
                            <button aria-label={`Keep ${t.name}`} onClick={() => run((d) => keepTask(d, t.id))} title="Keep it as a Task in its own right">
                              Keep
                            </button>
                          )}
                          <button aria-label={`${t.orphaned ? 'Discard' : 'Delete'} ${t.name}`} className="danger" onClick={() => run((d) => deleteTask(d, t.id))}>
                            {t.orphaned ? 'Discard' : 'Delete'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )
          )
        })}
        {!onTimeline && (
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!draft.name.trim()) return
              add((d) => addTask(d, newId(), { ...draft, name: draft.name.trim() }))
              setDraft({ name: '', trade: 'owner-builder', phase: 'planning' })
            }}
          >
            <input aria-label="Task name" placeholder="Add a Task by hand" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <select aria-label="Phase for the new Task" value={draft.phase} onChange={(e) => setDraft({ ...draft, phase: e.target.value as Phase })}>
              <Options of={PHASES} />
            </select>
            <select aria-label="Trade for the new Task" value={draft.trade} onChange={(e) => setDraft({ ...draft, trade: e.target.value as Trade })}>
              <Options of={TRADES} />
            </select>
            <button className="primary">Add Task</button>
          </form>
        )}
        {!onTimeline && <PunchList project={shown} run={run} add={add} shows={shows} />}
      </main>
    </div>
  )
}
