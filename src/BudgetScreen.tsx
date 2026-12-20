import { useState } from 'react'
import { BlurInput } from './BlurInput.tsx'
import { addPayment, budget, deletePayment, payments, setAllowance, setContingency, type CostLine, type Payment } from './domain/budget.ts'
import { changes } from './domain/changes.ts'
import { permits } from './domain/permits.ts'
import type { ProjectDocument } from './domain/project.ts'
import { purchases } from './domain/purchases.ts'
import { quotes, subcontractors } from './domain/subcontractors.ts'
import { newId } from './id.ts'
import { cents, changeName, money, titled, useScreen } from './useScreen.tsx'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }
const $ = (c: number) => money.format(c / 100)

// The Budget per Change and overall: expected cost (with Contingency), what is committed, what has been paid and what
// is still owed. An Allowance can be set per Change until a real price supersedes it, and Payments are recorded
// against a Quote, Purchase or Permit.
export function BudgetScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'budget')
  const [draft, setDraft] = useState({ date: '', amount: '', payee: '', target: '' })
  const { total, byChange, unlinked } = budget(shown)
  const all = changes(shown)
  const subName = (id: string) => subcontractors(shown).find((s) => s.id === id)?.name ?? '?'
  // Everything a Payment can be for, keyed `<kind>:<id>` for the select.
  const targets = new Map<string, [string, Payment['for']]>([
    ...quotes(shown).map((q): [string, [string, Payment['for']]] => [`quote:${q.id}`, [`Quote: ${subName(q.subcontractorId)}, ${$(q.price)}`, { quoteId: q.id }]]),
    ...purchases(shown).map((p): [string, [string, Payment['for']]] => [`purchase:${p.changeId}`, [`Purchase: ${p.name}${p.item ? ` (${p.item})` : ''}`, { purchaseId: p.changeId }]]),
    ...permits(shown).map((p): [string, [string, Payment['for']]] => [`permit:${p.id}`, [`Permit: ${titled(p.type)}${p.number ? ` ${p.number}` : ''}`, { permitId: p.id }]]),
  ])
  const forName = (f: Payment['for']) => [...targets.values()].find(([, t]) => JSON.stringify(t) === JSON.stringify(f))?.[0] ?? 'something since deleted'
  const figures = (l: CostLine) => (
    <>
      <td>{$(l.expected)}</td><td>{$(l.committed)}</td><td>{$(l.actual)}</td><td>{$(l.owed)}</td>
    </>
  )
  const amount = cents(draft.amount || undefined)
  const target = targets.get(draft.target)

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        <button onClick={() => print()}>Print Budget summary</button>
        <label>
          Contingency (%){' '}
          <BlurInput label="Contingency" type="number" min="0" step="1" value={shown.contingency === undefined ? undefined : String(shown.contingency)} onCommit={(v) => run((d) => setContingency(d, Number(v ?? 0)))} />
        </label>
        <table className="purchases budget">
          <thead>
            <tr><th>Change</th><th>Allowance ($)</th><th>Expected</th><th>Committed</th><th>Paid</th><th>Still owed</th></tr>
          </thead>
          <tbody>
            {all.map((c) => (
              <tr key={c.id}>
                <th>{changeName(c)}</th>
                <td>
                  <BlurInput
                    label={`Allowance for ${changeName(c)}`}
                    type="number" min="0" step="0.01"
                    value={shown.allowances?.[c.id] === undefined ? undefined : String(shown.allowances[c.id] / 100)}
                    onCommit={(v) => run((d) => setAllowance(d, c.id, cents(v)))}
                  />
                </td>
                {figures(byChange.get(c.id)!)}
              </tr>
            ))}
            {Object.values(unlinked).some(Boolean) && (
              <tr><th>Not tied to a Change</th><td />{figures(unlinked)}</tr>
            )}
          </tbody>
          <tfoot>
            <tr><th>Total</th><td />{figures(total)}</tr>
          </tfoot>
        </table>
        <section>
          <h2>Payments</h2>
          <ul>
            {payments(shown).map((p) => (
              <li key={p.id} className="task">
                <b>{$(p.amount)}</b> {p.date} to {p.payee || '?'}, for {forName(p.for)}
                <button className="danger" onClick={() => run((d) => deletePayment(d, p.id))}>Delete</button>
              </li>
            ))}
          </ul>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!target || amount === undefined || !draft.date) return
              run((d) => addPayment(d, { id: newId(), date: draft.date, amount, payee: draft.payee.trim(), for: target[1] }))
              setDraft({ date: '', amount: '', payee: '', target: '' })
            }}
          >
            <input aria-label="Payment date" type="date" required value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} />
            <input aria-label="Payment amount ($)" type="number" min="0" step="0.01" required placeholder="Amount ($)" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} />
            <input aria-label="Payee" placeholder="Payee" value={draft.payee} onChange={(e) => setDraft({ ...draft, payee: e.target.value })} />
            <select aria-label="Payment for" required value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })}>
              <option value="">For…</option>
              {[...targets].map(([key, [name]]) => <option key={key} value={key}>{name}</option>)}
            </select>
            <button>Record Payment</button>
          </form>
          {!targets.size && <p className="hint">Record a Quote, Purchase or Permit first: every Payment is against one.</p>}
        </section>
      </main>
    </div>
  )
}
