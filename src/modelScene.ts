import {
  AmbientLight,
  Box3,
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
  VSMShadowMap,
  WebGLRenderer,
  type Material,
} from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { FOOT, INCH } from './domain/length.ts'
import { START, bounds, fitAway, grainOf, hiddenWalls, modelSolids, type Face, type Move, type Point3, type Solid, type Turn } from './domain/model.ts'
import { unframe, type Plan } from './domain/project.ts'
import { advance, toggle as toggleIn, type Moving } from './modelMoves.ts'
import type { Camera } from './modelView.ts'
import { layPattern, surface, surroundings } from './modelSurfaces.ts'

// Turns the solids of src/domain/model.ts into meshes and shows them. Only this and modelSurfaces.ts use three.js: import them only when
// the 3D Model opens. A place on the plan is at x and z here, with y up, in the plan's own sixteenths of an inch.

// Where the camera is, as the boxes above the model show it: in whole degrees, and `away` to a whole inch.
export type View = Turn & { away: number }
export type ModelScene = {
  // Turns the camera as typed, leaving the rest. False if the boxes would show no change: then it stays where it is.
  turn: (change: Partial<View>) => boolean
  reset: () => void // fits the model, and forgets the camera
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
const SHADOW_PIXELS = 1024 // along each side of the shadow map
const OPEN_MS = 350 // how long a door, drawer or tray takes

// Shows a Plan in `holder`, which it fills; null if the browser can't show 3D. `onView` hears of every turn of the camera, and
// `onPick` of the id of each item clicked, or of none. It starts from the camera `kept`, or else fitted, and `onKeep` hears of
// each camera to keep, or of none once it is to be forgotten.
export function showModel(holder: HTMLElement, plan: Plan, label: string, onView: (view: View) => void, onPick: (id?: string) => void, kept: Camera | undefined, onKeep: (camera?: Camera) => void): ModelScene | null {
  const canvas = document.createElement('canvas')
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, preserveDrawingBuffer: true }) // kept, for the printout
  if (!context) return null
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', label)
  holder.append(canvas)
  const renderer = new WebGLRenderer({ canvas, context }) // see-through, so the page's own background shows

  // Shadows are worked out again only when something moves, hides or shows, not as the model turns.
  const { shadowMap } = renderer
  Object.assign(shadowMap, { enabled: true, type: VSMShadowMap, autoUpdate: false, needsUpdate: true })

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
    for (const [id, group] of walls) {
      if (group.visible === out.has(id)) shadowMap.needsUpdate = true
      group.visible = !out.has(id)
    }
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
    controls.target.set(target.x, target.up, target.y)
    place({ ...START, away: fitAway(points, target, { ...START, aspect: camera.aspect, fov: FOV }) })
    fitted = true // last, as placing it mid-drag counts as turning it
  }
  const keep = () => {
    const at = ({ x, y, z }: Vector3) => ({ x, y, z })
    onKeep({ position: at(camera.position), target: at(controls.target) })
  }
  const putBack = (to: Camera) => {
    camera.position.copy(to.position)
    controls.target.copy(to.target)
    controls.update()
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
  const redraw = () => { // with its shadows
    shadowMap.needsUpdate = true
    render()
  }
  canvas.addEventListener('webglcontextrestored', redraw)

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
  const placeDoors = () => {
    for (const d of doors.values()) d.place(MathUtils.smoothstep(d.at, 0, 1))
    redraw()
  }
  let frame = 0
  let then = 0
  const move = (now: number) => {
    const step = (now - then) / OPEN_MS
    then = now
    const moving = advance(doors, step)
    placeDoors()
    frame = moving ? requestAnimationFrame(move) : 0
  }
  const toggle = (id: string) => {
    toggleIn(doors, id)
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      while (advance(doors, 1)); // a door's trays first, then the door
      placeDoors()
    } else if (!frame) {
      then = performance.now()
      frame = requestAnimationFrame(move)
    }
  }
  // A press that turns, moves or zooms the model is no click, even one that ends where it began.
  let press: { x: number; y: number; fitted: boolean; position: Vector3; target: Vector3 } | undefined
  const onDown = (e: PointerEvent) => (press = e.isPrimary ? { x: e.clientX, y: e.clientY, fitted, position: camera.position.clone(), target: controls.target.clone() } : undefined)
  const onMove = (e: PointerEvent) => {
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) > CLICK_SLOP) press = undefined
  }
  let byHand = false // the controls are turning it
  let clicked = false
  const onEnd = () => { // comes before the click
    byHand = false
    clicked = !!press
    if (press) {
      // The controls turn the model by however little the pointer moved.
      fitted = press.fitted
      putBack(press)
      press = undefined
    } else if (!fitted) keep()
  }
  const onClick = (e: MouseEvent) => {
    if (!clicked) return
    const solid = pick(e)
    onPick(solid?.id)
    if (solid?.opens) toggle(solid.opens.id)
  }
  canvas.addEventListener('pointerdown', onDown, true) // ahead of the controls, which count any press as turning it
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('click', onClick)

  renderer.setPixelRatio(devicePixelRatio)
  camera.position.set(0, 1, 1)
  controls.addEventListener('start', () => (byHand = true))
  controls.addEventListener('end', onEnd)
  controls.addEventListener('change', () => {
    if (byHand) fitted = false
    render()
    onView(view())
  })
  if (kept) {
    fitted = false
    putBack(kept)
  }
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(holder)

  return {
    turn: (change) => {
      const [was, from] = [view(), { position: camera.position.clone(), target: controls.target.clone() }]
      place(change)
      const now = view()
      if (now.facing === was.facing && now.down === was.down && now.away === was.away) {
        putBack(from)
        return false
      }
      fitted = false
      keep()
      return true
    },
    reset: () => {
      reset()
      onKeep()
    },
    show: (what, shown) => {
      apart[what].visible = shown
      redraw()
    },
    image,
    dispose: () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
      canvas.removeEventListener('webglcontextrestored', redraw)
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
  const place = (p: Point3) => new Vector3(p.x, p.up, p.y)
  const geometry = new BufferGeometry().setFromPoints([...sides, ...end(outlines[0]).reverse(), ...end(outlines.at(-1)!)].map(place))
  // Grain runs from each outline to the next: which way, for each triangle.
  const way = (i: number) => place(outlines[i + 1][0]).sub(place(outlines[i][0]))
  const ways = [
    ...outlines.slice(1).flatMap((to, i) => Array<Vector3>(2 * to.length).fill(way(i))),
    ...[0, outlines.length - 2].flatMap((i) => Array<Vector3>(outlines[0].length - 2).fill(way(i))),
  ]
  return { geometry: toCreasedNormals(geometry, MathUtils.degToRad(CREASE)), ways }
}

