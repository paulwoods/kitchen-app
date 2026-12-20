import { useEffect, useEffectEvent, useRef, useState, type MouseEvent, type PointerEvent } from 'react'
import { newId } from './id.ts'
import { Link } from './router.ts'
import { FOOT, formatLength, parseLength } from './domain/length.ts'
import {
  BOXES,
  DEFAULT_WALL_THICKNESS,
  OPENINGS,
  cabinetsUnder,
  deleteElement,
  drawCountertop,
  drawFlooring,
  drawSpace,
  drawWall,
  measureWall,
  moveElement,
  placeElement,
  snap,
  setBoxSize,
  setCountertopHeight,
  setFlooringMaterial,
  setOpeningSize,
  setSpaceName,
  setWallAngle,
  setWallLength,
  setWallLoadBearing,
  setWallThickness,
  wallEnd,
  wallPoint,
  spaceOf,
  type Box,
  type ElementKind,
  type Opening,
  type OpeningKind,
  type Point,
  type ProjectDocument,
  type Wall,
} from './domain/project.ts'

// ponytail: fixed 30' x 20' canvas; pan/zoom arrives with ticket #6.
const WIDTH = 30 * FOOT
const HEIGHT = 20 * FOOT

const PALETTE: [string, ElementKind[]][] = [
  ['Opening', ['door', 'window', 'cased-opening']],
  ['Cabinet', ['base-cabinet', 'wall-cabinet', 'tall-cabinet', 'island']],
  ['Appliance', ['range', 'cooktop', 'wall-oven', 'fridge', 'dishwasher', 'microwave', 'hood']],
  ['Fixture', ['sink', 'faucet']],
]
const isOpeningKind = (k: string): k is OpeningKind => k in OPENINGS
const isElementKind = (k: string): k is ElementKind => isOpeningKind(k) || k in BOXES
const kindLabel = (k: ElementKind) => (isOpeningKind(k) ? OPENINGS[k] : BOXES[k]).label

// Areas are drawn corner by corner; Flooring and Spaces take their material or name before they are finished.
const AREA_TOOLS = { countertop: 'Countertop', flooring: 'Flooring', space: 'Space' } as const
type AreaTool = keyof typeof AREA_TOOLS
const isAreaTool = (m: string): m is AreaTool => m in AREA_TOOLS
// Within this of the first corner, a click closes the area.
const CLOSE = 3 * 16

type Mode = 'draw' | 'select' | AreaTool | ElementKind // an ElementKind means "click the plan to place one"
type Drag = { id: string; grab: Point; doc: ProjectDocument }
type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

