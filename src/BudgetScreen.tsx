import { useState } from 'react'
import { AttachmentsButton } from './AttachmentsButton.tsx'
import { BlurInput, QuietInput } from './BlurInput.tsx'
import { addPayment, budget, deletePayment, payments, setAllowance, setContingency, type CostLine } from './domain/budget.ts'
import { changes } from './domain/changes.ts'
import { newId } from './id.ts'
import { COUNTS_ALL, useFilters } from './useFilters.tsx'
import { quotes } from './domain/subcontractors.ts'
import { cents, changeName, dollars, dollarsTyped, useScreen, type ScreenProps } from './useScreen.tsx'
import { UNLINKED, paidFor, paymentTargets, quantitySum, stillOwes } from './wording.ts'

// The Budget per Change and overall: expected cost (with Contingency), what is committed, what has been paid and what
// is still owed. An Allowance can be set per Change until a real price supersedes it, and Payments are recorded
// against a Quote, Purchase or Permit.
export function BudgetScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'budget')
  const { bar, shows, filtered, add } = useFilters('budget', shown, run)
  const [draft, setDraft] = useState({ date: '', amount: '', payee: '', target: '' })
  const { total, byChange, unlinked, quantities } = budget(shown)
  const all = changes(shown)
  const targets = paymentTargets(shown)
  const paid = payments(shown)
  const listed = paid.filter((p) => shows(p.id))
  const figures = (l: CostLine) => (
    <>
      <td data-label="Expected" className="money">{dollars(l.expected)}</td><td data-label="Committed" className="money">{dollars(l.committed)}</td><td data-label="Paid" className="money">{dollars(l.actual)}</td><td data-label="Still owed" className="money">{dollars(l.owed)}</td>
    </>
  )
  const amount = cents(draft.amount || undefined)
  const target = targets.get(draft.target)
  const paying = target?.[1]
  const owes = paying && 'quoteId' in paying && stillOwes(shown, quotes(shown).find((q) => q.id === paying.quoteId)?.subcontractorId)

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        <label>
          Contingency (%){' '}
          <BlurInput label="Contingency" type="number" min="0" step="1" value={shown.contingency === undefined ? undefined : String(shown.contingency)} onCommit={(v) => run((d) => setContingency(d, Number(v ?? 0)))} />
        </label>
        <section className="few-columns">
          <table className="purchases quiet budget" aria-label="Budget">
            <thead>
              <tr><th>Change</th><th className="money">Allowance ($)</th><th className="money">Expected</th><th className="money">Committed</th><th className="money">Paid</th><th className="money">Still owed</th></tr>
            </thead>
            <tbody>
              {all.filter((c) => shows(c.id)).map((c) => (
                <tr key={c.id}>
                  <th scope="row"><b>{changeName(c)}</b>{quantities.has(c.id) && <small>{quantitySum(quantities.get(c.id)!)}</small>}</th>
                  <td data-label="Allowance ($)" className="money">
                    <QuietInput
                      label={`Allowance for ${changeName(c)}`}
                      type="number" min="0" step="0.01"
                      value={dollarsTyped(shown.allowances?.[c.id])}
                      onCommit={(v) => run((d) => setAllowance(d, c.id, cents(v)))}
                    />
                  </td>
                  {figures(byChange.get(c.id)!)}
                </tr>
              ))}
              {Object.values(unlinked).some(Boolean) && shows(UNLINKED) && (
                <tr><th scope="row"><b>{UNLINKED}</b></th><td className="money" />{figures(unlinked)}</tr>
              )}
            </tbody>
            <tfoot>
              <tr><th scope="row"><b>Total{filtered && <small> ({COUNTS_ALL})</small>}</b></th><td className="money" />{figures(total)}</tr>
            </tfoot>
          </table>
        </section>
        <section className="few-columns">
          <h2 id="payments">Payments</h2>
          {paid.length > 0 && !listed.length && <p>None match.</p>}
          {listed.length > 0 && (
            <table className="purchases quiet payment-table" aria-labelledby="payments">
              <thead>
                <tr><th>Paid for</th><th>Date</th><th className="money">Amount</th><th>Payee</th><th className="actions">Actions</th></tr>
              </thead>
              <tbody>
                {listed.map((p) => (
                  <tr key={p.id}>
                    <th scope="row"><div className="named"><b>{paidFor(targets, p.for)}</b><AttachmentsButton projectId={project.id} record={`payment:${p.id}`} name={`the Payment of ${dollars(p.amount)} on ${p.date}`} /></div></th>
                    <td data-label="Date">{p.date}</td>
                    <td data-label="Amount" className="money">{dollars(p.amount)}</td>
                    <td data-label="Payee">{p.payee || '?'}</td>
                    <td className="actions"><button className="danger" aria-label={`Delete the Payment of ${dollars(p.amount)} on ${p.date}`} onClick={() => run((d) => deletePayment(d, p.id))}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              if (!target || amount === undefined || !draft.date) return
              add((d) => addPayment(d, { id: newId(), date: draft.date, amount, payee: draft.payee.trim(), for: target[1] }))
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
            <button className="primary">Record Payment</button>
            {owes && <p role="status" className="note">{owes}</p>}
          </form>
          {!targets.size && <p className="hint">Record a Quote, Purchase or Permit first: every Payment is against one.</p>}
        </section>
      </main>
    </div>
  )
}
