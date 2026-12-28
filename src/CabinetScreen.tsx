import { Fragment, useState } from 'react'
import { BlurInput, QuietInput, QuietTextarea } from './BlurInput.tsx'
import {
  addCabinetLine, cabinetLineName, cabinetLines, cabinetRows, chooseCabinetLine, chosenLine, deleteCabinetLine, linePrice, lineTotals, renameCabinetLine, setSku, setLinePrice, setNotSupplied, setSkuLink, setStockLength, skuLink, stockLength, stockPieces, typedAddress,
} from './domain/cabinetLines.ts'
import { formatLength, parseLength } from './domain/length.ts'
import { editPlan, setBoxNotes } from './domain/project.ts'
import { newId } from './id.ts'
import { COUNTS_ALL, useFilters } from './useFilters.tsx'
import { cents, dollars, dollarsTyped, useScreen, WebLink, type ScreenProps } from './useScreen.tsx'
import { leftOut, TOTAL_COVERS } from './wording.ts'

// The Cabinets to buy, a row each, priced in every Cabinet Line side by side: its SKU, the company's page for it, its list
// price and its sale price, with totals; a molding also has how many of its Stock Length to buy. One can be chosen for the whole kitchen; Purchases and the Budget then follow it. A Cabinet's
// Notes are the same ones as in the plan editor.
export function CabinetScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'cabinets')
  const { bar, shows, filtered } = useFilters('cabinets', shown, run)
  const [draft, setDraft] = useState({ company: '', style: '' })
  const rows = cabinetRows(shown)
  const lines = cabinetLines(shown)
  const chosen = chosenLine(shown)
  const tint = (id: string) => (id === chosen?.id ? 'chosen' : '')

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        {!rows.length && <p className="hint">No Cabinets to buy yet: add or replace one on the Proposed Plan.</p>}
        {rows.length > 0 && !lines.length && <p className="hint">Add a Cabinet Line below, one company's cabinets in one style, to price these Cabinets.</p>}
        {(rows.length > 0 || lines.length > 0) && (
          <div className="table-scroll">
            <table className="purchases quiet cabinet-lines" aria-label="Cabinets">
              <thead>
                <tr>
                  <th colSpan={7} />
                  {lines.map((l) => (
                    <th key={l.id} colSpan={5} scope="colgroup" className={`line ${tint(l.id)}`}>
                      <div className="names">
                        <BlurInput label={`Company of ${cabinetLineName(l)}`} required value={l.company} onCommit={(company) => run((d) => renameCabinetLine(d, l.id, { company }))} />
                        <BlurInput label={`Style of ${cabinetLineName(l)}`} required value={l.style} onCommit={(style) => run((d) => renameCabinetLine(d, l.id, { style }))} />
                        {l === chosen && <span className="badge done">Chosen</span>}
                        <button aria-label={`${l === chosen ? 'Un-choose' : 'Choose'} ${cabinetLineName(l)}`} onClick={() => run((d) => chooseCabinetLine(d, l === chosen ? undefined : l.id))}>
                          {l === chosen ? 'Un-choose' : 'Choose'}
                        </button>
                        <button className="danger" aria-label={`Delete ${cabinetLineName(l)}`} onClick={() => run((d) => deleteCabinetLine(d, l.id))}>Delete</button>
                      </div>
                    </th>
                  ))}
                </tr>
                <tr>
                  <th>Cabinet</th><th>Cabinet Code</th><th>Width</th><th>Height</th><th>Finish</th><th>Finished sides</th><th>Notes</th>
                  {lines.map((l) => (
                    <Fragment key={l.id}>
                      <th className={`line ${tint(l.id)}`}>SKU</th><th className={`sku-link ${tint(l.id)}`}>Link</th><th className={`money ${tint(l.id)}`}>List price ($)</th><th className={`money ${tint(l.id)}`}>Sale price ($)</th><th className={tint(l.id)}>Not supplied</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.filter((r) => shows(r.changeId)).map((r) => (
                  <tr key={r.changeId}>
                    <th scope="row"><b>{r.name}</b></th><td>{r.code}</td><td className="size">{formatLength(r.width)}</td><td className="size">{formatLength(r.height)}</td><td className="finish">{r.finish}</td><td>{r.finishedSides}</td>
                    <td className="notes"><QuietTextarea label={`Notes on ${r.name}`} value={r.notes} onCommit={(notes) => run((d) => editPlan(d, 'proposed', (p) => setBoxNotes(p, r.elementId, notes)))} /></td>
                    {lines.map((l) => {
                      const notSupplied = l.notSupplied.includes(r.changeId)
                      const price = linePrice(l, r.changeId)
                      const sku: string | undefined = l.codes[r.changeId]
                      const link = skuLink(l, r.changeId)
                      const cell = `${r.name} from ${cabinetLineName(l)}`
                      // Read-only, not disabled, without a SKU, as the link is: Tab from the SKU just typed still lands on them.
                      const priceField = (field: 'list' | 'sale', label: string) => (
                        <QuietInput
                          label={`${label} of ${cell}`} type="number" min="0" step="0.01" readOnly={!sku} title={sku ? undefined : 'Type the SKU first'}
                          value={dollarsTyped(price[field])} onCommit={(v) => run((d) => setLinePrice(d, l.id, r.changeId, { [field]: cents(v) }))}
                        />
                      )
                      return (
                        <Fragment key={l.id}>
                          {notSupplied ? <td colSpan={4} className={`line ${tint(l.id)}`}>Not supplied</td> : (
                            <>
                              <td
                                className={`line ${tint(l.id)}`}
                                onBlur={(e) => {
                                  // Tab from a SKU that has a link already: Open takes the field's place, so it takes the focus too.
                                  const next = e.relatedTarget
                                  const linkCell = next?.closest('.sku-link')
                                  if (linkCell) setTimeout(() => !next?.isConnected && document.activeElement === document.body && linkCell.querySelector<HTMLElement>('a, input')?.focus())
                                }}
                              >
                                <QuietInput label={`SKU of ${cell}`} value={sku} onCommit={(v) => run((d) => setSku(d, l.id, r.changeId, v))} />
                                {r.molding && (
                                  <div className="stock">
                                    {formatLength(r.width)} · {stockPieces(shown, l, r.changeId)} ×{' '}
                                    <QuietInput
                                      label={`Stock length of ${cell}`} required readOnly={!sku} title={sku ? 'Stock length' : 'Type the SKU first'} value={formatLength(stockLength(l, r.changeId))}
                                      onCommit={(typed = '') => {
                                        const length = parseLength(typed)
                                        if (length === null || length === stockLength(l, r.changeId)) return false
                                        run((d) => setStockLength(d, l.id, r.changeId, length))
                                      }}
                                    />
                                  </div>
                                )}
                              </td>
                              <td className={`sku-link ${tint(l.id)}`}>
                                <SkuLink
                                  key={link} cell={cell} address={link} sku={sku}
                                  onCommit={(address) => run((d) => setSkuLink(d, l.id, r.changeId, address))}
                                />
                              </td>
                              <td className={`money ${tint(l.id)}`}>{priceField('list', 'List price')}</td>
                              <td className={`money ${tint(l.id)}`}>{priceField('sale', 'Sale price')}</td>
                            </>
                          )}
                          <td className={tint(l.id)}>
                            <input type="checkbox" aria-label={`Not supplied: ${cell}`} checked={notSupplied} onChange={(e) => run((d) => setNotSupplied(d, l.id, r.changeId, e.target.checked))} />
                          </td>
                        </Fragment>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
              {lines.length > 0 && (
                <tfoot>
                  <tr>
                    <th scope="row" colSpan={7}>Total <small>({TOTAL_COVERS}{filtered && `; ${COUNTS_ALL}`})</small></th>
                    {lines.map((l) => {
                      const totals = lineTotals(shown, l)
                      return (
                        <Fragment key={l.id}>
                          <td colSpan={2} className={`line ${tint(l.id)}`}>{leftOut(totals)}</td><td className={`money ${tint(l.id)}`}>{dollars(totals.list)} <small>list</small></td><td className={`money ${tint(l.id)}`}>{dollars(totals.toPay)} <small>to pay</small></td><td className={tint(l.id)} />
                        </Fragment>
                      )
                    })}
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const [company, style] = [draft.company.trim(), draft.style.trim()]
            if (!company || !style) return
            run((d) => addCabinetLine(d, { id: newId(), company, style }))
            setDraft({ company: '', style: '' })
          }}
        >
          <input aria-label="Company" placeholder="Company" value={draft.company} onChange={(e) => setDraft({ ...draft, company: e.target.value })} />
          <input aria-label="Style" placeholder="Style, such as Haven Harbor Shaker" value={draft.style} onChange={(e) => setDraft({ ...draft, style: e.target.value })} />
          <button className="primary" disabled={!draft.company.trim() || !draft.style.trim()}>Add Cabinet Line</button>
        </form>
      </main>
    </div>
  )
}

// The company's page for a SKU: a field for its address until there is one, then Open and Edit. An address that can't be
// used is refused with a message, until the cell is gone back to or the SKU changes.
function SkuLink({ cell, address, sku, onCommit }: { cell: string; address?: string; sku?: string; onCommit: (address: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [refused, setRefused] = useState<{ sku?: string; typed: string }>()
  return (
    <div onFocus={() => setRefused(undefined)} onBlur={(e) => e.target instanceof HTMLInputElement && setEditing(false)}>
      {address && !editing ? (
        <><WebLink href={address} label={`Open the page for ${cell}`}>Open</WebLink> <button aria-label={`Edit the link of ${cell}`} onClick={() => setEditing(true)}>Edit</button></>
      ) : (
        <QuietInput
          label={`Link of ${cell}`} inputMode="url" autoFocus={editing} readOnly={!sku} title={sku ? undefined : 'Type the SKU first'} value={address}
          onCommit={(typed = '') => {
            if (!typed.trim() && !address) return false // only spaces: nothing to clear
            if (typed.trim() && !typedAddress(typed)) {
              setRefused({ sku, typed })
              return false
            }
            onCommit(typed)
          }}
        />
      )}
      {refused && refused.sku === sku && <p role="alert" className="error">Link not changed: “{refused.typed}” can't be used here. Type an http or https address.</p>}
    </div>
  )
}
