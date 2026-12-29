import { ElevationSheet } from './ElevationDrawing.tsx'
import { elevationLettering } from './domain/elevationLettering.ts'
import { allElevations, drawingOf, findElevation, isOfGroup, sameElevation, type AnyElevation } from './domain/islandElevations.ts'
import { elevationLayout } from './domain/print.ts'
import { proposedPlan, type PlanName, type ProjectDocument } from './domain/project.ts'
import { elevationPath, Link, navigate, projectPath, SCREEN_TITLES, useSearch } from './router.ts'
import { ScreenHeader, useToday } from './useScreen.tsx'

// One side of one Wall or Island Group at a time, face-on, only to read. What there is to choose from and what each shows is
// worked out in domain/elevations.ts and domain/islandElevations.ts. The address keeps the plan and the Elevation, so both can be bookmarked and Back undoes a choice.
export function ElevationScreen({ project }: { project: ProjectDocument }) {
  const search = new URLSearchParams(useSearch())
  const which: PlanName = search.get('plan') === 'existing' ? 'existing' : 'proposed'
  const wanted = search.get('elevation')
  const planOf = (name: PlanName) => (name === 'existing' ? project.existingPlan : proposedPlan(project))
  const plan = planOf(which)
  const all = allElevations(plan)
  const found = findElevation(all, wanted)
  // One that is gone gives way to another on its Wall or Island Group, if there is one.
  const shown: AnyElevation | undefined = found ?? all.find((e) => (isOfGroup(e) ? e.itemIds : [e.wallId]).some((id) => wanted?.startsWith(`${id}.`))) ?? all[0]
  const today = useToday()
  const toPlan = <Link href={projectPath(project.id, which)}>{SCREEN_TITLES[which]}</Link>
  const spaces = [...new Set(all.map((e) => e.spaceId))]
  const options = (some: AnyElevation[]) => some.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)

  return (
    <div className="editor">
      <ScreenHeader project={project} screen="elevations" printTitle="The Elevation you see" />
      {shown && <style>{`@page { size: letter ${elevationLayout(elevationLettering(drawingOf(plan, shown))).orientation} }`}</style>}
      <main className="elevations">
        <div className="filters">
          <label>
            Plan
            <select value={which} onChange={(e) => {
              const name = e.target.value as PlanName
              navigate(elevationPath(project.id, name, (shown && sameElevation(allElevations(planOf(name)), shown))?.id)) // the same one, if it is there too
            }}>
              {(['existing', 'proposed'] as const).map((p) => <option key={p} value={p}>{SCREEN_TITLES[p]}</option>)}
            </select>
          </label>
          {shown && (
            <label>
              Elevation
              <select value={shown.id} onChange={(e) => navigate(elevationPath(project.id, which, e.target.value))}>
                {spaces.map((id) => {
                  const its = all.filter((e) => e.spaceId === id)
                  return id === undefined ? options(its) : <optgroup key={id} label={its[0].space}>{options(its)}</optgroup>
                })}
              </select>
            </label>
          )}
        </div>
        {!shown ? <p>There are no Elevations to show yet: draw the Walls of your kitchen on the {toPlan} first.</p> : (
          <>
            {wanted && !found && <p role="status">The Elevation you asked for is not on the {SCREEN_TITLES[which]}. This is {shown.name}.</p>}
            <ElevationSheet project={project} which={which} elevation={shown} all={all} today={today} />
          </>
        )}
      </main>
    </div>
  )
}
