import { BlurInput } from './BlurInput.tsx'
import type { ProjectDocument } from './domain/project.ts'
import { PURCHASE_STATUSES, editPurchase, expectedDelivery, purchases, type PurchaseDetails, type PurchaseStatus } from './domain/purchases.ts'
import { cabinetLineName, chosenLine } from './domain/cabinetLines.ts'
import { affectedPurchases } from './domain/affected.ts'
import { quotes } from './domain/subcontractors.ts'
import { Page } from './LeftBar.tsx'
import { cents, dollarsTyped, Options, useScreen } from './useScreen.tsx'
import { affectedPurchase, coveringQuote } from './wording.ts'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// The Purchases the Changes call for, each tracked from needed through ordered to delivered (or returned): what it
// is, where from, its price, when ordered, its Lead Time and when it is expected and arrived. Leaving Expected empty
// works it out from the order date and Lead Time. One ordered for a Change since altered or gone is flagged, and
// stays listed until it is returned. A Purchase a Quote's price includes is marked covered by it. What the chosen
// Cabinet Line says of a Cabinet shows as a placeholder, which typing replaces.
export function PurchaseScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'purchases')
  const all = purchases(shown)
  const set = (changeId: string, details: PurchaseDetails) => run((d) => editPurchase(d, changeId, details))
  const affected = affectedPurchases(shown)
  const chosen = chosenLine(shown)
  const typed = (id: string) => shown.purchaseDetails?.[id]
  const whole = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(v))))

  return (
    <div className="editor">
      {header}
      <Page className="tasks">
        {!all.length && <p className="hint">Nothing to buy yet: adding or replacing a Cabinet, Countertop, Appliance, Fixture or Flooring calls for a Purchase.</p>}
        {chosen && <p className="hint">Values in grey come from the chosen Cabinet Line, {cabinetLineName(chosen)}. Type over one to use your own. An ordered item keeps the values it was ordered with.</p>}
        {all.length > 0 && (
          <table className="purchases">
            <thead>
              <tr>
                <th>Purchase</th><th>Item (model/SKU)</th><th>Supplier</th><th>Price ($)</th><th>Status</th><th>Ordered</th><th>Lead Time (days)</th><th>Expected</th><th>Delivered</th><th>Covered by Quote</th>
              </tr>
            </thead>
            <tbody>
              {all.map((p) => (
                <tr key={p.changeId} className={`${p.status}${affected.has(p.changeId) ? ' affected' : ''}`}>
                  <th>
                    {p.name}
                    {affected.has(p.changeId) && <p className="note affected">{affectedPurchase(p)}</p>}
                  </th>
                  <td><BlurInput label={`Item for ${p.name}`} value={typed(p.changeId)?.item} placeholder={p.item} onCommit={(item) => set(p.changeId, { item })} /></td>
                  <td><BlurInput label={`Supplier for ${p.name}`} value={typed(p.changeId)?.supplier} placeholder={p.supplier} onCommit={(supplier) => set(p.changeId, { supplier })} /></td>
                  <td>
                    <BlurInput label={`Price of ${p.name}`} type="number" min="0" step="0.01" value={dollarsTyped(typed(p.changeId)?.price)} placeholder={dollarsTyped(p.price)} onCommit={(v) => set(p.changeId, { price: cents(v) })} />
                  </td>
                  <td>
                    <select aria-label={`Status of ${p.name}`} value={p.status} onChange={(e) => set(p.changeId, { status: e.target.value as PurchaseStatus })}>
                      <Options of={PURCHASE_STATUSES} />
                    </select>
                  </td>
                  <td><BlurInput label={`Order date of ${p.name}`} type="date" value={p.ordered} onCommit={(ordered) => set(p.changeId, { ordered })} /></td>
                  <td>
                    <BlurInput label={`Lead Time of ${p.name}`} type="number" min="0" step="1" value={p.leadTime === undefined ? undefined : String(p.leadTime)} onCommit={(v) => set(p.changeId, { leadTime: whole(v) })} />
                  </td>
                  <td>
                    <BlurInput label={`Expected delivery of ${p.name}`} type="date" value={p.expected} onCommit={(expected) => set(p.changeId, { expected })} />
                    {!p.expected && expectedDelivery(p) && <small> due {expectedDelivery(p)}</small>}
                  </td>
                  <td><BlurInput label={`Delivery of ${p.name}`} type="date" value={p.delivered} onCommit={(delivered) => set(p.changeId, { delivered })} /></td>
                  <td>
                    <select aria-label={`Quote covering ${p.name}`} value={p.quoteId ?? ''} onChange={(e) => set(p.changeId, { quoteId: e.target.value || undefined })}>
                      <option value="">None</option>
                      {quotes(shown).map((q) => (
                        <option key={q.id} value={q.id}>
                          {coveringQuote(shown, q)}
                        </option>
                      ))}
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Page>
    </div>
  )
}
