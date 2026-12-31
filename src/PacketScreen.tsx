import { Fragment, useEffect } from 'react'
import { budget } from './domain/budget.ts'
import { changes, drawnPlan, type PlanScreen } from './domain/changes.ts'
import { allElevations, belongsInPacket, type AnyElevation } from './domain/islandElevations.ts'
import { lengthReach, movedLengths } from './domain/lengths.ts'
import { drawnMeasurements, tapeReach } from './domain/measurements.ts'
import { printLayout } from './domain/print.ts'
import { projectOverhang, proposedPlan, type ProjectDocument } from './domain/project.ts'
import { tasks } from './domain/tasks.ts'
import { warranties } from './domain/warranties.ts'
import { timeline } from './domain/timeline.ts'
import { ElevationSheet } from './ElevationDrawing.tsx'
import { AttachmentList, BudgetList, ServedList, hasServedList, CabinetList, PermitList, PurchaseList, SelectionList, SubcontractorList, TaskList, WarrantyList } from './PacketLists.tsx'
import { ChangeList, Legend, PlanDrawing, ScaleLine } from './PlanDrawing.tsx'
import { SCREEN_TITLES, type Screen } from './router.ts'
import { TimelineDrawing } from './TimelineDrawing.tsx'
import { dollars, localDay, ScreenHeader, useToday } from './useScreen.tsx'

const PLANS: PlanScreen[] = ['existing', 'proposed', 'change-plan']
const LISTS = [
  { id: 'cabinets', List: CabinetList }, { id: 'tasks', List: TaskList }, { id: 'subcontractors', List: SubcontractorList }, { id: 'selections', List: SelectionList }, { id: 'purchases', List: PurchaseList }, { id: 'warranties', List: WarrantyList }, { id: 'permits', List: PermitList },
  { id: 'budget', List: BudgetList }, { id: 'attachments', List: AttachmentList },
] as const
const titles = (screens: Screen[]) => screens.map((id) => ({ id, title: SCREEN_TITLES[id] }))

// The Project Packet: the whole Project as it stands, only to read, on screen or printed.
export function PacketScreen({ project }: { project: ProjectDocument }) {
  // The Project loads after the browser has looked for the section an address names.
  useEffect(() => {
    document.getElementById(location.hash.slice(1))?.scrollIntoView()
  }, [])
  const today = useToday()
  const all = tasks(project)
  const dated = timeline(project, localDay(today))
  const hasTimeline = dated.phases.length > 0
  const { total } = budget(project)
  const plan = proposedPlan(project)
  const drawn = allElevations(plan)
  const belongs = (e: AnyElevation) => belongsInPacket(plan, e, projectOverhang(project))
  const [shown, bare] = [drawn.filter(belongs), drawn.filter((e) => !belongs(e))]
  const hasServed = hasServedList(project)
  const lists = LISTS.filter(({ id }) => id !== 'warranties' || warranties(project).length)
  const contents = [...titles(PLANS), ...shown.map((e) => ({ id: `elevation-${e.id}`, title: e.name })), { id: 'changes', title: 'Changes' }, ...(hasServed ? [{ id: 'hookups', title: 'Appliances and Fixtures' }] : []), ...lists.flatMap(({ id }) => [...titles([id]), ...(id === 'tasks' && hasTimeline ? [{ id: 'timeline', title: 'Timeline' }] : [])])]
  const figures = [
    ['Changes', changes(project).length],
    ['Tasks done', `${all.filter((t) => t.status === 'done').length} of ${all.length}`],
    ['Budget expected', dollars(total.expected)],
    ['Budget paid', dollars(total.actual)],
    ['Budget still owed', dollars(total.owed)],
  ]
  return (
    <div className="editor">
      <ScreenHeader project={project} screen="packet" />
      <main className="tasks packet">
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
              {contents.map(({ id, title }) => <li key={id}><a href={`#${id}`}>{title}</a></li>)}
            </ol>
            {bare.length > 0 && <p>Nothing on {bare.map((e) => e.name).join(', ')}</p>}
          </nav>
        </section>
        {PLANS.map((screen) => <PlanSection key={screen} project={project} screen={screen} />)}
        {shown.map((e) => <ElevationSheet key={e.id} project={project} which="proposed" elevation={e} all={drawn} today={today} />)}
        <div id="changes"><ChangeList project={project} /></div>
        {hasServed && <ServedList project={project} />}
        {lists.map(({ id, List }) => (
          <Fragment key={id}>
            <List project={project} />
            {id === 'tasks' && hasTimeline && (
              <section id="timeline" className="list-page landscape">
                <h2>Timeline</h2>
                <TimelineDrawing timeline={dated} />
              </section>
            )}
          </Fragment>
        ))}
      </main>
    </div>
  )
}

// One plan; on paper, a page of its own, turned as the plan printed alone is.
function PlanSection({ project, screen }: { project: ProjectDocument; screen: PlanScreen }) {
  const drawing = drawnPlan(project, screen)
  const measurements = drawnMeasurements(project, screen, drawing)
  const layout = printLayout(drawing.plan, drawing.marks, [...tapeReach(measurements), ...lengthReach(movedLengths(project, screen, drawing))])
  return (
    <section id={screen} className={`plan-page ${layout.orientation}`}>
      <h2>{SCREEN_TITLES[screen]}</h2>
      <ScaleLine layout={layout} />
      <Legend screen={screen} measured={measurements.length > 0} />
      <PlanDrawing project={project} screen={screen} />
    </section>
  )
}