// The faces of three.js's box, in its order.
const BOX_FACES: Face[] = ['right', 'left', 'top', 'bottom', 'front', 'back']
const GRAIN = { along: new Vector3(1, 0, 0), up: new Vector3(0, 1, 0), across: new Vector3(0, 0, 1) }

// Has a light cast soft shadows over the whole model, lights on the plan aside: its shadow map fits what the model takes up as the light sees it.
function castShadows(sun: DirectionalLight, solids: Solid[]) {
  const casting = solids.filter((s) => s.of !== 'light')
  if (!casting.length) return
  const { target, points } = bounds(casting)
  const middle = new Vector3(target.x, target.up, target.y)
  sun.target.position.copy(middle)
  sun.position.add(middle)
  sun.target.updateMatrixWorld()
  const { camera } = sun.shadow
  camera.position.copy(sun.position)
  camera.lookAt(middle)
  camera.updateMatrixWorld()
  const { min, max } = new Box3().setFromPoints(points.map((p) => camera.worldToLocal(new Vector3(p.x, p.up, p.y))))
  const edge = 3 * FOOT // room for doors to open
  Object.assign(camera, { left: min.x - edge, right: max.x + edge, bottom: min.y - edge, top: max.y + edge, near: -max.z - edge, far: -min.z + edge })
  camera.updateProjectionMatrix()
  sun.castShadow = true
  sun.shadow.mapSize.set(SHADOW_PIXELS, SHADOW_PIXELS)
  const pixel = (Math.max(max.x - min.x, max.y - min.y) + 2 * edge) / SHADOW_PIXELS
  Object.assign(sun.shadow, { radius: Math.min((3 * INCH) / pixel, 16), blurSamples: 10, normalBias: 2 * pixel, intensity: 0.6 })
}

