import { useEffect, useEffectEvent, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { flushSync } from 'react-dom'
import { newId } from './id.ts'
import { LeftBar } from './LeftBar.tsx'
import { Link, projectPath, SCREEN_TITLES, SCREENS, type Screen } from './router.ts'
import { changePlan, changes, WAS, type Change, type Difference } from './domain/changes.ts'
import { FOOT, formatLength, parseLength } from './domain/length.ts'
import { commit, redo, startHistory, undo } from './domain/history.ts'
import { HOME_VIEW, printLayout } from './domain/print.ts'
import {
  BOXES,
  DEFAULT_WALL_THICKNESS,
  OPENINGS,
  cabinetsUnder,
  countertopCorner,
  countertopRectangle,
  deleteElement,
  drawCountertop,
  drawFlooring,
  drawSpace,
  drawWall,
  measureWall,
  wallJoins,
  joinWalls,
  restoreElement,
  restoreRefusal,
  labelAt,
  moveElement,
  editPlan,
  projectOverhang,
  proposedPlan,
  placeElement,
  snap,
  setBoxName,
  setBoxSize,
  setBoxFinish,
  replaceElement,
  setCountertopHeight,
  setCountertopMaterial,
  setFlooringMaterial,
  setOpeningSize,
  setOverhang,
  setSideLength,
  setSpaceName,
  sideLengthRefusal,
  sideLengths,
  setWallAngle,
  setWallLength,
  setWallLoadBearing,
  setWallThickness,
  wallEnd,
  wallPoint,
  UTILITIES,
  detachUtilityPoint,
  linkUtilityPoint,
  setUtilityPoint,
  utilityPointsOf,
  servedElements,
  type Plan,
  spaceOf,
  type Box,
  type ElementKind,
  type Opening,
  type OpeningKind,
  type Point,
  type ProjectDocument,
  type Wall,
} from './domain/project.ts'

// The view opens on HOME_VIEW; zoom is held between these widths of plan.
const MIN_VIEW = 2 * FOOT
const MAX_VIEW = 300 * FOOT
type View = { x: number; y: number; w: number; h: number }
const CSS_PX_PER_INCH = 96
type ClientPoint = { clientX: number; clientY: number }
type Pan = { clientX: number; clientY: number; view: View; scale: number }

// The palette groups the Owner-Builder has closed, kept in this browser: one key, so both editable plans share it.
const CLOSED_GROUPS = 'kitchen-app.palette.closed'
const readClosedGroups = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(CLOSED_GROUPS) ?? '[]')
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

const PALETTE: [string, ElementKind[]][] = [
  ['Opening', ['door', 'window', 'cased-opening']],
  ['Cabinet', ['base-cabinet', 'wall-cabinet', 'tall-cabinet', 'island']],
  ['Appliance', ['range', 'cooktop', 'wall-oven', 'fridge', 'dishwasher', 'microwave', 'hood']],
  ['Fixture', ['sink', 'faucet']],
  ['Utility', ['water-supply', 'drain', 'outlet', 'switch', 'light', 'gas', 'hvac-register']],
]
const isOpeningKind = (k: string): k is OpeningKind => k in OPENINGS
const isElementKind = (k: string): k is ElementKind => isOpeningKind(k) || k in BOXES || k in UTILITIES
const kindLabel = (k: ElementKind) => (isOpeningKind(k) ? OPENINGS[k] : k in UTILITIES ? UTILITIES[k as keyof typeof UTILITIES] : BOXES[k as Box['kind']]).label

// What a Utility Point shows on the plan: one letter in a circle, coloured by its trade.
const UTILITY_MARKS = { 'water-supply': 'W', drain: 'D', outlet: 'O', switch: 'S', light: 'L', gas: 'G', 'hvac-register': 'H' } as const
const UTILITY_R = 5 * 16 // 5" radius
const COUNTERTOP_LINES = 6 * 16 // 6" between a Countertop's diagonal lines

// A box's own name if it has one; otherwise its kind's.
const boxName = (b: Box) => b.name ?? BOXES[b.kind].label

// A box's own name if it has one; otherwise a Served Element's kind, numbered when the plan has more than one of its
// kind ("Sink 2"), counting named ones too so numbers never shift on a rename.
function servedName(plan: Plan, b: Box) {
  if (b.name) return b.name
  const same = servedElements(plan).filter((o) => o.kind === b.kind)
  return same.length > 1 ? `${BOXES[b.kind].label} ${same.findIndex((o) => o.id === b.id) + 1}` : BOXES[b.kind].label
}

// Areas are drawn corner by corner, or a Countertop by dragging out a rectangle; Flooring and Spaces take their material or name before they are finished.
const AREA_TOOLS = { countertop: 'Countertop', flooring: 'Flooring', space: 'Space' } as const
type AreaTool = keyof typeof AREA_TOOLS
const isAreaTool = (m: string): m is AreaTool => m in AREA_TOOLS
// Within this of the first corner, a click closes the area.
const CLOSE = 3 * 16
// A press that moves no further than this many screen pixels is still a click.
const CLICK_SLOP = 4
// A Countertop being dragged out from where it was pressed; `to`, the pointer, once the press has become a drag. Neither
// is snapped: `countertopRectangle` does that.
type Press = ClientPoint & { pointerId: number; from: Point; to?: Point }

