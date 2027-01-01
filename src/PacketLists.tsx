import { Fragment, type ReactNode } from 'react'
import { addedOn } from './AttachmentsButton.tsx'
import { useAttachments } from './attachmentStore.ts'
import { affectedPurchases, affectedQuotes } from './domain/affected.ts'
import { budget, payments, type CostLine } from './domain/budget.ts'
import { cabinetLineName, cabinetLines, cabinetRows, chosenLine, linePrice, lineTotals, skuLink, stockLength, stockPieces, webAddress } from './domain/cabinetLines.ts'
import { changes } from './domain/changes.ts'
import { permitSuggestions, permits } from './domain/permits.ts'
import { acceptedHookups, hookupWarnings } from './domain/hookups.ts'
import { formatLength } from './domain/length.ts'
import { proposedPlan, servedElements, utilityPointsOf, type Cutout, type ProjectDocument } from './domain/project.ts'
import { expectedDelivery, purchases } from './domain/purchases.ts'
import { chosenOption, decideBy, isChangeGone, selectionName, selectionStatus, selections } from './domain/selections.ts'
import { quotes, subcontractors } from './domain/subcontractors.ts'
import { INSPECTIONS, PHASES, inspectionTaskId, punchList, tasks, tasksIn, waitsOn } from './domain/tasks.ts'
import { unitPriceRows } from './domain/unitPrices.ts'
import { isEnded, sortedWarranties, warrantyStart } from './domain/warranties.ts'
import { SCREEN_TITLES, type Screen } from './router.ts'
import { changeName, dollars, localDay, titled, useToday, WebLink } from './useScreen.tsx'
import {
  acceptedNote, AFFECTED_QUOTE, ENDED, hookupNote, hookupsText, lengthText, NO_MATERIAL, PERMIT_DECISIONS, PERMIT_REMINDER, TOTAL_COVERS, UNLINKED, aboutNames, affectedPurchase, area, attachmentRows, coveringQuote, cutoutText, decideByText, leftOut, paidFor, paymentTargets, permitName, planNames, quantitySum, quoteGroups, selectionNotes, servedName, subcontractorName, taskNamer, taskNotes, utilityPointText, warrantyEndText, warrantyGiver, warrantyMarkText, warrantyName, type Note,
} from './wording.ts'

// The Project Packet's sections that list rather than draw: what their screens tell the Owner-Builder, as plain text in
// tables. A value not set is blank.

function ListSection({ screen, className = '', children }: { screen: Screen; className?: string; children: ReactNode }) {
  return (
    <section id={screen} className={`list-page ${className}`}>
      <h2>{SCREEN_TITLES[screen]}</h2>
      {children}
    </section>
  )
}

// A table that scrolls sideways within itself when the page is too narrow for it. `money` names its columns of amounts.
function Table({ columns, money = [], className = '', children }: { columns: string[]; money?: string[]; className?: string; children: ReactNode }) {
  return (
    <div className="table-scroll">
      <table className={`purchases ${className}`}>
        <thead>
          <tr>{columns.map((c) => <th key={c} scope="col" className={money.includes(c) ? 'money' : undefined}>{c}</th>)}</tr>
        </thead>
        {children}
      </table>
    </div>
  )
}

const $ = (cents?: number) => cents !== undefined && dollars(cents)
export const Badge = ({ status, children = titled(status) }: { status: string; children?: ReactNode }) => <span className={`badge ${status.replace(' ', '-')}`}>{children}</span>
const None = () => <p>None yet.</p>
export const Notes = ({ notes }: { notes: Note[] }) => notes.map((n) => <p key={n.text} className={`note ${n.tone}`}>{n.text}</p>)

// The cutout of a Purchase's item, under its name.
export const CutoutLine = ({ cutout }: { cutout?: Cutout }) => cutoutText(cutout) && <small className="cutout">Cutout: {cutoutText(cutout)}</small>

