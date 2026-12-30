import { useState } from 'react'
import { AttachmentsButton } from './AttachmentsButton.tsx'
import { DateInput, QuietInput } from './BlurInput.tsx'
import { changes, type Change } from './domain/changes.ts'
import {
  PERMIT_TYPES, addPermit, decidePermit, deletePermit, editPermit, permitSuggestions, permits, recordInspection,
  type PermitType,
} from './domain/permits.ts'
import { INSPECTIONS, INSPECTION_RESULTS, inspectionTaskId, tasks, type InspectionResult } from './domain/tasks.ts'
import { newId } from './id.ts'
import { useFilters } from './useFilters.tsx'
import { cents, changeName, dollarsTyped, Options, titled, useScreen, type ScreenProps } from './useScreen.tsx'
import { PERMIT_DECISIONS, PERMIT_REMINDER, permitName, taskRecord } from './wording.ts'

// The Permits the Changes probably need, each confirmed or dismissed by the Owner-Builder, and the Permits they
// record: type, number, dates, fee, the Changes covered and the result of each Inspection. A new Permit starts out
// covering the confirmed suggestions of its type that no Permit covers yet.
export function PermitScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'permits')
  const { bar, shows, add } = useFilters('permits', shown, run)
  const [type, setType] = useState<PermitType>('building')
  const all = changes(shown)
  const suggestions = permitSuggestions(shown)
  const recorded = permits(shown)
  const scheduled = tasks(shown)
  const listed = { suggestions: suggestions.filter((s) => shows(s.changeId)), permits: recorded.filter((p) => shows(p.id)) }
  const named = (id: string) => all.find((c) => c.id === id)

  const create = () => {
    const covered = new Set(recorded.flatMap((p) => p.changeIds))
    const changeIds = suggestions.filter((s) => s.type === type && s.decision === 'confirmed' && !covered.has(s.changeId)).map((s) => s.changeId)
    add((d) => addPermit(d, { id: newId(), type, changeIds }))
  }

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        <section className="few-columns">
          <h2 id="suggested">Suggested</h2>
          <p className="hint">{PERMIT_REMINDER}</p>
          {!suggestions.length ? <p className="hint">None: removing a Wall, adding or moving a Utility Point or changing a circuit's volts or amps suggests one.</p> : !listed.suggestions.length ? <p>None match.</p> : (
            <table className="purchases quiet suggestion-table" aria-labelledby="suggested">
              <thead>
                <tr><th>Change</th><th>Permit</th><th>Decision</th><th className="actions">Actions</th></tr>
              </thead>
              <tbody>
                {listed.suggestions.map((s) => {
                  const change = changeName(named(s.changeId)!)
                  const decision = s.decision ?? 'undecided'
                  const decide = (to: 'confirmed' | 'dismissed') => run((d) => decidePermit(d, s.changeId, s.decision === to ? undefined : to))
                  return (
                    <tr key={s.changeId}>
                      <th scope="row"><b>{change}</b></th>
                      <td data-label="Permit">{titled(s.type)}</td>
                      <td data-label="Decision"><span className={`badge ${decision}`}>{PERMIT_DECISIONS[decision]}</span></td>
                      <td className="actions">
                        <button aria-label={`Needs one: ${change}`} aria-pressed={s.decision === 'confirmed'} onClick={() => decide('confirmed')}>Needs one</button>{' '}
                        <button aria-label={`Dismiss: ${change}`} aria-pressed={s.decision === 'dismissed'} onClick={() => decide('dismissed')}>Dismiss</button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </section>
        <section>
          <h2>Permits</h2>
          {recorded.length > 0 && !listed.permits.length && <p>None match.</p>}
          {listed.permits.map((p) => {
            const name = permitName(p)
            const edit = (change: Parameters<typeof editPermit>[2]) => run((d) => editPermit(d, p.id, change))
            return (
              <article key={p.id} className="permit">
                <div className="named"><h3 id={p.id}>{name}</h3><AttachmentsButton projectId={project.id} record={`permit:${p.id}`} name={name} /></div>
                <table className="purchases quiet permit-table" aria-labelledby={p.id}>
                  <thead>
                    <tr><th>Type</th><th>Number</th><th>Applied</th><th>Issued</th><th>Expires</th><th className="money">Fee ($)</th><th className="actions">Actions</th></tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td data-label="Type">
                        <select aria-label={`Type of ${name}`} value={p.type} onChange={(e) => edit({ type: e.target.value as PermitType })}>
                          <Options of={PERMIT_TYPES} />
                        </select>
                      </td>
                      <td data-label="Number"><QuietInput label={`Number of ${name}`} value={p.number} onCommit={(number) => edit({ number })} /></td>
                      <td data-label="Applied"><DateInput label={`Application date of ${name}`} value={p.applied} onCommit={(applied) => edit({ applied })} /></td>
                      <td data-label="Issued"><DateInput label={`Issue date of ${name}`} value={p.issued} onCommit={(issued) => edit({ issued })} /></td>
                      <td data-label="Expires"><DateInput label={`Expiry date of ${name}`} value={p.expires} onCommit={(expires) => edit({ expires })} /></td>
                      <td data-label="Fee ($)" className="money"><QuietInput label={`Fee of ${name}`} type="number" min="0" step="0.01" value={dollarsTyped(p.fee)} onCommit={(v) => edit({ fee: cents(v) })} /></td>
                      <td className="actions"><button className="danger" aria-label={`Delete ${name}`} onClick={() => run((d) => deletePermit(d, p.id))}>Delete</button></td>
                    </tr>
                  </tbody>
                </table>
                <fieldset>
                  <legend>Covers</legend>
                  {!all.length && <span className="hint">No Changes yet.</span>}
                  {/* A covered Change that is gone is still listed, so it can be unticked. */}
                  {[...all, ...p.changeIds.filter((id) => !named(id)).map((id) => ({ id }) as Change)].map((c) => (
                    <label key={c.id}>
                      <input
                        type="checkbox"
                        checked={p.changeIds.includes(c.id)}
                        onChange={(e) => edit({ changeIds: e.target.checked ? [...p.changeIds, c.id] : p.changeIds.filter((x) => x !== c.id) })}
                      />
                      {c.kind ? changeName(c) : `${c.id} (gone)`}
                    </label>
                  ))}
                </fieldset>
                <table className="purchases quiet inspection-table" aria-label={`Inspections of ${name}`}>
                  <thead>
                    <tr><th>Inspection</th><th>Scheduled</th><th>Result</th><th>Notes</th></tr>
                  </thead>
                  <tbody>
                    {INSPECTIONS.map((kind) => {
                      const t = scheduled.find((x) => x.id === inspectionTaskId(p.id, kind))
                      const record = { result: 'pending' as InspectionResult, ...p.inspections?.[kind] }
                      return (
                        <tr key={kind}>
                          <th scope="row"><div className="named"><b>{titled(kind)}</b><AttachmentsButton projectId={project.id} record={taskRecord(inspectionTaskId(p.id, kind))} name={`the ${kind} inspection of ${name}`} /></div></th>
                          <td data-label="Scheduled">{t ? (t.start ?? 'Not scheduled: see Tasks') : 'Task deleted'}</td>
                          <td data-label="Result">
                            <select className={`badge ${record.result}`} aria-label={`Result of the ${kind} inspection of ${name}`} value={record.result} onChange={(e) => run((d) => recordInspection(d, p.id, kind, { ...record, result: e.target.value as InspectionResult }))}>
                              <Options of={INSPECTION_RESULTS} />
                            </select>
                          </td>
                          <td data-label="Notes"><QuietInput label={`Notes on the ${kind} inspection of ${name}`} value={record.notes} onCommit={(notes) => run((d) => recordInspection(d, p.id, kind, { ...record, notes }))} /></td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </article>
            )
          })}
          <p>
            <select aria-label="Type of the new Permit" value={type} onChange={(e) => setType(e.target.value as PermitType)}>
              <Options of={PERMIT_TYPES} />
            </select>
            <button className="primary" onClick={create}>Add Permit</button>
          </p>
        </section>
      </main>
    </div>
  )
}