type Mode = 'draw' | 'select' | AreaTool | ElementKind // an ElementKind means "click the plan to place one"
type Drag = { id: string; grab: Point; doc: ProjectDocument }
type Props = { project: ProjectDocument; screen: Exclude<Screen, 'tasks'>; onChange: (p: ProjectDocument) => void }

export function PlanEditor({ project, screen, onChange }: Props) {
  const readOnly = screen === 'change-plan' // the Change Plan draws the Changes; it cannot be edited
  const [mode, setMode] = useState<Mode>('select')
  const [start, setStart] = useState<Point | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [litSide, setLitSide] = useState<{ id: string; side: number } | null>(null) // the Side whose field is pointed at or focused
  const [corners, setCorners] = useState<Point[]>([])
  const [press, setPress] = useState<Press | null>(null)
  const dragged = useRef(false) // the press became a drag, so the click its release fires places no corner
  const [areaText, setAreaText] = useState('')
  const [history, setHistory] = useState(() => startHistory(project))
  const [view, setView] = useState(HOME_VIEW)
  const [closedGroups, setClosedGroups] = useState(readClosedGroups)
  // Reads the element, not the click: the toggle event also fires when React first renders a group open.
  const toggleGroup = (group: string, open: boolean) => {
    const next = closedGroups.filter((g) => g !== group).concat(open ? [] : [group])
    setClosedGroups(next)
    try {
      localStorage.setItem(CLOSED_GROUPS, JSON.stringify(next))
    } catch { /* unavailable: the groups are kept until the page is reloaded */ }
  }
  const [pan, setPan] = useState<Pan | null>(null)
  const [size, setSize] = useState({ w: 1, h: 1 })
  const [printing, setPrinting] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)

  // Every edit is recorded here so it can be undone. (PlanEditor is keyed by Project, so history is per Project.)
  const record = (next: ProjectDocument) => {
    setHistory(commit(history, next))
    onChange(next)
  }
  const travel = (step: typeof undo) => {
    const h = step(history)
    if (h === history) return
    setHistory(h)
    setDrag(null)
    setStart(null)
    setCorners([])
    setPress(null)
    setSelected(null)
    onChange(h.present)
  }

  // Runs a command on the plan this screen shows.
  const edit = <A extends unknown[]>(cmd: (p: Plan, ...args: A) => Plan, ...args: A) =>
    readOnly ? project : editPlan(project, screen === 'proposed' ? 'proposed' : 'existing', (p) => cmd(p, ...args))
  const shown = drag?.doc ?? project // a drag shows its result live and saves once on release
  const changeDrawing = readOnly ? changePlan(shown) : undefined
  const plan = changeDrawing?.plan ?? (screen === 'proposed' ? proposedPlan(shown) : shown.existingPlan)
  // A Plan Element's Change Plan classes (its Change Kinds, and `ghost` for where a removed or relocated one stood).
  const changeClass = (id: string) => changeDrawing?.marks.get(id) ?? ''
  const boxes: Box[] = [...plan.cabinets, ...plan.appliances, ...plan.fixtures]
  const picked = readOnly ? null : selected // nothing has an inspector on the Change Plan
  const wall = plan.walls.find((w) => w.id === picked)
  const opening = plan.openings.find((o) => o.id === picked)
  const box = boxes.find((b) => b.id === picked)
  const countertop = plan.countertops.find((t) => t.id === picked)
  const flooring = plan.flooring.find((f) => f.id === picked)
  const space = plan.spaces.find((s) => s.id === picked)
  const utilityPoint = plan.utilityPoints.find((u) => u.id === picked)
  const served = servedElements(plan)
  // Selecting a Served Element, or one of its Utility Points, shows the whole group: a dashed line to each point.
  const focus = served.find((b) => b.id === (utilityPoint?.servedId ?? picked))
  const linked = focus ? utilityPointsOf(plan, focus.id) : []
  // Where an area's corner placed at `p` lands, `snapped` if on a cabinet's; one that closes a Countertop, on its first.
  const closes = (p: Point) => corners.length >= 3 && Math.hypot(p.x - corners[0].x, p.y - corners[0].y) <= CLOSE
  const landing = (p: Point): { point: Point; snapped?: boolean } => {
    if (mode !== 'countertop') return { point: p }
    if (closes(p)) return { point: corners[0] }
    const { point, angle } = countertopCorner(plan, p, projectOverhang(project))
    return { point, snapped: angle !== undefined }
  }
  const nextCorner = cursor && landing(cursor)
  // What is being drawn so far: an area's corners and the pointer, or the rectangle dragged out.
  const outline = [...corners, ...(nextCorner ? [nextCorner.point] : [])]
  const rectangle = press?.to && countertopRectangle(plan, press.from, press.to, projectOverhang(project))
  const preview = start && cursor ? measureWall(start, cursor, plan.walls) : null
  // Printed, the whole plan is drawn to scale, sized in CSS inches.
  const layout = printing ? printLayout(plan) : null
  const shownView = layout?.view ?? view
  const paper = layout?.paper
  // Plan units per screen pixel ("meet" fits the tighter axis), so labels can hold a fixed on-screen size.
  const upp = paper ? shownView.w / (paper.w * CSS_PX_PER_INCH) : Math.max(view.w / size.w, view.h / size.h)

  const removeSelected = () => {
    if (!selected) return
    record(edit(deleteElement, selected))
    setSelected(null)
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (readOnly) return
    if (e.key === 'Escape') {
      setStart(null)
      setCorners([])
      setPress(null)
      if (mode !== 'draw') setMode('select')
    }
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
    if (e.key === 'Enter' && isAreaTool(mode) && !(typing && mode === 'countertop')) finishArea(mode) // there, it sets the Overhang
    const modified = e.metaKey || e.ctrlKey || e.altKey
    const key = e.key.toLowerCase()
    if ((e.metaKey || e.ctrlKey) && !typing && (key === 'z' || key === 'y')) {
      e.preventDefault()
      travel(key === 'y' || e.shiftKey ? redo : undo)
    }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && !modified && selected) {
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
  // As toPlan, but unsnapped for the Countertop tool, whose corners may snap to a cabinet's instead.
  const toCorner = (e: ClientPoint): Point => {
    if (mode !== 'countertop') return toPlan(e)
    const { x, y } = toSvg(e)
    return { x, y }
  }

  const place = (kind: ElementKind, at: Point) => {
    const id = newId()
    const next = edit(placeElement, id, kind, at)
    if (next === project) return setNotice(`A ${kindLabel(kind).toLowerCase()} sits within a Wall: drop it on one.`)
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
          ? `A Countertop ${points.length < 3 ? 'needs at least three corners and ' : ''}must cover a Base Cabinet or Island.`
          : `${AREA_TOOLS[tool]} needs at least three corners and a ${tool === 'flooring' ? 'material' : 'name'}; press Enter when ready.`,
      )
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
    if (mode !== 'draw') return place(mode, p)
    if (start) {
      const next = edit(drawWall, newId(), start, p)
      if (next !== project) record(next)
    }
    setStart(p) // chain: the next Wall starts where this one ended
  }

  // In Select mode, pressing an element selects it and starts dragging it.
  const grab = (id: string) => (e: PointerEvent<SVGGElement>) => {
    if (mode !== 'select' || e.button !== 0) return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    setSelected(id)
    setDrag({ id, grab: toPlan(e), doc: project })
  }

  // Middle-drag pans in any mode; in Select mode, so does dragging empty plan. With the Countertop tool, a drag before
  // any corner is placed draws a rectangle.
  const onPointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if (press) return // a second finger
    dragged.current = false
    if (mode === 'countertop' && e.button === 0 && !corners.length) {
      svgRef.current!.setPointerCapture(e.pointerId)
      return setPress({ pointerId: e.pointerId, clientX: e.clientX, clientY: e.clientY, from: toCorner(e) })
    }
    if (mode === 'select') {
      if (document.activeElement instanceof HTMLElement) document.activeElement.blur() // commit an inspector Field before it unmounts
      setSelected(null)
    }
    if (e.button !== 1 && !(e.button === 0 && mode === 'select')) return
    if (e.button === 1) e.preventDefault() // no middle-click autoscroll
    svgRef.current!.setPointerCapture(e.pointerId)
    setPan({ clientX: e.clientX, clientY: e.clientY, view, scale: upp })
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
    const p = toPlan(e)
    setCursor(toCorner(e))
    const pulled = dragOut(e)
    if (pulled) setPress(pulled)
    if (!drag) return
    const by = { x: p.x - drag.grab.x, y: p.y - drag.grab.y }
    setDrag({ ...drag, doc: by.x || by.y ? edit(moveElement, drag.id, by) : project })
  }

  const onPointerUp = (e: PointerEvent<SVGSVGElement>) => {
    if (drag && drag.doc !== project) record(drag.doc)
    const pulled = dragOut(e) // where it is released: the last move may not have been rendered yet
    if (pulled) finishArea('countertop', countertopRectangle(plan, pulled.from, pulled.to, projectOverhang(project)))
    if (press?.pointerId === e.pointerId) setPress(null)
    setDrag(null)
    setPan(null)
  }

  const pickMode = (m: Mode) => {
    setMode(m)
    setStart(null)
    setCorners([])
    setPress(null)
    setNotice(null)
    setAreaText(m === 'space' && !plan.spaces.length ? 'Kitchen' : '')
    if (m !== 'select') setSelected(null)
  }

  // Commits a document from the inspector; false (field flagged) when the domain refused the value.
  const apply = (next: ProjectDocument) => next !== project && (record(next), true)
  const lengthField = (label: string, value: number, set: (v: number) => ProjectDocument, min = 1) => (
    <Field
      key={`${selected}-${label}-${value}`}
      label={label}
      value={formatLength(value)}
      commit={(t) => {
        const v = parseLength(t, min)
        return v !== null && apply(set(v))
      }}
    />
  )
  const angleField = (value: number, set: (v: number) => ProjectDocument) => (
    <Field
      key={`${selected}-angle-${value}`}
      label="Angle (°)"
      value={String(Math.round(value * 10) / 10)}
      commit={(t) => {
        const v = Number(t)
        return t.trim() !== '' && Number.isFinite(v) && apply(set(v))
      }}
    />
  )
  const textField = (label: string, value: string, set: (t: string) => ProjectDocument) => (
    <Field key={`${selected}-${label}-${value}`} label={label} value={value} commit={(t) => apply(set(t))} />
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
        commit={(t) => {
          const v = parseLength(t)
          if (v === null) return false
          const refused = sideLengthRefusal(plan, id, i, v)
          setNotice(refused ?? null)
          return refused ? true : apply(edit(setSideLength, id, i, v))
        }}
      />
    ))
  const spaceLine = (id: string) => <p className="space-of">Space: {spaceOf(plan, id)?.name ?? 'none'}</p>
  const elementActions = (what: string) => (
    <>
      {screen === 'proposed' && !wall && !space && (
        <button onClick={() => { const id = newId(); record(edit(replaceElement, selected!, id)); setSelected(id) }}>Replace {what}</button>
      )}
      <button className="danger" onClick={removeSelected}>
        Delete {what} <kbd>Del</kbd>
      </button>
    </>
  )

  return (
    <div className="editor">
      <header>
        <Link href="/">← Projects</Link>
        <h1>
          {project.name}
        </h1>
        <nav aria-label="Plans">
          {SCREENS.map((s) => (
            <Link key={s} href={projectPath(project.id, s)} aria-current={s === screen ? 'page' : undefined}>
              {SCREEN_TITLES[s]}
            </Link>
          ))}
        </nav>
        <button hidden={readOnly} aria-pressed={mode === 'select'} onClick={() => pickMode('select')}>
          Select
        </button>
        <button hidden={readOnly} aria-pressed={mode === 'draw'} onClick={() => pickMode('draw')}>
          Draw Walls
        </button>
        {Object.entries(AREA_TOOLS).map(([tool, name]) => (
          <button key={tool} hidden={readOnly} aria-pressed={mode === tool} onClick={() => pickMode(tool as AreaTool)}>
            {name}
          </button>
        ))}
        <button onClick={() => setView(HOME_VIEW)} title="Wheel zooms; middle-drag pans">
          Reset view
        </button>
        <button hidden={readOnly} disabled={!history.past.length} onClick={() => travel(undo)} title="Undo (Ctrl+Z)">
          Undo
        </button>
        <button hidden={readOnly} disabled={!history.future.length} onClick={() => travel(redo)} title="Redo (Ctrl+Shift+Z)">
          Redo
        </button>
        <button onClick={() => print()} title="The whole plan, to scale, with dimensions">
          Print
        </button>
      </header>
      {layout && <style>{`@page { size: letter ${layout.orientation} }`}</style>}
      {layout && <p className="scale">Scale {layout.scale.label} when printed at 100% (actual size). Dimensions are in inches.</p>}
      {layout && <Legend changePlan={readOnly} />}
      <div className="workspace">
        <LeftBar>
          {!readOnly && (
            <nav className="palette" aria-label="Palette">
              {PALETTE.map(([group, kinds]) => (
                <details key={group} open={!closedGroups.includes(group)} onToggle={(e) => toggleGroup(group, e.currentTarget.open)}>
                  <summary>
                    <h2>{group}</h2>
                  </summary>
                  {kinds.map((k) => (
                    <button
                      key={k}
                      draggable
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
        </LeftBar>
        <svg
          ref={svgRef}
          viewBox={`${shownView.x} ${shownView.y} ${shownView.w} ${shownView.h}`}
          style={paper ? { width: `${paper.w}in`, height: `${paper.h}in` } : undefined}
          preserveAspectRatio="xMinYMin meet"
          onClick={onClick}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (setDrag(null), setPan(null), setPress(null))}
          onPointerLeave={() => setCursor(null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const kind = e.dataTransfer.getData('text/plain')
            if (!readOnly && isElementKind(kind)) place(kind, toPlan(e))
          }}
          className={`${pan ? 'panning' : mode === 'select' ? 'select' : mode === 'draw' || isAreaTool(mode) ? 'draw' : 'place'}${readOnly ? ' change-plan' : ''}`}
        >
          <defs>
            <pattern id="grid" width={FOOT} height={FOOT} patternUnits="userSpaceOnUse">
              <path d={`M ${FOOT} 0 L 0 0 0 ${FOOT}`} fill="none" className="grid-line" strokeWidth={6} />
            </pattern>
            <pattern id="countertop-lines" width={COUNTERTOP_LINES} height={COUNTERTOP_LINES} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <path d={`M ${COUNTERTOP_LINES / 2} 0 V ${COUNTERTOP_LINES}`} className="countertop-line" strokeWidth={6} />
            </pattern>
            {readOnly && ( // a fixed on-screen size at any zoom
              <marker id="arrow" viewBox="0 0 12 12" refX="12" refY="6" orient="auto" markerUnits="userSpaceOnUse" markerWidth={12 * upp} markerHeight={12 * upp}>
                <path d="M 0 0 L 12 6 L 0 12 Z" className="arrowhead" />
              </marker>
            )}
          </defs>
          <rect x={shownView.x} y={shownView.y} width={layout ? shownView.w : size.w * upp} height={layout ? shownView.h : size.h * upp} fill="url(#grid)" />
          {plan.spaces.map((a) => (
            <AreaShape key={a.id} points={a.points} kind="space" label={a.name} selected={a.id === selected} onPointerDown={grab(a.id)} />
          ))}
          {plan.flooring.map((a) => (
            <AreaShape key={a.id} points={a.points} kind="flooring" className={changeClass(a.id)} label={a.material} selected={a.id === selected} onPointerDown={grab(a.id)} />
          ))}
          {plan.walls.map((w) => {
            const end = wallEnd(w)
            return (
              <g key={w.id} onPointerDown={grab(w.id)} className={changeClass(w.id)}>
                <line
                  x1={w.start.x}
                  y1={w.start.y}
                  x2={end.x}
                  y2={end.y}
                  strokeWidth={w.thickness + (changeClass(w.id) === 'add' ? 16 : 0)}
                  strokeLinecap="square"
                  className={`wall${w.loadBearing ? ' load-bearing' : ''}${w.id === selected ? ' selected' : ''}`}
                />
                <DimLabel from={w.start} to={end} angle={w.angle} thickness={w.thickness} upp={upp}>
                  {formatLength(w.length)}
                </DimLabel>
              </g>
            )
          })}
          {plan.openings.map((o) => {
            const w = plan.walls.find((w) => w.id === (o.id.endsWith(WAS) ? o.wallId + WAS : o.wallId))
            return w && <OpeningShape key={o.id} o={o} w={w} upp={upp} className={changeClass(o.id)} selected={o.id === selected} onPointerDown={grab(o.id)} />
          })}
          {boxes.map((b) => {
            const { x, y, angle } = labelAt(b)
            return (
            <g key={b.id} onPointerDown={grab(b.id)} className={`box ${BOXES[b.kind].group} ${b.kind}${b.id === selected ? ' selected' : ''}${changeClass(b.id) ? ` ${changeClass(b.id)}` : ''}`}>
              <g transform={`translate(${b.position.x} ${b.position.y}) rotate(${b.angle})`}>
                <rect x={-b.width / 2} y={-b.depth / 2} width={b.width} height={b.depth} />
                {/* its front, drawn heavier; a Faucet is too small for one to mean anything */}
                {b.kind !== 'faucet' && <line x1={-b.width / 2} y1={b.depth / 2} x2={b.width / 2} y2={b.depth / 2} className="front" />}
              </g>
              <text x={x} y={y} transform={`rotate(${angle} ${x} ${y})`} dominantBaseline="middle" className="label">
                {/* name above, width below, just inside the front so a box over this one leaves them clear */}
                <tspan x={x} dy="-0.6em">{boxName(b)}</tspan>
                <tspan x={x} dy="1.2em">{formatLength(b.width)}</tspan>
              </text>
            </g>
            )
          })}
          {plan.countertops.map((a) => (
            <AreaShape key={a.id} points={a.points} kind="countertop" className={changeClass(a.id)} selected={a.id === selected} onPointerDown={grab(a.id)} />
          ))}
          {countertop && ( // a selected Countertop numbers its Sides, matching its panel's Side fields
            <SideNumbers points={countertop.points} lit={litSide?.id === countertop.id ? litSide.side : null} upp={upp} />
          )}
          {focus &&
            linked.map((u) => (
              <line key={u.id} x1={focus.position.x} y1={focus.position.y} x2={u.position.x} y2={u.position.y} className="link" strokeWidth={2} vectorEffect="non-scaling-stroke" />
            ))}
          {plan.utilityPoints.map((u) => (
            <g
              key={u.id}
              onPointerDown={grab(u.id)}
              className={`utility ${UTILITIES[u.kind].group}${u.id === selected ? ' selected' : ''}${changeClass(u.id) ? ` ${changeClass(u.id)}` : ''}${linked.includes(u) ? ' linked' : ''}`}
            >
              <circle cx={u.position.x} cy={u.position.y} r={UTILITY_R} />
              <text x={u.position.x} y={u.position.y} dominantBaseline="central" className="mark">
                {UTILITY_MARKS[u.kind]}
              </text>
            </g>
          ))}
          {changeDrawing?.arrows.map((a) => (
            <line key={a.id} x1={a.from.x} y1={a.from.y} x2={a.to.x} y2={a.to.y} className="arrow" strokeWidth={3} vectorEffect="non-scaling-stroke" markerEnd="url(#arrow)" />
          ))}
          {mode === 'countertop' && outline.length >= 3 && <CountertopFill points={outline} />}
          {corners.length > 0 && (
            <polyline points={outline.map((q) => `${q.x},${q.y}`).join(' ')} className="preview" strokeWidth={8} fill="none" />
          )}
          {nextCorner?.snapped && <circle cx={nextCorner.point.x} cy={nextCorner.point.y} r={5 * upp} className="snap" />}
          {rectangle && (
            <>
              <CountertopFill points={rectangle} />
              <polygon points={rectangle.map((q) => `${q.x},${q.y}`).join(' ')} className="preview" strokeWidth={8} fill="none" />
            </>
          )}
          {mode === 'draw' && start && cursor && preview && (
            <>
              <line x1={start.x} y1={start.y} x2={cursor.x} y2={cursor.y} className="preview" strokeWidth={8} />
              <DimLabel from={start} to={cursor} angle={preview.angle} thickness={DEFAULT_WALL_THICKNESS} upp={upp}>
                {`${formatLength(preview.length)} · ${Math.round(preview.angle) % 360}°`}
              </DimLabel>
            </>
          )}
        </svg>
        <aside>
          <details className="legend-panel">
            <summary>Legend</summary>
            <Legend changePlan={readOnly} />
          </details>
          {notice && (
            <p role="status" className="notice">
              {notice}
            </p>
          )}
          {wall ? (
            <>
              <h2>Wall</h2>
              {spaceLine(wall.id)}
              {lengthField('Length', wall.length, (v) => edit(setWallLength, wall.id, v))}
              {angleField(wall.angle, (v) => edit(setWallAngle, wall.id, v))}
              {lengthField('Thickness', wall.thickness, (v) => edit(setWallThickness, wall.id, v))}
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
              {elementActions('Wall')}
            </>
          ) : opening ? (
            <>
              <h2>{OPENINGS[opening.kind].label}</h2>
              {spaceLine(opening.id)}
              {lengthField('Width', opening.width, (v) => edit(setOpeningSize, opening.id, { width: v }))}
              {lengthField('Height', opening.height, (v) => edit(setOpeningSize, opening.id, { height: v }))}
              {lengthField('Sill height', opening.sillHeight, (v) => edit(setOpeningSize, opening.id, { sillHeight: v }), 0)}
              {elementActions(OPENINGS[opening.kind].label)}
            </>
          ) : box ? (
            <>
              <h2>{servedName(plan, box)}</h2>
              {textField('Name', box.name ?? '', (t) => edit(setBoxName, box.id, t))}
              {spaceLine(box.id)}
              {lengthField('Width', box.width, (v) => edit(setBoxSize, box.id, { width: v }))}
              {lengthField('Depth', box.depth, (v) => edit(setBoxSize, box.id, { depth: v }))}
              {lengthField('Height', box.height, (v) => edit(setBoxSize, box.id, { height: v }))}
              {lengthField('Height off floor', box.elevation, (v) => edit(setBoxSize, box.id, { elevation: v }), 0)}
              {textField('Finish', box.finish ?? '', (t) => edit(setBoxFinish, box.id, t))}
              {!('wall' in box && box.wall) && angleField(box.angle, (v) => edit(setBoxSize, box.id, { angle: v }))}
              {box === focus && <p>Utility Points: {linked.map((u) => UTILITIES[u.kind].label).join(', ') || 'none'}</p>}
              {elementActions(boxName(box))}
            </>
          ) : utilityPoint ? (
            <>
              <h2>{UTILITIES[utilityPoint.kind].label}</h2>
              {spaceLine(utilityPoint.id)}
              <label>
                Serves
                <select
                  value={utilityPoint.servedId ?? ''}
                  onChange={(e) =>
                    record(e.target.value ? edit(linkUtilityPoint, utilityPoint.id, e.target.value) : edit(detachUtilityPoint, utilityPoint.id))
                  }
                >
                  <option value="">Nothing (detached)</option>
                  {served.map((b) => (
                    <option key={b.id} value={b.id}>
                      {servedName(plan, b)}
                    </option>
                  ))}
                </select>
              </label>
              {lengthField('Height off floor', utilityPoint.height, (v) => edit(setUtilityPoint, utilityPoint.id, { height: v }), 0)}
              {utilityPoint.rating !== undefined && textField('Rating', utilityPoint.rating, (t) => edit(setUtilityPoint, utilityPoint.id, { rating: t }))}
              {elementActions(UTILITIES[utilityPoint.kind].label)}
            </>
          ) : countertop ? (
            <>
              <h2>Countertop</h2>
              {spaceLine(countertop.id)}
              <p>Spans {cabinetsUnder(plan, countertop.id).length} Cabinet(s)</p>
              {sideFields(countertop.id, countertop.points)}
              {lengthField('Counter height', countertop.height, (v) => edit(setCountertopHeight, countertop.id, v))}
              {textField('Material', countertop.material ?? '', (t) => edit(setCountertopMaterial, countertop.id, t))}
              {elementActions('Countertop')}
            </>
          ) : flooring ? (
            <>
              <h2>Flooring</h2>
              {spaceLine(flooring.id)}
              {textField('Material', flooring.material, (t) => edit(setFlooringMaterial, flooring.id, t))}
              {elementActions('Flooring')}
            </>
          ) : space ? (
            <>
              <h2>Space</h2>
              {textField('Name', space.name, (t) => edit(setSpaceName, space.id, t))}
              {elementActions('Space')}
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
          ) : (
            <p className="hint">
              {readOnly
                ? 'Click a Plan Element to highlight its Change in the list.'
                : mode === 'draw'
                ? 'Click to place corners. Each click starts the next Wall; Esc stops.'
                : mode === 'select'
                  ? 'Click anything to edit it; drag to move it. Drag from the palette to add.'
                  : `Click the plan to place a ${kindLabel(mode).toLowerCase()}; Esc cancels.`}
            </p>
          )}
          {screen !== 'existing' && (
            <ChangeList
              changes={changes(shown)}
              ghosts={readOnly}
              active={readOnly ? selected?.split(WAS)[0] : undefined}
              onSelect={readOnly ? setSelected : (id) => (pickMode('select'), setSelected(id))}
              restore={screen === 'proposed' ? { refusal: (id) => restoreRefusal(project, id), run: (id) => record(restoreElement(project, id)) } : undefined}
            />
          )}
        </aside>
      </div>
    </div>
  )
}

// An Opening drawn as a gap in its Wall: a door adds its leaf and swing, a window a glazing line.
// Its width is labelled on the side of the Wall away from the Wall's own length.
function OpeningShape({ o, w, upp, className, selected, onPointerDown }: { o: Opening; w: Wall; upp: number; className?: string; selected: boolean; onPointerDown: (e: PointerEvent<SVGGElement>) => void }) {
  const a = wallPoint(w, o.offset)
  const b = wallPoint(w, o.offset + o.width)
  const leaf = wallPoint(w, o.offset, o.width)
  return (
    <g onPointerDown={onPointerDown} className={`opening ${o.kind}${className ? ` ${className}` : ''}${selected ? ' selected' : ''}`}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={w.thickness + 2} className="gap" />
      {o.kind === 'window' && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={12} className="mark" />}
      {o.kind === 'door' && (
        <>
          <line x1={a.x} y1={a.y} x2={leaf.x} y2={leaf.y} strokeWidth={12} className="mark" />
          <path d={`M ${b.x} ${b.y} A ${o.width} ${o.width} 0 0 1 ${leaf.x} ${leaf.y}`} strokeWidth={6} className="mark swing" />
        </>
      )}
      <DimLabel from={b} to={a} angle={(w.angle + 180) % 360} thickness={w.thickness} upp={upp}>
        {formatLength(o.width)}
      </DimLabel>
    </g>
  )
}

// A Countertop's see-through grey and the lines across it, without its outline. Paths, so that the rules that colour an
// outline by its Change Kind or selection, which name polygons, leave them grey.
function CountertopFill({ points }: { points: Point[] }) {
  const d = `M ${points.map((q) => `${q.x} ${q.y}`).join(' L ')} Z`
  return (
    <g className="countertop-fill">
      <path d={d} />
      <path d={d} fill="url(#countertop-lines)" fillOpacity={1} />
    </g>
  )
}

// A Countertop, Flooring or Space: selected by its outline (and label), so clicks inside reach what sits on it.
function AreaShape({ points, kind, className, label, selected, onPointerDown }: { points: Point[]; kind: AreaTool; className?: string; label?: string; selected: boolean; onPointerDown: (e: PointerEvent<SVGGElement>) => void }) {
  const mid = { x: points.reduce((s, q) => s + q.x, 0) / points.length, y: points.reduce((s, q) => s + q.y, 0) / points.length }
  return (
    <g onPointerDown={onPointerDown} className={`area ${kind}${className ? ` ${className}` : ''}${selected ? ' selected' : ''}`}>
      {kind === 'countertop' && <CountertopFill points={points} />}
      <polygon points={points.map((q) => `${q.x},${q.y}`).join(' ')} />
      {label && (
        <text x={mid.x} y={mid.y} dominantBaseline="middle" className="area-label">
          {label}
        </text>
      )}
    </g>
  )
}

// Each Side's number at its middle; the `lit` Side is highlighted.
function SideNumbers({ points, lit, upp }: { points: Point[]; lit: number | null; upp: number }) {
  return points.map((a, i) => {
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

// Dimension label beside a Wall, offset along its normal and never upside down; a fixed on-screen size at any zoom.
function DimLabel({ from, to, angle, thickness, upp, children }: { from: Point; to: Point; angle: number; thickness: number; upp: number; children: string }) {
  const rad = (angle * Math.PI) / 180
  const off = thickness / 2 + 14 * upp
  const x = (from.x + to.x) / 2 + Math.sin(rad) * off
  const y = (from.y + to.y) / 2 - Math.cos(rad) * off
  const readable = angle > 90 && angle <= 270 ? angle - 180 : angle
  return (
    <text x={x} y={y} transform={`rotate(${readable} ${x} ${y})`} dominantBaseline="middle" className="dim" fontSize={15 * upp}>
      {children}
    </text>
  )
}

// Text field that commits on Enter or blur; an invalid entry is flagged and kept for correction. `light` hears whether
// it is pointed at or focused.
function Field({ label, value, commit, light }: { label: string; value: string; commit: (text: string) => boolean; light?: (on: boolean) => void }) {
  const [text, setText] = useState(value)
  const [bad, setBad] = useState(false)
  const apply = () => {
    if (text === value) return
    const ok = commit(text)
    setBad(!ok)
    if (ok) setText(value) // if the domain adjusted the value (e.g. a Cabinet re-snapped), show what it kept
  }
  return (
    // Lit while pointed at or focused: leaving one keeps it lit while the other holds.
    <label
      onMouseEnter={() => light?.(true)}
      onMouseLeave={(e) => {
        if (!e.currentTarget.contains(document.activeElement)) light?.(false)
      }}
    >
      {label}
      <input
        value={text}
        aria-invalid={bad}
        onChange={(e) => setText(e.target.value)}
        onFocus={() => light?.(true)}
        onBlur={(e) => {
          if (!e.currentTarget.parentElement?.matches(':hover')) light?.(false)
          apply()
        }}
        onKeyDown={(e) => e.key === 'Enter' && apply()}
      />
    </label>
  )
}

// How the drawing is marked, drawn with the plan's own classes so a swatch always looks like what it explains. The
// Change Kinds and ghosts only mean something on the Change Plan.
function Legend({ changePlan }: { changePlan: boolean }) {
  const box = (className: string) => (
    <svg viewBox="0 0 240 160" aria-hidden className={changePlan ? 'change-plan' : undefined}>
      <g className={`box ${className}`}>
        <rect x={20} y={20} width={200} height={120} />
        <line x1={20} y1={140} x2={220} y2={140} className="front" />
      </g>
    </svg>
  )
  // As big as the boxes, but placed where two of the plan's lines cross it.
  const countertop = [{ x: 88, y: 20 }, { x: 288, y: 20 }, { x: 288, y: 140 }, { x: 88, y: 140 }]
  return (
    <ul className="legend">
      <li>{box('cabinets base-cabinet')} Heavy edge: the front of a Cabinet, Appliance or Sink</li>
      <li>{box('cabinets wall-cabinet')} Dashed: a Wall Cabinet, overhead</li>
      <li>
        <svg viewBox="68 0 240 160" aria-hidden>
          <g className="countertop">
            <CountertopFill points={countertop} />
            <polygon points={countertop.map((q) => `${q.x},${q.y}`).join(' ')} strokeWidth={16} />
          </g>
        </svg>
        Diagonal lines: a Countertop
      </li>
      {(Object.keys(UTILITY_MARKS) as (keyof typeof UTILITY_MARKS)[]).map((k) => (
        <li key={k}>
          <svg viewBox="-100 -100 200 200" aria-hidden>
            <g className={`utility ${UTILITIES[k].group}`}>
              <circle r={UTILITY_R} />
              <text dominantBaseline="central" className="mark">{UTILITY_MARKS[k]}</text>
            </g>
          </svg>
          {UTILITIES[k].label}{UTILITIES[k].group === 'gas' ? '' : ` (${UTILITIES[k].group === 'hvac' ? 'HVAC' : UTILITIES[k].group})`}
        </li>
      ))}
      {changePlan && (
        <>
          {Object.entries(CHANGE_KINDS).map(([k, name]) => <li key={k}>{box(`cabinets ${k}`)} {name}</li>)}
          <li>{box('cabinets remove ghost')} Faded and dashed: where a removed or relocated item stood</li>
        </>
      )}
    </ul>
  )
}

const CHANGE_KINDS = { add: 'Add', remove: 'Remove', relocate: 'Relocate', replace: 'Replace', modify: 'Modify' } as const
const PROPERTY_LABELS: Record<string, string> = { elevation: 'height off floor', sillHeight: 'sill height', loadBearing: 'load-bearing' }
const propertyValue = (v: Difference['before']) =>
  v === undefined ? 'none' : typeof v === 'number' ? formatLength(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v
// e.g. "finish: oak → painted white"
const differenceText = (d: Difference) => `${PROPERTY_LABELS[d.property] ?? d.property}: ${propertyValue(d.before)} → ${propertyValue(d.after)}`
const elementLabel = (k: Change['elementKind']) =>
  k === 'wall' ? 'Wall' : k === 'countertop' ? 'Countertop' : k === 'flooring' ? 'Flooring' : kindLabel(k)

function RestoreButton({ id, restore }: { id: string; restore: Restore }) {
  return (
    <button className="restore" disabled={!!restore.refusal(id)} onClick={() => restore.run(id)}>
      Restore
    </button>
  )
}

// Every Change, grouped by Space; clicking one selects its Plan Element (a removed one is no longer on this plan,
// unless `ghosts`: then one is drawn, and the Change of the selected element (`active`) is highlighted). With `restore`,
// a Remove offers to Restore its Plan Element (the button first, so it floats right of the text), or says why it can't yet.
type Restore = { refusal: (id: string) => string | undefined; run: (id: string) => void }
function ChangeList({ changes, onSelect, ghosts, active, restore }: { changes: Change[]; onSelect: (id: string) => void; ghosts?: boolean; active?: string; restore?: Restore }) {
  const group = (c: Change) => c.space ?? 'No Space'
  const spaces = [...new Set(changes.map(group))]
  return (
    <section className="changes">
      <h2>Changes</h2>
      {!changes.length && <p className="hint">None yet: edit the Proposed Plan.</p>}
      {spaces.map((space) => (
        <section key={space}>
          <h3>{space}</h3>
          <ul>
            {changes.filter((c) => group(c) === space).map((c) => (
              <li key={c.id} className={active && (c.elementId === active || c.replaces === active) ? 'active' : undefined}>
                {c.kind === 'remove' && restore && <RestoreButton id={c.elementId} restore={restore} />}
                <b className={`change ${c.kind}`}>{CHANGE_KINDS[c.kind]}</b>{' '}
                {c.kind === 'remove' && !ghosts ? elementLabel(c.elementKind) : <button className="pick" onClick={() => onSelect(c.elementId)}>{elementLabel(c.elementKind)}</button>}
                {c.kind === 'remove' && restore?.refusal(c.elementId) && <span className="hint refusal">{restore.refusal(c.elementId)}</span>}
                {c.differences && (
                  <ul className="differences">
                    {c.differences.map((d) => <li key={d.property}>{differenceText(d)}</li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </section>
  )
}
