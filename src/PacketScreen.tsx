import { useEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import { budget } from './domain/budget.ts'
import { changes, drawnPlan, type PlanScreen } from './domain/changes.ts'
import { printLayout } from './domain/print.ts'
import type { ProjectDocument } from './domain/project.ts'
import { tasks } from './domain/tasks.ts'
import { Page } from './LeftBar.tsx'
import { BudgetList, CabinetList, PermitList, PurchaseList, SubcontractorList, TaskList } from './PacketLists.tsx'
import { ChangeList, Legend, PlanDrawing, ScaleLine } from './PlanDrawing.tsx'
import { SCREEN_TITLES, type Screen } from './router.ts'
import { dollars, ScreenHeader } from './useScreen.tsx'

const PLANS: PlanScreen[] = ['existing', 'proposed', 'change-plan']
const LISTS = [
  { id: 'cabinets', List: CabinetList }, { id: 'tasks', List: TaskList }, { id: 'subcontractors', List: SubcontractorList }, { id: 'purchases', List: PurchaseList }, { id: 'permits', List: PermitList },
  { id: 'budget', List: BudgetList },
] as const
const titles = (screens: Screen[]) => screens.map((id) => ({ id, title: SCREEN_TITLES[id] }))
const CONTENTS = [...titles(PLANS), { id: 'changes', title: 'Changes' }, ...titles(LISTS.map(({ id }) => id))]

// The Project Packet: the whole Project as it stands, only to read, on screen or printed.
export function PacketScreen({ project }: { project: ProjectDocument }) {
  // The Project loads after the browser has looked for the section an address names.
  useEffect(() => {
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  // Read again as it prints, in case the page was left open overnight.
  const [today, setToday] = useState(() => new Date())
  useEffect(() => {
    const before = () => flushSync(() => setToday(new Date()))
    window.addEventListener('beforeprint', before)
    return () => window.removeEventListener('beforeprint', before)
  }, [])
  const all = tasks(project)
  const { total } = budget(project)
  const figures = [
    ['Changes', changes(project).length],
    ['Tasks done', `${all.filter((t) => t.status === 'done').length} of ${all.length}`],
    ['Budget expected', dollars(total.expected)],
    ['Budget paid', dollars(total.actual)],
    ['Budget still owed', dollars(total.owed)],
  ]
  return (
    <div className="editor">
      <ScreenHeader project={project} screen="packet"><span className="gap" /></ScreenHeader>
      <Page className="tasks packet">
        <section className="cover">
          <p>Project Packet</p>
          <h2>{project.name}</h2>
          <p>{today.toLocaleDateString('en-US', { dateStyle: 'long' })}</p>
          <dl>
            {figures.map(([name, value]) => (
              <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <nav aria-label="Contents">
            <h3>Contents</h3>
            <ol>
              {CONTENTS.map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}
            </ol>
          </nav>
        </section>
        {PLANS.map((screen) => <PlanSection key={screen} project={project} screen={screen} />)}
        <div id="changes"><ChangeList project={project} /></div>
        {LISTS.map(({ id, List }) => <List key={id} project={project} />)}
      </Page>
    </div>
  )
}

// One plan; on paper, a page of its own, turned as the plan printed alone is.
function PlanSection({ project, screen }: { project: ProjectDocument; screen: PlanScreen }) {
  const layout = printLayout(drawnPlan(project, screen).plan)
  return (
    <section id={screen} className={`plan-page ${layout.orientation}`}>
      <h2>{SCREEN_TITLES[screen]}</h2>
      <ScaleLine layout={layout} />
      <Legend changePlan={screen === 'change-plan'} />
      <PlanDrawing project={project} screen={screen} />
    </section>
  )
}
