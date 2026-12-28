import type { ReactNode } from 'react'
import { elevationDrawing, elevations, type DrawnCabinet, type DrawnRow, type Elevation } from './domain/elevations.ts'
import { elevationLettering, MARK, type Area, type DimensionLine } from './domain/elevationLettering.ts'
import { INCH } from './domain/length.ts'
import { SIZE } from './domain/lettering.ts'
import { elevationLayout } from './domain/print.ts'
import { BOXES, frame, isCasework, proposedPlan, UTILITIES, wallPoint, wallEnd, type Plan, type PlanName, type ProjectDocument } from './domain/project.ts'
import { ScaleLine, UtilityMark } from './PlanDrawing.tsx'
import { elevationPath, Link, projectPath, SCREEN_TITLES } from './router.ts'

const LEAST_SCALE = 1 / 6 // screen pixels to a plan unit, so that names stay readable: a window too narrow for it scrolls the drawing
const FLOOR = 6 * INCH // how far the floor's line runs on past the Wall
const TICK = 1.5 * INCH // half the length of a tick on a line of dimensions

// An Elevation as a page of its own: its name, plan, date and scale, the drawing, and the key plan, whose letters open the
// others. The Elevations screen shows one, and the Project Packet those with something on them.
export function ElevationSheet({ project, which, elevation, today }: { project: ProjectDocument; which: PlanName; elevation: Elevation; today: Date }) {
  const plan = which === 'existing' ? project.existingPlan : proposedPlan(project)
  const drawing = elevationDrawing(plan, elevation)
  const lettering = elevationLettering(drawing)
  const layout = elevationLayout(lettering)
  return (
    <section id={`elevation-${elevation.id}`} className={`elevation-page ${layout.orientation}`}>
      <h2>{elevation.name}</h2>
      <p>{SCREEN_TITLES[which]}, {today.toLocaleDateString('en-US', { dateStyle: 'long' })}</p>
      <ScaleLine layout={layout} />
      {drawing.note && <p className="hint unmeasured">{drawing.note}.<span className="hint"> Measure it on the <Link href={projectPath(project.id, which)}>{SCREEN_TITLES[which]}</Link>.</span></p>}
      <div className="elevation-sheet">
        <ElevationDrawing elevation={elevation} drawing={drawing} lettering={lettering} layout={layout} />
        <KeyPlan plan={plan} all={elevations(plan)} shown={elevation} hrefOf={(e) => elevationPath(project.id, which, e.id)} />
      </div>
    </section>
  )
}

