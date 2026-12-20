import { useEffect, useState } from 'react'
import { createProject, duplicateProject, renameProject, type ProjectDocument } from './domain/project.ts'
import { BlurInput } from './BlurInput.tsx'
import { newId } from './id.ts'
import { exportProject, importProject } from './domain/projectFile.ts'
import { deleteProject, loadProjects, saveProject } from './storage.ts'
import { BudgetScreen } from './BudgetScreen.tsx'
import { PermitScreen } from './PermitScreen.tsx'
import { PlanEditor } from './PlanEditor.tsx'
import { PurchaseScreen } from './PurchaseScreen.tsx'
import { SubcontractorScreen } from './SubcontractorScreen.tsx'
import { TaskScreen } from './TaskScreen.tsx'
import { Link, SCREEN_TITLES, navigate, parseRoute, projectPath, usePath } from './router.ts'

const APP = 'Kitchen Remodel'

// Loaded Projects first, then any this session touched (which are newer than the snapshot).
const mergeById = (loaded: ProjectDocument[], session: ProjectDocument[] | null) => [
  ...loaded.filter((p) => !session?.some((s) => s.id === p.id)),
  ...(session ?? []),
]

export default function App() {
  const route = parseRoute(usePath())
  const [projects, setProjects] = useState<ProjectDocument[] | null>(null)
  const [name, setName] = useState('')
  const [storageError, setStorageError] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)

  useEffect(() => {
    loadProjects()
      .then((loaded) => setProjects((ps) => mergeById(loaded, ps)))
      .catch((e) => {
        setStorageError(`Could not open saved Projects: ${e}`)
        setProjects((ps) => ps ?? [])
      })
  }, [])

  const redirectTo = route.name === 'redirect' ? route.to : null
  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true })
  }, [redirectTo])

  const project = route.name === 'project' ? projects?.find((p) => p.id === route.projectId) : undefined

  useEffect(() => {
    document.title =
      route.name === 'project'
        ? project
          ? `${project.name} — ${SCREEN_TITLES[route.screen]} · ${APP}`
          : `Project not found · ${APP}`
        : APP
  })

  // Every change to a Project is saved straight away.
  const save = (p: ProjectDocument) => {
    setProjects((ps) => [...(ps ?? []).filter((q) => q.id !== p.id), p])
    saveProject(p)
      .then(() => setStorageError(null))
      .catch((e) => setStorageError(`Not saved: ${e}`))
  }

  const remove = (id: string) => {
    setDeleting(null)
    setProjects((ps) => (ps ?? []).filter((q) => q.id !== id))
    deleteProject(id)
      .then(() => setStorageError(null))
      .catch((e) => setStorageError(`Not deleted: ${e}`))
  }

  // Downloads a Project document as a JSON file named after it.
  const download = (p: ProjectDocument) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([exportProject(p)], { type: 'application/json' }))
    a.download = `${p.name.replace(/[^\w -]+/g, '_')}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  // An imported Project is added alongside the others, never over one: it takes a new id if its own is taken.
  const upload = async (file: File) => {
    try {
      const p = importProject(await file.text())
      save(projects?.some((q) => q.id === p.id) ? { ...p, id: newId() } : p)
    } catch (e) {
      setStorageError(`Could not import ${file.name}: ${e instanceof Error ? e.message : e}`)
    }
  }

  const banner = storageError && (
    <p role="alert" className="error">
      {storageError}
    </p>
  )

  if (redirectTo) return null
  if (projects === null) return <p className="home">Loading…</p>

  if (route.name === 'project') {
    if (!project)
      return (
        <main className="home">
          <h1>Project not found</h1>
          <p>
            Projects are stored in this browser only. A bookmark opened on another device, or after clearing browser
            data, won't find them; use Export/Import to move a Project between browsers.
          </p>
          <Link href="/">← All Projects</Link>
        </main>
      )
    return (
      <>
        {banner}
        {route.screen === 'tasks' ? (
          <TaskScreen key={project.id} project={project} onChange={save} />
        ) : route.screen === 'purchases' ? (
          <PurchaseScreen key={project.id} project={project} onChange={save} />
        ) : route.screen === 'budget' ? (
          <BudgetScreen key={project.id} project={project} onChange={save} />
        ) : route.screen === 'permits' ? (
          <PermitScreen key={project.id} project={project} onChange={save} />
        ) : route.screen === 'subcontractors' ? (
          <SubcontractorScreen key={project.id} project={project} onChange={save} />
        ) : (
          <PlanEditor key={`${project.id}/${route.screen}`} project={project} screen={route.screen} onChange={save} />
        )}
      </>
    )
  }

  return (
    <main className="home">
      <h1>{APP}</h1>
      {banner}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!name.trim()) return
          const p = createProject(newId(), name.trim())
          save(p)
          navigate(projectPath(p.id))
        }}
      >
        <input aria-label="Project name" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} />
        <button>New Project</button>
      </form>
      <label className="import">
        Import a Project (JSON file){' '}
        <input type="file" accept="application/json,.json" onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so the same file can be chosen again
          if (file) upload(file)
        }} />
      </label>
      <ul>
        {projects.map((p) => (
          <li key={p.id}>
            <BlurInput label={`Name of ${p.name}`} value={p.name} onCommit={(v) => v && renameProject(p, v) !== p && save(renameProject(p, v))} />
            <Link href={projectPath(p.id)}>Open</Link>
            <button onClick={() => save(duplicateProject(p, newId(), `${p.name} (copy)`))}>Duplicate</button>
            <button onClick={() => download(p)}>Export</button>
            {deleting === p.id ? (
              <>
                <button className="danger" onClick={() => remove(p.id)}>Delete for good</button>
                <button onClick={() => setDeleting(null)}>Keep</button>
              </>
            ) : (
              <button className="danger" onClick={() => setDeleting(p.id)}>Delete</button>
            )}
          </li>
        ))}
      </ul>
    </main>
  )
}
