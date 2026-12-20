import { useState } from 'react'
import { BlurInput } from './BlurInput.tsx'
import { changes, type Change } from './domain/changes.ts'
import {
  INSPECTIONS, INSPECTION_RESULTS, PERMIT_TYPES, addPermit, decidePermit, deletePermit, editPermit, inspectionTaskId, permitSuggestions, permits, recordInspection,
  type InspectionResult, type PermitType,
} from './domain/permits.ts'
import type { ProjectDocument } from './domain/project.ts'
import { label, tasks } from './domain/tasks.ts'
import { newId } from './id.ts'
import { titled, useScreen } from './useScreen.tsx'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// e.g. "Remove Wall (Kitchen)"
const changeName = (c: Change) => `${titled(c.kind)} ${label(c.elementKind)}${c.space ? ` (${c.space})` : ''}`

// The Permits the Changes probably need, each confirmed or dismissed by the Owner-Builder, and the Permits they
// record: type, number, dates, fee, the Changes covered and the result of each Inspection. A new Permit starts out
// covering the confirmed suggestions of its type that no Permit covers yet.
export function PermitScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'permits')
  const [type, setType] = useState<PermitType>('building')
  const all = changes(shown)
  const suggestions = permitSuggestions(shown)
  const recorded = permits(shown)
  const scheduled = tasks(shown)
  const cents = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(`${v}e2`))))
  const named = (id: string) => all.find((c) => c.id === id)

  const create = () => {
    const covered = new Set(recorded.flatMap((p) => p.changeIds))
    const changeIds = suggestions.filter((s) => s.type === type && s.decision === 'confirmed' && !covered.has(s.changeId)).map((s) => s.changeId)
    run((d) => addPermit(d, { id: newId(), type, changeIds }))
  }

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        <section>
          <h2>Suggested</h2>
          <p className="hint">Only a guide: your building authority decides what needs a Permit.</p>
          {!suggestions.length && <p className="hint">None: removing a Wall, adding or moving a Utility Point or changing a circuit's rating suggests one.</p>}
          <ul>
            {suggestions.map((s) => {
              const c = named(s.changeId)!
              const decide = (decision: 'confirmed' | 'dismissed') => run((d) => decidePermit(d, s.changeId, s.decision === decision ? undefined : decision))
              return (
                <li key={s.changeId} className={`task ${s.decision ?? ''}`}>
                  <b>{changeName(c)}</b> — {titled(s.type)} Permit
                  <button aria-pressed={s.decision === 'confirmed'} onClick={() => decide('confirmed')}>Needs one</button>
                  <button aria-pressed={s.decision === 'dismissed'} onClick={() => decide('dismissed')}>Dismiss</button>
                </li>
              )
            })}
          </ul>
        </section>
        <section>
          <h2>Permits</h2>
          {recorded.map((p) => {
            const name = `${titled(p.type)} Permit${p.number ? ` ${p.number}` : ''}`
            const edit = (change: Parameters<typeof editPermit>[2]) => run((d) => editPermit(d, p.id, change))
            return (
              <article key={p.id} className="permit">
                <h3>{name}</h3>
                <div className="fields">
                  <label>Type <select value={p.type} onChange={(e) => edit({ type: e.target.value as PermitType })}>
                    {PERMIT_TYPES.map((t) => <option key={t} value={t}>{titled(t)}</option>)}
                  </select></label>
                  <label>Number <BlurInput label={`Number of ${name}`} value={p.number} onCommit={(number) => edit({ number })} /></label>
                  <label>Applied <BlurInput label={`Application date of ${name}`} type="date" value={p.applied} onCommit={(applied) => edit({ applied })} /></label>
                  <label>Issued <BlurInput label={`Issue date of ${name}`} type="date" value={p.issued} onCommit={(issued) => edit({ issued })} /></label>
                  <label>Expires <BlurInput label={`Expiry date of ${name}`} type="date" value={p.expires} onCommit={(expires) => edit({ expires })} /></label>
                  <label>Fee ($) <BlurInput label={`Fee of ${name}`} type="number" min="0" step="0.01" value={p.fee === undefined ? undefined : String(p.fee / 100)} onCommit={(v) => edit({ fee: cents(v) })} /></label>
                  <button className="danger" onClick={() => run((d) => deletePermit(d, p.id))}>Delete</button>
                </div>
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
                <table className="purchases">
                  <thead>
                    <tr><th>Inspection</th><th>Scheduled</th><th>Result</th><th>Notes</th></tr>
                  </thead>
                  <tbody>
                    {INSPECTIONS.map((kind) => {
                      const t = scheduled.find((x) => x.id === inspectionTaskId(p.id, kind))
                      const record = { result: 'pending' as InspectionResult, ...p.inspections?.[kind] }
                      return (
                        <tr key={kind} className={record.result}>
                          <th>{titled(kind)}</th>
                          <td>{t ? (t.start ?? 'Not scheduled: see Tasks') : 'Task deleted'}</td>
                          <td>
                            <select aria-label={`Result of the ${kind} inspection of ${name}`} value={record.result} onChange={(e) => run((d) => recordInspection(d, p.id, kind, { ...record, result: e.target.value as InspectionResult }))}>
                              {INSPECTION_RESULTS.map((r) => <option key={r} value={r}>{titled(r)}</option>)}
                            </select>
                          </td>
                          <td><BlurInput label={`Notes on the ${kind} inspection of ${name}`} value={record.notes} onCommit={(notes) => run((d) => recordInspection(d, p.id, kind, { ...record, notes }))} /></td>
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
              {PERMIT_TYPES.map((t) => <option key={t} value={t}>{titled(t)}</option>)}
            </select>
            <button onClick={create}>Add Permit</button>
          </p>
        </section>
      </main>
    </div>
  )
}
