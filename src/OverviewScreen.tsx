import type { ReactNode } from 'react'
import { budget } from './domain/budget.ts'
import type { ProjectDocument } from './domain/project.ts'
import { STATUSES } from './domain/tasks.ts'
import { ATTENTION, writeFilters } from './filters.ts'
import { attentionLines, summary } from './overview.ts'
import { Link, SCREEN_TITLES, projectPath, type Screen } from './router.ts'
import { ScreenHeader, dollars, titled } from './useScreen.tsx'

// How the whole Project stands, only to read: what needs attention, then a card each for the Budget, Tasks, Purchases and
// Permits. Everything links to the screen it comes from.
export function OverviewScreen({ project }: { project: ProjectDocument }) {
  const lines = attentionLines(project)
  const { tasks, purchases, inspections } = summary(project)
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

  return (
    <div className="editor">
      <ScreenHeader project={project} screen="overview" />
      <main className="tasks overview">
        <section>
          <h2>{ATTENTION}</h2>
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
      </main>
    </div>
  )
}