export function PlanEditor({ project, onChange }: Props) {
  const [mode, setMode] = useState<Mode>('draw')
  const [start, setStart] = useState<Point | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [corners, setCorners] = useState<Point[]>([])
  const [areaText, setAreaText] = useState('')
  const svgRef = useRef<SVGSVGElement>(null)

  const plan = (drag?.doc ?? project).existingPlan // a drag shows its result live and saves once on release
  const boxes: Box[] = [...plan.cabinets, ...plan.appliances, ...plan.fixtures]
  const wall = plan.walls.find((w) => w.id === selected)
  const opening = plan.openings.find((o) => o.id === selected)
  const box = boxes.find((b) => b.id === selected)
  const countertop = plan.countertops.find((t) => t.id === selected)
  const flooring = plan.flooring.find((f) => f.id === selected)
  const space = plan.spaces.find((s) => s.id === selected)
  const preview = start && cursor ? measureWall(start, cursor) : null

  const removeSelected = () => {
    if (!selected) return
    onChange(deleteElement(project, selected))
    setSelected(null)
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setStart(null)
      setCorners([])
      if (mode !== 'draw') setMode('select')
    }
    if (e.key === 'Enter' && isAreaTool(mode)) finishArea(mode)
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
    const modified = e.metaKey || e.ctrlKey || e.altKey
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && !modified && selected) {
      e.preventDefault()
      removeSelected()
    }
  })

  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toPlan = (e: { clientX: number; clientY: number }): Point => {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(svgRef.current!.getScreenCTM()!.inverse())
    return { x: snap(pt.x), y: snap(pt.y) }
  }

  const place = (kind: ElementKind, at: Point) => {
    const id = newId()
    const next = placeElement(project, id, kind, at)
    if (next === project) return setNotice(`A ${kindLabel(kind).toLowerCase()} sits within a Wall: drop it on one.`)
    onChange(next)
    setNotice(null)
    setMode('select')
    setSelected(id)
  }

  function finishArea(tool: AreaTool) {
    const id = newId()
    const next =
      tool === 'countertop'
        ? drawCountertop(project, id, corners)
        : tool === 'flooring'
          ? drawFlooring(project, id, corners, areaText)
          : drawSpace(project, id, corners, areaText)
    // The domain refused; say what each kind of area needs rather than guessing which rule failed.
    if (next === project)
      return setNotice(
        tool === 'countertop'
          ? 'A Countertop needs at least three corners and must cover a Base Cabinet or Island.'
          : `${AREA_TOOLS[tool]} needs at least three corners and a ${tool === 'flooring' ? 'material' : 'name'}; press Enter when ready.`,
      )
    onChange(next)
    setCorners([])
    setNotice(null)
    setMode('select')
    setSelected(id)
  }

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    const p = toPlan(e)
    if (mode === 'select') return
    if (isAreaTool(mode)) {
      const first = corners[0]
      if (corners.length >= 3 && Math.hypot(p.x - first.x, p.y - first.y) <= CLOSE) return finishArea(mode)
      return setCorners([...corners, p])
    }
    if (mode !== 'draw') return place(mode, p)
    if (start) {
      const next = drawWall(project, newId(), start, p)
      if (next !== project) onChange(next)
    }
    setStart(p) // chain: the next Wall starts where this one ended
  }

  // In Select mode, pressing an element selects it and starts dragging it.
  const grab = (id: string) => (e: PointerEvent<SVGGElement>) => {
    if (mode !== 'select') return
    e.stopPropagation()
    svgRef.current!.setPointerCapture(e.pointerId)
    setSelected(id)
    setDrag({ id, grab: toPlan(e), doc: project })
  }

  const onPointerMove = (e: PointerEvent<SVGSVGElement>) => {
    const p = toPlan(e)
    setCursor(p)
    if (!drag) return
    const by = { x: p.x - drag.grab.x, y: p.y - drag.grab.y }
    setDrag({ ...drag, doc: by.x || by.y ? moveElement(project, drag.id, by) : project })
  }

  const onPointerUp = () => {
    if (drag && drag.doc !== project) onChange(drag.doc)
    setDrag(null)
  }

  const pickMode = (m: Mode) => {
    setMode(m)
    setStart(null)
    setCorners([])
    setNotice(null)
    setAreaText(m === 'space' && !project.existingPlan.spaces.length ? 'Kitchen' : '')
    if (m !== 'select') setSelected(null)
  }

  // Commits a document from the inspector; false (field flagged) when the domain refused the value.
  const apply = (next: ProjectDocument) => next !== project && (onChange(next), true)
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
  const spaceLine = (id: string) => <p className="space-of">Space: {spaceOf(plan, id)?.name ?? 'none'}</p>
  const deleteButton = (what: string) => (
    <button className="danger" onClick={removeSelected}>
      Delete {what} <kbd>Del</kbd>
    </button>
  )

  return (
    <div className="editor">
      <header>
        <Link href="/">← Projects</Link>
        <h1>{project.name} — Existing Plan</h1>
        <button aria-pressed={mode === 'draw'} onClick={() => pickMode('draw')}>
          Draw Walls
        </button>
        {Object.entries(AREA_TOOLS).map(([tool, name]) => (
          <button key={tool} aria-pressed={mode === tool} onClick={() => pickMode(tool as AreaTool)}>
            {name}
          </button>
        ))}
        <button aria-pressed={mode === 'select'} onClick={() => pickMode('select')}>
          Select
        </button>
      </header>
      <div className="workspace">
        <nav className="palette" aria-label="Palette">
          {PALETTE.map(([group, kinds]) => (
            <section key={group}>
              <h2>{group}</h2>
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
            </section>
          ))}
        </nav>
        <svg
          ref={svgRef}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="xMinYMin meet"
          onClick={onClick}
          onPointerDown={() => mode === 'select' && setSelected(null)}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => setDrag(null)}
          onPointerLeave={() => setCursor(null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            const kind = e.dataTransfer.getData('text/plain')
            if (isElementKind(kind)) place(kind, toPlan(e))
          }}
          className={mode === 'select' ? 'select' : mode === 'draw' || isAreaTool(mode) ? 'draw' : 'place'}
        >
          <defs>
            <pattern id="grid" width={FOOT} height={FOOT} patternUnits="userSpaceOnUse">
              <path d={`M ${FOOT} 0 L 0 0 0 ${FOOT}`} fill="none" stroke="#d0d0d0" strokeWidth={6} />
            </pattern>
          </defs>
          <rect x={-WIDTH} y={-HEIGHT} width={3 * WIDTH} height={3 * HEIGHT} fill="url(#grid)" />
          {plan.spaces.map((a) => (
            <AreaShape key={a.id} points={a.points} kind="space" label={a.name} selected={a.id === selected} onPointerDown={grab(a.id)} />
          ))}
          {plan.flooring.map((a) => (
            <AreaShape key={a.id} points={a.points} kind="flooring" label={a.material} selected={a.id === selected} onPointerDown={grab(a.id)} />
          ))}
          {plan.walls.map((w) => {
            const end = wallEnd(w)
            return (
              <g key={w.id} onPointerDown={grab(w.id)}>
                <line
                  x1={w.start.x}
                  y1={w.start.y}
                  x2={end.x}
                  y2={end.y}
                  strokeWidth={w.thickness}
                  strokeLinecap="square"
                  className={`wall${w.loadBearing ? ' load-bearing' : ''}${w.id === selected ? ' selected' : ''}`}
                />
                <DimLabel from={w.start} to={end} angle={w.angle} thickness={w.thickness}>
                  {formatLength(w.length)}
                </DimLabel>
              </g>
            )
          })}
          {plan.openings.map((o) => {
            const w = plan.walls.find((w) => w.id === o.wallId)
            return w && <OpeningShape key={o.id} o={o} w={w} selected={o.id === selected} onPointerDown={grab(o.id)} />
          })}
          {boxes.map((b) => (
            <g key={b.id} onPointerDown={grab(b.id)} className={`box ${BOXES[b.kind].group} ${b.kind}${b.id === selected ? ' selected' : ''}`}>
              <rect
                x={-b.width / 2}
                y={-b.depth / 2}
                width={b.width}
                height={b.depth}
                transform={`translate(${b.position.x} ${b.position.y}) rotate(${b.angle})`}
              />
              <text x={b.position.x} y={b.position.y} dominantBaseline="middle" className="label">
                {BOXES[b.kind].label}
              </text>
            </g>
          ))}
          {plan.countertops.map((a) => (
            <AreaShape key={a.id} points={a.points} kind="countertop" selected={a.id === selected} onPointerDown={grab(a.id)} />
          ))}
          {corners.length > 0 && (
            <polyline points={[...corners, ...(cursor ? [cursor] : [])].map((q) => `${q.x},${q.y}`).join(' ')} className="preview" strokeWidth={8} fill="none" />
          )}
          {mode === 'draw' && start && cursor && preview && (
            <>
              <line x1={start.x} y1={start.y} x2={cursor.x} y2={cursor.y} className="preview" strokeWidth={8} />
              <DimLabel from={start} to={cursor} angle={preview.angle} thickness={DEFAULT_WALL_THICKNESS}>
                {`${formatLength(preview.length)} · ${Math.round(preview.angle) % 360}°`}
              </DimLabel>
            </>
          )}
        </svg>
        <aside>
          {notice && (
            <p role="status" className="notice">
              {notice}
            </p>
          )}
          {wall ? (
            <>
              <h2>Wall</h2>
              {spaceLine(wall.id)}
              {lengthField('Length', wall.length, (v) => setWallLength(project, wall.id, v))}
              {angleField(wall.angle, (v) => setWallAngle(project, wall.id, v))}
              {lengthField('Thickness', wall.thickness, (v) => setWallThickness(project, wall.id, v))}
              <label className="check">
                <input
                  type="checkbox"
                  checked={wall.loadBearing}
                  onChange={(e) => onChange(setWallLoadBearing(project, wall.id, e.target.checked))}
                />
                Load-bearing
              </label>
              {deleteButton('Wall')}
            </>
          ) : opening ? (
            <>
              <h2>{OPENINGS[opening.kind].label}</h2>
              {spaceLine(opening.id)}
              {lengthField('Width', opening.width, (v) => setOpeningSize(project, opening.id, { width: v }))}
              {lengthField('Height', opening.height, (v) => setOpeningSize(project, opening.id, { height: v }))}
              {lengthField('Sill height', opening.sillHeight, (v) => setOpeningSize(project, opening.id, { sillHeight: v }), 0)}
              {deleteButton(OPENINGS[opening.kind].label)}
            </>
          ) : box ? (
            <>
              <h2>{BOXES[box.kind].label}</h2>
              {spaceLine(box.id)}
              {lengthField('Width', box.width, (v) => setBoxSize(project, box.id, { width: v }))}
              {lengthField('Depth', box.depth, (v) => setBoxSize(project, box.id, { depth: v }))}
              {lengthField('Height', box.height, (v) => setBoxSize(project, box.id, { height: v }))}
              {lengthField('Height off floor', box.elevation, (v) => setBoxSize(project, box.id, { elevation: v }), 0)}
              {!('wall' in box && box.wall) && angleField(box.angle, (v) => setBoxSize(project, box.id, { angle: v }))}
              {deleteButton(BOXES[box.kind].label)}
            </>
          ) : countertop ? (
            <>
              <h2>Countertop</h2>
              {spaceLine(countertop.id)}
              <p>Spans {cabinetsUnder(plan, countertop.id).length} Cabinet(s)</p>
              {lengthField('Counter height', countertop.height, (v) => setCountertopHeight(project, countertop.id, v))}
              {deleteButton('Countertop')}
            </>
          ) : flooring ? (
            <>
              <h2>Flooring</h2>
              {spaceLine(flooring.id)}
              {textField('Material', flooring.material, (t) => setFlooringMaterial(project, flooring.id, t))}
              {deleteButton('Flooring')}
            </>
          ) : space ? (
            <>
              <h2>Space</h2>
              {textField('Name', space.name, (t) => setSpaceName(project, space.id, t))}
              {deleteButton('Space')}
            </>
          ) : isAreaTool(mode) ? (
            <>
              {mode !== 'countertop' && (
                <label>
                  {mode === 'flooring' ? 'Material' : 'Name'}
                  <input value={areaText} onChange={(e) => setAreaText(e.target.value)} placeholder={mode === 'flooring' ? 'e.g. Oak strip' : 'e.g. Dining'} />
                </label>
              )}
              <p className="hint">Click each corner; click the first corner or press Enter to finish. Esc cancels.</p>
            </>
          ) : (
            <p className="hint">
              {mode === 'draw'
                ? 'Click to place corners. Each click starts the next Wall; Esc stops.'
                : mode === 'select'
                  ? 'Click anything to edit it; drag to move it. Drag from the palette to add.'
                  : `Click the plan to place a ${kindLabel(mode).toLowerCase()}; Esc cancels.`}
            </p>
          )}
        </aside>
      </div>
    </div>
  )
}

