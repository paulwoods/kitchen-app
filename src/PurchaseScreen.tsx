import { BlurInput } from './BlurInput.tsx'
import type { ProjectDocument } from './domain/project.ts'
import { PURCHASE_STATUSES, editPurchase, expectedDelivery, purchases, type PurchaseDetails, type PurchaseStatus } from './domain/purchases.ts'
import { titled, useScreen } from './useScreen.tsx'

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

// The Purchases the Changes call for, each tracked from needed through ordered to delivered (or returned): what it
// is, where from, its price, when ordered, its Lead Time and when it is expected and arrived. Leaving Expected empty
// works it out from the order date and Lead Time.
export function PurchaseScreen({ project, onChange }: Props) {
  const { shown, run, header } = useScreen(project, onChange, 'purchases')
  const all = purchases(shown)
  const set = (changeId: string, details: PurchaseDetails) => run((d) => editPurchase(d, changeId, details))
  // Dollars to cents, shifting the decimal in the string: as a float, 1.005 * 100 rounds to 100.
  const cents = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(`${v}e2`))))
  const whole = (v?: string) => (v === undefined ? undefined : Math.max(0, Math.round(Number(v))))

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {!all.length && <p className="hint">Nothing to buy yet: adding or replacing a Cabinet, Countertop, Appliance, Fixture or Flooring calls for a Purchase.</p>}
        {all.length > 0 && (
          <table className="purchases">
            <thead>
              <tr>
                <th>Purchase</th><th>Item (model/SKU)</th><th>Supplier</th><th>Price ($)</th><th>Status</th><th>Ordered</th><th>Lead Time (days)</th><th>Expected</th><th>Delivered</th>
              </tr>
            </thead>
            <tbody>
              {all.map((p) => (
                <tr key={p.changeId} className={p.status}>
                  <th>{p.name}</th>
                  <td><BlurInput label={`Item for ${p.name}`} value={p.item} onCommit={(item) => set(p.changeId, { item })} /></td>
                  <td><BlurInput label={`Supplier for ${p.name}`} value={p.supplier} onCommit={(supplier) => set(p.changeId, { supplier })} /></td>
                  <td>
                    <BlurInput label={`Price of ${p.name}`} type="number" min="0" step="0.01" value={p.price === undefined ? undefined : String(p.price / 100)} onCommit={(v) => set(p.changeId, { price: cents(v) })} />
                  </td>
                  <td>
                    <select aria-label={`Status of ${p.name}`} value={p.status} onChange={(e) => set(p.changeId, { status: e.target.value as PurchaseStatus })}>
                      {PURCHASE_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {titled(s)}
                        </option>
                      ))}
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
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>
    </div>
  )
}
