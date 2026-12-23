import { useState } from 'react'
import { flushSync } from 'react-dom'
import { newId } from './id.ts'
import type { ProjectDocument } from './domain/project.ts'
import { acceptQuote, addQuote, addSubcontractor, quotes, subcontractors, whyNotAccept, withdrawQuote, type Quote } from './domain/subcontractors.ts'
import { PHASES, TRADES, tasks, type Trade } from './domain/tasks.ts'
import { affectedQuotes } from './domain/affected.ts'
import { Page } from './LeftBar.tsx'
import { money, titled, useScreen } from './useScreen.tsx'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }
const HIRED = TRADES.filter((t) => t !== 'owner-builder')

// The Subcontractors and their Quotes: Subcontractors are recorded with their Trades, Quotes with a price and the
// Tasks they cover, and Quotes covering the same Tasks sit side by side to be compared and one accepted (or the
// acceptance withdrawn). One Subcontractor's Tasks print as a sheet to hand them.
export function SubcontractorScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'subcontractors')
  const [sub, setSub] = useState({ name: '', contact: '', trades: [] as Trade[] })
  const [quote, setQuote] = useState({ subcontractorId: '', price: '', taskIds: [] as string[] })
  const [refusal, setRefusal] = useState<{ id: string; reason: string }>()
  const [sheet, setSheet] = useState<string | null>(null) // the Subcontractor whose Tasks are printing
  const subs = subcontractors(shown)
  const affected = affectedQuotes(shown)
  const all = tasks(shown)
  const nameOf = (id: string) => subs.find((s) => s.id === id)?.name ?? '?'
  const taskName = (id: string) => all.find((t) => t.id === id)?.name ?? 'a Task that no longer exists'
  // Quotes covering exactly the same Tasks, in the order the first of each set was recorded.
  const groups = new Map<string, Quote[]>()
  for (const q of quotes(shown)) {
    const key = [...q.taskIds].sort().join('\n')
    groups.set(key, [...(groups.get(key) ?? []), q])
  }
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
    const theirs = all
      .filter((t) => t.subcontractorId === sheetSub.id)
      .sort((a, b) => PHASES.indexOf(a.phase) - PHASES.indexOf(b.phase) || (a.start ?? '9999').localeCompare(b.start ?? '9999'))
    return (
      <div className="editor">
        {header}
        <Page className="tasks">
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
        </Page>
      </div>
    )
  }

  return (
    <div className="editor">
      {header}
      <Page className="tasks">
        <h2>Subcontractors</h2>
        {!subs.length && <p className="hint">No Subcontractors yet.</p>}
        <ul>
          {subs.map((s) => (
            <li key={s.id} className="task">
              <b>{s.name}</b>
              <span>{s.contact}</span>
              <span>{s.trades.map(titled).join(', ')}</span>
              <button onClick={() => printTasks(s.id)}>Print Tasks</button>
            </li>
          ))}
        </ul>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!sub.name.trim() || !sub.trades.length) return
            run((d) => addSubcontractor(d, { id: newId(), ...sub, name: sub.name.trim(), contact: sub.contact.trim() }))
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
          <button disabled={!sub.name.trim() || !sub.trades.length}>Add Subcontractor</button>
        </form>

        <h2>Quotes</h2>
        {!groups.size && <p className="hint">No Quotes yet.</p>}
        {[...groups.values()].map((group) => (
          <table key={group[0].id} className="quotes">
            <caption>Covers {new Intl.ListFormat('en').format(group[0].taskIds.map(taskName))}</caption>
            <tbody>
              <tr>
                {group.map((q) => (
                  <td key={q.id} className={q.accepted ? 'accepted' : undefined}>
                    <b>{nameOf(q.subcontractorId)}</b>
                    <div>{money.format(q.price / 100)}</div>
                    {q.accepted ? (
                      <>
                        <span>Accepted</span> <button onClick={() => run((d) => withdrawQuote(d, q.id))}>Withdraw</button>
                      </>
                    ) : (
                      <button onClick={() => accept(q)}>Accept</button>
                    )}
                    {refusal?.id === q.id && <p className="note">{refusal.reason}</p>}
                    {affected.has(q.id) && <p className="note affected">Covers done work the Proposed Plan has since changed: renegotiate?</p>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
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
            {all.map((t) => (
              <label key={t.id}>
                <input type="checkbox" checked={quote.taskIds.includes(t.id)} onChange={() => setQuote({ ...quote, taskIds: toggle(quote.taskIds, t.id) })} />
                {t.name} <small>({titled(t.phase)})</small>
              </label>
            ))}
          </fieldset>
          <button disabled={!quote.subcontractorId || quote.price === '' || !(price >= 0) || !quote.taskIds.length}>Add Quote</button>
        </form>
      </Page>
    </div>
  )
}
