import { useState } from 'react'
import { AttachmentsButton } from './AttachmentsButton.tsx'
import { DateInput, QuietInput, QuietTextarea } from './BlurInput.tsx'
import { LENGTH_UNITS, addWarranty, deleteWarranty, editWarranty, isEnded, isLength, sortedWarranties, warranties, warrantyStart, type LengthUnit, type WarrantyLength } from './domain/warranties.ts'
import { newId } from './id.ts'
import { Notes } from './PacketLists.tsx'
import { useFilters } from './useFilters.tsx'
import { localDay, Options, useScreen, useToday, type ScreenProps } from './useScreen.tsx'
import { ENDED, lengthText, warrantyEndText, warrantyGiver, warrantyMarkText, warrantyName, warrantyOffers } from './wording.ts'

const BLANK = { target: '', count: '1', unit: 'years' as LengthUnit, start: '', givenBy: '', terms: '' }
const lengthOf = (unit: LengthUnit, count: string): WarrantyLength => (unit === 'lifetime' ? { unit } : { unit, count: Number(count) })

// The Warranties on Purchases and accepted Quotes, each edited in place but for what it is for, the soonest to end first, and
// a form to add one. A Purchase's delivered date and Supplier, or a Quote's Subcontractor, stand in until something is typed.
export function WarrantyScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'warranties')
  const { bar, shows, add } = useFilters('warranties', shown, run)
  const [draft, setDraft] = useState(BLANK)
  const today = localDay(useToday())
  const listed = sortedWarranties(shown, today).filter((w) => shows(w.id))
  const offers = warrantyOffers(shown)
  const offer = offers.get(draft.target)

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        {!warranties(shown).length && <p className="hint">No Warranties yet: add one below for something you bought, or for the work of an accepted Quote.</p>}
        {listed.length > 0 && (
          <section>
            <table className="purchases quiet warranty-table" aria-label="Warranties">
              <thead>
                <tr><th>For</th><th>Given by</th><th>Start</th><th>Length</th><th>Ends</th><th>Terms</th><th className="actions">Actions</th></tr>
              </thead>
              <tbody>
                {listed.map((w) => {
                  const name = warrantyName(shown, w)
                  const which = `the Warranty on ${name} (${lengthText(w.length)})`
                  const edit = (change: Parameters<typeof editWarranty>[2]) => run((d) => editWarranty(d, w.id, change))
                  const start = warrantyStart(shown, w)
                  const mark = warrantyMarkText(shown, w)
                  const { length } = w
                  return (
                    <tr key={w.id}>
                      <th scope="row"><div className="named"><b>{name}</b><AttachmentsButton projectId={project.id} record={`warranty:${w.id}`} name={which} /></div>{mark && <Notes notes={[{ tone: 'warning', text: mark }]} />}</th>
                      <td data-label="Given by"><QuietInput label={`Who gave ${which}`} value={w.givenBy} placeholder={warrantyGiver(shown, w)} onCommit={(v) => {
                        const givenBy = v?.trim() || undefined
                        if (givenBy === w.givenBy) return false
                        edit({ givenBy })
                      }} /></td>
                      <td data-label="Start">
                        <DateInput label={`Start of ${which}`} value={w.start} onCommit={(v) => edit({ start: v })} />
                        {!w.start && start && <small>from {start}</small>}
                      </td>
                      <td data-label="Length">
                        <div className="length">
                          {length.unit !== 'lifetime' && (
                            <QuietInput label={`Length of ${which}`} type="number" min="1" step="1" required value={String(length.count)} onCommit={(v) => {
                              const next = lengthOf(length.unit, v!)
                              if (!isLength(next)) return false
                              edit({ length: next })
                            }} />
                          )}
                          <select aria-label={`Unit of the length of ${which}`} value={length.unit} onChange={(e) => edit({ length: lengthOf(e.target.value as LengthUnit, length.unit === 'lifetime' ? '1' : String(length.count)) })}>
                            <Options of={LENGTH_UNITS} />
                          </select>
                        </div>
                      </td>
                      <td data-label="Ends">{warrantyEndText(shown, w)}{isEnded(shown, w, today) && <Notes notes={[ENDED]} />}</td>
                      <td data-label="Terms"><QuietTextarea label={`Terms of ${which}`} value={w.terms} onCommit={(terms) => edit({ terms: terms || undefined })} /></td>
                      <td className="actions"><button className="danger" aria-label={`Delete ${which}`} onClick={() => run((d) => deleteWarranty(d, w.id))}>Delete</button></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            if (!offer) return
            const { start, unit, count } = draft
            const [givenBy, terms] = [draft.givenBy.trim(), draft.terms.trim()]
            add((d) => addWarranty(d, { id: newId(), ...offer, length: lengthOf(unit, count), ...(start && { start }), ...(givenBy && { givenBy }), ...(terms && { terms }) }))
            setDraft(BLANK)
          }}
        >
          <select aria-label="What the new Warranty is for" required value={draft.target} onChange={(e) => setDraft({ ...draft, target: e.target.value })}>
            <option value="">For…</option>
            {[...offers].map(([key, { name }]) => <option key={key} value={key}>{name}</option>)}
          </select>
          {draft.unit !== 'lifetime' && <input aria-label="Length of the new Warranty" className="count" type="number" min="1" step="1" required value={draft.count} onChange={(e) => setDraft({ ...draft, count: e.target.value })} />}
          <select aria-label="Unit of the new Warranty's length" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as LengthUnit })}>
            <Options of={LENGTH_UNITS} />
          </select>
          <label className="fix-by">Start <input type="date" aria-label="Start of the new Warranty" value={draft.start} onChange={(e) => setDraft({ ...draft, start: e.target.value })} /></label>
          <input aria-label="Who gives the new Warranty" placeholder={(offer && warrantyGiver(shown, offer)) || 'Given by'} value={draft.givenBy} onChange={(e) => setDraft({ ...draft, givenBy: e.target.value })} />
          <input aria-label="Terms of the new Warranty" placeholder="Terms" value={draft.terms} onChange={(e) => setDraft({ ...draft, terms: e.target.value })} />
          <button className="primary">Add Warranty</button>
        </form>
        {!offers.size && <p className="hint">There is nothing to add one for yet: a Warranty is for a Purchase that isn't returned, or an accepted Quote.</p>}
      </main>
    </div>
  )
}