// One Elevation as a line drawing with its dimensions, its floor at the bottom, and what its numbers stand for below: nothing
// on it can be selected. Its width and height are those on paper, which on screen index.css overrides to fit the page's width.
type Drawn = { elevation: Elevation; drawing: ReturnType<typeof elevationDrawing>; lettering: ReturnType<typeof elevationLettering>; layout: ReturnType<typeof elevationLayout> }
function ElevationDrawing({ elevation, drawing, lettering, layout: { view, paper } }: Drawn) {
  const { width, height, openings, corners, cabinets, endPanels, appliances, countertops, inCounter, moldings, utilityPoints } = drawing
  const { names, labels, numbers, above, below, total, heights, reach } = lettering
  const marks = utilityPoints.map((u) => ({ ...u, left: u.at - MARK, bottom: u.height - MARK, name: u.behind ? `${u.name} (hidden)` : u.name }))
  const shows = [...openings, ...cabinets, ...endPanels, ...appliances, ...countertops, ...inCounter, ...moldings, ...marks, ...corners.map((c) => ({ ...c, name: `${c.name} (in the corner)` }))]
    .sort((a, b) => a.left - b.left || a.bottom - b.bottom).map((i) => i.name)
  const nameOf = (item: { id: string }) => names.filter((n) => n.id === item.id).map((n) => <Lettering key="name" of={n} turned={n.turned} scale={n.scale}>{n.text}</Lettering>)
  return (
    <div>
      <div className="elevation-view">
        <svg
          role="img" aria-label={`${elevation.name}: ${shows.length ? shows.join(', ') : 'nothing on it'}`} className="elevation"
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} width={`${paper.w}in`} height={`${paper.h}in`} style={{ minWidth: view.w * LEAST_SCALE }}
        >
          <rect x={0} y={-height} width={width} height={height} className="wall-face" />
          {openings.map((o) => (
            <g key={o.id} className={`opening ${o.kind}`}>
              <Outline of={o} />
              {o.kind === 'window' && <Outline of={{ left: o.left + INCH * 2, right: o.right - INCH * 2, bottom: o.bottom + INCH * 2, top: o.top - INCH * 2 }} />}
              {o.leaves === 2 && <path d={`M ${(o.left + o.right) / 2} ${-o.bottom} V ${-o.top}`} />}
              {nameOf(o)}
            </g>
          ))}
          {corners.map((c) => <g key={c.id} className="corner"><Outline of={c} /></g>)}
          {cabinets.map((c) => <CabinetFront key={c.id} c={c}>{nameOf(c)}</CabinetFront>)}
          {endPanels.map((c) => <g key={c.id} className="cabinet end-panel"><Outline of={c} /></g>)}
          {appliances.map((a) => <g key={a.id} className="appliance"><Outline of={a} />{nameOf(a)}</g>)}
          {countertops.map((t, i) => <g key={`${t.id}${i}`} className="countertop"><Outline of={t} /></g>)}
          {inCounter.map((b) => <g key={b.id} className={b.kind === 'cooktop' ? 'appliance' : 'fixture'}><Outline of={b} />{nameOf(b)}</g>)}
          {moldings.map((m) => <g key={m.id} className="cabinet"><Outline of={m} /></g>)}
          <path d={`M ${reach.left - FLOOR / 2} 0 H ${reach.right + FLOOR / 2}`} className="floor-line" />
          {marks.map((u) => (
            <g key={u.id} className={`utility ${UTILITIES[u.kind].group}${u.behind ? ' behind' : ''}`}>
              <title>{u.name}</title>
              <UtilityMark kind={u.kind} x={u.at} y={-u.height} r={MARK} />
            </g>
          ))}
          {labels.map((l) => (
            <g key={l.id} className="locates">
              {l.lines.map((text, i) => {
                const each = (l.top - l.bottom) / l.lines.length
                return <Lettering key={i} of={{ ...l, top: l.top - i * each, bottom: l.top - (i + 1) * each }}>{i ? text : `${text} `}</Lettering>
              })}
            </g>
          ))}
          {numbers.map((n) => <g key={n.id} className="locates number"><Lettering of={n}>{n.text}</Lettering></g>)}
          <Widths line={above} name="above" />
          <Widths line={below} name="below" />
          <Widths line={total} name="total" />
          <g className="dimensions heights">
            <path d={`M ${heights.at} 0 V ${-Math.max(...heights.ticks)}`} />
            <path d={`M ${heights.at - TICK} 0 H ${heights.at + TICK}`} />
            {heights.figures.map((f) => (
              <g key={f.text}>
                <path d={`M ${heights.at + TICK} ${-f.of} H ${heights.at} L ${f.right + TICK / 2} ${-(f.bottom + f.top) / 2}`} />
                <Lettering of={f}>{f.text}</Lettering>
              </g>
            ))}
          </g>
        </svg>
      </div>
      {numbers.length > 0 && <ol className="elevation-list" aria-label="Numbers on the drawing">{numbers.map((n) => <li key={n.id}>{n.says}</li>)}</ol>}
    </div>
  )
}

// A row of widths: a tick at each break, and a line out to a figure that had to move off its own.
const Widths = ({ line: { at, ticks, figures }, name }: { line: DimensionLine; name: string }) => ticks.length > 0 && (
  <g className={`dimensions ${name}`}>
    <path d={`M ${ticks[0]} ${-at} H ${ticks.at(-1)}`} />
    {ticks.map((t) => <path key={t} d={`M ${t} ${-at - TICK} V ${-at + TICK}`} />)}
    {figures.map((f) => {
      const near = f.bottom > at ? f.bottom : f.top
      return (
        <g key={f.of}>
          {Math.abs(near - at) > SIZE && <path d={`M ${f.of} ${-at} L ${(f.left + f.right) / 2} ${-near}`} />}
          <Lettering of={f}>{f.text}</Lettering>
        </g>
      )
    })}
  </g>
)

const Outline = ({ of: { left, right, bottom, top } }: { of: Area }) => <rect x={left} y={-top} width={Math.max(0, right - left)} height={Math.max(0, top - bottom)} />

// A line of lettering in the middle of the room it has.
const Lettering = ({ of, turned, scale = 1, children }: { of: Area; turned?: boolean; scale?: number; children: string }) => (
  <text transform={`translate(${(of.left + of.right) / 2} ${-(of.top + of.bottom) / 2})${turned ? ' rotate(-90)' : ''} scale(${scale})`} dominantBaseline="central" className="lettering">
    {children}
  </text>
)

function CabinetFront({ c, children }: { c: DrawnCabinet; children: ReactNode }) {
  return (
    <g className="cabinet">
      <Outline of={c} />
      {c.kick > 0 && <path d={`M ${c.left} ${-(c.bottom + c.kick)} H ${c.right}`} />}
      {c.rows.map((r, i) => <Row key={i} r={r} c={c} />)}
      {children}
    </g>
  )
}

