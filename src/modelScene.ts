import {
  AmbientLight,
  BoxGeometry,
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  LineBasicMaterial,
  LineSegments,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  PerspectiveCamera,
  Raycaster,
  Scene,
  Shape,
  ShapeGeometry,
  Spherical,
  Vector2,
  Vector3,
  WebGLRenderer,
  type Material,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { FOOT, INCH } from './domain/length.ts'
import { START, bounds, fitAway, hiddenWalls, modelSolids, type Move, type Point3, type Solid, type Turn } from './domain/model.ts'
import { unframe, type Plan } from './domain/project.ts'

// Turns the solids of src/domain/model.ts into meshes and shows them. The only file that uses three.js: import it only when
// the 3D Model opens. A place on the plan is at x and z here, with y up, in the plan's own sixteenths of an inch.

// Where the camera is, as the boxes above the model show it: in whole degrees, and `away` to a whole inch.
export type View = Turn & { away: number }
export type ModelScene = {
  // Turns the camera as typed, leaving the rest; says where that put it.
  turn: (change: Partial<View>) => View
  reset: () => void
  show: (what: 'appliances' | 'lights' | 'walls', shown: boolean) => void
  // The view as it is on screen, on white, as a large PNG; null if the browser can't make it.
  image: () => Promise<Blob | null>
  dispose: () => void
}

const FOV = 45
const NEAREST = FOOT
const FURTHEST = 1000 * FOOT
const CLICK_SLOP = 4 // a press that moves no further than this many screen pixels is still a click
const IMAGE_EDGE = 3840 // pixels along the longer edge of a saved image
const OPEN_MS = 350 // how long a door or drawer takes

// Shows a Plan in `holder`, which it fills; null if the browser can't show 3D. `onView` hears of every turn of the camera, and
// `onPick` of the id of each item clicked, or of none.
export function showModel(holder: HTMLElement, plan: Plan, label: string, onView: (view: View) => void, onPick: (id?: string) => void): ModelScene | null {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true }) // kept, for the printout
  if (!context) return null
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', label)
  holder.append(canvas)
  const renderer = new WebGLRenderer({ canvas, context }) // see-through, so the page's own background shows

  const solids = modelSolids(plan)
  const { scene, walls, apart, pieces, doors, free } = build(solids)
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

  // Drawn on the same canvas, which is put back before the browser next shows it: toBlob takes its copy at once.
  const image = async () => {
    const { x: w, y: h } = renderer.getSize(new Vector2())
    const ratio = renderer.getPixelRatio()
    let edge = Math.min(IMAGE_EDGE, context.getParameter(context.MAX_RENDERBUFFER_SIZE), ...context.getParameter(context.MAX_VIEWPORT_DIMS))
    for (let part = 0; part < 1; edge = Math.floor(edge * part)) {
      const [width, height] = [w, h].map((side) => Math.max(1, Math.round((side * edge) / Math.max(w, h))))
      renderer.setDrawingBufferSize(width, height, 1)
      part = Math.min(context.drawingBufferWidth / width, context.drawingBufferHeight / height) // short of memory, a browser draws smaller than asked
      if (!part) break
    }
    scene.background = new Color('#ffffff')
    render()
    const made = new Promise<Blob | null>((done) => (context.isContextLost() ? done(null) : canvas.toBlob(done)))
    scene.background = null
    renderer.setDrawingBufferSize(w, h, ratio)
    render()
    return made
  }

  // What is seen at a place on the screen: a ray meets what is hidden too, so that is left out.
  const pick = (e: MouseEvent): Solid | undefined => {
    const { left, top, width, height } = canvas.getBoundingClientRect()
    const ray = new Raycaster(undefined, undefined, camera.near)
    ray.setFromCamera(new Vector2(((e.clientX - left) / width) * 2 - 1, 1 - ((e.clientY - top) / height) * 2), camera)
    const seen = [...pieces.keys()].filter((mesh) => {
      let hides = false
      mesh.traverseAncestors((o) => (hides ||= !o.visible))
      return !hides
    })
    const hits = ray.intersectObjects(seen, false)
    const at = (i: number) => pieces.get(hits[i].object as Mesh)!
    if (!hits.length || at(0).of !== 'floor') return hits.length ? at(0) : undefined
    return hits.map((_, i) => at(i)).reduce((a, b) => (solids.indexOf(b) > solids.indexOf(a) ? b : a)) // floors all lie at 0: the last is painted over the others
  }
  let frame = 0
  let then = 0
  const move = (now: number) => {
    const step = (now - then) / OPEN_MS
    then = now
    let moving = false
    for (const d of doors.values()) {
      if (d.at === d.to) continue
      d.at = d.to > d.at ? Math.min(d.to, d.at + step) : Math.max(d.to, d.at - step)
      d.place(MathUtils.smoothstep(d.at, 0, 1))
      moving ||= d.at !== d.to
    }
    render()
    frame = moving ? requestAnimationFrame(move) : 0
  }
  const toggle = (id: string) => {
    const door = doors.get(id)!
    door.to = door.to ? 0 : 1
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      door.at = door.to
      door.place(door.at)
      render()
    } else if (!frame) {
      then = performance.now()
      frame = requestAnimationFrame(move)
    }
  }
  // A press that turns, moves or zooms the model is no click, even one that ends where it began.
  let press: { x: number; y: number; fitted: boolean; from: Vector3; target: Vector3 } | undefined
  const onDown = (e: PointerEvent) => (press = e.isPrimary ? { x: e.clientX, y: e.clientY, fitted, from: camera.position.clone(), target: controls.target.clone() } : undefined)
  const onMove = (e: PointerEvent) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > CLICK_SLOP) press = undefined
  }
  const onClick = (e: MouseEvent) => {
    if (!press) return
    // The controls turn the model by however little the pointer moved.
    fitted = press.fitted
    camera.position.copy(press.from)
    controls.target.copy(press.target)
    controls.update()
    press = undefined
    const solid = pick(e)
    onPick(solid?.id)
    if (solid?.opens) toggle(solid.opens.id)
  }
  canvas.addEventListener('pointerdown', onDown, true) // ahead of the controls, which count any press as turning it
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('click', onClick)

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
    show: (what, shown) => {
      apart[what].visible = shown
      render()
    },
    image,
    dispose: () => {
      cancelAnimationFrame(frame)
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

const CREASE = 30 // degrees: a gentler bend than this is drawn as a curve

// Outlines joined up, each to the next, and closed at both ends.
function lofted(outlines: Point3[][]) {
  const sides = outlines.slice(1).flatMap((to, i) => to.flatMap((d, j) => {
    const from = outlines[i]
    const k = (j + 1) % to.length
    return [from[j], from[k], to[k], from[j], to[k], d]
  }))
  const end = (points: Point3[]) => points.slice(2).flatMap((p, i) => [points[0], points[i + 1], p])
  const geometry = new BufferGeometry().setFromPoints([...sides, ...end(outlines[0]).reverse(), ...end(outlines.at(-1)!)].map((p) => new Vector3(p.x, p.up, p.y)))
  return toCreasedNormals(geometry, MathUtils.degToRad(CREASE))
}

// Places a door's or drawer's meshes, which keep their places in the model, part of the way from shut (0) to open (1).
function mover(group: Group, m: Move) {
  if (m.kind === 'slide') return (part: number) => void group.position.set(m.by.x * part, 0, m.by.y * part)
  const about = m.kind === 'swing' ? new Vector3(m.at.x, 0, m.at.y) : new Vector3(m.at.x, m.at.up, m.at.y)
  const line = m.kind === 'swing' ? new Vector3(0, -1, 0) : new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, -1, 0), MathUtils.degToRad(m.angle))
  return (part: number) => {
    group.quaternion.setFromAxisAngle(line, MathUtils.degToRad(m.by * part))
    group.position.copy(about).sub(about.clone().applyQuaternion(group.quaternion))
  }
}

