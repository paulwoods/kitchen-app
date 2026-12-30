import type { CSSProperties, FocusEvent, ReactNode } from 'react'
import type { Task } from './domain/tasks.ts'
import type { Timeline } from './domain/timeline.ts'
import { titled } from './useScreen.tsx'

const words = (date: string, style: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { ...style, timeZone: 'UTC' })
const result = (t: Task) => t.inspection && `Result: ${t.inspection.result}`
// What a bar tells whoever can't see it, e.g. "Remove Wall, 2027-01-01 to 2027-01-02, Done".
const told = (t: Task) => [t.name, [...new Set([t.start, t.end])].filter(Boolean).join(' to '), titled(t.status), result(t)].filter(Boolean).join(', ')
// Scrolls a bar reached by keyboard out from under the names. One being clicked stays where it is.
const reveal = ({ currentTarget: bar }: FocusEvent) => bar.matches(':focus-visible') && bar.scrollIntoView({ inline: 'center', block: 'nearest' })
const WEEKS_NAMED = 12 // as many as have room for their dates across a page
const HEADINGS = 2 // the weeks' dates, then Today
const UNDATED_COLUMNS = 4 // on paper, as in index.css

// The Timeline, on screen, printed and in the Project Packet: a row for each dated Task under its Phase, then one for each
// Purchase expected, and the Tasks with no dates below. Only to read; `onPick` makes each bar a button. On paper each
// row is one line, no taller than lets them all fit a page: index.css divides the page by `--lines`.
export function TimelineDrawing({ timeline: { from, to, days: total, weeks, today, phases, deliveries, undated }, onPick }: { timeline: Timeline; onPick?: (id: string) => void }) {
  const across = (days: number) => `${(days / total) * 100}%`
  const every = Math.ceil(weeks.length / WEEKS_NAMED)
  const rows: ReactNode[] = []
  const row = (key: string, name: ReactNode, status?: ReactNode, mark?: ReactNode) => {
    const gridRow = HEADINGS + rows.length + 1
    const group = status === undefined
    rows.push(
      <div key={key} className={group ? 'group' : undefined}>
        <div className="name" style={{ gridRow }}>{group ? <b>{name}</b> : <><span>{name}</span><span className="status">{status}</span></>}</div>
        <div className="track" style={{ gridRow }}>{mark}</div>
      </div>,
    )
  }
  for (const { phase, bars } of phases) {
    row(phase, titled(phase))
    for (const { task: t, at, days } of bars) {
      const bar = {
        className: `pick bar ${t.status.replace(' ', '-')}${t.inspection ? ' inspection' : ''}`,
        style: { left: across(at), width: across(days) }, title: told(t), 'aria-label': told(t),
      }
      row(t.id, t.name, <>{titled(t.status)}{t.inspection && <small> {result(t)}</small>}</>, onPick ? <button {...bar} onClick={() => onPick(t.id)} onFocus={reveal} /> : <span role="img" {...bar} />)
    }
  }
  if (deliveries.length) row('deliveries', 'Purchases expected')
  for (const { purchase: p, date, at } of deliveries) {
    const label = `${p.name}, expected ${date}, ${titled(p.status)}`
    row(p.id, p.name, titled(p.status), <span role="img" className="delivery" aria-label={label} title={label} style={{ left: across(at + 0.5) }} />)
  }
  const lines = HEADINGS + rows.length + (undated.length && 2 + Math.ceil(undated.length / UNDATED_COLUMNS))

  return (
    <div className="timeline" style={{ '--lines': lines, '--days': total } as CSSProperties}>
      {!phases.length ? <p>None of these Tasks has a date yet. Give one a Start or an End to see it on the Timeline.</p> : (
        <>
          <p>{words(from, { dateStyle: 'long' })} to {words(to, { dateStyle: 'long' })}</p>
          <div className="table-scroll">
            <div className="chart">
              <div className="weeks" style={{ gridRow: `1 / span ${HEADINGS + rows.length}` }}>
                {weeks.map(({ date, at }, i) => (
                  <span key={date} className={i % every || i + every > weeks.length ? 'week unnamed' : 'week'} style={{ left: across(at) }}>{words(date, { month: 'short', day: 'numeric' })}</span>
                ))}
                {today !== undefined && <span className={today > total / 2 ? 'today late' : 'today'} style={{ left: across(today + 0.5) }}><b>Today</b></span>}
              </div>
              {rows}
            </div>
          </div>
        </>
      )}
      {undated.length > 0 && (
        <>
          <p id="undated"><b>No dates</b></p>
          <ul aria-labelledby="undated">{undated.map((t) => <li key={t.id}>{t.name} <small>{titled(t.status)}</small></li>)}</ul>
        </>
      )}
    </div>
  )
}
