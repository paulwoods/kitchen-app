import {
  AmbientLight,
  BoxGeometry,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshLambertMaterial,
  PerspectiveCamera,
  Scene,
  Shape,
  ShapeGeometry,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type BufferGeometry,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { FOOT, INCH } from './domain/length.ts'
import { START, bounds, fitAway, hiddenWalls, modelSolids, type Solid, type Turn } from './domain/model.ts'
import { unframe, type Plan } from './domain/project.ts'

// Turns the solids of src/domain/model.ts into meshes and shows them. The only file that uses three.js: import it only when
// the 3D Model opens. A place on the plan is at x and z here, with y up, in the plan's own sixteenths of an inch.

// Where the camera is, as the boxes above the model show it: in whole degrees, and `away` to a whole inch.
export type View = Turn & { away: number }
export type ModelScene = {
  // Turns the camera as typed, leaving the rest; says where that put it.
  turn: (change: Partial<View>) => View
  reset: () => void
  showAppliances: (shown: boolean) => void
  dispose: () => void
}

const FOV = 45
const NEAREST = FOOT
const FURTHEST = 1000 * FOOT

// Shows a Plan in `holder`, which it fills; null if the browser can't show 3D. `onView` hears of every turn of the camera.
export function showModel(holder: HTMLElement, plan: Plan, label: string, onView: (view: View) => void): ModelScene | null {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true }) // kept, for the printout
  if (!context) return null
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', label)
  holder.append(canvas)
  const renderer = new WebGLRenderer({ canvas, context }) // see-through, so the page's own background shows

  const solids = modelSolids(plan)
  const { scene, walls, appliances, free } = build(solids)
  const hidden = hiddenWalls(plan)
  const { target, points } = bounds(solids)
  const camera = new PerspectiveCamera(FOV, 1, INCH, 3 * FURTHEST)
  const controls = new OrbitControls(camera, canvas)
  Object.assign(controls, { minDistance: NEAREST, maxDistance: FURTHEST, maxPolarAngle: Math.PI / 2 }) // never from below the floor

  const at = () => new Spherical().setFromVector3(camera.position.clone().sub(controls.target))
  const view = (): View => {
    const { theta, phi, radius } = at()
    return { facing: (Math.round(-MathUtils.radToDeg(theta)) + 360) % 360, down: Math.round(90 - MathUtils.radToDeg(phi)), away: Math.round(radius / INCH) * INCH }
  }
  const render = () => {
    const out = hidden({ x: camera.position.x, y: camera.position.z, up: camera.position.y })
    for (const [id, group] of walls) group.visible = !out.has(id)
    renderer.render(scene, camera)
  }
  const place = ({ facing, down, away }: Partial<View>) => {
    const s = at()
    if (facing !== undefined) s.theta = -MathUtils.degToRad(facing)
    if (down !== undefined) s.phi = MathUtils.degToRad(90 - MathUtils.clamp(down, 0, 90))
    if (away !== undefined) s.radius = MathUtils.clamp(away, NEAREST, FURTHEST)
    camera.position.setFromSpherical(s.makeSafe()).add(controls.target)
    controls.update()
  }
  let fitted = true // until turned by hand, it stays fitted as the space it fills changes
  const reset = () => {
    fitted = true
    controls.target.set(target.x, target.up, target.y)
    place({ ...START, away: fitAway(points, target, { ...START, aspect: camera.aspect, fov: FOV }) })
  }
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = holder
    if (!w || !h || matchMedia('print').matches) return // paper keeps the picture as it is on screen
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    if (fitted) reset()
    render()
  }
  // Paper shows finer detail than most screens.
  const sharpen = (ratio: number) => () => {
    renderer.setPixelRatio(ratio)
    render()
  }
  const [before, after] = [sharpen(Math.max(devicePixelRatio, 3)), sharpen(devicePixelRatio)]
  window.addEventListener('beforeprint', before)
  window.addEventListener('afterprint', after)
  canvas.addEventListener('webglcontextrestored', render)

  renderer.setPixelRatio(devicePixelRatio)
  camera.position.set(0, 1, 1)
  controls.addEventListener('start', () => (fitted = false))
  controls.addEventListener('change', () => {
    render()
    onView(view())
  })
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(holder)

  return {
    turn: (change) => {
      fitted = false
      place(change)
      return view()
    },
    reset,
    showAppliances: (shown) => {
      appliances.visible = shown
      render()
    },
    dispose: () => {
      observer.disconnect()
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
      canvas.removeEventListener('webglcontextrestored', render)
      controls.dispose()
      free()
      renderer.dispose()
      renderer.forceContextLoss() // a browser keeps only a few of these, and frees them in its own time
      canvas.remove()
    },
  }
}