// Places a door's, drawer's or tray's meshes, which keep their places in the model, part of the way from shut (0) to open (1).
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
// together, and within those each door, drawer and tray, to move. `pieces` tells what each mesh is of.
function build(solids: Solid[]) {
  const scene = new Scene()
  const walls = new Map<string, Group>()
  const apart = { appliances: new Group(), lights: new Group(), walls: new Group() }
  const pieces = new Map<Mesh, Solid>()
  const doors = new Map<string, Moving & { group: Group; place: (part: number) => void }>()
  const made: { dispose: () => void }[] = []
  scene.add(apart.appliances, apart.lights, apart.walls, new AmbientLight('#ffffff', 1.7))
  const suns: DirectionalLight[] = []
  for (const [x, y, z, strength] of [[-0.5, 1, 0.9, 1.5], [0.7, 0.5, -1, 0.9]]) { // so that no two sides of a box look alike
    const sun = new DirectionalLight('#ffffff', strength)
    sun.position.set(x, y, z)
    scene.add(sun)
    made.push(sun)
    suns.push(sun)
  }

  castShadows(suns[0], solids) // the brighter

  const box = new BoxGeometry(1, 1, 1)
  const boxEdges = new EdgesGeometry(box)
  const faces = box.toNonIndexed()
  const line = new LineBasicMaterial({ color: '#222233', transparent: true, opacity: 0.3 })
  made.push(box, boxEdges, faces, line)
  const own = <T extends { dispose: () => void }>(x: T) => (made.push(x), x)
  const around = own(surroundings())
  const materials = new Map<string, Material>()
  const materialOf = ({ color, material, glass, lit, of, shape }: Solid) => {
    const loft = shape.kind === 'loft' // its outlines may go round either way
    const key = `${color}${material}${glass ?? ''}${lit ?? ''}${of === 'floor'}${of === 'cabinet'}${loft}`
    if (!materials.has(key)) {
      // Floors all lie at 0, so they are painted in order, each over the last, and everything else over them.
      const m = lit ? new MeshBasicMaterial({ color }) : material ? surface(material, color, around) : new MeshLambertMaterial({ color })
      if (lit || loft || glass) m.side = DoubleSide
      if (glass) Object.assign(m, { transparent: true, opacity: 0.45 })
      if (glass || of === 'floor') m.depthWrite = false
      // A face seen almost edge on is set back a little, or specks of the inside of a Cabinet show through its outside.
      if (of === 'cabinet') Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 1 })
      if ('map' in m && m.map) own(m.map)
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
      const size = new Vector3(...[shape.along, shape.up, shape.across].map(([from, to]) => to - from))
      const { inside } = s
      const geometry = s.material ? own(faces.clone()) : box
      if (s.material) layPattern(geometry, GRAIN[grainOf(shape)], size, [x + 3 * shape.along[0], y + 5 * shape.up[0] + 7 * shape.across[0]])
      mesh = new Mesh(geometry, inside ? BOX_FACES.map((f) => materialOf(inside.faces.includes(f) ? { ...s, ...inside } : s)) : materialOf(s))
      mesh.position.set(x, middle(shape.up), y)
      mesh.rotation.y = -MathUtils.degToRad(shape.angle)
      mesh.scale.copy(size)
      edges = boxEdges
    } else if (shape.kind === 'loft') {
      const { geometry, ways } = lofted(shape.outlines)
      own(geometry)
      if (s.material) layPattern(geometry, ways)
      mesh = new Mesh(geometry, materialOf(s))
      edges = own(new EdgesGeometry(geometry, CREASE))
    } else {
      const area = new Shape(shape.points.map(outline))
      const [from, to] = shape.up
      const geometry = own(s.of === 'floor' ? new ShapeGeometry(area).toNonIndexed() : new ExtrudeGeometry(area, { depth: to - from, bevelEnabled: false }))
      geometry.rotateX(-Math.PI / 2)
      if (s.material) layPattern(geometry, new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, -1, 0), MathUtils.degToRad(shape.angle)))
      mesh = new Mesh(geometry, materialOf(s))
      mesh.position.y = from
      if (s.of === 'floor') mesh.renderOrder = i - solids.length
      if (s.of === 'cabinet') edges = own(new EdgesGeometry(geometry))
    }
    mesh.castShadow = mesh.receiveShadow = s.of !== 'light' && !s.glass // with this kind of shadow map, what one falls on casts one too
    if (edges && s.of !== 'wall' && s.of !== 'backsplash' && s.part !== 'panel' && s.part !== 'rack') mesh.add(new LineSegments(edges, line)) // a Wall or Backsplash is in pieces, which edges would show; the others stand out already
    if (s.wallId && !walls.has(s.wallId)) {
      walls.set(s.wallId, new Group())
      apart.walls.add(walls.get(s.wallId)!)
    }
    const group = s.wallId ? walls.get(s.wallId)! : s.of === 'appliance' ? apart.appliances : s.of === 'light' ? apart.lights : scene
    if (s.opens && !doors.has(s.opens.id)) {
      const door = new Group()
      doors.set(s.opens.id, { group: door, place: mover(door, s.opens), at: 0, to: 0, behind: s.opens.behind })
      group.add(door)
    }
    ;(s.opens ? doors.get(s.opens.id)!.group : group).add(mesh)
    pieces.set(mesh, s)
  })
  return { scene, walls, apart, pieces, doors, free: () => made.forEach((x) => x.dispose()) }
}
