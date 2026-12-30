import { useState } from 'react'
import { AttachmentsButton } from './AttachmentsButton.tsx'
import { DateInput, QuietTextarea } from './BlurInput.tsx'
import type { ProjectDocument } from './domain/project.ts'
import { subcontractors } from './domain/subcontractors.ts'
import { TRADES, addPunchItem, deleteTask, editTask, punchList, tasks, type Trade } from './domain/tasks.ts'
import { newId } from './id.ts'
import { Options } from './useScreen.tsx'
import { aboutNames, planNames, taskRecord } from './wording.ts'

// Who a Task can be assigned to: the Subcontractors of its Trade, and whoever it is `assigned` to already.
export const SubcontractorOptions = ({ project, trade, assigned }: { project: ProjectDocument; trade: Trade; assigned?: string }) => (
  <>
    <option value="">Unassigned</option>
    {subcontractors(project)
      .filter((sub) => sub.trades.includes(trade) || sub.id === assigned)
      .map((sub) => <option key={sub.id} value={sub.id}>{sub.name}</option>)}
  </>
)

// The Plan Elements and Spaces a Punch Item is about: their names, which open to a box to tick for each on the Proposed
// Plan. Ids no longer there are kept, so that one that comes back is listed again.
function About({ label, names, about, onChange }: { label: string; names: Map<string, string>; about: string[]; onChange: (about: string[]) => void }) {
  const [open, setOpen] = useState(false)
  const said = aboutNames(names, about)
  return (
    <details className="about-picks" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary aria-label={`${label}: ${said.join(', ') || 'nothing chosen'}`}>{said.length ? said.join(', ') : <span className="unset">About…</span>}</summary>
      {open && (
        <fieldset aria-label={label}>
          {[...names].map(([id, name]) => (
            <label key={id}>
              <input type="checkbox" checked={about.includes(id)} onChange={() => onChange(about.includes(id) ? about.filter((x) => x !== id) : [...about, id])} />
              {name}
            </label>
          ))}
          {!names.size && <p className="hint">The Proposed Plan is empty.</p>}
        </fieldset>
      )}
    </details>
  )
}

const BLANK = { name: '', trade: 'owner-builder' as Trade, subcontractorId: '', end: '', about: [] as string[] }

// The punch list on the Tasks screen: each Punch Item, edited in place, open ones first, and a form to add one.
export function PunchList({ project, run, add, shows }: {
  project: ProjectDocument
  run: (cmd: (d: ProjectDocument) => ProjectDocument) => void
  add: (cmd: (d: ProjectDocument) => ProjectDocument) => void
  shows: (id: string) => boolean
}) {
  const [draft, setDraft] = useState(BLANK)
  const names = planNames(project)
  const listed = punchList(tasks(project)).filter((t) => shows(t.id))
  return (
    <section className="punch-list">
      <h2 id="punch-list">Punch list</h2>
      {listed.length > 0 && (
        <table className="purchases quiet punch-table" aria-labelledby="punch-list">
          <thead>
            <tr><th>Description</th><th>About</th><th>Trade</th><th>Subcontractor</th><th>Fix by</th><th>Done</th><th className="actions">Actions</th></tr>
          </thead>
          <tbody>
            {listed.map((t) => {
              const edit = (change: Parameters<typeof editTask>[2]) => run((d) => editTask(d, t.id, change))
              return (
                <tr key={t.id}>
                  <th scope="row">
                    <div className="named">
                      <QuietTextarea label={`Description of ${t.name}`} oneLine value={t.name} onCommit={(name) => (name ? edit({ name }) : false)} />
                      <AttachmentsButton projectId={project.id} record={taskRecord(t.id)} name={t.name} />
                    </div>
                  </th>
                  <td data-label="About"><About label={`What ${t.name} is about`} names={names} about={t.about ?? []} onChange={(about) => edit({ about })} /></td>
                  <td data-label="Trade">
                    <select aria-label={`Trade for ${t.name}`} value={t.trade} onChange={(e) => edit({ trade: e.target.value as Trade })}><Options of={TRADES} /></select>
                  </td>
                  <td data-label="Subcontractor">
                    <select aria-label={`Subcontractor for ${t.name}`} value={t.subcontractorId ?? ''} onChange={(e) => edit({ subcontractorId: e.target.value || undefined })}>
                      <SubcontractorOptions project={project} trade={t.trade} assigned={t.subcontractorId} />
                    </select>
                  </td>
                  <td data-label="Fix by"><DateInput label={`Fix ${t.name} by`} value={t.end} onCommit={(end) => edit({ end })} /></td>
                  <td data-label="Done"><input type="checkbox" aria-label={`${t.name} is done`} checked={t.status === 'done'} onChange={(e) => edit({ status: e.target.checked ? 'done' : 'not started' })} /></td>
                  <td className="actions"><button aria-label={`Delete ${t.name}`} className="danger" onClick={() => run((d) => deleteTask(d, t.id))}>Delete</button></td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const { name, trade, subcontractorId, end, about } = draft
          if (!name.trim()) return
          add((d) => addPunchItem(d, newId(), { name: name.trim(), trade, ...(subcontractorId && { subcontractorId }), ...(end && { end }), ...(about.length && { about }) }))
          setDraft(BLANK)
        }}
      >
        <input aria-label="Punch Item description" className="description" placeholder="Add a Punch Item, such as a door that rubs" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
        <select aria-label="Trade for the new Punch Item" value={draft.trade} onChange={(e) => {
          const trade = e.target.value as Trade
          const fits = subcontractors(project).some((s) => s.id === draft.subcontractorId && s.trades.includes(trade))
          setDraft({ ...draft, trade, subcontractorId: fits ? draft.subcontractorId : '' })
        }}>
          <Options of={TRADES} />
        </select>
        <select aria-label="Subcontractor for the new Punch Item" value={draft.subcontractorId} onChange={(e) => setDraft({ ...draft, subcontractorId: e.target.value })}>
          <SubcontractorOptions project={project} trade={draft.trade} />
        </select>
        <label className="fix-by">Fix by <input type="date" aria-label="Fix the new Punch Item by" value={draft.end} onChange={(e) => setDraft({ ...draft, end: e.target.value })} /></label>
        <About label="What the new Punch Item is about" names={names} about={draft.about} onChange={(about) => setDraft({ ...draft, about })} />
        <button className="primary">Add Punch Item</button>
      </form>
    </section>
  )
}
