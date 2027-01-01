import type { ReactNode } from 'react'
import type { DrawnCabinet, DrawnRow, Elevation, ElevationDrawing as Drawing } from './domain/elevations.ts'
import { elevationLettering, MARK, type Area, type DimensionLine } from './domain/elevationLettering.ts'
import { drawingOf, isOfGroup, type AnyElevation, type GroupElevation } from './domain/islandElevations.ts'
import { ovenFrame } from './domain/fronts.ts'
import { INCH } from './domain/length.ts'
import { SIZE } from './domain/lettering.ts'
import { elevationLayout } from './domain/print.ts'
import { BOXES, frame, inside, isCasework, proposedPlan, unframe, UTILITIES, wallPoint, wallEnd, type Plan, type PlanName, type Point, type ProjectDocument } from './domain/project.ts'
import { corners } from './domain/walls.ts'
import { CornerShape, ScaleLine, UtilityMark } from './PlanDrawing.tsx'
import { elevationPath, Link, projectPath, SCREEN_TITLES } from './router.ts'

const LEAST_SCALE = 1 / 6 // screen pixels to a plan unit, so that names stay readable: a window too narrow for it scrolls the drawing
const FLOOR = 6 * INCH // how far the floor's line runs on past the Wall
const TICK = 1.5 * INCH // half the length of a tick on a line of dimensions

// An Elevation as a page of its own: its name, plan, date and scale, the drawing, and the key plan, whose letters open the
// others, of `all` there are to open. The Elevations screen shows one, and the Project Packet those of Walls with something on them.
export function ElevationSheet({ project, which, elevation, all, today }: { project: ProjectDocument; which: PlanName; elevation: AnyElevation; all: AnyElevation[]; today: Date }) {
  const plan = which === 'existing' ? project.existingPlan : proposedPlan(project)
  const drawing = drawingOf(plan, elevation)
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
        <KeyPlan plan={plan} all={all} shown={elevation} hrefOf={(e) => elevationPath(project.id, which, e.id)} />
      </div>
    </section>
  )
}

