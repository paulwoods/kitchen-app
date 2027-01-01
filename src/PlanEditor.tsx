import { Fragment, useEffect, useEffectEvent, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent, type ReactNode, type Ref, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { newId } from './id.ts'
import { ChangeList, CornerShape, CountertopFill, DimLabel, Legend, PlanContents, ScaleLine, Tape, type PointedBy } from './PlanDrawing.tsx'
import { elevationPath, Link } from './router.ts'
import { dollars, ScreenHeader, useUndo } from './useScreen.tsx'
import { acceptedNote, boxKindLabel, measuredEndText, servedName, warningNote } from './wording.ts'
import { budget } from './domain/budget.ts'
import { broughtBack, changes, drawnPlan, towards, WAS, withPreview, type PlanScreen } from './domain/changes.ts'
import { addFrontRow, canHaveTrays, FRONT_LAYOUTS, frontLayout, frontLayoutsFor, frontRows, frontWords, isDoorRow, placeFromPalette, removeFrontRow, ROW_KINDS, setFrontLayout, setFrontRow, type FrontLayout, type RowKind } from './domain/fronts.ts'
import { acceptClearance, acceptedClearances } from './domain/clearance.ts'
import { acceptHookup, acceptedHookups } from './domain/hookups.ts'
import { elevationsWith } from './domain/islandElevations.ts'
import { FOOT, formatLength, parseLength } from './domain/length.ts'
import { dragLength, lengthReach, movedLengths } from './domain/lengths.ts'
import { addMeasurement, dragTape, drawnMeasurements, endPoint, itemOf, measurable, measurementsShown, removeMeasurement, showMeasurements, snapEnd, tapeReach, type MeasuredEnd } from './domain/measurements.ts'
import { fittedView, paperUnitsPerPixel, printLayout } from './domain/print.ts'
import {
  angleOf,
  BOXES,
  OPENINGS,
  boxName,
  centerOf,
  cabinetCodeHint,
  isCasework,
  isMolding,
  drawMolding,
  flipMolding,
  moldingCorner,
  moldingLength,
  moldingLines,
  moldingOutline,
  moldingPoints,
  isEndPanel,
  isPath,
  newMolding,
  setLineLength,
  setMoldingPoint,
  cabinetsUnder,
  countertopCorner,
  countertopRectangle,
  deleteElement,
  distance,
  draggedWall,
  duplicateElement,
  drawCountertop,
  drawFlooring,
  drawSpace,
  drawWall,
  nearestAngle,
  ANGLE_STEP,
  wallCorners,
  wallJoins,
  joinWalls,
  restoreElement,
  restoreRefusal,
  moveElement,
  editPlan,
  projectOverhang,
  placeBacksplash,
  setBacksplash,
  setBacksplashMaterial,
  slideBacksplash,
  snap,
  setBoxCode,
  setBoxName,
  setBoxNotes,
  setBoxSize,
  setBoxFinish,
  setFinishedSide,
  setInsideFinish,
  replaceElement,
  setCeilingHeight,
  setCountertopHeight,
  setCountertopMaterial,
  setFlooringMaterial,
  setOpeningOffset,
  setOpeningSize,
  flipDoor,
  setDoorType,
  slideBlockedBy,
  spotOn,
  stackedAt,
  DOOR_TYPES,
  type DoorType,
  setOverhang,
  setSideLength,
  setSpaceName,
  sideLengthRefusal,
  sideLengths,
  setWallAngle,
  setWallLength,
  setWallLoadBearing,
  setWallHeight,
  setWallThickness,
  UTILITIES,
  linkUtilityPoint,
  SERVICES,
  APPLIANCE_DOORS,
  applianceDoors,
  DOOR_CHOICES,
  setApplianceDoors,
  type ApplianceDoors,
  setCutout,
  setHookups,
  CUTOUT_KINDS,
  CUTOUT_LENGTHS,
  USUAL_HOOKUPS,
  setUtilityPoint,
  utilityPointsOf,
  servedElements,
  type Plan,
  spaceOf,
  tooTall,
  tooTallForWall,
  wallEnd,
  type Wall,
  type Appliance,
  type Box,
  type Fixture,
  type Cabinet,
  type BacksplashSize,
  type ElementKind,
  type MoldingKind,
  type OpeningKind,
  type Point,
  type ProjectDocument,
  type Stackable,
} from './domain/project.ts'
import { corners as cornersOf, DEFAULT_WALL_THICKNESS, measureWall, nearestWallCorner, type Guide, type WallEnd } from './domain/walls.ts'

// Zoom is held between these widths of plan.
const MIN_VIEW = 2 * FOOT
const MAX_VIEW = 300 * FOOT
type View = ReturnType<typeof fittedView>
type ClientPoint = { clientX: number; clientY: number }
// `click`: if it comes to no more than a click, it cancels a typed Length
type Pan = { clientX: number; clientY: number; view: View; scale: number; click?: true }

// The palette group that is open, '' if all are closed, kept in this browser: one key, so both editable plans share it.
const OPEN_GROUP = 'kitchen-app.palette.open'
const readOpenGroup = () => {
  try {
    return localStorage.getItem(OPEN_GROUP) ?? 'Opening'
  } catch {
    return 'Opening'
  }
}

// The section of fields the Owner-Builder last opened in the side panel, kept in this browser: selecting an element that has one opens it.
const LAST_SECTION = 'kitchen-app.panel.section'
const readLastSection = () => {
  try {
    return localStorage.getItem(LAST_SECTION)
  } catch {
    return null
  }
}

const PALETTE: [string, ElementKind[]][] = [
  ['Opening', ['door', 'window', 'cased-opening']],
  ['Cabinet', ['base-cabinet', 'wall-cabinet', 'tall-cabinet', 'island', 'base-end-panel', 'wall-end-panel', 'tall-end-panel', 'refrigerator-end-panel', 'riser-molding', 'crown-molding']],
  ['Appliance', ['range', 'cooktop', 'wall-oven', 'fridge', 'dishwasher', 'microwave', 'hood']],
  ['Fixture', ['sink', 'faucet']],
  ['Utility', ['water-supply', 'drain', 'outlet', 'switch', 'light', 'gas', 'hvac-register', 'exhaust-vent']],
]
const isOpeningKind = (k: string): k is OpeningKind => k in OPENINGS
const isElementKind = (k: string): k is ElementKind => isOpeningKind(k) || k in BOXES || k in UTILITIES
// A molding is drawn point by point, like an area, but may be left open.
const isMoldingTool = (m: string): m is MoldingKind => m in BOXES && isMolding(m as Box['kind'])
const kindLabel = (k: ElementKind) => (isOpeningKind(k) ? OPENINGS[k] : k in UTILITIES ? UTILITIES[k as keyof typeof UTILITIES] : BOXES[k as Box['kind']]).label

const NO_ROOM_FOR_PANEL = 'No room for an End Panel here: move the Cabinets apart first.'

// A kind in full where it stands alone: "Wall Cabinet", not "Wall".
const fullKindLabel = (k: ElementKind) => (k in BOXES ? boxKindLabel(k as Box['kind']) : kindLabel(k))

// What a row of the Stacked here list says, such as `Wall Cabinet · 30" wide · 54" up · W3030`; a molding has its total length.
function stackedRow(plan: Plan, e: Stackable) {
  if ('wallId' in e) return `Backsplash · ${formatLength(e.width)} wide · ${formatLength(e.elevation)} up`
  if (!('kind' in e)) return 'Countertop'
  const name = e.name ?? (BOXES[e.kind].group === 'cabinets' ? fullKindLabel(e.kind) : servedName(plan, e))
  return [name, isMolding(e.kind) ? `${formatLength(moldingLength(e as Cabinet))} long` : `${formatLength(e.width)} wide`, `${formatLength(e.elevation)} up`, ...('code' in e && e.code ? [e.code] : [])].join(' · ')
}

// Areas are drawn corner by corner, or a Countertop by dragging out a rectangle; Flooring and Spaces take their material or name before they are finished.
const AREA_TOOLS = { countertop: 'Countertop', flooring: 'Flooring', space: 'Space' } as const
type AreaTool = keyof typeof AREA_TOOLS
const isAreaTool = (m: string): m is AreaTool => m in AREA_TOOLS
// Within this of the first corner, a click closes the area.
const CLOSE = 3 * 16
// A press that moves no further than this many screen pixels is still a click.
const CLICK_SLOP = 4
// Within this many screen pixels, an end of a Measurement snaps to an item, a dragged tape to its line, and a dragged length to its usual place.
const RULER_REACH = 8
// How far from an end of a Wall, in screen pixels, a click picks it: a fingertip.
const END_REACH = 22
// A Countertop being dragged out from where it was pressed; `to`, the pointer, once the press has become a drag. Neither
// is snapped: `countertopRectangle` does that.
type Press = ClientPoint & { pointerId: number; from: Point; to?: Point }

type Mode = 'draw' | 'select' | 'ruler' | 'backsplash' | AreaTool | ElementKind // an ElementKind means "click the plan to place one", as 'backsplash' does, or to draw a molding
// `id`: an element's or a Measurement's; `doc`: the Project with it where it has been dragged to; `guide`, what a Wall there is level with; `dot`, the one point of a molding that is dragged, and where it was pressed; `length`, if it is the element's length that is dragged
type Drag = { id: string; grab: Point; doc?: ProjectDocument; guide?: Guide; length?: true; dot?: ClientPoint & { index: number } }
// Where the plan was clicked to select `id`: what is stacked there is listed. `center` is the element's then, filled in by
// the next render, as the press may first save what was typed in the panel, which can move it.
type Spot = { id: string; at: Point; center?: Point }
// A Length typed for a Wall, waiting for the end that should move to be picked; `text`, as it was typed.
type Resizing = { id: string; length: number; text: string }
type Props = { project: ProjectDocument; screen: PlanScreen; onChange: (p: ProjectDocument) => void }

export function PlanEditor({ project, screen, onChange }: Props) {
  const readOnly = screen === 'change-plan' // the Change Plan draws the Changes; it cannot be edited, only measured
  const [mode, setMode] = useState<Mode>('select')
  const [start, setStart] = useState<Point | null>(null)
  const [firstEnd, setFirstEnd] = useState<MeasuredEnd | null>(null) // of a Measurement being made
  const [cursor, setCursor] = useState<Point | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [spot, setSpot] = useState<Spot | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [unsaved, setUnsaved] = useState<string[]>([]) // why what was typed in the panel was not saved, until the next press on the plan
  const [litSide, setLitSide] = useState<{ id: string; side: number } | null>(null) // the Side, or line of a molding, whose field is pointed at or focused
  const [resizing, setResizing] = useState<Resizing | null>(null)
  const [litEnd, setLitEnd] = useState<WallEnd | null>(null) // the end of that Wall that is pointed at or focused
  const [pointedAt, setPointedAt] = useState<Partial<Record<PointedBy, string>>>({}) // what the Removes whose rows are pointed at or focused are about
  const lengthInput = useRef<HTMLInputElement>(null)
  const justAsked = useRef(false) // leaving the Length field brought up the choice of an end
  const [corners, setCorners] = useState<Point[]>([])
  const [press, setPress] = useState<Press | null>(null)
  const dragged = useRef(false) // the press became a drag, so the click its release fires places no corner
  const presses = useRef<(string | null)[]>([]) // what the last two presses grabbed, if anything
  const [areaText, setAreaText] = useState('')
  // Fitted to the plan only as the screen opens and on Reset view: no edit moves it.
  const fitted = () => {
    const drawing = drawnPlan(project, screen)
    return fittedView(drawing.plan, drawing.marks, [...tapeReach(drawnMeasurements(project, screen, drawing)), ...lengthReach(movedLengths(project, screen, drawing))])
  }
  const [view, setView] = useState(fitted)
  const [openGroup, setOpenGroup] = useState(readOpenGroup)
  const toggleGroup = (group: string) => {
    const next = group === openGroup ? '' : group
    setOpenGroup(next)
    try {
      localStorage.setItem(OPEN_GROUP, next)
    } catch { /* unavailable: it is kept until the page is reloaded */ }
  }
  const [lastSection, setLastSection] = useState(readLastSection)
  // The section of the side panel opened by hand while `id` was selected, null if all were closed; until then, the usual one is open.
  const [opened, setOpened] = useState<{ id: string | null; section: string | null } | null>(null)
  if (opened && opened.id !== selected) setOpened(null)
  if (resizing && resizing.id !== selected) setResizing(null)
  const [pan, setPan] = useState<Pan | null>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [printing, setPrinting] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)

  // Every edit is recorded here so it can be undone. (PlanEditor is keyed by Project, so history is per Project.)
  const { record, amend, buttons } = useUndo(project, onChange, () => {
    setDrag(null)
    setStart(null)
    setFirstEnd(null)
    setCorners([])
    setPress(null)
    setSelected(null)
  })

  // Runs a command on the plan this screen shows.
  const edit = <A extends unknown[]>(cmd: (p: Plan, ...args: A) => Plan, ...args: A) =>
    readOnly ? project : editPlan(project, screen === 'proposed' ? 'proposed' : 'existing', (p) => cmd(p, ...args))
  const shown = drag?.doc ?? project // a drag shows its result live and saves once on release
  const drawing = drawnPlan(shown, screen)
  const { plan } = drawing
  // Once a Remove is gone, so is its row, which then hears nothing leave it.
  const gone = Object.values(pointedAt).some((id) => id && !changes(shown).some((c) => c.kind === 'remove' && c.elementId === id))
  if (gone) setPointedAt({})
  const removed = gone || printing ? undefined : pointedAt.pointer ?? pointedAt.focus // one at a time, or neither says which is which
  const back = removed ? broughtBack(shown, removed) : undefined
  const ghosted = back && !readOnly ? withPreview(drawing, back) : undefined
  const measurements = drawnMeasurements(shown, screen, drawing)
  const lengths = movedLengths(shown, screen, drawing)
  const measurement = measurements.find((m) => m.id === selected)
  const items = mode === 'ruler' || measurement ? measurable(drawing) : []
  const endText = (end: MeasuredEnd) => measuredEndText(plan, end, (ref) => itemOf(items, ref)?.ref.id)
  const boxes: Box[] = [...plan.cabinets, ...plan.appliances, ...plan.fixtures]
  const picked = readOnly ? null : selected // nothing has an inspector on the Change Plan
  const wall = plan.walls.find((w) => w.id === picked)
  const opening = plan.openings.find((o) => o.id === picked)
  const asked = wall && resizing?.id === wall.id ? resizing : null
  const resizedWall = asked && litEnd && setWallLength(plan, asked.id, asked.length, litEnd).walls.find((w) => w.id === asked.id)
  const box = boxes.find((b) => b.id === picked)
  const itsElevations = wall ?? box ? elevationsWith(plan, picked!) : []
  const elevationLinks = screen !== 'change-plan' && itsElevations.length > 0 && (
    <p>
      Elevations:{' '}
      {itsElevations.map((e, i) => <Fragment key={e.id}>{i > 0 && ', '}<Link href={elevationPath(project.id, screen, e.id)}>{e.name}</Link></Fragment>)}
    </p>
  )
  const cabinet = plan.cabinets.find((c) => c.id === picked)
  const molding = cabinet?.path && cabinet
  const appliance = plan.appliances.find((a) => a.id === picked)
  const doorChoices = appliance && DOOR_CHOICES[appliance.kind]
  const countertop = plan.countertops.find((t) => t.id === picked)
  const backsplash = plan.backsplashes.find((b) => b.id === picked)
  const flooring = plan.flooring.find((f) => f.id === picked)
  const space = plan.spaces.find((s) => s.id === picked)
  const utilityPoint = plan.utilityPoints.find((u) => u.id === picked)
  const stackable = box ?? countertop ?? backsplash
  // The clicked spot, unless the selected element was selected some other way, or has since moved or been resized off it.
  if (spot && !spot.center && spot.id === stackable?.id) setSpot({ ...spot, center: centerOf(plan, spot.id) })
  const here = (e: Stackable) => {
    const center = centerOf(plan, e.id)
    const was = spot?.center ?? center
    const clicked = spot?.id === e.id && was.x === center.x && was.y === center.y && stackedAt(plan, spot.at).includes(e)
    return clicked ? spot.at : center
  }
  const stackedHere = stackable ? stackedAt(plan, here(stackable)) : []
  const duplicable = box ?? opening ?? utilityPoint
  const served = servedElements(plan)
  // Selecting a Served Element shows a dashed line to each of its Utility Points; selecting a Utility Point, one to each item it serves.
  const linked = utilityPoint?.servedIds ? [utilityPoint] : picked ? utilityPointsOf(plan, picked) : []
  const links = linked.flatMap((u) => served.filter((b) => u.servedIds!.includes(b.id) && (utilityPoint || b.id === picked)).map((b) => ({ u, b })))
  // Where an area's corner placed at `p` lands, `snapped` if on a cabinet's; one that closes a Countertop, on its first.
  const closes = (p: Point) => corners.length >= 3 && Math.hypot(p.x - corners[0].x, p.y - corners[0].y) <= CLOSE
  const landing = (p: Point): { point: Point; snapped?: boolean } => {
    if (isMoldingTool(mode)) {
      const { point, snapped } = moldingCorner(plan, p)
      const off = (q: Point) => Math.hypot(p.x - q.x, p.y - q.y)
      // On the first or last point again, unless a cabinet's corner is nearer: two of those can be a panel's thickness apart.
      const again = [...(corners.length >= 3 ? [{ q: corners[0], reach: CLOSE }] : []), ...corners.slice(-1).map((q) => ({ q, reach: CLICK_SLOP * upp }))]
        .filter(({ q, reach }) => off(q) <= (snapped ? off(point) : reach)).sort((a, b) => off(a.q) - off(b.q))[0]
      return { point: again?.q ?? point, snapped }
    }
    if (mode !== 'countertop') return { point: p }
    if (closes(p)) return { point: corners[0] }
    const { point, angle } = countertopCorner(plan, p, projectOverhang(project))
    return { point, snapped: angle !== undefined }
  }
  const rectangle = press?.to && countertopRectangle(plan, press.from, press.to, projectOverhang(project))
  // The Wall a click at the pointer would draw, and the Corners it would make.
  const measured = mode === 'draw' && start && cursor ? measureWall(start, cursor, plan.walls) : null
  const preview = measured && { ...measured, id: '', thickness: DEFAULT_WALL_THICKNESS, loadBearing: false }
  const guide = drag ? drag.guide : preview?.guide
  const cornerInReach = mode === 'draw' && cursor && nearestWallCorner(plan.walls, cursor)
  // Printed, the whole plan is drawn to scale, sized in CSS inches.
  const layout = printing ? printLayout(plan, drawing.marks, [...tapeReach(measurements), ...lengthReach(lengths)]) : null
  const shownView = layout?.view ?? view
  const paper = layout?.paper
  // Plan units per screen pixel ("meet" fits the tighter axis), so labels can hold a fixed on-screen size.
  const upp = layout ? paperUnitsPerPixel(layout) : Math.max(view.w / size.w, view.h / size.h)
  const nextCorner = cursor && landing(cursor)
  // Where a Measurement's first end is, and where a click at p puts its next.
  const firstPoint = firstEnd ? endPoint(items, firstEnd) : undefined
  const endAt = (p: Point) => snapEnd(items, p, RULER_REACH * upp, firstPoint)
  const nextEnd = mode === 'ruler' && cursor && !printing ? endAt(cursor).at : null
  // What is being drawn so far: an area's or molding's corners and the pointer.
  const outline = [...corners, ...(nextCorner ? [nextCorner.point] : [])]
  // A molding being drawn, as finishing it with a click at the pointer would leave it.
  const samePoint = (p: Point | undefined, q: Point | undefined) => !!p && !!q && p.x === q.x && p.y === q.y
  const looped = corners.length >= 3 && samePoint(nextCorner?.point, corners[0])
  const sketch = isMoldingTool(mode) ? newMolding(plan, '', mode, looped || samePoint(nextCorner?.point, corners.at(-1)) ? corners : outline, looped) : null
  // What the grid covers: the whole svg, in which the view is centered.
  const [w, h] = [size.w * upp, size.h * upp]
  const sheet = layout ? shownView : { x: view.x - (w - view.w) / 2, y: view.y - (h - view.h) / 2, w, h }

  const duplicateSelected = () => {
    if (!duplicable) return
    const id = newId()
    const next = edit(duplicateElement, duplicable.id, id)
    if (next === project) return setNotice(`No room beside this ${fullKindLabel(duplicable.kind)}.`)
    record(next)
    setNotice(null)
    setSelected(id)
  }

  const removeSelected = () => {
    if (!selected) return
    record(measurement ? removeMeasurement(project, selected) : edit(deleteElement, selected))
    setDrag(null) // or letting go of it would bring it back
    flushSync(() => setSelected(null)) // now, so its fields report what they held before that is taken back
    setUnsaved(unsaved) // what they held is of no interest once the element is gone
  }

  const askWhichEnd = (next: Resizing | null) => {
    setResizing(next)
    setLitEnd(null)
  }
  // Leaves the choice of an end, back to the Length field if it was made by keyboard: its marker goes away.
  const endChoice = (next?: ProjectDocument) => {
    const byKey = document.activeElement?.matches('.wall-end:focus-visible')
    flushSync(() => {
      askWhichEnd(null)
      if (next) record(next)
    })
    if (byKey) lengthInput.current?.focus()
  }
  const pickEnd = (end: WallEnd) => asked && endChoice(edit(setWallLength, asked.id, asked.length, end))

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape' && asked) return endChoice()
    if (e.key === 'Escape') {
      setStart(null)
      setFirstEnd(null)
      setCorners([])
      setPress(null)
      if (mode !== 'draw' && !firstEnd) setMode('select')
    }
    if (e.key === 'Enter' && e.target instanceof HTMLElement && e.target.closest('summary')) return // it opens or closes that section
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
    if (e.key === 'Enter' && isAreaTool(mode) && !(typing && mode === 'countertop')) finishArea(mode) // there, it sets the Overhang
    if (isMoldingTool(mode) && !typing && corners.length && (e.key === 'Enter' || e.key === 'Backspace')) {
      e.preventDefault()
      if (e.key === 'Enter') finishMolding(mode)
      else setCorners(corners.slice(0, -1))
      return
    }
    const modified = e.metaKey || e.ctrlKey || e.altKey
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && !modified && selected && (!readOnly || measurement)) {
      e.preventDefault()
      removeSelected()
    }
  })

  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // The Print button and the browser's own Print both switch to the print layout, synchronously, before the page is laid out.
  useEffect(() => {
    const before = () => flushSync(() => (setPrinting(true), setSelected(null)))
    const after = () => setPrinting(false)
    window.addEventListener('beforeprint', before)
    window.addEventListener('afterprint', after)
    return () => {
      window.removeEventListener('beforeprint', before)
      window.removeEventListener('afterprint', after)
    }
  }, [])

  // A screen position in plan units, unsnapped.
  const toSvg = (e: ClientPoint) => new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse())

  // The wheel zooms about the cursor. Native listener: React's wheel handler is passive and can't stop page scroll.
  const onWheel = useEffectEvent((e: WheelEvent) => {
    e.preventDefault()
    const p = toSvg(e)
    setView((v) => {
      const f = Math.min(Math.max(Math.exp(e.deltaY * 0.002), MIN_VIEW / v.w), MAX_VIEW / v.w)
      return { x: p.x - (p.x - v.x) * f, y: p.y - (p.y - v.y) * f, w: v.w * f, h: v.h * f }
    })
  })
  useEffect(() => {
    const svg = svgRef.current!
    svg.addEventListener('wheel', onWheel, { passive: false })
    const resize = new ResizeObserver(() => setSize({ w: svg.clientWidth || 1, h: svg.clientHeight || 1 }))
    resize.observe(svg)
    return () => {
      svg.removeEventListener('wheel', onWheel)
      resize.disconnect()
    }
  }, [])

  const toPlan = (e: ClientPoint): Point => {
    const pt = toSvg(e)
    return { x: snap(pt.x), y: snap(pt.y) }
  }
  // Walls, and what slides along them, move by 1/16", so the point of their drag is unsnapped.
  const movesBySixteenths = (id: string) => [...plan.walls, ...plan.openings, ...plan.backsplashes].some((e) => e.id === id)
  const dragPoint = (id: string, e: ClientPoint): Point => (movesBySixteenths(id) ? toSvg(e) : toPlan(e))
  // Where a click or a drop places one of `kind`: an Opening lands to 1/16" along its Wall.
  const placePoint = (kind: ElementKind, e: ClientPoint): Point => (isOpeningKind(kind) ? toSvg(e) : toPlan(e))
  // As toPlan, but unsnapped for the Draw Walls, Countertop, molding and Ruler tools, whose points may snap to an item instead, and the
  // Backsplash's, as the nearest inch can be on the other side of the Wall.
  const toCorner = (e: ClientPoint): Point => {
    if (mode !== 'draw' && mode !== 'countertop' && mode !== 'backsplash' && mode !== 'ruler' && !isMoldingTool(mode)) return toPlan(e)
    const { x, y } = toSvg(e)
    return { x, y }
  }

  const place = (kind: ElementKind, at: Point) => {
    const id = newId()
    const next = edit(placeFromPalette, id, kind, at)
    if (next === project) return setNotice(isEndPanel(kind as Box['kind']) ? NO_ROOM_FOR_PANEL : `A ${kindLabel(kind).toLowerCase()} sits within a Wall: drop it on one.`)
    record(next)
    setNotice(null)
    setMode('select')
    setSelected(id)
  }

  const placeSplash = (at: Point) => {
    const id = newId()
    const next = edit(placeBacksplash, id, at)
    if (next === project) return setNotice('No room for a Backsplash there: click a side of a Wall that another leaves free.')
    record(next)
    setNotice(null)
    setMode('select')
    setSelected(id)
  }

  function finishArea(tool: AreaTool, points = corners) {
    const id = newId()
    const next =
      tool === 'countertop'
        ? edit(drawCountertop, id, points)
        : tool === 'flooring'
          ? edit(drawFlooring, id, points, areaText)
          : edit(drawSpace, id, points, areaText)
    // The domain refused; say what each kind of area needs rather than guessing which rule failed.
    if (next === project)
      return setNotice(
        tool === 'countertop'
          ? `A Countertop ${points.length < 3 ? 'needs at least three corners and ' : ''}must cover a Base Cabinet, Base end panel or Island.`
          : `${AREA_TOOLS[tool]} needs at least three corners and a ${tool === 'flooring' ? 'material' : 'name'}; press Enter when ready.`,
      )
    record(next)
    setCorners([])
    setNotice(null)
    setMode('select')
    setSelected(id)
  }

  function finishMolding(kind: MoldingKind, closed = false) {
    const id = newId()
    const next = edit(drawMolding, id, kind, corners, closed)
    if (next === project) return setNotice(closed ? 'A molding can\'t fold back on itself: close it from another point.' : `A ${kindLabel(kind).toLowerCase()} needs at least two points.`)
    record(next)
    setCorners([])
    setNotice(null)
    setMode('select')
    setSelected(id)
  }

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const p = toCorner(e)
    if (mode === 'select' || dragged.current) return
    if (isAreaTool(mode)) {
      const { point } = landing(p)
      // An Overhang can put the first corner further from the cabinet's than `closes` reaches: snapping to it again closes too.
      const again = corners.length >= 3 && corners[0].x === point.x && corners[0].y === point.y
      if (closes(p) || again) return finishArea(mode)
      const last = corners.at(-1)
      if (mode === 'countertop' && last?.x === point.x && last.y === point.y) return // snapped to the same corner again
      return setCorners([...corners, point])
    }
    if (isMoldingTool(mode)) {
      const { point } = landing(p)
      if (corners.length >= 3 && samePoint(point, corners[0])) return finishMolding(mode, true)
      if (samePoint(point, corners.at(-1))) return corners.length > 1 ? finishMolding(mode) : undefined
      if (corners.length && !isPath([...corners, point])) return setNotice('A molding can\'t fold back on itself.')
      setNotice(null)
      return setCorners([...corners, point])
    }
    if (mode === 'backsplash') return placeSplash(p)
    if (mode === 'ruler') {
      const { end, at } = endAt(p)
      if (!firstEnd || !firstPoint) return setFirstEnd(end)
      if (distance(firstPoint, at) < 1) return // the same point
      record(addMeasurement(project, { id: newId(), page: screen, from: firstEnd, to: end }))
      return setFirstEnd(null)
    }
    if (mode !== 'draw') return place(mode, placePoint(mode, e))
    if (start) {
      const drawn = measureWall(start, p, plan.walls)
      if (!drawn) return
      record(edit(drawWall, newId(), start, p))
      return setStart(wallEnd(drawn)) // chain: the next Wall starts where this one ended
    }
    setStart(p)
  }

  // Saves the panel's field being typed in: a press on the plan can close the panel before the field loses the focus.
  const leaveField = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
  }

  const selectAt = (id: string, at: Point) => {
    setSelected(id)
    setOpened(null)
    setSpot({ id, at })
  }

  // In Select mode, pressing an element selects it and starts dragging it.
  const grab = (id: string) => (e: PointerEvent<SVGGElement>) => {
    if (mode !== 'select' || e.button !== 0) return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    presses.current = [presses.current.at(-1) ?? null, id]
    setNotice(null)
    setUnsaved([])
    leaveField()
    selectAt(id, spotOn(plan, id, toSvg(e)))
    setDrag({ id, grab: dragPoint(id, e) })
  }

  // In Select mode, pressing a Measurement selects it and starts dragging its tape.
  const pressTape = (id: string) => (e: PointerEvent<SVGGElement>) => {
    if (mode !== 'select' || e.button !== 0) return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    presses.current = [presses.current.at(-1) ?? null, null]
    setNotice(null)
    setUnsaved([])
    leaveField()
    setSelected(id)
    setOpened(null)
    setDrag({ id, grab: toSvg(e) })
  }

  // In Select mode, pressing the number of an element's length selects the element and starts dragging the number. A double-click on it is still one on the element.
  const pressLength = (id: string) => (e: PointerEvent<SVGGElement>) => {
    if (mode !== 'select' || e.button !== 0) return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    presses.current = [presses.current.at(-1) ?? null, id]
    setNotice(null)
    setUnsaved([])
    leaveField()
    if (id !== selected) selectAt(id, spotOn(plan, id, toSvg(e)))
    setDrag({ id, grab: toSvg(e), length: true })
  }

  // Pressing a dot of the selected molding starts dragging that point.
  const grabDot = (id: string, index: number) => (e: PointerEvent<SVGGElement>) => {
    if (e.button !== 0) return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    presses.current = [presses.current.at(-1) ?? null, null]
    setNotice(null)
    setUnsaved([])
    leaveField()
    setDrag({ id, grab: toPlan(e), dot: { index, clientX: e.clientX, clientY: e.clientY } })
  }

  const startPan = (e: PointerEvent<SVGSVGElement>, click?: true) => {
    svgRef.current!.setPointerCapture(e.pointerId)
    setPan({ clientX: e.clientX, clientY: e.clientY, view, scale: upp, click })
  }

  // While an end is to be picked, a press on the plan only picks one, pans or, if it is just a click, cancels. The press that leaves
  // the Length field, and so asks for one, only pans.
  const onPressWhileAsked = (e: PointerEvent<SVGSVGElement>) => {
    justAsked.current = false
    if (document.activeElement === lengthInput.current) leaveField()
    if (!asked && !justAsked.current) return
    e.stopPropagation()
    presses.current = [presses.current.at(-1) ?? null, null]
    if (e.button === 1) e.preventDefault() // no middle-click autoscroll
    if (e.button > 1 || pan) return
    if (e.button === 0 && !justAsked.current && (e.target as Element).closest('.wall-end')) return // its click picks it
    startPan(e, e.button === 0 && !justAsked.current ? true : undefined)
  }

  // Both presses must have grabbed the same element: the first may instead have placed it, or finished an area over it.
  const onDoubleClick = () => {
    const [first, second] = presses.current
    if (second && first === second) duplicateSelected()
  }

  // Middle-drag pans in any mode; in Select mode, so does dragging empty plan. With the Countertop tool, a drag before
  // any corner is placed draws a rectangle.
  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (press) return // a second finger
    setUnsaved([])
    leaveField()
    dragged.current = false
    presses.current = [presses.current.at(-1) ?? null, null]
    if (mode === 'countertop' && e.button === 0 && !corners.length) {
      svgRef.current!.setPointerCapture(e.pointerId)
      return setPress({ pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, from: toCorner(e) })
    }
    if (mode === 'select') setSelected(null)
    if (e.button !== 1 && !(e.button === 0 && mode === 'select')) return
    if (e.button === 1) e.preventDefault() // no middle-click autoscroll
    startPan(e)
  }

  // The press with its opposite corner at the pointer, once it has become a drag.
  const dragOut = (e: PointerEvent<SVGSVGElement>) => {
    if (press?.pointerId !== e.pointerId) return
    if (!press.to && Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) <= CLICK_SLOP) return
    dragged.current = true
    return { ...press, to: toCorner(e) }
  }

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (pan)
      return setView({
        ...pan.view,
        x: pan.view.x - (e.clientX - pan.clientX) * pan.scale,
        y: pan.view.y - (e.clientY - pan.clientY) * pan.scale,
      })
    setCursor(toCorner(e))
    const pulled = dragOut(e)
    if (pulled) setPress(pulled)
    if (!drag) return
    if (drag.dot) {
      if (!drag.doc && Math.hypot(e.clientX - drag.dot.clientX, e.clientY - drag.dot.clientY) <= CLICK_SLOP) return
      const { x, y } = toSvg(e)
      return setDrag({ ...drag, doc: edit(setMoldingPoint, drag.id, drag.dot.index, { x, y }) })
    }
    if (drag.length) {
      const to = toSvg(e)
      if (!drag.doc && distance(drag.grab, to) <= CLICK_SLOP * upp) return
      return setDrag({ ...drag, doc: dragLength(project, screen, drag.id, drag.grab, to, upp, RULER_REACH * upp) })
    }
    const tape = measurements.find((m) => m.id === drag.id)
    if (tape) {
      const to = toSvg(e)
      if (!drag.doc && distance(drag.grab, to) <= CLICK_SLOP * upp) return
      return setDrag({ ...drag, doc: dragTape(project, tape, drag.grab, to, RULER_REACH * upp) })
    }
    const p = dragPoint(drag.id, e)
    const by = { x: p.x - drag.grab.x, y: p.y - drag.grab.y }
    const from = drawnPlan(project, screen).plan // before the drag
    const pulledWall = readOnly ? undefined : from.walls.find((w) => w.id === drag.id)
    // At 1/16" a click that slips by a pixel would move it.
    if (movesBySixteenths(drag.id) && !drag.doc && Math.hypot(by.x, by.y) <= CLICK_SLOP * upp) return
    setDrag({ ...drag, doc: by.x || by.y ? edit(moveElement, drag.id, by) : undefined, guide: pulledWall && draggedWall(from, pulledWall, by).guide })
  }

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (drag?.doc && drag.doc !== project) record(drag.doc)
    if (drag?.doc === project && !readOnly && box && isEndPanel(box.kind)) setNotice(NO_ROOM_FOR_PANEL) // refused, so it is back where it was
    if (drag?.doc === project && backsplash) {
      const p = dragPoint(drag.id, e)
      setNotice(slideBacksplash(plan, backsplash.id, { x: p.x - drag.grab.x, y: p.y - drag.grab.y }).refused ?? null)
    }
    const pulled = dragOut(e) // where it is released: the last move may not have been rendered yet
    if (pulled) finishArea('countertop', countertopRectangle(plan, pulled.from, pulled.to, projectOverhang(project)))
    if (press?.pointerId === e.pointerId) setPress(null)
    if (pan?.click && Math.hypot(e.clientX - pan.clientX, e.clientY - pan.clientY) <= CLICK_SLOP) askWhichEnd(null)
    setDrag(null)
    setPan(null)
  }

  const pickMode = (m: Mode) => {
    setMode(m)
    setStart(null)
    setFirstEnd(null)
    setCorners([])
    setPress(null)
    setNotice(null)
    askWhichEnd(null)
    setAreaText(m === 'space' && !plan.spaces.length ? 'Kitchen' : '')
    if (m !== 'select') setSelected(null)
    if (m === 'ruler' && !measurementsShown(project, screen)) amend(showMeasurements(project, screen, true))
  }
  // Hiding them puts away the Ruler, whose next Measurement could not be seen, and any selected one.
  const toggleMeasurements = (on: boolean) => {
    amend(showMeasurements(project, screen, on))
    if (mode === 'ruler') pickMode('select')
    if (measurement) setSelected(null)
  }

  // Commits a document from the inspector; false (field flagged) when the domain refused the value. Each field first
  // passes over the value it has, typed another way, e.g. 24 for 24".
  const apply = (next: ProjectDocument) => next !== project && (record(next), true)
  const reportUnsaved = (label: string, text: string) => {
    const message = `${label} not changed: “${text}” can't be used here.`
    setUnsaved((all) => (all.includes(message) ? all : [...all, message]))
  }
  const lengthField = (label: string, value: number, set: (v: number) => ProjectDocument, min = 1, light?: (on: boolean) => void) => (
    <Field
      key={`${selected}-${label}-${value}`}
      label={label}
      value={formatLength(value)}
      light={light}
      reportUnsaved={reportUnsaved}
      commit={(t) => {
        const v = parseLength(t, min)
        return v !== null && (v === value || apply(set(v)))
      }}
    />
  )
  // A Wall's Length changes only once the end that should move is picked.
  const wallLengthField = (w: Wall) => (
    <Field
      key={`${selected}-Length-${w.length}`}
      label="Length"
      value={formatLength(w.length)}
      pending={asked?.text}
      inputRef={lengthInput}
      onward={() => svgRef.current!.querySelector<SVGGElement>('.wall-end')?.focus()}
      reportUnsaved={reportUnsaved}
      commit={(text) => {
        const length = parseLength(text)
        if (length === null || length === w.length) {
          askWhichEnd(null)
          return length !== null
        }
        if (asked?.length !== length) {
          justAsked.current = true
          askWhichEnd({ id: w.id, length, text })
        }
        return 'pending'
      }}
    />
  )
  // A length that may be blank, which clears it.
  const optionalLengthField = (label: string, value: number | undefined, set: (v: number | undefined) => ProjectDocument, hint?: string) => (
    <Field
      key={`${selected}-${label}-${value}`}
      label={label}
      value={value === undefined ? '' : formatLength(value)}
      hint={hint}
      reportUnsaved={reportUnsaved}
      commit={(t) => {
        const v = t.trim() ? parseLength(t) : undefined
        return v !== null && (v === value || apply(set(v)))
      }}
    />
  )
  // A positive number that may be blank, which clears it, or is the same as `blank`.
  const numberField = (label: string, value: number | undefined, set: (v: number | undefined) => ProjectDocument, blank?: number) => (
    <Field
      key={`${selected}-${label}-${value}`}
      label={label}
      value={value === undefined ? '' : String(value)}
      reportUnsaved={reportUnsaved}
      commit={(t) => {
        const v = t.trim() ? Number(t) : blank
        return v === value || apply(set(v))
      }}
    />
  )
  const angleField = (value: number, set: (v: number) => ProjectDocument) => (
    <Field
      key={`${selected}-angle-${value}`}
      label="Angle (°)"
      value={String(Math.round(value * 10) / 10)}
      reportUnsaved={reportUnsaved}
      commit={(t) => {
        const v = Number(t)
        return t.trim() !== '' && Number.isFinite(v) && (nearestAngle(v) === value || apply(set(v)))
      }}
      step={(t, by) => (t.trim() !== '' && Number.isFinite(Number(t)) ? String(nearestAngle(Number(t) + by * ANGLE_STEP)) : t)}
    />
  )
  const textField = (label: string, value: string, set: (t: string) => ProjectDocument, { hint, multiline }: { hint?: string; multiline?: boolean } = {}) => (
    <Field key={`${selected}-${label}-${value}`} label={label} value={value} hint={hint} multiline={multiline} reportUnsaved={reportUnsaved} commit={(t) => t.trim() === value || apply(set(t))} />
  )
  // A Cabinet's Front: a Front Layout to fill in its rows, then each row from the top.
  const frontFields = (c: Cabinet) => {
    const rows = frontRows(plan, c)
    const last = rows.length - 1
    return (
      <div className="front-rows">
        <label>
          Front Layout
          <select value={c.front ? (frontLayout(plan, c) ?? 'rows') : ''} onChange={(e) => record(edit(setFrontLayout, c.id, (e.target.value || undefined) as FrontLayout | undefined))}>
            <option value="">Usual: {frontWords(plan, { ...c, front: undefined })}</option>
            {c.front && !frontLayout(plan, c) && <option value="rows" disabled>As set below</option>}
            {frontLayoutsFor(c).map((layout) => <option key={layout} value={layout}>{FRONT_LAYOUTS[layout].label}</option>)}
          </select>
        </label>
        {rows.map((r, i) => {
          const name = `Row ${i + 1}`
          return (
            <div key={i} role="group" aria-label={name}>
              <label>
                {name}
                <select value={r.kind} onChange={(e) => record(edit(setFrontRow, c.id, i, { kind: e.target.value as RowKind }))}>
                  {Object.entries(ROW_KINDS).map(([kind, label]) => <option key={kind} value={kind}>{label}</option>)}
                </select>
              </label>
              {r.kind === 'door' && (
                <label>
                  {name} hinges
                  <select value={r.hinge ?? 'left'} onChange={(e) => record(edit(setFrontRow, c.id, i, { hinge: e.target.value === 'right' ? 'right' : undefined }))}>
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </label>
              )}
              {isDoorRow(r.kind) && (
                <label className="check">
                  <input type="checkbox" checked={!!r.glass} onChange={(e) => record(edit(setFrontRow, c.id, i, { glass: e.target.checked || undefined }))} />
                  {name} glass
                </label>
              )}
              {isDoorRow(r.kind) && canHaveTrays(c.kind) && numberField(`${name} roll-out trays`, r.trays ?? 0, (v) => edit(setFrontRow, c.id, i, { trays: v }), 0)}
              {isDoorRow(r.kind) && !r.trays && numberField(`${name} shelves`, r.shelves, (v) => edit(setFrontRow, c.id, i, { shelves: v }))}
              {i < last ? lengthField(`${name} height`, r.height, (v) => edit(setFrontRow, c.id, i, { height: v })) : <p>{name} height: {formatLength(r.height)}, what is left</p>}
              {last > 0 && <button onClick={() => record(edit(removeFrontRow, c.id, i))}>Remove row {i + 1}</button>}
            </div>
          )
        })}
        <button disabled={edit(addFrontRow, c.id) === project} onClick={() => record(edit(addFrontRow, c.id))}>Add row</button>
      </div>
    )
  }
  // The Hookups of an Appliance or Fixture: buttons that fill in the usual ones, then each to correct.
  const hookupFields = (b: Appliance | Fixture) => {
    const { hookups = {} } = b
    const usual = USUAL_HOOKUPS[b.kind] ?? []
    return (
      <>
        {usual.length > 0 && <>
          <p className="flips">
            {usual.map((u) => <button key={u.fuel ?? ''} onClick={() => record(edit(setHookups, b.id, u.hookups))}>{u.fuel ? `Usual for ${u.fuel}` : 'Fill in usual hookups'}</button>)}
          </p>
          <p className="hint">Only typical: check the maker's instructions.</p>
        </>}
        {numberField('Volts', hookups.volts, (volts) => edit(setHookups, b.id, { ...hookups, volts }))}
        {numberField('Amps', hookups.amps, (amps) => edit(setHookups, b.id, { ...hookups, amps }))}
        <div className="hookups">
          {SERVICES.map((s) => (
            <label key={s} className="check">
              <input type="checkbox" checked={!!hookups[s]} onChange={(e) => record(edit(setHookups, b.id, { ...hookups, [s]: e.target.checked || undefined }))} />
              {UTILITIES[s].label}
            </label>
          ))}
        </div>
      </>
    )
  }
  const cutoutFields = (b: Appliance | Fixture) => (
    <>
      <p className="hint">The opening it fits into, from the maker's instructions. The item is still drawn at its overall size.</p>
      {CUTOUT_LENGTHS.map((k) => <Fragment key={k}>{optionalLengthField(`Cutout ${k}`, b.cutout?.[k], (v) => edit(setCutout, b.id, { ...b.cutout, [k]: v }))}</Fragment>)}
    </>
  )
  // One length field per Side of an area. A refused length shows why and snaps back: committing it reports success so
  // the Field shows the value the plan kept.
  const sideFields = (id: string, points: Point[]) =>
    sideLengths(points).map((length, i) => (
      <Field
        key={`${selected}-side-${i}-${length}`}
        label={`Side ${i + 1}`}
        value={formatLength(length)}
        light={(on) => setLitSide(on ? { id, side: i } : null)}
        reportUnsaved={reportUnsaved}
        commit={(t) => {
          const v = parseLength(t)
          if (v === null) return false
          const refused = sideLengthRefusal(plan, id, i, v)
          setUnsaved(refused ? [refused] : [])
          return refused || v === length ? true : apply(edit(setSideLength, id, i, v))
        }}
      />
    ))
  // A length that `set` may refuse, saying why, as a Side does.
  const refusableField = (label: string, value: number, set: (p: Plan, v: number) => { plan: Plan; refused?: string }, min?: number) => (
    <Field
      key={`${selected}-${label}-${value}`}
      label={label}
      value={formatLength(value)}
      reportUnsaved={reportUnsaved}
      commit={(t) => {
        const v = parseLength(t, min)
        if (v === null) return false
        const { refused } = set(plan, v)
        setUnsaved(refused ? [refused] : [])
        return refused || v === value ? true : apply(edit((p) => set(p, v).plan))
      }}
    />
  )
  const splashField = (label: string, id: string, key: keyof BacksplashSize, value: number, min?: number) =>
    refusableField(label, value, (p, v) => setBacksplash(p, id, { [key]: v }), min)
  // One length field per line of a molding, along the Cabinets, and what they come to.
  const lineFields = (m: Cabinet) => (
    <>
      {moldingLines(m).map(({ length }, i) =>
        lengthField(`Line ${i + 1}`, length, (v) => edit(setLineLength, m.id, i, v), 1, (on) => setLitSide(on ? { id: m.id, side: i } : null)))}
      <p>Total length, with miters: {formatLength(moldingLength(m))}</p>
      <p className="flips"><button onClick={() => record(edit(flipMolding, m.id))}>Flip side</button></p>
    </>
  )
  const spaceLine = (id: string) => {
    const tall = tooTall(plan, id)
    const overWall = tooTallForWall(plan, id)
    const warnings = [
      ...drawing.warnings.map((w) => ({ w, accepted: false })),
      ...(screen === 'proposed' ? [...acceptedClearances(shown), ...acceptedHookups(shown)] : []).map((w) => ({ w, accepted: true })),
    ].filter(({ w }) => (w.ids as string[]).includes(id))
    return (
      <>
        <p className="space-of">Space: {spaceOf(plan, id)?.name ?? 'none'}</p>
        {tall && <p className="too-tall">Too tall: its top is at {formatLength(tall.top)}, but the {tall.space}'s ceiling is {formatLength(tall.ceiling)}.</p>}
        {overWall && <p className="too-tall">Too tall: its top is at {formatLength(overWall.top)}, but its Wall is {formatLength(overWall.wallHeight)} high.</p>}
        {warnings.map(({ w, accepted }) => {
          const { name, text } = warningNote(plan, w)
          return (
            <div key={w.id} className="clearance-item">
              <p id={w.id} className={accepted ? undefined : 'clearance-note'}>{accepted ? acceptedNote(plan, w) : `${name}: ${text}`}</p>
              <button aria-describedby={w.id} onClick={() => record((w.rule === 'hookup' ? acceptHookup : acceptClearance)(project, w.id, !accepted))}>{accepted ? 'Undo' : 'Accept'}</button>
            </div>
          )
        })}
      </>
    )
  }
  const slideNote = (id: string) => {
    const blocked = slideBlockedBy(plan, id)
    if (!blocked) return null
    const distance = formatLength(blocked.distance)
    return (
      <p className="no-room">
        No room to slide this way: {blocked.by === 'wall' ? `the Wall ends ${distance} from the door` : `there is a ${OPENINGS[blocked.by].label} ${distance} from the door`}.
      </p>
    )
  }
  const elementActions = (what: string) => (
    <div className="actions">
      {screen === 'proposed' && !wall && !space && (
        <button onClick={() => { const id = newId(); record(edit(replaceElement, selected!, id)); setSelected(id) }}>Replace {what}</button>
      )}
      {duplicable && <button onClick={duplicateSelected}>Duplicate {what}</button>}
      <button className="danger" onClick={removeSelected}>
        Delete {what} <kbd>Del</kbd>
      </button>
    </div>
  )

  // What the side panel says of the selected element: its heading, what its buttons call it, and its fields by section.
  const inspect = (): { title: string; what: string; sections: [name: string, fields: ReactNode][] } | null => {
    if (wall)
      return {
        title: 'Wall',
        what: 'Wall',
        sections: [
          ['Details', <>
            <label className="check">
              <input
                type="checkbox"
                checked={wall.loadBearing}
                onChange={(e) => record(edit(setWallLoadBearing, wall.id, e.target.checked))}
              />
              Load-bearing
            </label>
            {screen === 'existing' &&
              wallJoins(project, wall.id).map((j, _, all) => (
                <p key={j.end}>
                  <button
                    disabled={!!j.refused}
                    onClick={() => {
                      const next = joinWalls(project, wall.id, j.end)
                      record(next)
                      if (!next.existingPlan.walls.some((w) => w.id === wall.id)) setSelected(j.otherId) // the other Wall was kept
                    }}
                  >
                    Join with in-line Wall{all.length > 1 ? ` at ${j.end}` : ''}
                  </button>
                  {j.refused && <span className="hint"> {j.refused}</span>}
                </p>
              ))}
            {elevationLinks}
          </>],
          ['Size and position', <>
            {wallLengthField(wall)}
            {angleField(wall.angle, (v) => edit(setWallAngle, wall.id, v))}
            {lengthField('Thickness', wall.thickness, (v) => edit(setWallThickness, wall.id, v))}
            {optionalLengthField('Height', wall.height, (v) => edit(setWallHeight, wall.id, v), 'To the ceiling')}
          </>],
        ],
      }
    if (opening) {
      const { label } = OPENINGS[opening.kind]
      return {
        title: label,
        what: label,
        sections: [
          ['Size and position', <>
            {refusableField('Start along Wall', opening.offset, (p, v) => setOpeningOffset(p, opening.id, v), 0)}
            {lengthField('Width', opening.width, (v) => edit(setOpeningSize, opening.id, { width: v }))}
            {lengthField('Height', opening.height, (v) => edit(setOpeningSize, opening.id, { height: v }))}
            {lengthField('Sill height', opening.sillHeight, (v) => edit(setOpeningSize, opening.id, { sillHeight: v }), 0)}
          </>],
          ...(opening.kind === 'door' ? [['Door', <>
            <label>
              Door type
              <select value={opening.doorType} onChange={(e) => record(edit(setDoorType, opening.id, e.target.value as DoorType))}>
                {Object.entries(DOOR_TYPES).map(([type, { label }]) => <option key={type} value={type}>{label}</option>)}
              </select>
            </label>
            <p className="flips">
              {(['hinge', 'side'] as const).map((which) => {
                const flip = DOOR_TYPES[opening.doorType][which]
                return flip && <button key={which} onClick={() => record(edit(flipDoor, opening.id, which))}>{flip}</button>
              })}
            </p>
            {slideNote(opening.id)}
          </>] satisfies [string, ReactNode]] : []),
        ],
      }
    }
    if (box)
      return {
        title: servedName(plan, box),
        what: boxName(box),
        sections: [
          ['Details', <>
            {textField('Name', box.name ?? '', (t) => edit(setBoxName, box.id, t))}
            {cabinet && textField('Cabinet Code', cabinet.code ?? '', (t) => edit(setBoxCode, box.id, t), { hint: cabinetCodeHint(cabinet) })}
            {textField('Finish', box.finish ?? '', (t) => edit(setBoxFinish, box.id, t))}
            {cabinet && isCasework(cabinet.kind) && textField('Inside finish', cabinet.insideFinish ?? '', (t) => edit(setInsideFinish, box.id, t))}
            {appliance && doorChoices && (
              <label>
                Doors
                <select value={appliance.doors ?? ''} onChange={(e) => record(edit(setApplianceDoors, appliance.id, (e.target.value || undefined) as ApplianceDoors | undefined))}>
                  <option value="">Usual: {APPLIANCE_DOORS[applianceDoors({ ...appliance, doors: undefined })!].toLowerCase()}</option>
                  {doorChoices.map((d) => <option key={d} value={d}>{APPLIANCE_DOORS[d]}</option>)}
                </select>
              </label>
            )}
            {cabinet && isCasework(cabinet.kind) && (['finishedLeft', 'finishedRight'] as const).map((side) => (
              <label key={side} className="check">
                <input
                  type="checkbox"
                  checked={!!cabinet[side]}
                  onChange={(e) => record(edit(setFinishedSide, cabinet.id, side, e.target.checked))}
                />
                {side === 'finishedLeft' ? 'Finished left side' : 'Finished right side'}
              </label>
            ))}
            {cabinet && textField('Notes', cabinet.notes ?? '', (t) => edit(setBoxNotes, box.id, t), { multiline: true })}
            {!cabinet && <p>Utility Points: {linked.map((u) => UTILITIES[u.kind].label).join(', ') || 'none'}</p>}
            {elevationLinks}
          </>],
          ['Size and position', <>
            {molding ? lineFields(molding) : lengthField('Width', box.width, (v) => {
              const next = edit(setBoxSize, box.id, { width: v })
              if (isEndPanel(box.kind)) setNotice(next === project ? NO_ROOM_FOR_PANEL : null)
              return next
            })}
            {lengthField('Depth', box.depth, (v) => edit(setBoxSize, box.id, { depth: v }))}
            {lengthField('Height', box.height, (v) => edit(setBoxSize, box.id, { height: v }))}
            {lengthField('Height off floor', box.elevation, (v) => edit(setBoxSize, box.id, { elevation: v }), 0)}
            {!molding && !('wall' in box && box.wall) && angleField(box.angle, (v) => edit(setBoxSize, box.id, { angle: v }))}
          </>],
          ...(served.includes(box as Appliance | Fixture) ? [['Hookups', hookupFields(box as Appliance | Fixture)] satisfies [string, ReactNode]] : []),
          ...(CUTOUT_KINDS.includes(box.kind) ? [['Cutout', cutoutFields(box as Appliance | Fixture)] satisfies [string, ReactNode]] : []),
          ...(cabinet && isCasework(cabinet.kind) ? [['Front', frontFields(cabinet)] satisfies [string, ReactNode]] : []),
        ],
      }
    if (utilityPoint) {
      const { label } = UTILITIES[utilityPoint.kind]
      const { servedIds = [] } = utilityPoint
      const mover = servedIds.length > 1 && served.find((b) => b.id === servedIds[0])
      return {
        title: label,
        what: label,
        sections: [
          ['Details', <>
            <fieldset className="serves">
              <legend>Serves</legend>
              {served.map((b) => (
                <label key={b.id} className="check">
                  <input
                    type="checkbox"
                    checked={!!utilityPoint.servedIds?.includes(b.id)}
                    onChange={(e) => record(edit(linkUtilityPoint, utilityPoint.id, b.id, e.target.checked))}
                  />
                  {servedName(plan, b)}
                </label>
              ))}
              {!served.length && <p>No Appliances or Fixtures on this plan</p>}
              {mover && <p>Moves with {servedName(plan, mover)}</p>}
            </fieldset>
            {UTILITIES[utilityPoint.kind].group === 'electrical' && <>
              {numberField('Volts', utilityPoint.volts, (volts) => edit(setUtilityPoint, utilityPoint.id, { volts }))}
              {numberField('Amps', utilityPoint.amps, (amps) => edit(setUtilityPoint, utilityPoint.id, { amps }))}
              {utilityPoint.oldRating !== undefined && <p>Was: {utilityPoint.oldRating}</p>}
            </>}
          </>],
          ['Size and position', lengthField('Height off floor', utilityPoint.height, (v) => edit(setUtilityPoint, utilityPoint.id, { height: v }), 0)],
        ],
      }
    }
    if (countertop)
      return {
        title: 'Countertop',
        what: 'Countertop',
        sections: [
          ['Details', <>
            {textField('Material', countertop.material ?? '', (t) => edit(setCountertopMaterial, countertop.id, t))}
            <p>Spans {cabinetsUnder(plan, countertop.id).length} Cabinet(s)</p>
          </>],
          ['Size and position', <>
            {sideFields(countertop.id, countertop.points)}
            {lengthField('Counter height', countertop.height, (v) => edit(setCountertopHeight, countertop.id, v))}
          </>],
        ],
      }
    if (backsplash)
      return {
        title: 'Backsplash',
        what: 'Backsplash',
        sections: [
          ['Details', textField('Material', backsplash.material ?? '', (t) => edit(setBacksplashMaterial, backsplash.id, t))],
          ['Size and position', <>
            {splashField('Start along Wall', backsplash.id, 'offset', backsplash.offset, 0)}
            {splashField('Width', backsplash.id, 'width', backsplash.width)}
            {splashField('Height', backsplash.id, 'height', backsplash.height)}
            {splashField('Height off floor', backsplash.id, 'elevation', backsplash.elevation, 0)}
          </>],
        ],
      }
    if (flooring) return { title: 'Flooring', what: 'Flooring', sections: [['Details', textField('Material', flooring.material, (t) => edit(setFlooringMaterial, flooring.id, t))]] }
    if (space)
      return {
        title: 'Space',
        what: 'Space',
        sections: [
          ['Details', textField('Name', space.name, (t) => edit(setSpaceName, space.id, t))],
          ['Size and position', optionalLengthField('Ceiling height', space.ceilingHeight, (v) => edit(setCeilingHeight, space.id, v))],
        ],
      }
    return null
  }
  const inspector = inspect()
  const cost = screen === 'existing' ? null : budget(shown)
  const fieldSections = inspector?.sections.map(([name]) => name) ?? []
  const usualSection = fieldSections.find((name) => name === lastSection) ?? fieldSections[0] ?? (screen === 'existing' ? null : 'Changes')
  const openSection = opened ? opened.section : usualSection
  const toggleSection = (name: string) => {
    setOpened({ id: selected, section: name === openSection ? null : name })
    setLitSide(null)
    if (name === openSection || !fieldSections.includes(name)) return
    setLastSection(name)
    try {
      localStorage.setItem(LAST_SECTION, name)
    } catch { /* unavailable: it is kept until the page is reloaded */ }
  }
  // A closed section holds nothing, so its fields go away with it and report what could not be saved. The Changes always print.
  const section = (name: string, heading: ReactNode, contents: ReactNode) => {
    const open = name === openSection || (printing && name === 'Changes')
    return (
      <details key={name} open={open}>
        {/* A field left by the press may show a notice, which would move the heading from under the pointer before the click: so it is left on the click. */}
        <summary onMouseDown={(e) => document.activeElement?.matches('aside :is(input, textarea)') && e.preventDefault()} onClick={(e) => (e.preventDefault(), e.currentTarget.focus(), toggleSection(name))}>{heading}</summary>
        {open && contents}
      </details>
    )
  }

  return (
    <div className="editor">
      <ScreenHeader project={project} screen={screen} printTitle="The whole plan, to scale, with dimensions">
        <button aria-pressed={mode === 'select'} onClick={() => pickMode('select')}>
          Select
        </button>
        <button aria-pressed={mode === 'ruler'} onClick={() => pickMode('ruler')}>
          Ruler
        </button>
        <button hidden={readOnly} aria-pressed={mode === 'draw'} onClick={() => pickMode('draw')}>
          Draw Walls
        </button>
        {Object.entries(AREA_TOOLS).map(([tool, name]) => (
          <button key={tool} hidden={readOnly} aria-pressed={mode === tool} onClick={() => pickMode(tool as AreaTool)}>
            {name}
          </button>
        ))}
        <button hidden={readOnly} aria-pressed={mode === 'backsplash'} onClick={() => pickMode('backsplash')}>
          Backsplash
        </button>
        <button onClick={() => setView(fitted())} title="Wheel zooms; middle-drag pans">
          Reset view
        </button>
        {buttons}
        <label className="check">
          <input type="checkbox" checked={measurementsShown(project, screen)} onChange={(e) => toggleMeasurements(e.target.checked)} />
          Show measurements
        </label>
      </ScreenHeader>
      {layout && <style>{`@page { size: letter ${layout.orientation} }`}</style>}
      {layout && <ScaleLine layout={layout} />}
      {layout && <Legend screen={screen} measured={measurements.length > 0} />}
      <div className="workspace">
        {!readOnly && (
          <nav className="palette" aria-label="Palette">
            <h2>Palette</h2>
            {PALETTE.map(([group, kinds]) => (
              // The browser opens a group by itself to show what its Find found there.
              <details key={group} open={group === openGroup} onToggle={(e) => e.currentTarget.open && group !== openGroup && toggleGroup(group)}>
                <summary onClick={(e) => (e.preventDefault(), toggleGroup(group))}>
                  <h3>{group}</h3>
                </summary>
                {kinds.map((k) => (
                  <button
                    key={k}
                    draggable={!isMoldingTool(k)}
                    aria-pressed={mode === k}
                    onDragStart={(e) => e.dataTransfer.setData('text/plain', k)}
                    onClick={() => pickMode(mode === k ? 'select' : k)}
                  >
                    {kindLabel(k)}
                  </button>
                ))}
              </details>
            ))}
          </nav>
        )}
        <svg
          ref={svgRef}
          viewBox={`${shownView.x} ${shownView.y} ${shownView.w} ${shownView.h}`}
          style={paper ? { width: `${paper.w}in`, height: `${paper.h}in` } : undefined}
          onClick={onClick}
          onDoubleClick={onDoubleClick}
          onPointerDownCapture={onPressWhileAsked}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (setDrag(null), setPan(null), setPress(null))}
          onPointerLeave={() => setCursor(null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const kind = e.dataTransfer.getData('text/plain')
            if (!readOnly && isElementKind(kind) && !isMoldingTool(kind)) place(kind, placePoint(kind, e))
          }}
          className={`${pan ? 'panning' : mode === 'select' ? 'select' : mode === 'draw' || mode === 'ruler' || isAreaTool(mode) || isMoldingTool(mode) ? 'draw' : 'place'}${readOnly ? ' change-plan' : ghosted ? ' change-plan with-ghost' : ''}`}
        >
          <PlanContents drawing={ghosted ?? drawing} measurements={measurements} lengths={lengths} sheet={sheet} upp={upp} selected={selected} lit={readOnly ? back?.ids : undefined} linked={linked} grab={grab} holds={!readOnly} pressTape={pressTape} pressLength={pressLength}>
            {countertop && ( // a selected Countertop numbers its Sides, matching its panel's Side fields
              <SideNumbers points={countertop.points} lit={litSide?.id === countertop.id ? litSide.side : null} upp={upp} />
            )}
            {molding && <SideNumbers points={moldingPoints(molding)} open={!molding.closed} lit={litSide?.id === molding.id ? litSide.side : null} upp={upp} />}
            {links.map(({ u, b }) => (
              <line key={u.id + b.id} x1={b.position.x} y1={b.position.y} x2={u.position.x} y2={u.position.y} className="link" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            ))}
          </PlanContents>
          {mode === 'countertop' && outline.length >= 3 && <CountertopFill points={outline} />}
          {molding && mode === 'select' && moldingPoints(molding).map((p, i) => (
            <g key={i} className="dot" onPointerDown={grabDot(molding.id, i)}>
              <circle cx={p.x} cy={p.y} r={12 * upp} className="reach" />
              <circle cx={p.x} cy={p.y} r={5 * upp} />
            </g>
          ))}
          {/* A quick click that lands on the sketch as it goes away would otherwise be lost. */}
          {sketch && (
            <g className={`box cabinets molding ${sketch.kind}`} pointerEvents="none">
              <polygon points={moldingOutline(sketch).map((q) => `${q.x},${q.y}`).join(' ')} />
            </g>
          )}
          {corners.length > 0 && (
            <polyline points={outline.map((q) => `${q.x},${q.y}`).join(' ')} className="preview" strokeWidth={8} fill="none" />
          )}
          {nextCorner?.snapped && <circle cx={nextCorner.point.x} cy={nextCorner.point.y} r={5 * upp} className="snap" />}
          {isMoldingTool(mode) && nextCorner && corners.length > 0 && !samePoint(nextCorner.point, corners.at(-1)) && (
            <LineLength from={corners.at(-1)!} to={nextCorner.point} upp={upp} />
          )}
          {nextEnd && (
            <g className="sketch">
              {firstPoint && <Tape points={[firstPoint, nextEnd]} upp={upp} />}
              {firstPoint && <circle cx={firstPoint.x} cy={firstPoint.y} r={5 * upp} className="snap" />}
              <circle cx={nextEnd.x} cy={nextEnd.y} r={5 * upp} className="snap" />
            </g>
          )}
          {rectangle && (
            <>
              <CountertopFill points={rectangle} />
              <polygon points={rectangle.map((q) => `${q.x},${q.y}`).join(' ')} className="preview" strokeWidth={8} fill="none" />
            </>
          )}
          {preview && (
            <>
              <polygon points={wallCorners(preview).map((q) => `${q.x},${q.y}`).join(' ')} className="preview new-wall" strokeWidth={8} />
              {cornersOf([...plan.walls, preview]).filter((c) => c.walls.includes(preview.id)).map((c) => <CornerShape key={c.id} corner={c} />)}
              <DimLabel from={preview.start} to={wallEnd(preview)} angle={preview.angle} thickness={DEFAULT_WALL_THICKNESS} upp={upp}>
                {`${formatLength(preview.length)} · ${preview.angle}°`}
              </DimLabel>
            </>
          )}
          {guide && <line x1={guide.from.x} y1={guide.from.y} x2={guide.to.x} y2={guide.to.y} className="guide" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />}
          {/* Twice, so that it shows on the Wall too where it is shorter. */}
          {resizedWall && ['under', 'preview'].map((name) => (
            <polygon key={name} points={wallCorners(resizedWall).map((q) => `${q.x},${q.y}`).join(' ')} className={`resized ${name}`} />
          ))}
          {asked && <WallEnds wall={wall!} upp={upp} toSvg={toSvg} light={setLitEnd} pick={pickEnd} />}
          {cornerInReach && <circle cx={cornerInReach.x} cy={cornerInReach.y} r={5 * upp} className="snap" />}
        </svg>
        <aside>
          <div className="about">
            {notice && (
              <p role="status" className="notice">
                {notice}
              </p>
            )}
            {asked && <p role="status" className="notice">Click the end of the Wall that should move. Esc cancels.</p>}
            {unsaved.map((message) => <p key={message} role="status" className="notice">{message}</p>)}
            {stackable && stackedHere.length > 1 && stackedHere.includes(stackable) && (
              <section className="stacked" aria-labelledby="stacked-here">
                <p id="stacked-here">Stacked here</p>
                <ul>
                  {stackedHere.map((e) => (
                    <li key={e.id}>
                      <button aria-current={e === stackable || undefined} onClick={() => (setNotice(null), selectAt(e.id, here(stackable)))}>
                        {stackedRow(plan, e)}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {measurement ? (
              <>
                <h2>Measurement</h2>
                <p>Distance: {formatLength(distance(...measurement.points))}</p>
                <p>From: {endText(measurement.from)}</p>
                <p>To: {endText(measurement.to)}</p>
              </>
            ) : inspector ? (
              <>
                <h2>{inspector.title}</h2>
                {!space && spaceLine(selected!)}
              </>
            ) : isAreaTool(mode) ? (
              <>
                {mode === 'countertop' ? (
                  lengthField('Overhang', projectOverhang(project), (v) => setOverhang(project, v), 0)
                ) : (
                  <label>
                    {mode === 'flooring' ? 'Material' : 'Name'}
                    <input value={areaText} onChange={(e) => setAreaText(e.target.value)} placeholder={mode === 'flooring' ? 'e.g. Oak strip' : 'e.g. Dining'} />
                  </label>
                )}
                <p className="hint">
                  {mode === 'countertop' ? 'Drag from corner to corner for a rectangle, or click each corner' : 'Click each corner'}; click the first corner or press Enter to finish. Esc cancels.
                </p>
              </>
            ) : isMoldingTool(mode) ? (
              <>
                <h2>{kindLabel(mode)}</h2>
                <p>Total length, with miters: {formatLength(sketch ? moldingLength(sketch) : 0)}</p>
                <p className="hint">
                  Click each point along the fronts of the Cabinets; click the last point again or press Enter to finish, or click the first to close a loop. Backspace takes back a point; Esc cancels.
                </p>
              </>
            ) : (
              <p className="hint">
                {mode === 'ruler'
                  ? firstEnd ? 'Click the other end to save the Measurement; Esc drops the first.' : 'Click the two ends of a Measurement. Esc goes back to Select.'
                  : readOnly
                  ? 'Click a Plan Element to highlight its Change in the list.'
                  : mode === 'draw'
                  ? 'Click where a Wall starts, then where it ends. Each click starts the next Wall; Esc stops.'
                  : mode === 'select'
                    ? 'Click anything to edit it; drag to move it. Drag from the palette to add.'
                    : mode === 'backsplash'
                      ? 'Click a side of a Wall to place a Backsplash; Esc cancels.'
                      : `Click the plan to place a ${kindLabel(mode).toLowerCase()}; Esc cancels.`}
              </p>
            )}
          </div>
          {inspector?.sections.map(([name, fields]) => section(name, name, fields))}
          {cost &&
            section(
              'Changes',
              <h2>
                Changes <span className="count">({changes(shown).length})</span> <span className="cost">· {dollars(cost.total.expected)}</span>
                {cost.notPriced.length > 0 && <> <small>{cost.notPriced.length} not priced</small></>}
              </h2>,
              <ChangeList
                project={shown}
                heading={false}
                ghosts={readOnly}
                active={readOnly ? selected?.split(WAS)[0] : undefined}
                onSelect={readOnly ? setSelected : (id) => (pickMode('select'), setSpot(null), setSelected(id), setOpened({ id, section: 'Changes' }))}
                restore={screen === 'proposed' ? { refusal: (id) => restoreRefusal(project, id), run: (id) => record(restoreElement(project, id)) } : undefined}
                point={(by, id) => setPointedAt((was) => ({ ...was, [by]: id }))}
              />,
            )}
          {section('Legend', 'Legend', <Legend screen={screen} measured={measurements.length > 0} />)}
          {inspector && elementActions(inspector.what)}
          {measurement && (
            <div className="actions">
              <button className="danger" onClick={removeSelected}>
                Delete Measurement <kbd>Del</kbd>
              </button>
            </div>
          )}
        </aside>
      </div>
    </div>
  )
}

// A marker on each end of a Wall, to pick the one that should move. Where the two are so near that they overlap, the pointer picks the
// nearer one. `light` hears which is pointed at, but not by touch, or focused by keyboard.
function WallEnds({ wall, upp, toSvg, light, pick }: { wall: Wall; upp: number; toSvg: (e: ClientPoint) => Point; light: (end: WallEnd | null) => void; pick: (end: WallEnd) => void }) {
  const ends = [['start', wall.start, -1], ['end', wallEnd(wall), 1]] as const
  const nearer = (e: ClientPoint): WallEnd => {
    const p = toSvg(e)
    return distance(p, wall.start) <= distance(p, wallEnd(wall)) ? 'start' : 'end'
  }
  return ends.map(([end, { x, y }, way]) => (
    <g
      key={end}
      className="wall-end"
      role="button"
      tabIndex={0}
      aria-label={`Move the ${towards(wall.angle, way)} end`}
      onClick={(e) => pick(e.detail ? nearer(e) : end)} // a screen reader's click has no place
      onPointerMove={(e) => e.pointerType !== 'touch' && light(nearer(e))}
      onPointerLeave={() => light(null)}
      onFocus={(e) => e.currentTarget.matches(':focus-visible') && light(end)}
      onBlur={() => light(null)}
      onKeyDown={(e) => {
        if (e.key !== 'Tab' && e.key !== 'Enter' && e.key !== ' ') return
        e.preventDefault()
        if (e.key !== 'Tab') return pick(end)
        const other = [...e.currentTarget.parentElement!.querySelectorAll<SVGGElement>('.wall-end')].find((g) => g !== e.currentTarget)
        other?.focus()
      }}
    >
      <circle cx={x} cy={y} r={END_REACH * upp} className="reach" />
      <circle cx={x} cy={y} r={7 * upp} />
    </g>
  ))
}

// The length of the line of a molding being drawn, beside it.
function LineLength({ from, to, upp }: { from: Point; to: Point; upp: number }) {
  const [x, y] = [to.x - from.x, to.y - from.y]
  return <DimLabel from={from} to={to} angle={(angleOf([from, to]) + 360) % 360} thickness={DEFAULT_WALL_THICKNESS} upp={upp}>{formatLength(Math.hypot(x, y))}</DimLabel>
}

// The number of each Side, or line of a molding, at its middle; the `lit` one is highlighted. `open` points have none from the last to the first.
function SideNumbers({ points, open, lit, upp }: { points: Point[]; open?: boolean; lit: number | null; upp: number }) {
  return (open ? points.slice(0, -1) : points).map((a, i) => {
    const b = points[(i + 1) % points.length]
    const [x, y] = [(a.x + b.x) / 2, (a.y + b.y) / 2]
    return (
      <g key={i} className={`side${i === lit ? ' lit' : ''}`}>
        {i === lit && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={6 * upp} />}
        <text x={x} y={y} dominantBaseline="central" fontSize={15 * upp}>
          {i + 1}
        </text>
      </g>
    )
  })
}

// Text field that commits on Enter or blur (a `multiline` one on blur only: there, Enter starts a new line); an invalid entry is flagged and kept for correction. `light` hears whether
// it is pointed at or focused; `hint` shows greyed while it is empty; `reportUnsaved` hears of an
// invalid entry the field goes away with; `step` gives the text the up (1) and down (-1) arrows change it to. A valid entry may need
// something more, and `commit` then returns 'pending': the field shows it for as long as it is `pending`, and Tab goes `onward` to that.
function Field({ label, value, hint, multiline, commit, pending, inputRef, onward, reportUnsaved, light, step }: { label: string; value: string; hint?: string; multiline?: boolean; commit: (text: string) => boolean | 'pending'; pending?: string; inputRef?: RefObject<HTMLInputElement | null>; onward?: () => void; reportUnsaved: (label: string, text: string) => void; light?: (on: boolean) => void; step?: (text: string, by: 1 | -1) => string }) {
  const [text, setText] = useState(pending ?? value)
  const [bad, setBad] = useState(false)
  const [waiting, setWaiting] = useState(pending !== undefined)
  if (waiting && pending === undefined) { // called off
    setWaiting(false)
    setText(value)
  }
  const refused = useRef<string | null>(null) // the invalid entry, for `reportUnsaved`
  const onGone = useEffectEvent(() => refused.current !== null && reportUnsaved(label, refused.current))
  useLayoutEffect(() => () => void onGone(), [])
  const apply = () => {
    const ok = (text === value && !waiting) || commit(text)
    setBad(!ok)
    refused.current = ok ? null : text
    setWaiting(ok === 'pending')
    if (ok === true) setText(value) // if the domain adjusted the value (e.g. a Cabinet re-snapped), show what it kept
    return ok
  }
  const Input = multiline ? 'textarea' : 'input'
  return (
    // Lit while pointed at or focused: leaving one keeps it lit while the other holds.
    <label
      onMouseEnter={() => light?.(true)}
      onMouseLeave={(e) => {
        if (!e.currentTarget.contains(document.activeElement)) light?.(false)
      }}
    >
      {label}
      <Input
        ref={inputRef as Ref<HTMLInputElement & HTMLTextAreaElement>}
        value={text}
        placeholder={hint}
        aria-invalid={bad}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => light?.(true)}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.matches(':hover')) light?.(false)
          apply()
        }}
        onKeyDown={(e: { key: string; shiftKey: boolean; preventDefault: () => void }) => {
          if (e.key === 'Enter' && !multiline) apply()
          if (onward && e.key === 'Tab' && !e.shiftKey && flushSync(apply) === 'pending') {
            e.preventDefault()
            onward()
          }
          if (step && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault() // or the caret jumps to one end
            setText(step(text, e.key === 'ArrowUp' ? 1 : -1))
          }
        }}
      />
    </label>
  )
}
