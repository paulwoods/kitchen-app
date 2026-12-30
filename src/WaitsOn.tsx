import { useRef, useState } from 'react'
import type { ProjectDocument } from './domain/project.ts'
import { PHASES, addWait, mayWaitOn, removeWait, tasksIn, type Task } from './domain/tasks.ts'
import type { TaskNamer } from './wording.ts'

// What a Task waits on, under its name on the Tasks screen: a button beside each to remove it, and Add, which opens to the
// other Tasks it could wait on, in Phase order.
export function WaitsOn({ project, task, on, named, run }: { project: ProjectDocument; task: Task; on: Task[]; named: TaskNamer; run: (cmd: (d: ProjectDocument) => ProjectDocument) => void }) {
  const [open, setOpen] = useState(false)
  const add = useRef<HTMLDetailsElement>(null)
  // The button pressed goes, so the focus moves to Add.
  const change = (cmd: (d: ProjectDocument) => ProjectDocument) => {
    run(cmd)
    add.current!.open = false
    add.current!.querySelector('summary')!.focus({ preventScroll: true })
  }
  const others = open ? mayWaitOn(project, task.id) : []
  return (
    <div className={`waits${on.length ? '' : ' none'}`}>
      <span>Waits on{!on.length && ' nothing'}</span>
      {on.map((t) => (
        <span key={t.id} className="wait">
          {named(t, task)}
          <button aria-label={`Stop ${task.name} waiting on ${named(t, task)}`} title="Stop waiting on it" onClick={() => change((d) => removeWait(d, task.id, t.id))}>×</button>
        </span>
      ))}
      <details ref={add} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary aria-label={`Add a Task for ${task.name} to wait on`}>Add</summary>
        {open && (
          <div className="choices" role="group" aria-label={`Tasks ${task.name} could wait on`}>
            {PHASES.flatMap((phase) => tasksIn(phase, others)).map((t) => (
              <button key={t.id} onClick={() => change((d) => addWait(d, task.id, t.id))}>{named(t, task)}</button>
            ))}
            {!others.length && <p className="hint">There is no other Task it could wait on.</p>}
          </div>
        )}
      </details>
    </div>
  )
}