// Each Appliance and Fixture on the Proposed Plan with Hookups or a cutout; the packet leaves this out if there are none.
const listedItems = (doc: ProjectDocument) => servedElements(proposedPlan(doc)).filter((b) => hookupsText(b.hookups) || cutoutText(b.cutout))
export const hasServedList = (doc: ProjectDocument) => listedItems(doc).length > 0
export function ServedList({ project }: { project: ProjectDocument }) {
  const plan = proposedPlan(project)
  const warnings = [...hookupWarnings(project).map((w) => ({ w, tone: 'warning', text: hookupNote(plan, w).text })), ...acceptedHookups(project).map((w) => ({ w, tone: 'pending', text: acceptedNote(plan, w) }))]
  return (
    <section id="hookups" className="list-page">
      <h2>Appliances and Fixtures</h2>
      <Table columns={['Item', 'Cutout', 'Hookups', 'Utility Points', 'Hookup Warnings']}>
        <tbody>
          {listedItems(project).map((b) => (
            <tr key={b.id}>
              <th scope="row">{servedName(plan, b)}</th><td>{cutoutText(b.cutout)}</td><td>{hookupsText(b.hookups)}</td><td>{utilityPointsOf(plan, b.id).map(utilityPointText).join(', ')}</td><td><Notes notes={warnings.filter(({ w }) => w.ids[0] === b.id)} /></td>
            </tr>
          ))}
        </tbody>
      </Table>
    </section>
  )
}

export function CabinetList({ project }: { project: ProjectDocument }) {
  const lines = cabinetLines(project)
  const rows = cabinetRows(project)
  const chosen = chosenLine(project)
  return (
    <ListSection screen="cabinets">
      {!lines.length && <p>No Cabinet Lines yet.</p>}
      {lines.map((l) => {
        const totals = lineTotals(project, l)
        return (
          <Fragment key={l.id}>
            <h3>{cabinetLineName(l)}{l === chosen && ' (chosen)'}</h3>
            <Table className="cabinet-lines" columns={['Cabinet', 'Cabinet Code', 'Width', 'Height', 'Finish', 'Finished sides', 'SKU', 'List price', 'Sale price']} money={['List price', 'Sale price']}>
              <tbody>
                {rows.map((r) => {
                  const price = linePrice(l, r.changeId)
                  const link = skuLink(l, r.changeId)
                  return (
                    <tr key={r.changeId}>
                      <th scope="row">{r.name}{r.behindDoors && <small className="behind-doors">{r.behindDoors}</small>}{r.notes && <small className="cabinet-notes">{r.notes}</small>}</th><td>{r.code}</td><td className="whole">{formatLength(r.width)}</td><td className="whole">{formatLength(r.height)}</td><td className="finish">{r.finish}{r.insideFinish && <small className="inside-finish">inside: {r.insideFinish}</small>}</td><td>{r.finishedSides}</td>
                      {l.notSupplied.includes(r.changeId) ? <td colSpan={3}>Not supplied</td> : <><td className="whole">{link ? <WebLink href={link}>{l.codes[r.changeId]}</WebLink> : l.codes[r.changeId]}{r.molding && <div>{formatLength(r.width)} · {stockPieces(project, l, r.changeId)} × {formatLength(stockLength(l, r.changeId))}</div>}</td><td className="money">{$(price.list)}</td><td className="money">{$(price.sale)}</td></>}
                    </tr>
                  )
                })}
              </tbody>
              <tfoot>
                <tr><th scope="row" colSpan={6}>Total <small>({TOTAL_COVERS})</small></th><td>{leftOut(totals)}</td><td className="money">{$(totals.list)} list</td><td className="money">{$(totals.toPay)} to pay</td></tr>
              </tfoot>
            </Table>
          </Fragment>
        )
      })}
    </ListSection>
  )
}

