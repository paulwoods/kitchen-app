import { ElevationDrawing, KeyPlan } from './ElevationDrawing.tsx'
import { elevationDrawing, elevations, type Elevation } from './domain/elevations.ts'
import { proposedPlan, type PlanName, type ProjectDocument } from './domain/project.ts'
import { elevationPath, Link, navigate, projectPath, SCREEN_TITLES, useSearch } from './router.ts'
import { ScreenHeader, useToday } from './useScreen.tsx'

// One side of one Wall at a time, face-on, only to read. What there is to choose from and what each shows is worked out in
// domain/elevations.ts. The address keeps the plan and the Elevation, so both can be bookmarked and Back undoes a choice.
export function ElevationScreen({ project }: { project: ProjectDocument }) {
  const search = new URLSearchParams(useSearch())
  const which: PlanName = search.get('plan') === 'existing' ? 'existing' : 'proposed'
  const wanted = search.get('elevation')
  const planOf = (name: PlanName) => (name === 'existing' ? project.existingPlan : proposedPlan(project))
  const plan = planOf(which)
  const all = elevations(plan)
  const found = all.find((e) => e.id === wanted)
  // One that is gone gives way to another on its Wall, if there is one.
  const shown: Elevation | undefined = found ?? all.find((e) => wanted?.startsWith(`${e.wallId}.`)) ?? all[0]
  const today = useToday()
  const toPlan = <Link href={projectPath(project.id, which)}>{SCREEN_TITLES[which]}</Link>
  const note = shown && elevationDrawing(plan, shown).note
  const spaces = [...new Set(all.map((e) => e.spaceId))]
  const options = (some: Elevation[]) => some.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)

  return (
    <div className="editor">
      <ScreenHeader project={project} screen="elevations" printTitle="The Elevation you see" />
      <style>{'@page { size: letter landscape }'}</style>
      <main className="elevations">
        <div className="filters">
          <label>
            Plan
            <select value={which} onChange={(e) => {
              const name = e.target.value as PlanName
              navigate(elevationPath(project.id, name, elevations(planOf(name)).find((o) => o.id === shown?.id)?.id)) // the same one, if it is there too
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
            <h2>{shown.name}</h2>
            <p>{SCREEN_TITLES[which]}, {today.toLocaleDateString('en-US', { dateStyle: 'long' })}</p>
            {note && <p className="hint">{note}. Measure it on the {toPlan}.</p>}
            <div className="elevation-sheet">
              <ElevationDrawing plan={plan} elevation={shown} />
              <KeyPlan plan={plan} all={all} shown={shown} hrefOf={(e) => elevationPath(project.id, which, e.id)} />
            </div>
          </>
        )}
      </main>
    </div>
  )
}
