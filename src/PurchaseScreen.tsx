import { AttachmentsButton } from './AttachmentsButton.tsx'
import { DateInput, QuietInput } from './BlurInput.tsx'
import { PURCHASE_STATUSES, editPurchase, expectedDelivery, purchases, type PurchaseDetails, type PurchaseStatus } from './domain/purchases.ts'
import { cabinetLineName, chosenLine } from './domain/cabinetLines.ts'
import { affectedPurchases } from './domain/affected.ts'
import { chosenOption, selections } from './domain/selections.ts'
import { quotes } from './domain/subcontractors.ts'
import { setUnitPrice, unitPriceRows, type UnitPriceRow } from './domain/unitPrices.ts'
import { CutoutLine, Notes } from './PacketLists.tsx'
import { useFilters } from './useFilters.tsx'
import { cents, dollarsTyped, Options, titled, useScreen, WebLink, whole, type ScreenProps } from './useScreen.tsx'
import { NO_MATERIAL, affectedPurchase, area, coveringQuote, quantityText } from './wording.ts'

// The Purchases the Changes and Selections call for, each tracked from needed through ordered to delivered (or returned): what it
// is, where from, its price, when ordered, its Lead Time and when it is expected and arrived. Leaving Expected empty
// works it out from the order date and Lead Time. One ordered for a Change or Selection since altered or gone is flagged, and
// stays listed until it is returned. A Purchase a Quote's price includes is marked covered by it. What the chosen
// Cabinet Line says of a Cabinet, or the chosen option of its Selection of anything else, shows as a placeholder, which
// typing replaces; its Item has the link beside it.
// So does what a Countertop, Backsplash or Flooring comes to by its material's Unit Price, set in a table of their own.
export function PurchaseScreen({ project, onChange }: ScreenProps) {
  const { shown, run, header } = useScreen(project, onChange, 'purchases')
  const { bar, shows } = useFilters('purchases', shown, run)
  const all = purchases(shown)
  const listed = all.filter((p) => shows(p.id))
  const set = (id: string, details: PurchaseDetails) => run((d) => editPurchase(d, id, details))
  const affected = affectedPurchases(shown)
  const chosen = chosenLine(shown)
  const typed = (id: string) => shown.purchaseDetails?.[id]
  const materials = unitPriceRows(shown)
  const setPrice = ({ kind, material = '' }: UnitPriceRow, v?: string) => {
    const price = cents(v)
    if (Number(v) < 0 || Number.isNaN(price)) return false
    run((d) => setUnitPrice(d, kind, material, price))
  }

  return (
    <div className="editor">
      {header}
      <main className="tasks">
        {bar}
        {!all.length && <p className="hint">Nothing to buy yet: adding or replacing a Cabinet, Countertop, Backsplash, Appliance, Fixture or Flooring calls for a Purchase, and so does a Selection for something on no plan.</p>}
        {chosen && <p className="hint">A Cabinet's values in grey come from the chosen Cabinet Line, {cabinetLineName(chosen)}. Type over one to use your own. An ordered item keeps the values it was ordered with.</p>}
        {selections(shown).some(chosenOption) && <p className="hint">For anything but a Cabinet, the Item, Supplier, Price and Lead Time in grey come from the option you chose on Selections. Type over one to use your own. An ordered item keeps the values it was ordered with.</p>}
        {listed.length > 0 && (
          <section className="many-columns">
            <table className="purchases quiet purchase-table" aria-label="Purchases">
              <thead>
                <tr>
                  <th>Purchase</th><th>Item (model/SKU)</th><th>Supplier</th><th className="money">Price ($)</th><th>Status</th><th>Ordered</th><th>Lead Time (days)</th><th>Expected</th><th>Delivered</th><th>Covered by Quote</th>
                </tr>
              </thead>
              <tbody>
                {listed.map((p) => (
                  <tr key={p.id} className={affected.has(p.id) ? 'affected' : undefined}>
                    <th scope="row"><div className="named"><b>{p.name}</b><AttachmentsButton projectId={project.id} record={`purchase:${p.id}`} name={p.name} /></div><CutoutLine cutout={p.cutout} />{affected.has(p.id) && <Notes notes={[{ tone: 'affected', text: affectedPurchase(p) }]} />}</th>
                    <td
                      data-label="Item (model/SKU)"
                      onBlur={(e) => {
                        // Tab from an Item just typed: Open, which was next, is gone, so the focus goes on to the Supplier.
                        const next = e.relatedTarget
                        const supplier = e.currentTarget.nextElementSibling?.querySelector('input')
                        if (next && e.currentTarget.contains(next)) setTimeout(() => !next.isConnected && document.activeElement === document.body && supplier?.focus())
                      }}
                    >
                      {/* Pressing Open leaves an Item being typed as it is, so the link is still there to be clicked. */}
                      <div className="item" onMouseDown={(e) => e.target instanceof HTMLAnchorElement && e.preventDefault()}>
                        <QuietInput label={`Item for ${p.name}`} value={typed(p.id)?.item} placeholder={p.item} onCommit={(item) => set(p.id, { item })} />
                        {p.link && <WebLink href={p.link} label={`Open the page for ${p.name}`}>Open</WebLink>}
                      </div>
                    </td>
                    <td data-label="Supplier"><QuietInput label={`Supplier for ${p.name}`} value={typed(p.id)?.supplier} placeholder={p.supplier} onCommit={(supplier) => set(p.id, { supplier })} /></td>
                    <td data-label="Price ($)" className="money">
                      <QuietInput label={`Price of ${p.name}`} type="number" min="0" step="0.01" value={dollarsTyped(typed(p.id)?.price)} placeholder={dollarsTyped(p.price ?? p.quantity?.cost)} onCommit={(v) => set(p.id, { price: cents(v) })} />
                      {p.quantity && <small>{quantityText(p.quantity)}</small>}
                    </td>
                    <td data-label="Status">
                      <select className={`badge ${p.status}`} aria-label={`Status of ${p.name}`} value={p.status} onChange={(e) => set(p.id, { status: e.target.value as PurchaseStatus })}>
                        <Options of={PURCHASE_STATUSES} />
                      </select>
                    </td>
                    <td data-label="Ordered"><DateInput label={`Order date of ${p.name}`} value={p.ordered} onCommit={(ordered) => set(p.id, { ordered })} /></td>
                    <td data-label="Lead Time (days)">
                      <QuietInput label={`Lead Time of ${p.name}`} type="number" min="0" step="1" value={typed(p.id)?.leadTime?.toString()} placeholder={p.leadTime?.toString()} onCommit={(v) => set(p.id, { leadTime: whole(v) })} />
                    </td>
                    <td data-label="Expected">
                      <DateInput label={`Expected delivery of ${p.name}`} value={p.expected} onCommit={(expected) => set(p.id, { expected })} />
                      {!p.expected && expectedDelivery(p) && <small> due {expectedDelivery(p)}</small>}
                    </td>
                    <td data-label="Delivered"><DateInput label={`Delivery of ${p.name}`} value={p.delivered} onCommit={(delivered) => set(p.id, { delivered })} /></td>
                    <td data-label="Covered by Quote">
                      <select aria-label={`Quote covering ${p.name}`} value={p.quoteId ?? ''} onChange={(e) => set(p.id, { quoteId: e.target.value || undefined })}>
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
          </section>
        )}
        {materials.length > 0 && (
          <section className="few-columns">
            <h2 id="unit-prices">Unit Prices</h2>
            <table className="purchases quiet unit-price-table" aria-labelledby="unit-prices">
              <thead>
                <tr><th>Material</th><th>For</th><th className="money">Total area</th><th className="money">Unit Price ($ / sq ft)</th></tr>
              </thead>
              <tbody>
                {materials.map((m) => (
                  <tr key={`${m.kind}:${m.material}`}>
                    <th scope="row"><b>{m.material ?? NO_MATERIAL}</b></th>
                    <td data-label="For">{titled(m.kind)}</td>
                    <td data-label="Total area" className="money">{area(m.squareFeet)}</td>
                    <td data-label={m.material && 'Unit Price ($ / sq ft)'} className="money">
                      {m.material && <QuietInput label={`Unit Price of ${m.material} ${titled(m.kind)}`} type="number" min="0" step="0.01" value={dollarsTyped(m.unitPrice)} onCommit={(v) => setPrice(m, v)} />}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </main>
    </div>
  )
}