const outline = ({ x, y }: { x: number; y: number }) => new Vector2(x, -y) // stood up by turning it back about x, below

// The meshes: those of each Wall in a group of its own, as are the Appliances, to hide and show together.
function build(solids: Solid[]) {
  const scene = new Scene()
  const walls = new Map<string, Group>()
  const appliances = new Group()
  scene.add(appliances, new AmbientLight('#ffffff', 1.7))
  for (const [x, y, z, strength] of [[-0.5, 1, 0.9, 1.5], [0.7, 0.5, -1, 0.9]]) { // so that no two sides of a box look alike
    const sun = new DirectionalLight('#ffffff', strength)
    sun.position.set(x, y, z)
    scene.add(sun)
  }

  const box = new BoxGeometry(1, 1, 1)
  const boxEdges = new EdgesGeometry(box)
  const line = new LineBasicMaterial({ color: '#222233', transparent: true, opacity: 0.3 })
  const made: { dispose: () => void }[] = [box, boxEdges, line]
  const own = <T extends { dispose: () => void }>(x: T) => (made.push(x), x)
  const materials = new Map<string, MeshLambertMaterial>()
  const material = ({ color, glass, of }: Solid) => {
    const key = `${color}${glass ?? ''}${of === 'floor'}`
    if (!materials.has(key)) {
      // Floors all lie at 0, so they are painted in order, each over the last, and everything else over them.
      const m = new MeshLambertMaterial({ color, ...(glass && { transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide }), ...(of === 'floor' && { depthWrite: false }) })
      materials.set(key, own(m))
    }
    return materials.get(key)!
  }

  solids.forEach((s, i) => {
    const { shape } = s
    let mesh: Mesh
    let edges: BufferGeometry | undefined
    if (shape.kind === 'box') {
      const middle = ([from, to]: [number, number]) => (from + to) / 2
      const { x, y } = unframe(shape.origin, shape.angle, middle(shape.along), middle(shape.across))
      mesh = new Mesh(box, material(s))
      mesh.position.set(x, middle(shape.up), y)
      mesh.rotation.y = -MathUtils.degToRad(shape.angle)
      mesh.scale.copy(new Vector3(...[shape.along, shape.up, shape.across].map(([from, to]) => to - from)))
      edges = boxEdges
    } else {
      const area = new Shape(shape.points.map(outline))
      const [from, to] = shape.up
      const geometry = own(s.of === 'floor' ? new ShapeGeometry(area) : new ExtrudeGeometry(area, { depth: to - from, bevelEnabled: false }))
      geometry.rotateX(-Math.PI / 2)
      mesh = new Mesh(geometry, material(s))
      mesh.position.y = from
      if (s.of === 'floor') mesh.renderOrder = i - solids.length
      if (s.of === 'cabinet') edges = own(new EdgesGeometry(geometry))
    }
    if (edges && s.of !== 'wall') mesh.add(new LineSegments(edges, line)) // a Wall is in pieces, which edges would show
    if (s.wallId && !walls.has(s.wallId)) {
      walls.set(s.wallId, new Group())
      scene.add(walls.get(s.wallId)!)
    }
    const group = s.wallId ? walls.get(s.wallId)! : s.of === 'appliance' ? appliances : scene
    group.add(mesh)
  })
  return { scene, walls, appliances, free: () => made.forEach((x) => x.dispose()) }
}