// One Elevation as a line drawing with its dimensions, its floor at the bottom, and what its numbers stand for below: nothing
// on it can be selected. Its width and height are those on paper, which on screen index.css overrides to fit the page's width.
type Drawn = { elevation: AnyElevation; drawing: Drawing; lettering: ReturnType<typeof elevationLettering>; layout: ReturnType<typeof elevationLayout> }
function ElevationDrawing({ elevation, drawing, lettering, layout: { view, paper } }: Drawn) {
  const { islandGroup, width, height, backsplashes, openings, corners, cabinets, endPanels, appliances, countertops, inCounter, moldings, utilityPoints } = drawing
  const { names, labels, numbers, above, below, total, heights, reach } = lettering
  const marks = utilityPoints.map((u) => ({ ...u, left: u.at - MARK, bottom: u.height - MARK, name: u.behind ? `${u.name} (hidden)` : u.name }))
  const shows = [...backsplashes, ...openings, ...cabinets, ...endPanels, ...appliances, ...countertops, ...inCounter, ...moldings, ...marks, ...corners.map((c) => ({ ...c, name: `${c.name} (in the corner)` }))]
    .sort((a, b) => a.left - b.left || a.bottom - b.bottom).map((i) => i.name)
  const nameOf = (item: { id: string }) => names.filter((n) => n.id === item.id).map((n) => <Lettering key="name" of={n} turned={n.turned} scale={n.scale}>{n.text}</Lettering>)
  // What is nearer to you over what is farther off, where that is known.
  const standing = [
    ...cabinets.map((c) => ({ near: c.near, drawn: <CabinetFront key={c.id} c={c}>{nameOf(c)}</CabinetFront> })),
    ...endPanels.map((c) => ({ near: c.near, drawn: <g key={c.id} className="cabinet end-panel"><Outline of={c} /></g> })),
    ...appliances.map((a) => ({ near: a.near, drawn: <g key={a.id} className="appliance"><Outline of={a} />{nameOf(a)}</g> })),
    ...moldings.map((m) => ({ near: m.near, drawn: <g key={m.id} className="cabinet"><Outline of={m} /></g> })),
  ].sort((a, b) => (a.near ?? 0) - (b.near ?? 0))
  return (
    <div>
      <div className="elevation-view">
        <svg
          role="img" aria-label={`${elevation.name}: ${shows.length ? shows.join(', ') : 'nothing on it'}`} className="elevation"
          viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} width={`${paper.w}in`} height={`${paper.h}in`} style={{ minWidth: view.w * LEAST_SCALE }}
        >
          {!islandGroup && <rect x={0} y={-height} width={width} height={height} className="wall-face" />}
          {backsplashes.map((b) => <g key={b.id} className="backsplash"><Outline of={b} /></g>)}
          {openings.map((o) => (
            <g key={o.id} className={`opening ${o.kind}`}>
              <Outline of={o} />
              {o.kind === 'window' && <Outline of={{ left: o.left + INCH * 2, right: o.right - INCH * 2, bottom: o.bottom + INCH * 2, top: o.top - INCH * 2 }} />}
              {o.leaves === 2 && <path d={`M ${(o.left + o.right) / 2} ${-o.bottom} V ${-o.top}`} />}
              {nameOf(o)}
            </g>
          ))}
          {corners.map((c) => <g key={c.id} className="corner"><Outline of={c} /></g>)}
          {standing.map(({ drawn }) => drawn)}
          {countertops.map((t, i) => <g key={`${t.id}${i}`} className="countertop"><Outline of={t} /></g>)}
          {inCounter.map((b) => <g key={b.id} className={b.kind === 'cooktop' ? 'appliance' : 'fixture'}><Outline of={b} />{nameOf(b)}</g>)}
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
  const { side, end } = ovenFrame(c.right - c.left, r.top - r.bottom)
  return (
    <g className={`row ${r.kind}`}>
      {r.bottom > c.bottom && <path d={`M ${c.left} ${-r.bottom} H ${c.right}`} />}
      {r.kind === 'drawer' && <path d={`M ${(c.left + c.right) / 2 - pull} ${middle} h ${2 * pull}`} />}
      {r.kind === 'oven' && <g className="hole"><Outline of={{ left: c.left + side, right: c.right - side, bottom: r.bottom + end, top: r.top - end }} /></g>}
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

// The corners of the ground an Island Group stands on, as a rectangle turned as it is.
const footprint = (e: GroupElevation): Point[] =>
  [[e.from, e.back], [e.to, e.back], [e.to, e.front], [e.from, e.front]].map(([along, across]) => unframe({ x: 0, y: 0 }, e.angle, along, across))

// The plan's Walls and Island Groups, small, with the one shown highlighted and a letter on each side that has an Elevation:
// each opens its own.
function KeyPlan({ plan, all, shown, hrefOf }: { plan: Plan; all: AnyElevation[]; shown: AnyElevation; hrefOf: (e: AnyElevation) => string }) {
  const onWalls = all.filter((e): e is Elevation => !isOfGroup(e))
  const ofGroups = all.filter(isOfGroup)
  const points = [...plan.walls.flatMap((w) => [w.start, wallEnd(w)]), ...ofGroups.flatMap(footprint)]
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
    return <line key={id} x1={w.start.x} y1={w.start.y} x2={end.x} y2={end.y} strokeWidth={w.thickness} className={className} />
  }
  const areas = onWalls.map((e) => {
    const w = walls.get(e.wallId)!
    const face = w.thickness / 2
    const deep = Math.min(reach(e), (e.to - e.from) / 2) // its corners are cut off at 45°, half of each for the Wall beside it
    // Up to the Wall's middle, or its far face where nothing on that side can be pressed instead.
    const back = onWalls.some((o) => o.wallId === e.wallId && o.side !== e.side) ? 0 : -face
    const at = wallPoint(w, (e.from + e.to) / 2, e.side * (face + deep / 2))
    const area = [[e.from, back], [e.to, back], [e.to, face], [e.to - deep, face + deep], [e.from + deep, face + deep], [e.from, face]]
      .map(([along, off]) => wallPoint(w, along, e.side * off))
    return { e: e as AnyElevation, at, area, letter: Math.min(size * 1.4, deep) }
  })
  // A side of an Island Group can be pressed on its quarter of the group, and out from there as far as there is room before
  // what belongs to a Wall or another group: its letter is out there, or on the group where there is too little.
  const groupAreas = ofGroups.map((e) => {
    const place = (along: number, across: number) => unframe({ x: 0, y: 0 }, e.angle, along, across)
    const middle = (e.from + e.to) / 2
    const most = size * 1.8
    const others = [...areas.map((a) => a.area), ...ofGroups.filter((o) => o.groupId !== e.groupId).map(footprint), ...plan.walls.map((w) => [[0, -1], [w.length, -1], [w.length, 1], [0, 1]].map(([along, side]) => wallPoint(w, along, (side * w.thickness) / 2)))]
    const isClear = (out: number) => [-size / 2, 0, size / 2].every((along) => !others.some((o) => inside(o, place(middle + along, e.front + out))))
    let out = 0
    while (out < most && isClear(out + INCH)) out += INCH
    const half = Math.min(e.to - e.from, e.front - e.back) / 2
    const isOut = out >= size
    const letter = isOut ? Math.min(size * 1.4, out) : half * 0.8
    const area = [place(e.from, e.front), place(e.from + half, e.front - half), place(e.to - half, e.front - half), place(e.to, e.front), ...(isOut ? [place(e.to, e.front + out), place(e.from, e.front + out)] : [])]
    return { e: e as AnyElevation, at: place(middle, e.front + (isOut ? out / 2 : -half / 3)), area, letter }
  })
  const isShown = (id: string) => isOfGroup(shown) && shown.itemIds.includes(id)
  return (
    <svg className="key-plan" viewBox={`${x} ${y} ${w} ${h}`} role="group" aria-label="Key plan">
      {[...plan.cabinets.filter((c) => isCasework(c.kind)), ...plan.appliances].map((b) => (
        <g key={b.id} className={`box ${BOXES[b.kind].group}${isShown(b.id) ? ' selected' : ''}`} transform={`translate(${b.position.x} ${b.position.y}) rotate(${b.angle})`}>
          <rect x={-b.width / 2} y={-b.depth / 2} width={b.width} height={b.depth} />
        </g>
      ))}
      {plan.walls.map((w) => wallLine(w.id, 'wall'))}
      {corners(plan.walls).map((c) => <CornerShape key={c.id} corner={c} />)}
      {!isOfGroup(shown) && wallLine(shown.wallId, 'wall selected')}
      {plan.openings.map((o) => {
        const w = walls.get(o.wallId)
        if (!w) return null
        const [a, b] = [wallPoint(w, o.offset), wallPoint(w, o.offset + o.width)]
        return <g key={o.id} className="opening"><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={w.thickness / 2} className="gap" /></g>
      })}
      {[...groupAreas, ...areas].map(({ e, at, area, letter }) => ( // a Wall's over an Island Group's
        <Link key={e.id} href={hrefOf(e)} aria-label={e.name} aria-current={e.id === shown.id ? 'true' : undefined}>
          <title>{e.name}</title>
          <polygon points={area.map((p) => `${p.x},${p.y}`).join(' ')} />
          <text x={at.x} y={at.y} fontSize={letter} dominantBaseline="central">{e.letter}</text>
        </Link>
      ))}
    </svg>
  )
}
