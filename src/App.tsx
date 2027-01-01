import { createElement, useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from 'react'
import type { PlanScreen } from './domain/changes.ts'
import { createProject, duplicateProject, renameProject, type ProjectDocument } from './domain/project.ts'
import { newId } from './id.ts'
import type { Attachment } from './domain/attachments.ts'
import { exportProject, importProject, type FileAttachment } from './domain/projectFile.ts'
import { deleteProject, isTaken, loadProjects, onSaveTrouble, saveProject, saveTrouble } from './storage.ts'
import { fetchAttachments, forgetAttachments, importAttachments, isAdding, whenAdded } from './attachmentStore.ts'
import { AttachmentScreen } from './AttachmentScreen.tsx'
import { BudgetScreen } from './BudgetScreen.tsx'
import { CabinetScreen } from './CabinetScreen.tsx'
import { ComparisonScreen } from './ComparisonScreen.tsx'
import { ElevationScreen } from './ElevationScreen.tsx'
import { download } from './download.ts'
import { ExportDialog } from './ExportDialog.tsx'
import { HelpScreen } from './HelpScreen.tsx'
import { helpTitle } from './HelpSections.tsx'
import { ModelScreen } from './ModelScreen.tsx'
import { forgetModelView } from './modelView.ts'
import { OverviewScreen } from './OverviewScreen.tsx'
import { PacketScreen } from './PacketScreen.tsx'
import { PermitScreen } from './PermitScreen.tsx'
import { PlanEditor } from './PlanEditor.tsx'
import { PurchaseScreen } from './PurchaseScreen.tsx'
import { Page, Shell } from './Sidebar.tsx'
import { SelectionScreen } from './SelectionScreen.tsx'
import { SubcontractorScreen } from './SubcontractorScreen.tsx'
import { TaskScreen } from './TaskScreen.tsx'
import { WarrantyScreen } from './WarrantyScreen.tsx'
import { Link, SCREEN_TITLES, comparisonPath, navigate, parseRoute, projectPath, usePath, type Screen } from './router.ts'

const APP = 'Kitchen Remodel'

// Every screen that isn't a Plan's.
const PAGES: Record<Exclude<Screen, PlanScreen>, ComponentType<{ project: ProjectDocument; onChange: (p: ProjectDocument) => void }>> = {
  overview: OverviewScreen, elevations: ElevationScreen, '3d-model': ModelScreen, cabinets: CabinetScreen, tasks: TaskScreen, subcontractors: SubcontractorScreen, selections: SelectionScreen, purchases: PurchaseScreen, warranties: WarrantyScreen, permits: PermitScreen, attachments: AttachmentScreen, budget: BudgetScreen, packet: PacketScreen,
}
const isPage = (s: Screen): s is keyof typeof PAGES => s in PAGES

// Loaded Projects first, then any this session touched (which are newer than the snapshot).
const mergeById = (loaded: ProjectDocument[], session: ProjectDocument[] | null) => [
  ...loaded.filter((p) => !session?.some((s) => s.id === p.id)),
  ...(session ?? []),
]

export default function App() {
  const path = usePath()
  const route = parseRoute(path)
  const [projects, setProjects] = useState<ProjectDocument[] | null>(null)
  const [name, setName] = useState('')
  const [storageError, setStorageError] = useState<string | null>(null)
  const [exported, setExported] = useState<string | null>(null) // what the last export may have left out
  const [exporting, setExporting] = useState<{ project: ProjectDocument; attachments: Attachment[] } | null>(null) // being asked about
  const [importing, setImporting] = useState<string | null>(null) // how far an Import is
  const [importError, setImportError] = useState<string | null>(null)
  const trouble = useSyncExternalStore(onSaveTrouble, saveTrouble)
  const [deleting, setDeleting] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [ticked, setTicked] = useState<string[]>([]) // the Projects to compare, in the order they were ticked
  const renameButton = useRef<HTMLButtonElement>(null) // of the Project being renamed

  useEffect(() => {
    loadProjects()
      .then((loaded) => setProjects((ps) => mergeById(loaded, ps)))
      .catch((e) => {
        setStorageError(`Could not open saved Projects: ${e}`)
        setProjects((ps) => ps ?? [])
      })
  }, [])

  useEffect(() => () => { setRenaming(null); setExporting(null) }, [route.name]) // leaving the list ends a rename, and an export

  // Closing the page would lose the Attachments an Import has yet to add, so the browser asks first.
  useEffect(() => {
    if (!importing) return
    const ask = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [importing])

  const redirectTo = route.name === 'redirect' ? route.to : null
  useEffect(() => {
    if (redirectTo) navigate(redirectTo, { replace: true })
  }, [redirectTo])

  const project = route.name === 'project' ? projects?.find((p) => p.id === route.projectId) : undefined
  const [first, second] = route.name === 'compare' ? route.projectIds.map((id) => projects?.find((p) => p.id === id)) : []

  useEffect(() => {
    document.title =
      route.name === 'project'
        ? project
          ? `${project.name} — ${SCREEN_TITLES[route.screen]} · ${APP}`
          : `Project not found · ${APP}`
        : route.name === 'compare'
          ? first && second
            ? `${first.name} and ${second.name} — Comparison · ${APP}`
            : `Project not found · ${APP}`
          : route.name === 'help'
            ? `${route.section ? `${helpTitle(route.section)} · ` : ''}Help · ${APP}`
            : APP
  })

  // Every change to a Project is saved straight away. It keeps its place in the list, so a click that ends a rename lands where it was aimed.
  // `copyOf` is the Project a new one is a duplicate of.
  const save = (p: ProjectDocument, copyOf?: string) => {
    setProjects((ps) => ps?.some((q) => q.id === p.id) ? ps.map((q) => (q.id === p.id ? p : q)) : [...(ps ?? []), p])
    saveProject(p, copyOf)
  }

  const remove = (id: string) => {
    setDeleting(null)
    setProjects((ps) => (ps ?? []).filter((q) => q.id !== id))
    setTicked((ids) => ids.filter((t) => t !== id))
    deleteProject(id)
    forgetAttachments(id)
  }

  // Downloads a Project as a JSON file named after it. Throws if that is too large for the browser to build.
  const downloadProject = (p: ProjectDocument, attachments?: FileAttachment[]) => download(new Blob([exportProject(p, attachments)], { type: 'application/json' }), p.name, '.json')

  // Exports a Project, asking first whether to include its Attachments if it has any. With the server out of reach there is
  // no telling, so it goes without them and says so.
  const startExport = async (p: ProjectDocument) => {
    setExported(null)
    try {
      if (saveTrouble()?.reload === false) throw new Error('retrying') // it would wait until a new Project is saved
      if (isAdding(p.id)) {
        setExported(`Waiting for the Attachments still being added to ${p.name}, to export it…`)
        await whenAdded()
        setExported(null)
      }
      const attachments = await fetchAttachments(p.id)
      if (attachments.length) return setExporting({ project: p, attachments })
    } catch {
      setExported(`${p.name} was exported. If it has Attachments, they aren't in the file.`)
    }
    downloadProject(p)
  }

  // An imported Project is added alongside the others, never over one: it takes a new id if its own is taken. Its
  // Attachments are added once it is saved.
  const upload = async (file: File) => {
    setImportError(null)
    setImporting(`Importing ${file.name}…`)
    try {
      const { project, attachments, damaged } = importProject(await file.text())
      const p = isTaken(project.id) ? { ...project, id: newId() } : project
      forgetModelView(p.id) // a Project of the same id may have been deleted here
      save(p)
      const missing = damaged.map((name) => `${name} (it is damaged)`)
      if (attachments.length) missing.push(...await importAttachments(p.id, attachments, (n) => setImporting(`Importing ${p.name}: adding Attachment ${n} of ${attachments.length}. Keep this page open until they are all added.`)))
      if (missing.length) setImportError(`${p.name} was imported without ${missing.length === 1 ? 'this Attachment' : `these ${missing.length} Attachments`}: ${missing.join(', ')}.`)
    } catch (e) {
      setImportError(`Could not import ${file.name}: ${e instanceof Error ? e.message : e}`)
    }
    setImporting(null)
  }

  const banner = (importError || storageError || trouble) && (
    <p role="alert" className="error">
      {[trouble?.message, importError ?? (trouble ? null : storageError)].filter(Boolean).join(' ')} {trouble?.reload && <button onClick={() => location.reload()}>Reload</button>}
    </p>
  )

  const notFound = (why: string) => (
    <Shell missing>
      {banner}
      <Page title="Project not found">
        <p>{why}</p>
        <p><Link href="/">All Projects</Link></p>
      </Page>
    </Shell>
  )

  if (redirectTo) return null
  if (route.name === 'help') return <Shell><HelpScreen key={path} section={route.section} /></Shell>
  if (projects === null) return <Shell><Page><p>Loading…</p></Page></Shell>

  if (route.name === 'project') {
    if (!project) return notFound('This Project has been deleted, or the link is wrong.')
    const { screen } = route
    return (
      <Shell>
        {banner}
        {isPage(screen) ? (
          createElement(PAGES[screen], { key: project.id, project, onChange: (p) => save(p) })
        ) : (
          <PlanEditor key={`${project.id}/${screen}`} project={project} screen={screen} onChange={save} />
        )}
      </Shell>
    )
  }

  if (route.name === 'compare') {
    if (!first || !second) return notFound('A Project in this Comparison has been deleted, or the link is wrong.')
    return (
      <Shell>
        {banner}
        <ComparisonScreen projects={[first, second]} />
      </Shell>
    )
  }

  const actions = (
    <>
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
        <button className="primary">New Project</button>
      </form>
      <label className="import">
        Import JSON…
        <input type="file" accept="application/json,.json" disabled={!!importing} onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // so the same file can be chosen again
          if (file) upload(file)
        }} />
      </label>
    </>
  )

  return (
    <Shell>
      {banner}
      <Page title={APP} actions={actions}>
        {importing && <p role="status" className="notice">{importing}</p>}
        {exported && <p role="status" className="notice">{exported}</p>}
        {exporting && <ExportDialog {...exporting} onDownload={(attachments) => downloadProject(exporting.project, attachments)} onClose={() => setExporting(null)} />}
        {!projects.length ? <p className="hint">{storageError ? 'No Projects to show.' : 'No Projects yet: type a name above and press New Project.'}</p> : (
          <section className="few-columns">
            <p className="hint">Delete asks once more before it removes a Project.</p>
            <p className="hint">
              Tick two Projects to compare their Budgets. The first you tick goes on the left.{' '}
              <button disabled={ticked.length !== 2} onClick={() => navigate(comparisonPath(ticked[0], ticked[1]))}>Compare</button>
            </p>
            <table className="purchases quiet project-table" aria-label="Projects">
              <thead>
                <tr><td className="pick" /><th>Project</th><th className="actions">Actions</th></tr>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id}>
                    <td className="pick">
                      <input
                        type="checkbox"
                        aria-label={`Compare ${p.name}`}
                        checked={ticked.includes(p.id)}
                        onChange={(e) => setTicked(e.target.checked ? [...ticked, p.id] : ticked.filter((t) => t !== p.id))}
                      />
                    </td>
                    <th scope="row">
                      {renaming === p.id ? (
                        <input
                          autoFocus
                          aria-label={`Name of ${p.name}`}
                          defaultValue={p.name}
                          onFocus={(e) => e.target.select()}
                          onBlur={(e) => {
                            const renamed = e.target.value === p.name ? p : renameProject(p, e.target.value)
                            if (renamed !== p) save(renamed)
                            setRenaming(null)
                          }}
                          onKeyDown={(e) => {
                            if (e.key !== 'Enter' && e.key !== 'Escape') return
                            e.preventDefault() // or Enter would press the button too
                            if (e.key === 'Escape') e.currentTarget.value = p.name
                            renameButton.current?.focus() // which leaves the field, and so saves it
                          }}
                        />
                      ) : <Link href={projectPath(p.id)}>{p.name}</Link>}
                    </th>
                    <td className="actions">
                      {deleting === p.id ? (
                        <>
                          <button className="confirm" onClick={() => remove(p.id)}>Delete for good</button>{' '}
                          <button onClick={() => setDeleting(null)}>Keep</button>
                        </>
                      ) : (
                        <>
                          <button ref={renaming === p.id ? renameButton : undefined} onClick={() => setRenaming(p.id)}>Rename</button>{' '}
                          <button onClick={() => save(duplicateProject(p, newId(), `${p.name} (copy)`), p.id)}>Duplicate</button>{' '}
                          <button disabled={!!importing} onClick={() => startExport(p)}>Export</button>{' '}
                          <button className="danger" onClick={() => setDeleting(p.id)}>Delete</button>
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
      </Page>
    </Shell>
  )
}