function Row({ r, c }: { r: DrawnRow; c: Area }) {
  const middle = -(r.top + r.bottom) / 2
  const pull = Math.min(3 * INCH, (c.right - c.left) / 4)
  const glass = Math.min(2 * INCH, (r.top - r.bottom) / 4, (c.right - c.left) / 8)
  return (
    <g className={`row ${r.kind}`}>
      {r.bottom > c.bottom && <path d={`M ${c.left} ${-r.bottom} H ${c.right}`} />}
      {r.kind === 'drawer' && <path d={`M ${(c.left + c.right) / 2 - pull} ${middle} h ${2 * pull}`} />}
      {r.doors.map((d) => {
        const [hinge, latch] = d.hinge === 'left' ? [d.left, d.right] : [d.right, d.left]
        return (
          <g key={d.hinge}>
            <Outline of={{ ...r, left: d.left, right: d.right }} />
            {r.glass && <Outline of={{ left: d.left + glass, right: d.right - glass, bottom: r.bottom + glass, top: r.top - glass }} />}
            <path d={`M ${latch} ${-r.top} L ${hinge} ${middle} L ${latch} ${-r.bottom}`} className="swing" />
          </g>
        )
      })}
    </g>
  )
}

const HIT = 18 * INCH // how far into the room a side can be pressed, at least, where nothing is in the way
const ROOM = 24 * INCH // round the Walls

// The plan's Walls, small, with the one shown highlighted and a letter on each side that has an Elevation: each opens its own.
function KeyPlan({ plan, all, shown, hrefOf }: { plan: Plan; all: Elevation[]; shown: Elevation; hrefOf: (e: Elevation) => string }) {
  const points = plan.walls.flatMap((w) => [w.start, wallEnd(w)])
  const [x, y] = [Math.min(...points.map((p) => p.x)) - ROOM, Math.min(...points.map((p) => p.y)) - ROOM]
  const [w, h] = [Math.max(...points.map((p) => p.x)) + ROOM - x, Math.max(...points.map((p) => p.y)) + ROOM - y]
  const walls = new Map(plan.walls.map((w) => [w.id, w]))
  const size = Math.max(w, h) / 18 // of a letter, whatever the size of the plan
  // How far into the room a side can be pressed: no more than half way to a Wall opposite, whose side can be too.
  const reach = (e: Elevation) => {
    const w = walls.get(e.wallId)!
    const most = Math.max(HIT, size * 1.8)
    const blocked = (off: number) => {
      const p = wallPoint(w, (e.from + e.to) / 2, e.side * (w.thickness / 2 + off))
      return plan.walls.some((o) => {
        const { along, across } = frame(o.start, o.angle, p)
        return o !== w && Math.abs(across) <= o.thickness / 2 && along >= 0 && along <= o.length
      })
    }
    let clear = INCH
    while (clear < most * 2 && !blocked(clear)) clear += INCH
    return clear / 2
  }
  const wallLine = (id: string, className: string) => {
    const w = walls.get(id)!
    const end = wallEnd(w)
    return <line key={id} x1={w.start.x} y1={w.start.y} x2={end.x} y2={end.y} strokeWidth={w.thickness} strokeLinecap="square" className={className} />
  }
  return (
    <svg className="key-plan" viewBox={`${x} ${y} ${w} ${h}`} role="group" aria-label="Key plan">
      {[...plan.cabinets.filter((c) => isCasework(c.kind)), ...plan.appliances].map((b) => (
        <g key={b.id} className={`box ${BOXES[b.kind].group}`} transform={`translate(${b.position.x} ${b.position.y}) rotate(${b.angle})`}>
          <rect x={-b.width / 2} y={-b.depth / 2} width={b.width} height={b.depth} />
        </g>
      ))}
      {plan.walls.map((w) => wallLine(w.id, 'wall'))}
      {wallLine(shown.wallId, 'wall selected')}
      {plan.openings.map((o) => {
        const w = walls.get(o.wallId)
        if (!w) return null
        const [a, b] = [wallPoint(w, o.offset), wallPoint(w, o.offset + o.width)]
        return <g key={o.id} className="opening"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={w.thickness / 2} className="gap" /></g>
      })}
      {all.map((e): ReactNode => {
        const w = walls.get(e.wallId)!
        const face = w.thickness / 2
        const deep = Math.min(reach(e), (e.to - e.from) / 2) // its corners are cut off at 45°, half of each for the Wall beside it
        // Up to the Wall's middle, or its far face where nothing on that side can be pressed instead.
        const back = all.some((o) => o.wallId === e.wallId && o.side !== e.side) ? 0 : -face
        const at = wallPoint(w, (e.from + e.to) / 2, e.side * (face + deep / 2))
        const area = [[e.from, back], [e.to, back], [e.to, face], [e.to - deep, face + deep], [e.from + deep, face + deep], [e.from, face]]
          .map(([along, off]) => wallPoint(w, along, e.side * off)).map((p) => `${p.x},${p.y}`).join(' ')
        return (
          <Link key={e.id} href={hrefOf(e)} aria-label={e.name} aria-current={e.id === shown.id ? 'true' : undefined}>
            <title>{e.name}</title>
            <polygon points={area} />
            <text x={at.x} y={at.y} fontSize={Math.min(size * 1.4, deep)} dominantBaseline="central">{e.letter}</text>
          </Link>
        )
      })}
    </svg>
  )
}
