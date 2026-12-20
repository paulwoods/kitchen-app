import { useEffect, useEffectEvent, useState, type MouseEvent } from 'react'
import { newId } from './id.ts'
import { Link } from './router.ts'
import { FOOT, formatLength, parseLength } from './domain/length.ts'
import {
  DEFAULT_WALL_THICKNESS,
  deleteWall,
  drawWall,
  measureWall,
  snap,
  setWallAngle,
  setWallLength,
  setWallThickness,
  wallEnd,
  type Point,
  type ProjectDocument,
} from './domain/project.ts'

// ponytail: fixed 30' x 20' canvas; pan/zoom arrives with ticket #6.
const WIDTH = 30 * FOOT
const HEIGHT = 20 * FOOT

type Props = { project: ProjectDocument; onChange: (p: ProjectDocument) => void }

export function PlanEditor({ project, onChange }: Props) {
  const [mode, setMode] = useState<'draw' | 'select'>('draw')
  const [start, setStart] = useState<Point | null>(null)
  const [cursor, setCursor] = useState<Point | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const walls = project.existingPlan.walls
  const wall = walls.find((w) => w.id === selected)
  const preview = start && cursor ? measureWall(start, cursor) : null

  const removeSelected = () => {
    if (!wall) return
    onChange(deleteWall(project, wall.id))
    setSelected(null)
  }

  const onKey = useEffectEvent((e: KeyboardEvent) => {
    if (e.key === 'Escape') setStart(null)
    const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable]')
    const modified = e.metaKey || e.ctrlKey || e.altKey
    if ((e.key === 'Delete' || e.key === 'Backspace') && !typing && !modified && wall) {
      e.preventDefault()
      removeSelected()
    }
  })

  useEffect(() => {
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const toPlan = (e: MouseEvent<SVGSVGElement>): Point => {
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse())
    return { x: snap(pt.x), y: snap(pt.y) }
  }

  const onClick = (e: MouseEvent<SVGSVGElement>) => {
    if (mode !== 'draw') return setSelected(null)
    const p = toPlan(e)
    if (start) {
      const next = drawWall(project, newId(), start, p)
      if (next !== project) onChange(next)
    }
    setStart(p) // chain: the next Wall starts where this one ended
  }

  return (
    <div className="editor">
      <header>
        <Link href="/">← Projects</Link>
        <h1>{project.name} — Existing Plan</h1>
        <button
          aria-pressed={mode === 'draw'}
          onClick={() => {
            setMode('draw')
            setSelected(null)
          }}
        >
          Draw Walls
        </button>
        <button
          aria-pressed={mode === 'select'}
          onClick={() => {
            setMode('select')
            setStart(null)
          }}
        >
          Select
        </button>
      </header>
      <div className="workspace">
        <svg
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="xMinYMin meet"
          onClick={onClick}
          onMouseMove={(e) => setCursor(toPlan(e))}
          onMouseLeave={() => setCursor(null)}
          className={mode}
        >
          <defs>
            <pattern id="grid" width={FOOT} height={FOOT} patternUnits="userSpaceOnUse">
              <path d={`M ${FOOT} 0 L 0 0 0 ${FOOT}`} fill="none" stroke="#d0d0d0" strokeWidth={6} />
            </pattern>
          </defs>
          <rect x={-WIDTH} y={-HEIGHT} width={3 * WIDTH} height={3 * HEIGHT} fill="url(#grid)" />
          {walls.map((w) => {
            const end = wallEnd(w)
            return (
              <g
                key={w.id}
                onClick={(e) => {
                  if (mode !== 'select') return
                  e.stopPropagation()
                  setSelected(w.id)
                }}
              >
                <line
                  x1={w.start.x}
                  y1={w.start.y}
                  x2={end.x}
                  y2={end.y}
                  strokeWidth={w.thickness}
                  strokeLinecap="square"
                  className={w.id === selected ? 'wall selected' : 'wall'}
                />
                <DimLabel from={w.start} to={end} angle={w.angle} thickness={w.thickness}>
                  {formatLength(w.length)}
                </DimLabel>
              </g>
            )
          })}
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
          {wall ? (
            <>
              <h2>Wall</h2>
              <Field
                key={`${wall.id}-l-${wall.length}`}
                label="Length"
                value={formatLength(wall.length)}
                commit={(t) => {
                  const v = parseLength(t)
                  return v === null ? false : (onChange(setWallLength(project, wall.id, v)), true)
                }}
              />
              <Field
                key={`${wall.id}-a-${wall.angle}`}
                label="Angle (°)"
                value={String(Math.round(wall.angle * 10) / 10)}
                commit={(t) => {
                  const v = Number(t)
                  return t.trim() === '' || !Number.isFinite(v) ? false : (onChange(setWallAngle(project, wall.id, v)), true)
                }}
              />
              <Field
                key={`${wall.id}-t-${wall.thickness}`}
                label="Thickness"
                value={formatLength(wall.thickness)}
                commit={(t) => {
                  const v = parseLength(t)
                  return v === null ? false : (onChange(setWallThickness(project, wall.id, v)), true)
                }}
              />
              <button className="danger" onClick={removeSelected}>
                Delete Wall <kbd>Del</kbd>
              </button>
            </>
          ) : (
            <p className="hint">
              {mode === 'draw'
                ? 'Click to place corners. Each click starts the next Wall; Esc stops.'
                : 'Click a Wall to type its exact dimensions.'}
            </p>
          )}
        </aside>
      </div>
    </div>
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
  const apply = () => text !== value && setBad(!commit(text))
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
