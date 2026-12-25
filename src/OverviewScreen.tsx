import type { ReactNode } from 'react'
import { budget } from './domain/budget.ts'
import { changes } from './domain/changes.ts'
import type { ProjectDocument } from './domain/project.ts'
import { STATUSES } from './domain/tasks.ts'
import { ATTENTION, writeFilters } from './filters.ts'
import { STEPS_TITLE, Steps } from './helpParts.tsx'
import { COMING_DAYS, attentionLines, comingUp, counts } from './overview.ts'
import { Link, SCREEN_TITLES, projectPath, type Screen } from './router.ts'
import { ScreenHeader, dollars, localDay, titled, useToday } from './useScreen.tsx'

// A `YYYY-MM-DD` date as it is read, e.g. "Jan 5, 2027".
const day = (date: string) => new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { dateStyle: 'medium', timeZone: 'UTC' })

// How the whole Project stands, only to read: what needs attention, then a card each for the Budget, Tasks, Purchases and
// Permits, then what is coming up. Everything links to the screen it comes from. Until the Project has a Change there is
// nothing to tell, so it shows how to go about one instead.
export function OverviewScreen({ project }: { project: ProjectDocument }) {
  const today = localDay(useToday())
  const lines = attentionLines(project)
  const coming = comingUp(project, today)
  const { tasks, purchases, inspections } = counts(project)
  const { total } = budget(project)
  const all = Object.values(tasks).reduce((sum, n) => sum + n, 0)
  const path = (screen: Screen, search = '') => projectPath(project.id, screen) + search
  const card = (screen: Screen, figures: [name: string, value: ReactNode, search?: string][], above?: ReactNode) => (
    <section aria-labelledby={`${screen}-card`}>
      <h2 id={`${screen}-card`}><Link href={path(screen)}>{SCREEN_TITLES[screen]}</Link></h2>
      {above}
      <dl>{figures.map(([name, value, search]) => <div key={name}><dt>{search ? <Link href={path(screen, search)}>{name}</Link> : name}</dt><dd>{value}</dd></div>)}</dl>
    </section>
  )

  if (!changes(project).length)
    return (
      <div className="editor">
        <ScreenHeader project={project} screen="overview" />
        <main className="tasks start">
          <h2>Start here</h2>
          <h3>{STEPS_TITLE}</h3>
          <Steps link={(to, name) => <Link href={to === 'projects' ? '/' : path(to)}>{name}</Link>} />
        </main>
      </div>
    )

  return (
    <div className="editor">
      <ScreenHeader project={project} screen="overview" />
      <main className="tasks overview">
        <section aria-labelledby="attention">
          <h2 id="attention">{ATTENTION}</h2>
          {!lines.length && <p>Nothing needs attention.</p>}
          {[true, false].map((serious) => {
            const listed = lines.filter((l) => l.serious === serious)
            return listed.length > 0 && (
              <ul key={String(serious)} aria-label={serious ? 'Serious' : 'Less serious'} className={serious ? 'serious' : 'minor'}>
                {listed.map((l, i) => (
                  <li key={i}><Link href={path(l.screen, l.search)}><b>{l.name}</b> <span>{l.text}</span> <small>{SCREEN_TITLES[l.screen]}</small></Link></li>
                ))}
              </ul>
            )
          })}
        </section>
        <div className="cards">
          {card('budget', [['Expected', dollars(total.expected)], ['Committed', dollars(total.committed)], ['Paid', dollars(total.actual)], ['Still owed', dollars(total.owed)]])}
          {card('tasks', STATUSES.map((s) => [titled(s), tasks[s], writeFilters({ status: s })]), (
            <>
              <p id="tasks-done">{tasks.done} of {all} done</p>
              <progress aria-labelledby="tasks-done" max={all || 1} value={tasks.done} />
            </>
          ))}
          {card('purchases', (['needed', 'ordered', 'delivered'] as const).map((s) => [titled(s), purchases[s]]))}
          {card('permits', (['passed', 'pending', 'failed'] as const).map((r) => [titled(r), inspections[r]]), <p>Inspections</p>)}
        </div>
        <section aria-labelledby="coming-up">
          <h2 id="coming-up">Coming up</h2>
          {!coming.length && <p>Nothing is overdue, starts or is expected in the next {COMING_DAYS} days.</p>}
          {[true, false].map((overdue) => {
            const listed = coming.filter((l) => l.overdue === overdue)
            return listed.length > 0 && (
              <ul key={String(overdue)} aria-label={overdue ? 'Overdue' : `Next ${COMING_DAYS} days`} className={overdue ? 'serious' : undefined}>
                {listed.map((l, i) => (
                  <li key={i}><Link href={path(l.screen, l.search)}><b>{l.name}</b> <span>{l.text} <time dateTime={l.date}>{day(l.date)}</time></span> <small>{SCREEN_TITLES[l.screen]}</small></Link></li>
                ))}
              </ul>
            )
          })}
        </section>
      </main>
    </div>
  )
}
