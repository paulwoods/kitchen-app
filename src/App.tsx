import { useEffect, useState } from 'react'
import { createProject, type ProjectDocument } from './domain/project.ts'
import { newId } from './id.ts'
import { loadProjects, saveProject } from './storage.ts'
import { PlanEditor } from './PlanEditor.tsx'

// Loaded Projects first, then any this session touched (which are newer than the snapshot).
const mergeById = (loaded: ProjectDocument[], session: ProjectDocument[] | null) => [
  ...loaded.filter((p) => !session?.some((s) => s.id === p.id)),
  ...(session ?? []),
]

export default function App() {
  const [projects, setProjects] = useState<ProjectDocument[] | null>(null)
  const [project, setProject] = useState<ProjectDocument | null>(null)
  const [name, setName] = useState('')
  const [storageError, setStorageError] = useState<string | null>(null)

  useEffect(() => {
    loadProjects()
      .then((loaded) => setProjects((ps) => mergeById(loaded, ps)))
      .catch((e) => {
        setStorageError(`Could not open saved Projects: ${e}`)
        setProjects((ps) => ps ?? [])
      })
  }, [])

  // Autosave every change to the open Project.
  useEffect(() => {
    if (!project) return
    saveProject(project)
      .then(() => setStorageError(null))
      .catch((e) => setStorageError(`Not saved: ${e}`))
  }, [project])

  const banner = storageError && (
    <p role="alert" className="error">
      {storageError}
    </p>
  )

  if (project)
    return (
      <>
        {banner}
        <PlanEditor
          project={project}
          onChange={setProject}
          onClose={() => {
            setProjects((ps) => [...(ps ?? []).filter((p) => p.id !== project.id), project])
            setProject(null)
          }}
        />
      </>
    )

  return (
    <main className="home">
      <h1>Kitchen Remodel</h1>
      {banner}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) setProject(createProject(newId(), name.trim()))
        }}
      >
        <input aria-label="Project name" placeholder="Project name" value={name} onChange={(e) => setName(e.target.value)} />
        <button>New Project</button>
      </form>
      {projects === null ? (
        <p>Loading…</p>
      ) : (
        <ul>
          {projects.map((p) => (
            <li key={p.id}>
              <button className="link" onClick={() => setProject(p)}>
                {p.name}
              </button>
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}