export function TaskList({ project }: { project: ProjectDocument }) {
  const all = tasks(project)
  const notes = taskNotes(project)
  const waits = waitsOn(project)
  const named = taskNamer(project)
  const punch = punchList(all)
  const names = planNames(project)
  return (
    <ListSection screen="tasks">
      {!all.length && <None />}
      {all.length > punch.length && (
        <Table columns={['Task', 'Trade', 'Subcontractor', 'Status', 'Start', 'End']}>
          {PHASES.map((phase) => ({ phase, group: tasksIn(phase, all) })).filter(({ group }) => group.length).map(({ phase, group }) => (
            <tbody key={phase}>
              <tr><th colSpan={6} scope="rowgroup" className="group">{titled(phase)}</th></tr>
              {group.map((t) => (
                <tr key={t.id}>
                  <th scope="row"><b>{t.name}</b>{!!waits.get(t.id)?.length && <small className="waits">Waits on {waits.get(t.id)!.map((on) => named(on, t)).join(', ')}</small>}<Notes notes={notes(t)} /></th>
                  <td>{titled(t.trade)}</td><td>{subcontractorName(project, t.subcontractorId)}</td><td><Badge status={t.status} /></td><td className="whole">{t.start}</td><td className="whole">{t.end}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </Table>
      )}
      {punch.length > 0 && (
        <>
          <h3>Punch list</h3>
          <Table columns={['Description', 'About', 'Trade', 'Subcontractor', 'Status', 'Fix by']}>
            <tbody>
              {punch.map((t) => (
                <tr key={t.id}>
                  <th scope="row"><b>{t.name}</b></th><td>{aboutNames(names, t.about).join(', ')}</td>
                  <td>{titled(t.trade)}</td><td>{subcontractorName(project, t.subcontractorId)}</td><td><Badge status={t.status}>{t.status === 'done' ? 'Done' : 'Open'}</Badge></td><td className="whole">{t.end}</td>
                </tr>
              ))}
            </tbody>
          </Table>
        </>
      )}
    </ListSection>
  )
}

export function SubcontractorList({ project }: { project: ProjectDocument }) {
  const subs = subcontractors(project)
  const groups = quoteGroups(project)
  const affected = affectedQuotes(project)
  return (
    <ListSection screen="subcontractors">
      {!subs.length ? <None /> : (
        <Table columns={['Name', 'Contact', 'Trades']}>
          <tbody>
            {subs.map((s) => <tr key={s.id}><th scope="row">{s.name}</th><td>{s.contact}</td><td>{s.trades.map(titled).join(', ')}</td></tr>)}
          </tbody>
        </Table>
      )}
      <h3>Quotes</h3>
      {!groups.length && <None />}
      {groups.map(({ covers, group }) => (
        <div key={group[0].id} className="table-scroll">
          <table className="quotes">
            <caption>{covers}</caption>
            <tbody>
              <tr>
                {group.map((q) => (
                  <td key={q.id} className={q.accepted ? 'accepted' : undefined}>
                    <b>{subcontractorName(project, q.subcontractorId) ?? '?'}</b>
                    <div>{$(q.price)}</div>
                    {q.accepted && <div><Badge status="done">Accepted</Badge></div>}
                    {affected.has(q.id) && <p className="note affected">{AFFECTED_QUOTE}</p>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      ))}
    </ListSection>
  )
}

export function SelectionList({ project }: { project: ProjectDocument }) {
  const all = selections(project)
  return (
    <ListSection screen="selections">
      {!all.length && <None />}
      {all.map((s) => (
        <article key={s.id} className="permit">
          <h3>{selectionName(project, s)}</h3>
          <Notes notes={selectionNotes(project, s)} />
          <p><Badge status={selectionStatus(s)} />{s.allowance !== undefined && <> Allowance: {$(s.allowance)}.</>}{!isChangeGone(project, s) && <> Needed by: {decideBy(project, s).needed ?? 'no date'}. Decide by: {decideByText(project, s)}.</>}</p>
          {!s.options.length ? <p>No options yet.</p> : (
            <Table columns={['Option', 'Maker', 'Price', 'Lead Time (days)', 'Notes']} money={['Price']}>
              <tbody>
                {s.options.map((o) => {
                  const link = webAddress(o.link)
                  return (
                    <tr key={o.id}>
                      <th scope="row">{link ? <WebLink href={link}>{o.name}</WebLink> : o.name}{o === chosenOption(s) && <> <Badge status="done">Chosen</Badge></>}</th>
                      <td>{o.maker}</td><td className="money">{$(o.price)}</td><td>{o.leadTime}</td><td>{o.notes}</td>
                    </tr>
                  )
                })}
              </tbody>
            </Table>
          )}
        </article>
      ))}
    </ListSection>
  )
}

export function PurchaseList({ project }: { project: ProjectDocument }) {
  const all = purchases(project)
  const materials = unitPriceRows(project)
  const affected = affectedPurchases(project)
  return (
    <ListSection screen="purchases" className="landscape">
      {!all.length ? <None /> : (
        <Table columns={['Purchase', 'Item (model/SKU)', 'Supplier', 'Price', 'Status', 'Ordered', 'Lead Time (days)', 'Expected', 'Delivered', 'Covered by Quote']} money={['Price']}>
          <tbody>
            {all.map((p) => {
              const due = expectedDelivery(p)
              const quote = quotes(project).find((q) => q.id === p.quoteId)
              return (
                <tr key={p.id}>
                  <th scope="row">{p.name}<CutoutLine cutout={p.cutout} />{affected.has(p.id) && <Notes notes={[{ tone: 'affected', text: affectedPurchase(p) }]} />}</th>
                  <td>{p.link ? <WebLink href={p.link}>{p.item}</WebLink> : p.item}</td><td>{p.supplier}</td><td className="money">{p.quantity ? <small>{quantitySum(p.quantity)}</small> : $(p.price)}</td><td><Badge status={p.status} /></td>
                  <td className="whole">{p.ordered}</td><td>{p.leadTime}</td><td className="whole">{p.expected || (due && `due ${due}`)}</td><td className="whole">{p.delivered}</td>
                  <td>{quote && coveringQuote(project, quote)}</td>
                </tr>
              )
            })}
          </tbody>
        </Table>
      )}
      {materials.length > 0 && (
        <>
          <h3>Unit Prices</h3>
          <Table columns={['Material', 'For', 'Total area', 'Unit Price (per sq ft)']} money={['Total area', 'Unit Price (per sq ft)']}>
            <tbody>
              {materials.map((m) => <tr key={`${m.kind}:${m.material}`}><th scope="row">{m.material ?? NO_MATERIAL}</th><td>{titled(m.kind)}</td><td className="money">{area(m.squareFeet)}</td><td className="money">{$(m.unitPrice)}</td></tr>)}
            </tbody>
          </Table>
        </>
      )}
    </ListSection>
  )
}

// Every one, ended and marked ones too; the packet leaves this out if there are none.
export function WarrantyList({ project }: { project: ProjectDocument }) {
  const today = localDay(useToday())
  return (
    <ListSection screen="warranties">
      <Table columns={['For', 'Given by', 'Start', 'Length', 'Ends', 'Terms']}>
        <tbody>
          {sortedWarranties(project, today).map((w) => {
            const mark = warrantyMarkText(project, w)
            return (
              <tr key={w.id}>
                <th scope="row">{warrantyName(project, w)}{mark && <Notes notes={[{ tone: 'warning', text: mark }]} />}</th><td>{w.givenBy ?? warrantyGiver(project, w)}</td><td className="whole">{warrantyStart(project, w)}</td><td>{lengthText(w.length)}</td>
                <td className="whole">{warrantyEndText(project, w)}{isEnded(project, w, today) && <Notes notes={[ENDED]} />}</td><td className="terms">{w.terms}</td>
              </tr>
            )
          })}
        </tbody>
      </Table>
    </ListSection>
  )
}

export function PermitList({ project }: { project: ProjectDocument }) {
  const all = new Map(changes(project).map((c) => [c.id, c]))
  const suggestions = permitSuggestions(project)
  const recorded = permits(project)
  const scheduled = tasks(project)
  return (
    <ListSection screen="permits">
      <p>{PERMIT_REMINDER}</p>
      <h3>Suggested</h3>
      {!suggestions.length ? <None /> : (
        <Table columns={['Change', 'Permit', 'Decision']}>
          <tbody>
            {suggestions.map((s) => (
              <tr key={s.changeId}><th scope="row">{changeName(all.get(s.changeId)!)}</th><td>{titled(s.type)}</td><td><Badge status={s.decision ?? 'undecided'}>{PERMIT_DECISIONS[s.decision ?? 'undecided']}</Badge></td></tr>
            ))}
          </tbody>
        </Table>
      )}
      <h3>Recorded</h3>
      {!recorded.length && <None />}
      {recorded.map((p) => (
        <article key={p.id} className="permit">
          <h4>{permitName(p)}</h4>
          <Table className="details" columns={['Type', 'Number', 'Applied', 'Issued', 'Expires', 'Fee', 'Covers']} money={['Fee']}>
            <tbody>
              <tr>
                <td>{titled(p.type)}</td><td>{p.number}</td><td className="whole">{p.applied}</td><td className="whole">{p.issued}</td><td className="whole">{p.expires}</td><td className="money">{$(p.fee)}</td>
                <td><ul>{p.changeIds.map((id) => <li key={id}>{all.has(id) ? changeName(all.get(id)!) : `${id} (gone)`}</li>)}</ul></td>
              </tr>
            </tbody>
          </Table>
          <Table className="inspections" columns={['Inspection', 'Scheduled', 'Result', 'Notes']}>
            <tbody>
              {INSPECTIONS.map((kind) => {
                const t = scheduled.find((x) => x.id === inspectionTaskId(p.id, kind))
                const record = p.inspections?.[kind]
                return (
                  <tr key={kind}>
                    <th scope="row">{titled(kind)}</th><td className="whole">{t ? t.start : 'Task deleted'}</td><td><Badge status={record?.result ?? 'pending'} /></td><td>{record?.notes}</td>
                  </tr>
                )
              })}
            </tbody>
          </Table>
        </article>
      ))}
    </ListSection>
  )
}

export function BudgetList({ project }: { project: ProjectDocument }) {
  const { total, byChange, unlinked, quantities } = budget(project)
  const all = changes(project)
  const anyUnlinked = Object.values(unlinked).some(Boolean)
  const paid = payments(project)
  const targets = paymentTargets(project)
  const line = (name: ReactNode, l: CostLine, allowance?: number) => (
    <tr><th scope="row">{name}</th>{[allowance, l.expected, l.committed, l.actual, l.owed].map((c, i) => <td key={i} className="money">{$(c)}</td>)}</tr>
  )
  return (
    <ListSection screen="budget">
      <p>Contingency: {project.contingency !== undefined && `${project.contingency}%`}</p>
      {!all.length && !anyUnlinked ? <None /> : (
        <Table className="budget" columns={['Change', 'Allowance', 'Expected', 'Committed', 'Paid', 'Still owed']} money={['Allowance', 'Expected', 'Committed', 'Paid', 'Still owed']}>
          <tbody>
            {all.map((c) => <Fragment key={c.id}>{line(<>{changeName(c)}{quantities.has(c.id) && <small>{quantitySum(quantities.get(c.id)!)}</small>}</>, byChange.get(c.id)!, project.allowances?.[c.id])}</Fragment>)}
            {anyUnlinked && line(UNLINKED, unlinked)}
          </tbody>
          <tfoot>{line('Total', total)}</tfoot>
        </Table>
      )}
      <h3>Payments</h3>
      {!paid.length ? <None /> : (
        <Table className="payments" columns={['Date', 'Amount', 'Payee', 'For']} money={['Amount']}>
          <tbody>
            {paid.map((p) => <tr key={p.id}><td className="whole">{p.date}</td><td className="money">{$(p.amount)}</td><td>{p.payee}</td><td>{paidFor(targets, p.for)}</td></tr>)}
          </tbody>
        </Table>
      )}
    </ListSection>
  )
}

// Only what there is: the files themselves are opened on their own screen.
export function AttachmentList({ project }: { project: ProjectDocument }) {
  const { list, trouble } = useAttachments(project.id)
  return (
    <ListSection screen="attachments">
      {trouble ? <p>{trouble}</p> : !list ? <p>Loading…</p> : !list.length ? <None /> : (
        <Table columns={['Name', 'Added', 'Attached to']}>
          <tbody>
            {attachmentRows(project, list).map((a) => <tr key={a.id}><th scope="row">{a.name}</th><td className="whole">{addedOn(a)}</td><td>{a.gone ? <Notes notes={[{ tone: 'warning', text: a.to }]} /> : a.to}</td></tr>)}
          </tbody>
        </Table>
      )}
    </ListSection>
  )
}
