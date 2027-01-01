// How the 3D Model was left, kept in this browser for each Project apart. It is no part of the Project.
type Place = { x: number; y: number; z: number }
// Where the camera is and the place it looks at, as modelScene.ts has them.
export type Camera = { position: Place; target: Place }
export type ModelView = { camera?: Camera; appliances: boolean; lights: boolean; hideWalls: boolean } // no camera: the model is fitted

const KEY = 'kitchen-app.model.'
const isPlace = (p?: Partial<Place>) => [p?.x, p?.y, p?.z].every(Number.isFinite)

export function readModelView(projectId: string): ModelView {
  let kept: Partial<ModelView> | null = null
  try {
    kept = JSON.parse(localStorage.getItem(KEY + projectId) ?? 'null')
  } catch { /* unavailable, or damaged: nothing was kept */ }
  const { camera } = kept ?? {}
  return {
    ...(isPlace(camera?.position) && isPlace(camera?.target) && { camera }),
    appliances: kept?.appliances !== false,
    lights: kept?.lights !== false,
    hideWalls: kept?.hideWalls === true,
  }
}

// Keeps what changed, leaving the rest. A camera of `undefined` is forgotten.
export function keepModelView(projectId: string, change: Partial<ModelView>) {
  try {
    localStorage.setItem(KEY + projectId, JSON.stringify({ ...readModelView(projectId), ...change }))
  } catch { /* unavailable: it lasts until the page is left */ }
}

export function forgetModelView(projectId: string) {
  try {
    localStorage.removeItem(KEY + projectId)
  } catch { /* unavailable: nothing was kept */ }
}