// The meshes: those of each Wall in a group of its own, as are all the Walls, the Appliances and the lights, to hide and show
// together, and within those each door and drawer, to move. `pieces` tells what each mesh is of.
function build(solids: Solid[]) {
  const scene = new Scene()
  const walls = new Map<string, Group>()
  const apart = { appliances: new Group(), lights: new Group(), walls: new Group() }
  const pieces = new Map<Mesh, Solid>()
  const doors = new Map<string, { group: Group; place: (part: number) => void; at: number; to: number }>() // how far open each is, and is going to be
  scene.add(apart.appliances, apart.lights, apart.walls, new AmbientLight('#ffffff', 1.7))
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
  const materials = new Map<string, Material>()
  const material = ({ color, glass, lit, of, shape }: Solid) => {
    const loft = shape.kind === 'loft' // its outlines may go round either way
    const key = `${color}${glass ?? ''}${lit ?? ''}${of === 'floor'}${loft}`
    if (!materials.has(key)) {
      // Floors all lie at 0, so they are painted in order, each over the last, and everything else over them.
      const m = lit ? new MeshBasicMaterial({ color, side: DoubleSide }) : new MeshLambertMaterial({ color, ...(loft && { side: DoubleSide }), ...(glass && { transparent: true, opacity: 0.45, depthWrite: false, side: DoubleSide }), ...(of === 'floor' && { depthWrite: false }) })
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
    } else if (shape.kind === 'loft') {
      const geometry = own(lofted(shape.outlines))
      mesh = new Mesh(geometry, material(s))
      edges = own(new EdgesGeometry(geometry, CREASE))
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
    if (edges && s.of !== 'wall' && s.part !== 'panel' && s.part !== 'rack') mesh.add(new LineSegments(edges, line)) // a Wall is in pieces, which edges would show; the others stand out already
    if (s.wallId && !walls.has(s.wallId)) {
      walls.set(s.wallId, new Group())
      apart.walls.add(walls.get(s.wallId)!)
    }
    const group = s.wallId ? walls.get(s.wallId)! : s.of === 'appliance' ? apart.appliances : s.of === 'light' ? apart.lights : scene
    if (s.opens && !doors.has(s.opens.id)) {
      const door = new Group()
      doors.set(s.opens.id, { group: door, place: mover(door, s.opens), at: 0, to: 0 })
      group.add(door)
    }
    ;(s.opens ? doors.get(s.opens.id)!.group : group).add(mesh)
    pieces.set(mesh, s)
  })
  return { scene, walls, apart, pieces, doors, free: () => made.forEach((x) => x.dispose()) }
}
