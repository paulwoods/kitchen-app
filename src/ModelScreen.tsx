import { useEffect, useRef, useState } from 'react'
import { BlurInput } from './BlurInput.tsx'
import { download } from './download.ts'
import { formatLength, parseLength } from './domain/length.ts'
import { ceilingNote, itemLine, modelSolids } from './domain/model.ts'
import { proposedPlan, type ProjectDocument } from './domain/project.ts'
import type { ModelScene, View } from './modelScene.ts'
import { keepModelView, readModelView } from './modelView.ts'
import { Link, SCREEN_TITLES, projectPath } from './router.ts'
import { ScreenHeader } from './useScreen.tsx'

// The Proposed Plan in three dimensions, only to look at. What it draws is worked out in domain/model.ts, and drawn by
// modelScene.ts, which is loaded, and three.js with it, only once this opens.
export function ModelScreen({ project }: { project: ProjectDocument }) {
  const plan = proposedPlan(project)
  const holder = useRef<HTMLDivElement>(null)
  const scene = useRef<ModelScene>(null)
  const [status, setStatus] = useState<'loading' | 'shown' | 'no 3D' | 'not loaded'>('loading')
  const [view, setView] = useState<View>()
  const [picked, setPicked] = useState<string>()
  const [{ appliances, lights, hideWalls }, setShown] = useState(() => readModelView(project.id))
  const [notSaved, setNotSaved] = useState(false)
  const { id } = project
  const empty = !modelSolids(plan).length

  useEffect(() => {
    if (empty) return
    let left = false
    import('./modelScene.ts').then(({ showModel }) => {
      if (left) return
      scene.current = showModel(holder.current!, plan, SCREEN_TITLES['3d-model'], setView, setPicked, readModelView(id).camera, (camera) => keepModelView(id, { camera }))
      setStatus(scene.current ? 'shown' : 'no 3D')
    }, () => left || setStatus('not loaded'))
    return () => {
      left = true
      scene.current?.dispose()
      scene.current = null
    }
  }, [id, plan, empty])
  useEffect(() => scene.current?.show('appliances', appliances), [appliances, status])
  useEffect(() => scene.current?.show('lights', lights), [lights, status])
  useEffect(() => scene.current?.show('walls', !hideWalls), [hideWalls, status])

  // Turns the camera as typed. What can't be used, or changes nothing, is refused, so the box shows where the camera is.
  const turn = (change: Partial<View> | null) => {
    const now = change && scene.current?.turn(change)
    if (!now || (view && now.facing === view.facing && now.down === view.down && now.away === view.away)) return false
  }
  const tick = (change: Partial<Record<'appliances' | 'lights' | 'hideWalls', boolean>>) => {
    setShown((shown) => ({ ...shown, ...change }))
    keepModelView(id, change)
  }
  const saveImage = async () => {
    const image = await scene.current?.image().catch(() => null)
    setNotSaved(!image)
    if (image) download(image, project.name, ' 3D Model.png')
  }
  const toPlan = <Link href={projectPath(project.id, 'proposed')}>{SCREEN_TITLES.proposed}</Link>
  const note = ceilingNote(plan)

  return (
    <div className="editor">
      <ScreenHeader project={project} screen="3d-model" printTitle="The model as you see it, on one page">
        {status === 'shown' && <button onClick={() => scene.current?.reset()}>Reset view</button>}
        {status === 'shown' && <button onClick={saveImage}>Save image</button>}
      </ScreenHeader>
      <style>{'@page { size: letter landscape }'}</style>
      <main className="model">
        {empty && <p>There is nothing to show yet: draw your kitchen on the {toPlan} first.</p>}
        {status === 'no 3D' && <p>This browser can't show 3D pictures. Try another browser, or another device. Your plans are not affected: see the {toPlan}.</p>}
        {status === 'not loaded' && <p>The 3D Model could not be loaded. Check your connection, then reload the page.</p>}
        {!empty && status === 'loading' && <p>Loading…</p>}
        {notSaved && <p role="alert" className="error">The image could not be made. Reload the page, then try again.</p>}
        {view && (
          <div className="filters">
            <label>Facing (°) <BlurInput type="number" step="any" required label="Facing (°)" value={String(view.facing)} onCommit={(v) => turn({ facing: Number(v) })} /></label>
            <label>Down (°) <BlurInput type="number" step="any" required label="Down (°)" value={String(view.down)} onCommit={(v) => turn({ down: Number(v) })} /></label>
            <label>Away <BlurInput required label="Away" value={formatLength(view.away)} onCommit={(v) => {
              const away = parseLength(v ?? '')
              return turn(away === null ? null : { away })
            }} /></label>
            <label><input type="checkbox" checked={appliances} onChange={(e) => tick({ appliances: e.target.checked })} /> Appliances</label>
            <label><input type="checkbox" checked={lights} onChange={(e) => tick({ lights: e.target.checked })} /> Lights</label>
            <label><input type="checkbox" checked={hideWalls} onChange={(e) => tick({ hideWalls: e.target.checked })} /> Hide walls</label>
          </div>
        )}
        {status === 'shown' && note && <p className="hint">{note}. Measure it on the {toPlan}.</p>}
        {status === 'shown' && <p className="hint" role="status">{(picked && itemLine(plan, picked)) || 'Click a door to open it, or any item for its size.'}</p>}
        <div className="model-view" ref={holder} hidden={empty || status === 'no 3D' || status === 'not loaded'} />
      </main>
    </div>
  )
}