// An Opening drawn as a gap in its Wall: a door adds its leaf and swing, a window a glazing line.
function OpeningShape({ o, w, selected, onPointerDown }: { o: Opening; w: Wall; selected: boolean; onPointerDown: (e: PointerEvent<SVGGElement>) => void }) {
  const a = wallPoint(w, o.offset)
  const b = wallPoint(w, o.offset + o.width)
  const leaf = wallPoint(w, o.offset, o.width)
  return (
    <g onPointerDown={onPointerDown} className={`opening ${o.kind}${selected ? ' selected' : ''}`}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={w.thickness + 2} className="gap" />
      {o.kind === 'window' && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={12} className="mark" />}
      {o.kind === 'door' && (
        <>
          <line x1={a.x} y1={a.y} x2={leaf.x} y2={leaf.y} strokeWidth={12} className="mark" />
          <path d={`M ${b.x} ${b.y} A ${o.width} ${o.width} 0 0 1 ${leaf.x} ${leaf.y}`} strokeWidth={6} className="mark swing" />
        </>
      )}
    </g>
  )
}

// A Countertop, Flooring or Space: selected by its outline (and label), so clicks inside reach what sits on it.
function AreaShape({ points, kind, label, selected, onPointerDown }: { points: Point[]; kind: AreaTool; label?: string; selected: boolean; onPointerDown: (e: PointerEvent<SVGGElement>) => void }) {
  const mid = { x: points.reduce((s, q) => s + q.x, 0) / points.length, y: points.reduce((s, q) => s + q.y, 0) / points.length }
  return (
    <g onPointerDown={onPointerDown} className={`area ${kind}${selected ? ' selected' : ''}`}>
      <polygon points={points.map((q) => `${q.x},${q.y}`).join(' ')} />
      {label && (
        <text x={mid.x} y={mid.y} dominantBaseline="middle" className="area-label">
          {label}
        </text>
      )}
    </g>
  )
}

