import type { ReactNode } from 'react'
import { elevationDrawing, type DrawnCabinet, type DrawnRow, type Elevation } from './domain/elevations.ts'
import { INCH } from './domain/length.ts'
import { SIZE, textWidth } from './domain/lettering.ts'
import { BOXES, frame, isCasework, UTILITIES, wallPoint, wallEnd, type Plan } from './domain/project.ts'
import { UtilityMark } from './PlanDrawing.tsx'
import { Link } from './router.ts'

const MARGIN = 6 * INCH // of floor and air round the Wall
const LEAST_SCALE = 1 / 6 // screen pixels to a plan unit, so that names stay readable: a window too narrow for it scrolls the drawing
const MARK = 3 * INCH // the radius of a Utility Point's mark: smaller than on a plan, as more of them stand close together

// One Elevation as a line drawing, its floor at the bottom: nothing on it can be selected.
export function ElevationDrawing({ plan, elevation }: { plan: Plan; elevation: Elevation }) {
  const { width, height, openings, corners, cabinets, endPanels, appliances, countertops, inCounter, moldings, utilityPoints } = elevationDrawing(plan, elevation)
  const items = [...openings, ...cabinets, ...endPanels, ...appliances, ...countertops, ...inCounter, ...moldings]
  const marks = utilityPoints.map((u) => ({ ...u, left: u.at - MARK, right: u.at + MARK, bottom: u.height - MARK, top: u.height + MARK, name: u.behind ? `${u.name} (hidden)` : u.name }))
  const all: Area[] = [...items, ...corners, ...marks]
  const [left, right] = [Math.min(0, ...all.map((i) => i.left)) - MARGIN, Math.max(width, ...all.map((i) => i.right)) + MARGIN]
  const [low, high] = [Math.min(0, ...all.map((i) => i.bottom)) - MARGIN, Math.max(height, ...all.map((i) => i.top)) + MARGIN]
  const shows = [...items, ...marks, ...corners.map((c) => ({ ...c, name: `${c.name} (in the corner)` }))].sort((a, b) => a.left - b.left || a.bottom - b.bottom).map((i) => i.name)
  return (
    <div className="elevation-view">
      <svg
        role="img" aria-label={`${elevation.name}: ${shows.length ? shows.join(', ') : 'nothing on it'}`} className="elevation"
        viewBox={`${left} ${-high} ${right - left} ${high - low}`} style={{ minWidth: (right - left) * LEAST_SCALE }}
      >
        <rect x={0} y={-height} width={width} height={height} className="wall-face" />
        {openings.map((o) => (
          <g key={o.id} className={`opening ${o.kind}`}>
            <Outline of={o} />
            {o.kind === 'window' && <Outline of={{ left: o.left + INCH * 2, right: o.right - INCH * 2, bottom: o.bottom + INCH * 2, top: o.top - INCH * 2 }} />}
            {o.leaves === 2 && <path d={`M ${(o.left + o.right) / 2} ${-o.bottom} V ${-o.top}`} />}
            <Name of={o} room={o}>{o.name}</Name>
          </g>
        ))}
        {corners.map((c) => <g key={c.id} className="corner"><Outline of={c} /></g>)}
        {cabinets.map((c) => <CabinetFront key={c.id} c={c} over={[...appliances, ...countertops, ...inCounter, ...marks]} />)}
        {endPanels.map((c) => <g key={c.id} className="cabinet end-panel"><Outline of={c} /></g>)}
        {appliances.map((a) => (
          <g key={a.id} className="appliance">
            <Outline of={a} />
            <Name of={a} room={clearest(a, [a], [...inCounter, ...marks])}>{a.name}</Name>
          </g>
        ))}
        {countertops.map((t, i) => <g key={`${t.id}${i}`} className="countertop"><Outline of={t} /></g>)}
        {inCounter.map((b) => (
          <g key={b.id} className={b.kind === 'cooktop' ? 'appliance' : 'fixture'}>
            <Outline of={b} />
            {b.kind === 'faucet'
              ? <text x={(b.left + b.right) / 2} y={-b.top - SIZE / 3} className="lettering">{b.name}</text> // too narrow to have its name in it
              : <Name of={b} room={b}>{b.name}</Name>}
          </g>
        ))}
        {moldings.map((m) => <g key={m.id} className="cabinet"><Outline of={m} /></g>)}
        <path d={`M ${left} 0 H ${right}`} className="floor-line" />
        {marks.map((u) => (
          <g key={u.id} className={`utility ${UTILITIES[u.kind].group}${u.behind ? ' behind' : ''}`} transform={`translate(${u.at} ${-u.height}) scale(${MARK / (5 * INCH)})`}>
            <title>{u.name}</title>
            <UtilityMark kind={u.kind} />
          </g>
        ))}
      </svg>
    </div>
  )
}

type Area = { left: number; right: number; bottom: number; top: number }
const Outline = ({ of: { left, right, bottom, top } }: { of: Area }) => <rect x={left} y={-top} width={Math.max(0, right - left)} height={Math.max(0, top - bottom)} />

// The tallest stretch of any of the `rows` of something that is clear of what is drawn `over` it: where its name goes. With
// none high enough for a name, the tallest row.
function clearest(of: Area, rows: Pick<Area, 'bottom' | 'top'>[], over: Area[]): Area {
  const high = (a: Pick<Area, 'bottom' | 'top'>) => a.top - a.bottom
  const tallest = (areas: typeof rows) => areas.reduce<Area>((a, b) => (high(b) > high(a) ? { ...of, bottom: b.bottom, top: b.top } : a), { ...of, top: of.bottom })
  const cover = over.filter((o) => o.left < of.right && o.right > of.left)
  const clear = tallest(cover.reduce((parts, o) => parts.flatMap((p) => (o.top <= p.bottom || o.bottom >= p.top ? [p] : [{ ...p, top: Math.min(p.top, o.bottom) }, { ...p, bottom: Math.max(p.bottom, o.top) }])), rows))
  return high(clear) >= SIZE ? clear : tallest(rows)
}

function CabinetFront({ c, over }: { c: DrawnCabinet; over: Area[] }) {
  return (
    <g className="cabinet">
      <Outline of={c} />
      {c.kick > 0 && <path d={`M ${c.left} ${-(c.bottom + c.kick)} H ${c.right}`} />}
      {c.rows.map((r, i) => <Row key={i} r={r} c={c} />)}
      <Name of={c} room={clearest(c, c.rows.length ? c.rows : [c], over)}>{c.name}</Name>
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

// A name in the middle of a part of what it names: level if it fits across, else upright, and smaller if neither way has room.
function Name({ of, room, children }: { of: Area; room: Area; children: string }) {
  const long = textWidth(children, SIZE) * 1.1
  const [across, up] = [of.right - of.left, room.top - room.bottom]
  const turned = long > across && up > across
  const scale = Math.min(1, (turned ? up : across) / long, (turned ? across : up) / SIZE)
  return (
    <text transform={`translate(${(of.left + of.right) / 2} ${-(room.top + room.bottom) / 2})${turned ? ' rotate(-90)' : ''} scale(${scale})`} dominantBaseline="central" className="lettering">
      {children}
    </text>
  )
}

const HIT = 18 * INCH // how far into the room a side can be pressed, at least, where nothing is in the way
const ROOM = 24 * INCH // round the Walls

// The plan's Walls, small, with the one shown highlighted and a letter on each side that has an Elevation: each opens its own.
export function KeyPlan({ plan, all, shown, hrefOf }: { plan: Plan; all: Elevation[]; shown: Elevation; hrefOf: (e: Elevation) => string }) {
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
