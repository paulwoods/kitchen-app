import { useState } from 'react'
import { flushSync } from 'react-dom'
import { AttachmentsButton } from './AttachmentsButton.tsx'
import { newId } from './id.ts'
import { acceptQuote, addQuote, addSubcontractor, subcontractors, whyNotAccept, withdrawQuote, type Quote } from './domain/subcontractors.ts'
import { PHASES, punchList, tasks, tasksIn, type Trade } from './domain/tasks.ts'
import { affectedQuotes } from './domain/affected.ts'
import { HIRED } from './filters.ts'
import { useFilters } from './useFilters.tsx'
import { dollars, titled, useScreen, type ScreenProps } from './useScreen.tsx'
import { AFFECTED_QUOTE, aboutNames, planNames, quoteGroups, quoteName, subcontractorName } from './wording.ts'

// The Subcontractors and their Quotes: Subcontractors are recorded with their Trades, Quotes with a price and the
// Tasks they cover, and Quotes covering the same Tasks sit side by side to be compared and one accepted (or the
// acceptance withdrawn). The search and filter are for the Subcontractors only. One Subcontractor's Tasks print as a sheet to hand them,
// with the Punch Items they still owe.
export function SubcontractorScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'subcontractors')
  const { bar, shows, add } = useFilters('subcontractors', shown, run)
  const [sub, setSub] = useState({ name: '', contact: '', trades: [] as Trade[] })
  const [quote, setQuote] = useState({ subcontractorId: '', price: '', taskIds: [] as string[] })
  const [refusal, setRefusal] = useState<{ id: string; reason: string }>()
  const [sheet, setSheet] = useState<string | null>(null) // the Subcontractor whose Tasks are printing
  const subs = subcontractors(shown)
  const listed = subs.filter((s) => shows(s.id))
  const affected = affectedQuotes(shown)
  const all = tasks(shown)
  const groups = quoteGroups(shown)
  const toggle = <T,>(list: T[], x: T) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x])
  const price = Math.round(Number(`${quote.price}e2`)) // shift the decimal in the string: 1.005 * 100 < 100.5
  const accept = (q: Quote) => {
    const reason = whyNotAccept(shown, q.id)
    setRefusal(reason ? { id: q.id, reason } : undefined)
    if (!reason) run((d) => acceptQuote(d, q.id))
  }

  // Shows the sheet only while the browser prints it.
  const printTasks = (id: string) => {
    addEventListener('afterprint', () => setSheet(null), { once: true })
    flushSync(() => setSheet(id))
    print()
  }
  const sheetSub = subs.find((s) => s.id === sheet)
  if (sheetSub) {
    const theirs = PHASES.flatMap((phase) => tasksIn(phase, all)).filter((t) => t.subcontractorId === sheetSub.id)
    const owed = punchList(all).filter((t) => t.subcontractorId === sheetSub.id && t.status !== 'done')
    const names = planNames(shown)
    return (
      <div className="editor">
        {header}
        <main className="tasks">
          <h2>Tasks for {sheetSub.name}</h2>
          <p>{[sheetSub.contact, sheetSub.trades.map(titled).join(', ')].filter(Boolean).join(' · ')}</p>
          {!theirs.length && <p>No Tasks assigned.</p>}
          <table className="purchases">
            <thead>
              <tr><th>Phase</th><th>Task</th><th>Start</th><th>End</th><th>Status</th></tr>
            </thead>
            <tbody>
              {theirs.map((t) => (
                <tr key={t.id}><td>{titled(t.phase)}</td><td>{t.name}</td><td>{t.start}</td><td>{t.end}</td><td>{titled(t.status)}</td></tr>
              ))}
            </tbody>
          </table>
          {owed.length > 0 && (
            <>
              <h2 id="punch-list">Punch list</h2>
              <table className="purchases" aria-labelledby="punch-list">
                <thead>
                  <tr><th>Done</th><th>Description</th><th>About</th><th>Fix by</th></tr>
                </thead>
                <tbody>
                  {owed.map((t) => <tr key={t.id}><td><span className="tick" /></td><td>{t.name}</td><td>{aboutNames(names, t.about).join(', ')}</td><td className="whole">{t.end}</td></tr>)}
                </tbody>
              </table>
            </>
          )}
        </main>
      </div>
    )
  }

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        <section className="few-columns">
          <h2 id="subcontractors">Subcontractors</h2>
          {!subs.length ? <p className="hint">No Subcontractors yet.</p> : listed.length > 0 && (
            <table className="purchases quiet subcontractor-table" aria-labelledby="subcontractors">
              <thead>
                <tr><th>Subcontractor</th><th>Contact</th><th>Trades</th><th className="actions">Actions</th></tr>
              </thead>
              <tbody>
                {listed.map((s) => (
                  <tr key={s.id}>
                    <th scope="row"><b>{s.name}</b></th>
                    <td data-label="Contact">{s.contact}</td>
                    <td data-label="Trades">{s.trades.map(titled).join(', ')}</td>
                    <td className="actions"><button aria-label={`Print Tasks for ${s.name}`} onClick={() => printTasks(s.id)}>Print Tasks</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!sub.name.trim() || !sub.trades.length) return
            add((d) => addSubcontractor(d, { id: newId(), ...sub, name: sub.name.trim(), contact: sub.contact.trim() }))
            setSub({ name: '', contact: '', trades: [] })
          }}
        >
          <input aria-label="Subcontractor name" placeholder="Name" value={sub.name} onChange={(e) => setSub({ ...sub, name: e.target.value })} />
          <input aria-label="Contact details" placeholder="Phone, email…" value={sub.contact} onChange={(e) => setSub({ ...sub, contact: e.target.value })} />
          <fieldset className="picks">
            <legend>Trades</legend>
            {HIRED.map((t) => (
              <label key={t}>
                <input type="checkbox" checked={sub.trades.includes(t)} onChange={() => setSub({ ...sub, trades: toggle(sub.trades, t) })} />
                {titled(t)}
              </label>
            ))}
          </fieldset>
          <button className="primary" disabled={!sub.name.trim() || !sub.trades.length}>Add Subcontractor</button>
        </form>

        <h2>Quotes</h2>
        {!groups.length && <p className="hint">No Quotes yet.</p>}
        {groups.map(({ covers, group }) => (
          <div key={group[0].id} className="table-scroll">
            <table className="quotes">
              <caption>{covers}</caption>
              <tbody>
                <tr>
                  {group.map((q) => (
                    <td key={q.id} className={q.accepted ? 'accepted' : undefined}>
                      <div className="named">
                        <b>{subcontractorName(shown, q.subcontractorId) ?? '?'}</b>
                        <AttachmentsButton projectId={project.id} record={`quote:${q.id}`} name={`the Quote from ${quoteName(shown, q)}`} />
                      </div>
                      <div>{dollars(q.price)}</div>
                      {q.accepted ? (
                        <>
                          <span className="badge done">Accepted</span> <button onClick={() => run((d) => withdrawQuote(d, q.id))}>Withdraw</button>
                        </>
                      ) : (
                        <button onClick={() => accept(q)}>Accept</button>
                      )}
                      {refusal?.id === q.id && <p className="note">{refusal.reason}</p>}
                      {affected.has(q.id) && <p className="note affected">{AFFECTED_QUOTE}</p>}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            run((d) => addQuote(d, { id: newId(), subcontractorId: quote.subcontractorId, price, taskIds: quote.taskIds }))
            setQuote({ subcontractorId: quote.subcontractorId, price: '', taskIds: [] })
          }}
        >
          <select aria-label="Quote from" value={quote.subcontractorId} onChange={(e) => setQuote({ ...quote, subcontractorId: e.target.value })}>
            <option value="">Quote from…</option>
            {subs.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input aria-label="Price in dollars" type="number" min="0" step="0.01" placeholder="Price ($)" value={quote.price} onChange={(e) => setQuote({ ...quote, price: e.target.value })} />
          <fieldset className="picks">
            <legend>Tasks covered</legend>
            {all.filter((t) => !t.punch).map((t) => (
              <label key={t.id}>
                <input type="checkbox" checked={quote.taskIds.includes(t.id)} onChange={() => setQuote({ ...quote, taskIds: toggle(quote.taskIds, t.id) })} />
                {t.name} <small>({titled(t.phase)})</small>
              </label>
            ))}
          </fieldset>
          <button disabled={!quote.subcontractorId || quote.price === '' || !(price >= 0) || !quote.taskIds.length}>Add Quote</button>
        </form>
      </main>
    </div>
  )
}