// Dimension label beside a Wall, offset along its normal and never upside down.
function DimLabel({ from, to, angle, thickness, children }: { from: Point; to: Point; angle: number; thickness: number; children: string }) {
  const rad = (angle * Math.PI) / 180
  const off = thickness / 2 + 80
  const x = (from.x + to.x) / 2 + Math.sin(rad) * off
  const y = (from.y + to.y) / 2 - Math.cos(rad) * off
  const readable = angle > 90 && angle <= 270 ? angle - 180 : angle
  return (
    <text x={x} y={y} transform={`rotate(${readable} ${x} ${y})`} dominantBaseline="middle" className="dim">
      {children}
    </text>
  )
}

// Text field that commits on Enter or blur; an invalid entry is flagged and kept for correction.
function Field({ label, value, commit }: { label: string; value: string; commit: (text: string) => boolean }) {
  const [text, setText] = useState(value)
  const [bad, setBad] = useState(false)
  const apply = () => {
    if (text === value) return
    const ok = commit(text)
    setBad(!ok)
    if (ok) setText(value) // if the domain adjusted the value (e.g. a Cabinet re-snapped), show what it kept
  }
  return (
    <label>
      {label}
      <input
        value={text}
        aria-invalid={bad}
        onChange={(e) => setText(e.target.value)}
        onBlur={apply}
        onKeyDown={(e) => e.key === 'Enter' && apply()}
      />
    </label>
  )
}
