import { Fragment, useState } from 'react'
import { BlurInput } from './BlurInput.tsx'
import {
  addCabinetLine, cabinetLineName, cabinetLines, cabinetRows, chooseCabinetLine, chosenLine, deleteCabinetLine, linePrice, lineTotals, renameCabinetLine, setCompanyCode, setLinePrice, setNotSupplied,
} from './domain/cabinetLines.ts'
import { formatLength } from './domain/length.ts'
import type { ProjectDocument } from './domain/project.ts'
import { newId } from './id.ts'
import { Page } from './LeftBar.tsx'
import { cents, dollars, dollarsTyped, useScreen } from './useScreen.tsx'
import { leftOut, TOTAL_COVERS } from './wording.ts'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// The Cabinets to buy, a row each, priced in every Cabinet Line side by side: the company's code, its list price and its
// sale price, with totals. One can be chosen for the whole kitchen; Purchases and the Budget then follow it.
export function CabinetScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'cabinets')
  const [draft, setDraft] = useState({ company: '', style: '' })
  const rows = cabinetRows(shown)
  const lines = cabinetLines(shown)
  const chosen = chosenLine(shown)
  const tint = (id: string) => (id === chosen?.id ? 'chosen' : '')

  return (
    <div className="editor">
      {header}
      <Page className="tasks">
        {!rows.length && <p className="hint">No Cabinets to buy yet: add or replace one on the Proposed Plan.</p>}
        {rows.length > 0 && !lines.length && <p className="hint">Add a Cabinet Line below, one company's cabinets in one style, to price these Cabinets.</p>}
        {(rows.length > 0 || lines.length > 0) && (
          <div className="table-scroll">
            <table className="purchases cabinet-lines">
              <thead>
                <tr>
                  <th colSpan={4} />
                  {lines.map((l) => (
                    <th key={l.id} colSpan={4} scope="colgroup" className={`line ${tint(l.id)}`}>
                      <div className="names">
                        <BlurInput label={`Company of ${cabinetLineName(l)}`} required value={l.company} onCommit={(company) => run((d) => renameCabinetLine(d, l.id, { company }))} />
                        <BlurInput label={`Style of ${cabinetLineName(l)}`} required value={l.style} onCommit={(style) => run((d) => renameCabinetLine(d, l.id, { style }))} />
                        {l === chosen && <span>Chosen</span>}
                        <button aria-label={`${l === chosen ? 'Un-choose' : 'Choose'} ${cabinetLineName(l)}`} onClick={() => run((d) => chooseCabinetLine(d, l === chosen ? undefined : l.id))}>
                          {l === chosen ? 'Un-choose' : 'Choose'}
                        </button>
                        <button className="danger" aria-label={`Delete ${cabinetLineName(l)}`} onClick={() => run((d) => deleteCabinetLine(d, l.id))}>Delete</button>
                      </div>
                    </th>
                  ))}
                </tr>
                <tr>
                  <th>Cabinet</th><th>Cabinet Code</th><th>Width</th><th>Height</th>
                  {lines.map((l) => (
                    <Fragment key={l.id}>
                      <th className={`line ${tint(l.id)}`}>Company code</th><th className={tint(l.id)}>List price ($)</th><th className={tint(l.id)}>Sale price ($)</th><th className={tint(l.id)}>Not supplied</th>
                    </Fragment>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.changeId}>
                    <th scope="row">{r.name}</th><td>{r.code}</td><td className="size">{formatLength(r.width)}</td><td className="size">{formatLength(r.height)}</td>
                    {lines.map((l) => {
                      const notSupplied = l.notSupplied.includes(r.changeId)
                      const price = linePrice(l, r.changeId)
                      const cell = `${r.name} from ${cabinetLineName(l)}`
                      // Read-only, not disabled, without a code: Tab from the code just typed still lands on it.
                      const priceField = (field: 'list' | 'sale', label: string) => (
                        <BlurInput
                          label={`${label} of ${cell}`} type="number" min="0" step="0.01" readOnly={!l.codes[r.changeId]} title={l.codes[r.changeId] ? undefined : 'Type the company code first'}
                          value={dollarsTyped(price[field])} onCommit={(v) => run((d) => setLinePrice(d, l.id, r.changeId, { [field]: cents(v) }))}
                        />
                      )
                      return (
                        <Fragment key={l.id}>
                          {notSupplied ? <td colSpan={3} className={`line ${tint(l.id)}`}>Not supplied</td> : (
                            <>
                              <td className={`line ${tint(l.id)}`}>
                                <BlurInput label={`Company code of ${cell}`} value={l.codes[r.changeId]} onCommit={(code) => run((d) => setCompanyCode(d, l.id, r.changeId, code))} />
                              </td>
                              <td className={tint(l.id)}>{priceField('list', 'List price')}</td>
                              <td className={tint(l.id)}>{priceField('sale', 'Sale price')}</td>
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
                    <th scope="row" colSpan={4}>Total <small>({TOTAL_COVERS})</small></th>
                    {lines.map((l) => {
                      const totals = lineTotals(shown, l)
                      return (
                        <Fragment key={l.id}>
                          <td className={`line ${tint(l.id)}`}>{leftOut(totals)}</td><td className={tint(l.id)}>{dollars(totals.list)} list</td><td colSpan={2} className={tint(l.id)}>{dollars(totals.toPay)} to pay</td>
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
          className="add-line"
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
          <button disabled={!draft.company.trim() || !draft.style.trim()}>Add Cabinet Line</button>
        </form>
      </Page>
    </div>
  )
}
