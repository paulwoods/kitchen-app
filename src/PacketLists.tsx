import type { ReactNode } from 'react'
import { affectedQuotes } from './domain/affected.ts'
import type { ProjectDocument } from './domain/project.ts'
import { subcontractors } from './domain/subcontractors.ts'
import { PHASES, tasks, tasksIn } from './domain/tasks.ts'
import { SCREEN_TITLES, type Screen } from './router.ts'
import { money, titled } from './useScreen.tsx'
import { AFFECTED_QUOTE, quoteGroups, subcontractorName, taskNotes, type Note } from './wording.ts'

// The Project Packet's sections that list rather than draw: what their screens tell the Owner-Builder, as plain text in
// tables. A value not set is blank.

function ListSection({ screen, className = '', children }: { screen: Screen; className?: string; children: ReactNode }) {
  return (
    <section id={screen} className={`list-page ${className}`}>
      <h2>{SCREEN_TITLES[screen]}</h2>
      {children}
    </section>
  )
}

// A table that scrolls sideways within itself when the page is too narrow for it.
function Table({ columns, className = '', children }: { columns: string[]; className?: string; children: ReactNode }) {
  return (
    <div className="table-scroll">
      <table className={`purchases ${className}`}>
        <thead>
          <tr>{columns.map((c) => <th key={c} scope="col">{c}</th>)}</tr>
        </thead>
        {children}
      </table>
    </div>
  )
}

const None = () => <p>None yet.</p>
const Notes = ({ notes }: { notes: Note[] }) => notes.map((n) => <p key={n.text} className={`note ${n.tone}`}>{n.text}</p>)

export function TaskList({ project }: { project: ProjectDocument }) {
  const all = tasks(project)
  const notes = taskNotes(project)
  return (
    <ListSection screen="tasks">
      {!all.length ? <None /> : (
        <Table columns={['Task', 'Start', 'End', 'Status', 'Trade', 'Subcontractor']}>
          {PHASES.map((phase) => ({ phase, group: tasksIn(phase, all) })).filter(({ group }) => group.length).map(({ phase, group }) => (
            <tbody key={phase}>
              <tr><th colSpan={6} scope="rowgroup" className="group">{titled(phase)}</th></tr>
              {group.map((t) => (
                <tr key={t.id}>
                  <th scope="row"><b>{t.name}</b><Notes notes={notes(t)} /></th>
                  <td className="whole">{t.start}</td><td className="whole">{t.end}</td><td className="whole">{titled(t.status)}</td><td>{titled(t.trade)}</td><td>{subcontractorName(project, t.subcontractorId)}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </Table>
      )}
    </ListSection>
  )
}

export function SubcontractorList({ project }: { project: ProjectDocument }) {
  const subs = subcontractors(project)
  const groups = quoteGroups(project)
  const affected = affectedQuotes(project)
  return (
    <ListSection screen="subcontractors">
      {!subs.length ? <None /> : (
        <Table columns={['Name', 'Contact', 'Trades']}>
          <tbody>
            {subs.map((s) => <tr key={s.id}><th scope="row">{s.name}</th><td>{s.contact}</td><td>{s.trades.map(titled).join(', ')}</td></tr>)}
          </tbody>
        </Table>
      )}
      <h3>Quotes</h3>
      {!groups.length && <None />}
      {groups.map(({ covers, group }) => (
        <div key={group[0].id} className="table-scroll">
          <table className="quotes">
            <caption>{covers}</caption>
            <tbody>
              <tr>
                {group.map((q) => (
                  <td key={q.id} className={q.accepted ? 'accepted' : undefined}>
                    <b>{subcontractorName(project, q.subcontractorId)}</b>
                    <div>{money.format(q.price / 100)}</div>
                    {q.accepted && <div>Accepted</div>}
                    {affected.has(q.id) && <p className="note affected">{AFFECTED_QUOTE}</p>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ))}
    </ListSection>
  )
}
