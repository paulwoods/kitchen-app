import { useState } from 'react'
import { DateInput, QuietInput } from './BlurInput.tsx'
import { webAddress } from './domain/cabinetLines.ts'
import type { ProjectDocument } from './domain/project.ts'
import {
  addOption, addOwnSelection, addSelection, chooseOption, chosenOption, decideBy, deleteOption, deleteSelection, editOption, hasOwnPurchase, isChangeGone, purchasesToSelect, selectionName, selectionStatus, selections, setNeededBy, setSelectionAllowance, type Selection, type SelectionOption,
} from './domain/selections.ts'
import { newId } from './id.ts'
import { LinkField } from './LinkField.tsx'
import { Badge, Notes } from './PacketLists.tsx'
import { useFilters } from './useFilters.tsx'
import { cents, changeName, dollarsTyped, useScreen, whole, type ScreenProps } from './useScreen.tsx'
import { decideByText, selectionNotes } from './wording.ts'

// The Selections: for each, the options for one Purchase side by side, which is chosen, and when to decide by. The Purchase
// and the Budget follow the chosen option until the Purchase is ordered. One for something on no plan is named here, and can
// have an Allowance.
const OFF_PLAN = 'off-plan'
export function SelectionScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'selections')
  const { bar, shows, add } = useFilters('selections', shown, run)
  const [changeId, setChangeId] = useState('')
  const all = selections(shown)
  const free = purchasesToSelect(shown)
  const next = changeId === OFF_PLAN ? undefined : (free.find((c) => c.id === changeId) ?? free[0])

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        {!all.length && <p className="hint">No Selections yet: add one below to compare options for something you are buying.</p>}
        {all.filter((s) => shows(s.id)).map((s) => <SelectionArticle key={s.id} doc={shown} selection={s} run={run} />)}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (next) return add((d) => addSelection(d, newId(), next.id))
            const name = String(new FormData(e.currentTarget).get('name'))
            if (!name.trim()) return
            add((d) => addOwnSelection(d, newId(), name))
            e.currentTarget.reset()
          }}
        >
          <select aria-label="Purchase of the new Selection" value={next?.id ?? OFF_PLAN} onChange={(e) => setChangeId(e.target.value)}>
            {free.map((c) => <option key={c.id} value={c.id}>{changeName(c)}</option>)}
            <option value={OFF_PLAN}>Something on no plan</option>
          </select>
          {!next && <input name="name" required aria-label="Name of the new Selection" placeholder="Name, such as Cabinet hardware" />}
          <button className="primary">Add Selection</button>
        </form>
      </main>
    </div>
  )
}

function SelectionArticle({ doc, selection: s, run }: { doc: ProjectDocument; selection: Selection; run: (cmd: (d: ProjectDocument) => ProjectDocument) => void }) {
  const name = selectionName(doc, s)
  const status = selectionStatus(s)
  const own = hasOwnPurchase(s)
  const { needed } = decideBy(doc, s)
  const chosen = chosenOption(s)
  // An edit that is refused puts the field back as it was.
  const edit = (o: SelectionOption, change: Parameters<typeof editOption>[3]) => {
    const next = editOption(doc, s.id, o.id, change)
    if (next === doc) return false
    run(() => next)
  }
  return (
    <article className="permit">
      <h3 id={s.id}>{name}</h3>
      <Notes notes={selectionNotes(doc, s)} />
      <table className="purchases quiet selection-table" aria-labelledby={s.id}>
        <thead>
          <tr><th>Status</th><th>Needed by</th><th>Decide by</th>{own && <th className="money">Allowance ($)</th>}<th className="actions">Actions</th></tr>
        </thead>
        <tbody>
          <tr>
            <td data-label="Status"><Badge status={status} /></td>
            <td data-label="Needed by">
              <DateInput label={`Date ${name} is needed by`} value={s.needed} onCommit={(date) => run((d) => setNeededBy(d, s.id, date))} />
              {!s.needed && needed && !isChangeGone(doc, s) && <small>{needed}, from its Tasks</small>}
            </td>
            <td data-label="Decide by">{decideByText(doc, s)}</td>
            {own && (
              <td data-label="Allowance ($)" className="money">
                <QuietInput label={`Allowance for ${name}`} type="number" min="0" step="0.01" value={dollarsTyped(s.allowance)} onCommit={(v) => run((d) => setSelectionAllowance(d, s.id, cents(v)))} />
              </td>
            )}
            <td className="actions"><button className="danger" aria-label={`Delete the Selection for ${name}`} onClick={() => run((d) => deleteSelection(d, s.id))}>Delete</button></td>
          </tr>
        </tbody>
      </table>
      {s.options.length > 0 && (
        <table className="purchases quiet option-table" aria-label={`Options for ${name}`}>
          <thead>
            <tr><th>Option</th><th>Maker</th><th className="sku-link">Link</th><th className="money">Price ($)</th><th>Lead Time (days)</th><th>Notes</th><th className="actions">Actions</th></tr>
          </thead>
          <tbody>
            {s.options.map((o) => {
              const of = `${o.name} for ${name}`
              const link = webAddress(o.link)
              return (
                <tr key={o.id}>
                  <th scope="row">
                    <QuietInput label={`Name of ${of}`} required value={o.name} onCommit={(name) => edit(o, { name })} />
                    {o === chosen && <Badge status="done">Chosen</Badge>}
                  </th>
                  <td data-label="Maker"><QuietInput label={`Maker of ${of}`} value={o.maker} onCommit={(maker) => edit(o, { maker })} /></td>
                  <td data-label="Link" className="sku-link"><LinkField key={link} of={of} address={link} onCommit={(link) => edit(o, { link })} /></td>
                  <td data-label="Price ($)" className="money"><QuietInput label={`Price of ${of}`} type="number" min="0" step="0.01" value={dollarsTyped(o.price)} onCommit={(v) => edit(o, { price: cents(v) })} /></td>
                  <td data-label="Lead Time (days)"><QuietInput label={`Lead Time of ${of}`} type="number" min="0" step="1" value={o.leadTime === undefined ? undefined : String(o.leadTime)} onCommit={(v) => edit(o, { leadTime: whole(v) })} /></td>
                  <td data-label="Notes"><QuietInput label={`Notes on ${of}`} value={o.notes} onCommit={(notes) => edit(o, { notes })} /></td>
                  <td className="actions">
                    <button aria-label={`${o === chosen ? 'Un-choose' : 'Choose'} ${of}`} onClick={() => run((d) => chooseOption(d, s.id, o === chosen ? undefined : o.id))}>{o === chosen ? 'Un-choose' : 'Choose'}</button>{' '}
                    <button className="danger" aria-label={`Delete ${of}`} onClick={() => run((d) => deleteOption(d, s.id, o.id))}>Delete</button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          const typed = String(new FormData(e.currentTarget).get('option'))
          if (!typed.trim()) return
          run((d) => addOption(d, s.id, newId(), typed))
          e.currentTarget.reset()
        }}
      >
        <input name="option" required aria-label={`New option for ${name}`} placeholder="Option, such as a model" />
        <button>Add option</button>
      </form>
    </article>
  )
}
