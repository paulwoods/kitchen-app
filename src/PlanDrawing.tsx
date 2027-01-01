import { Fragment, useEffect, useEffectEvent, useId, type FocusEvent, type PointerEvent, type ReactNode } from 'react'
import { SCREEN_TITLES } from './router.ts'
import { changes, drawnPlan, openingWall, type Change, type Difference, type DrawnPlan, type PlanScreen } from './domain/changes.ts'
import { FOOT, INCH, formatLength } from './domain/length.ts'
import { areaMiddle, ceilingText, dimensionPaths, lettering, SIZE, textWidth } from './domain/lettering.ts'
import { BESIDE, displayedLengths, lengthAt, lengthReach, movedLengths, wallLengthText, type DisplayedLength, type DrawnLength } from './domain/lengths.ts'
import { drawnMeasurements, tapeReach, type DrawnMeasurement } from './domain/measurements.ts'
import { paperUnitsPerPixel, printLayout, type HOME_VIEW } from './domain/print.ts'
import {
  angleOf,
  BACKSPLASH_DRAWN,
  backsplashOutline,
  BOXES,
  distance,
  isEndPanel,
  isMolding,
  moldingOutline,
  moldingRun,
  UTILITIES,
  wallCorners,
  wallEnd,
  wallHeightText,
  wallPoint,
  type Backsplash,
  type Box,
  type Cabinet,
  type Door,
  type Opening,
  type Plan,
  type Point,
  type ProjectDocument,
  type UtilityKind,
  type UtilityPoint,
  type Wall,
} from './domain/project.ts'
import { corners, type Corner } from './domain/walls.ts'
import { label } from './domain/tasks.ts'
import { warningNote } from './wording.ts'

// What a Utility Point shows on a plan or an Elevation: one letter in a circle, coloured by its trade.
const UTILITY_MARKS = { 'water-supply': 'W', drain: 'D', outlet: 'O', switch: 'S', light: 'L', gas: 'G', 'hvac-register': 'H', 'exhaust-vent': 'V' } as const
const UTILITY_R = 5 * 16 // the radius the letter and outlines in index.css are sized for, which the Legend uses as it is
const PLAN_MARK = 2.5 * 16 // the radius on a plan: small enough to leave most of a sink in view under its drain
export const UtilityMark = ({ kind, x, y, r }: { kind: UtilityKind; x: number; y: number; r: number }) => (
  <g transform={`translate(${x} ${y}) scale(${r / UTILITY_R}) translate(${-x} ${-y})`}>
    <circle cx={x} cy={y} r={UTILITY_R} />
    <text x={x} y={y} dominantBaseline="central" className="mark">
      {UTILITY_MARKS[kind]}
    </text>
  </g>
)
// Where a Clearance or Hookup Warning is: an exclamation mark in a triangle, about 24 across.
const WARNING_SIGN = <><path d="M 0 -12 L 13 10 H -13 Z" /><path d="M 0 -5 V 3 M 0 6.5 V 7" /></>
const COUNTERTOP_LINES = 6 * 16 // 6" between a Countertop's diagonal lines

// A plan of a Project as a still picture: nothing in it can be selected, moved, panned or zoomed. It is the whole plan as
// it prints, its size on paper in its width and height, which on screen index.css overrides to fit the page's width.
export function PlanDrawing({ project, screen }: { project: ProjectDocument; screen: PlanScreen }) {
  const drawing = drawnPlan(project, screen)
  const measurements = drawnMeasurements(project, screen, drawing)
  const lengths = movedLengths(project, screen, drawing)
  const layout = printLayout(drawing.plan, drawing.marks, [...tapeReach(measurements), ...lengthReach(lengths)])
  const { view, paper } = layout
  return (
    <svg
      role="img"
      aria-label={SCREEN_TITLES[screen]}
      className={`plan-drawing${screen === 'change-plan' ? ' change-plan' : ''}`}
      viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
      width={`${paper.w}in`}
      height={`${paper.h}in`}
    >
      <PlanContents drawing={drawing} measurements={measurements} lengths={lengths} sheet={view} upp={paperUnitsPerPixel(layout)} idPrefix={useId()} />
    </svg>
  )
}

// What a plan laid out for paper says of its scale.
export function ScaleLine({ layout }: { layout: ReturnType<typeof printLayout> }) {
  return <p className="scale">Scale {layout.scale.label} when printed at 100% (actual size). Dimensions are in inches.</p>
}

const GRIP = 16 // how wide an End Panel or molding is to press, in screen pixels

// Everything a plan draws, `lengths` being those moved, for the svg of the plan editor or of a PlanDrawing. `sheet` is what the grid covers; `upp`,
// plan units per screen pixel, so labels can hold a fixed size. Those `lit` look selected too, but aren't. `idPrefix` keeps this svg's definitions apart from those
// of any other on the page; the editor, of which there is only ever one, goes without. The rest is the editor's: what is
// selected, the Utility Points `linked` to it, what pressing a Plan Element does, whether the selected Cabinet, Appliance or
// Fixture `holds` a press where it lies, even behind another, what pressing a Measurement or the number of a length
// does, and `children`, drawn under the Utility Points.
type PlanContentsProps = {
  drawing: DrawnPlan
  measurements: DrawnMeasurement[]
  lengths: DrawnLength[]
  sheet: typeof HOME_VIEW
  upp: number
  idPrefix?: string
  selected?: string | null
  lit?: Set<string>
  linked?: UtilityPoint[]
  grab?: (id: string) => (e: PointerEvent<SVGGElement>) => void
  holds?: boolean
  pressTape?: (id: string) => (e: PointerEvent<SVGGElement>) => void
  pressLength?: (id: string) => (e: PointerEvent<SVGGElement>) => void
  children?: ReactNode
}
export function PlanContents({ drawing: { plan, marks, arrows, warnings, preview }, measurements, lengths, sheet, upp, idPrefix = '', selected, lit, linked, grab, holds, pressTape, pressLength, children }: PlanContentsProps) {
  // A Plan Element's Change Plan classes (its Change Kinds, and `ghost` for where a removed, replaced or relocated one stood).
  const changeClass = (id: string) => marks.get(id) ?? ''
  const isLit = (id: string) => id === selected || !!lit?.has(id)
  const onWalls = { ...plan, walls: [...plan.walls, ...(preview?.hung ?? [])] }
  // From the lowest off the floor to the highest, so a click on a stack takes the highest, unless one lower is selected and `holds` it (End Panels and moldings are still drawn after the rest); the sort keeps the order of equals.
  const boxes = [...plan.cabinets, ...plan.appliances, ...plan.fixtures].sort((a, b) => a.elevation - b.elevation)
  const written = lettering(plan, marks)
  const movedOf = (id: string) => lengths.find((l) => l.id === id)
  const displayed = pressLength ? displayedLengths(plan, written).filter((l) => !preview?.ids.has(l.id)) : []
  const lengthGrip = (l: DisplayedLength) => <LengthGrip key={l.id} length={{ ...l, across: movedOf(l.id)?.across ?? l.usual(upp) }} upp={upp} onPointerDown={pressLength!(l.id)} />
  const boxClass = (b: Box) => `box ${BOXES[b.kind].group}${isEndPanel(b.kind) ? ' end-panel' : isMolding(b.kind) ? ' molding' : ''} ${b.kind}${isLit(b.id) ? ' selected' : ''}${changeClass(b.id) ? ` ${changeClass(b.id)}` : ''}`
  return (
    <>
      <defs>
        <pattern id={`${idPrefix}grid`} width={FOOT} height={FOOT} patternUnits="userSpaceOnUse">
          <path d={`M ${FOOT} 0 L 0 0 0 ${FOOT}`} fill="none" className="grid-line" strokeWidth={6} />
        </pattern>
        <CountertopLines idPrefix={idPrefix} />
        {arrows.length > 0 && ( // a fixed on-screen size at any zoom
          <marker id={`${idPrefix}arrow`} viewBox="0 0 12 12" refX="12" refY="6" orient="auto" markerUnits="userSpaceOnUse" markerWidth={12 * upp} markerHeight={12 * upp}>
            <path d="M 0 0 L 12 6 L 0 12 Z" className="arrowhead" />
          </marker>
        )}
      </defs>
      <rect x={sheet.x} y={sheet.y} width={sheet.w} height={sheet.h} fill={`url(#${idPrefix}grid)`} />
      {plan.spaces.map((a) => (
        <AreaShape key={a.id} points={a.points} kind="space" className={changeClass(a.id)} label={a.name} detail={ceilingText(a)} selected={isLit(a.id)} onPointerDown={grab?.(a.id)} />
      ))}
      {plan.flooring.map((a) => (
        <AreaShape key={a.id} points={a.points} kind="flooring" className={changeClass(a.id)} label={a.material} selected={isLit(a.id)} onPointerDown={grab?.(a.id)} />
      ))}
      {plan.walls.map((w) => {
        const end = wallEnd(w)
        return (
          <g key={w.id} onPointerDown={grab?.(w.id)} className={changeClass(w.id)}>
            <line
              x1={w.start.x}
              y1={w.start.y}
              x2={end.x}
              y2={end.y}
              strokeWidth={w.thickness + (changeClass(w.id) === 'add' ? 16 : 0)}
              className={`wall${w.loadBearing ? ' load-bearing' : ''}${isLit(w.id) ? ' selected' : ''}`}
            />
            {/* a path: the Change Plan recolours lines. It lightens all but the edges of whatever colour the Wall has */}
            {w.height !== undefined && <path d={`M ${w.start.x} ${w.start.y} L ${end.x} ${end.y}`} strokeWidth={(w.thickness * 2) / 3} className="short-wall" />}
            {!movedOf(w.id) && <DimLabel from={w.start} to={end} angle={w.angle} thickness={w.thickness} upp={upp}>{wallLengthText(w)}</DimLabel>}
          </g>
        )
      })}
      {/* those of the Walls that stand, and those of the ghosts; in their Walls' colour if both have the same Change */}
      {[false, true].flatMap((ghosts) => corners(plan.walls.filter((w) => changeClass(w.id).includes('ghost') === ghosts))).map((c) => (
        <CornerShape key={c.id} corner={c} className={changeClass(c.walls[0]) === changeClass(c.walls[1]) ? changeClass(c.walls[0]) : ''} />
      ))}
      {plan.openings.map((o) => {
        const w = openingWall(onWalls, o)
        return w && <OpeningShape key={o.id} o={o} w={w} upp={upp} moved={!!movedOf(o.id)} className={changeClass(o.id)} selected={isLit(o.id)} onPointerDown={grab?.(o.id)} />
      })}
      {boxes.filter((b) => !isEndPanel(b.kind) && !isMolding(b.kind)).map((b) => (
        <g key={b.id} onPointerDown={grab?.(b.id)} className={boxClass(b)}>
          <BoxOutline b={b} />
        </g>
      ))}
      {/* over the boxes they stand between, and too thin for lettering or a heavier front, or to press without a wider `grip` */}
      {boxes.filter((b) => isEndPanel(b.kind)).map((b) => (
        <g key={b.id} onPointerDown={grab?.(b.id)} className={boxClass(b)}>
          <BoxOutline b={b} />
          {grab && <EndPanelGrip b={b} upp={upp} />}
        </g>
      ))}
      {/* over the Cabinets they lie on. A crown's grip reaches out from the fronts and a riser's back from them, so neither covers the other */}
      {boxes.filter((b): b is Cabinet => isMolding(b.kind)).map((b) => (
        <g key={b.id} onPointerDown={grab?.(b.id)} className={boxClass(b)}>
          <BoxOutline b={b} />
          {grab && <MoldingGrip m={b} upp={upp} />}
        </g>
      ))}
      {plan.countertops.map((a) => (
        <AreaShape key={a.id} points={a.points} kind="countertop" idPrefix={idPrefix} className={changeClass(a.id)} selected={isLit(a.id)} onPointerDown={grab?.(a.id)} />
      ))}
      {/* the highest last, as the boxes are, so a click on two takes that one */}
      {plan.backsplashes.toSorted((a, b) => a.elevation - b.elevation).map((b) => (
        <g key={b.id} onPointerDown={grab?.(b.id)} className={`backsplash${changeClass(b.id) ? ` ${changeClass(b.id)}` : ''}${isLit(b.id) ? ' selected' : ''}`}>
          <BacksplashStrip plan={onWalls} b={b} grip={grab && upp} />
        </g>
      ))}
      {/* a Space's outline runs under its Walls, so one with a Change is outlined again over them */}
      {plan.spaces.filter((a) => changeClass(a.id)).map((a) => (
        <AreaShape key={a.id} points={a.points} kind="space" className={`outline ${changeClass(a.id)}`} selected={isLit(a.id)} />
      ))}
      {/* the selected one's outline again, and those of the lit, over whatever is stacked with them */}
      {[...boxes, ...plan.countertops, ...plan.backsplashes].filter((e) => isLit(e.id)).map((e) => {
        const held = holds && e.id === selected && !('points' in e)
        return (
          <g key={e.id} onPointerDown={held ? grab?.(e.id) : undefined} className={`selected-outline ${'points' in e ? 'countertop' : 'wallId' in e ? 'backsplash' : e.kind} ${changeClass(e.id)}${held ? ' holds' : ''}`}>
            {'points' in e ? <polygon points={e.points.map((q) => `${q.x},${q.y}`).join(' ')} /> : 'wallId' in e ? <BacksplashStrip plan={onWalls} b={e} grip={held ? upp : undefined} /> : (
              <>
                <BoxOutline b={e} />
                {held && isEndPanel(e.kind) && <EndPanelGrip b={e} upp={upp} />}
                {held && isMolding(e.kind) && <MoldingGrip m={e as Cabinet} upp={upp} />}
              </>
            )}
          </g>
        )
      })}
      {/* a Wall or Opening with a Change keeps its colour when selected, so an outline shows that it is */}
      {[...plan.walls.map((w) => ({ id: w.id, w, from: 0, to: w.length })), ...plan.openings.map((o) => ({ id: o.id, w: openingWall(onWalls, o), from: o.offset, to: o.offset + o.width }))].map(({ id, w, from, to }) => w && isLit(id) && changeClass(id) && (
        <g key={id} className={`selected-outline on-wall ${changeClass(id)}`}>
          <polygon points={wallCorners({ ...w, start: wallPoint(w, from), length: to - from }).map((q) => `${q.x},${q.y}`).join(' ')} />
        </g>
      ))}
      {children}
      {/* under the Utility Points, which are small enough for a number to cover */}
      {displayed.filter((l) => l.id !== selected).map(lengthGrip)}
      {plan.utilityPoints.map((u) => (
        <g
          key={u.id}
          onPointerDown={grab?.(u.id)}
          className={`utility ${UTILITIES[u.kind].group}${isLit(u.id) ? ' selected' : ''}${changeClass(u.id) ? ` ${changeClass(u.id)}` : ''}${linked?.includes(u) ? ' linked' : ''}`}
        >
          <UtilityMark kind={u.kind} x={u.position.x} y={u.position.y} r={PLAN_MARK} />
        </g>
      ))}
      {/* over all the items, so none hides another's name */}
      {written.map(({ id, text, position: usual, angle, measures }, i) => {
        const moved = measures === undefined ? undefined : movedOf(id)
        const position = moved ? lengthAt(moved, moved.across) : usual
        const { x, y } = position
        return (
          <Fragment key={i}>
            {moved && <JoiningLines length={moved} size={SIZE} className={changeClass(id)} />}
            {measures !== undefined && <DimensionLine at={position} angle={angle} long={measures} text={text} size={SIZE} className={changeClass(id)} />}
            <text x={x} y={y} transform={`rotate(${angle} ${x} ${y})`} dominantBaseline="middle" className={`lettering${changeClass(id) ? ` ${changeClass(id)}` : ''}`}>
              {text}
            </text>
          </Fragment>
        )
      })}
      {/* a Wall's or Opening's too, once moved, or an item it was moved over would hide it */}
      {lengths.filter((l) => l.beside).map((l) => (
        <g key={l.id} className={changeClass(l.id)}>
          <JoiningLines length={l} size={DIM_SIZE * upp} className="beside" />
          <Dimension at={lengthAt(l, l.across)} angle={l.angle} long={l.long} upp={upp}>{l.text}</Dimension>
        </g>
      ))}
      {arrows.map((a) => (
        <line key={a.id} x1={a.from.x} y1={a.from.y} x2={a.to.x} y2={a.to.y} className="arrow" strokeWidth={3} vectorEffect="non-scaling-stroke" markerEnd={`url(#${idPrefix}arrow)`} />
      ))}
      {/* over everything, at a fixed on-screen size at any zoom */}
      {warnings.map((w) => {
        const { name, text } = warningNote(plan, w)
        return <g key={w.id} role="img" aria-label={`${name}: ${text}`} transform={`translate(${w.at.x} ${w.at.y}) scale(${upp})`} className="clearance">{WARNING_SIGN}</g>
      })}
      {/* the selected one's is over everything, so that it is the one taken where numbers overlap */}
      {displayed.filter((l) => l.id === selected).map(lengthGrip)}
      {measurements.map((m) => <Tape key={m.id} points={m.points} offset={m.offset} upp={upp} selected={m.id === selected} onPointerDown={pressTape?.(m.id)} />)}
    </>
  )
}

// A Measurement as a tape between its two points, a fixed width on screen at any zoom, ticked from the first: every inch, unless
// that would blur, and every foot. Its distance is in the middle or, if it is too short, on a label beside it. If it is `offset` from
// the line between them, a dashed line runs from each of its ends to the point.
const TAPE = 14 // how wide it is, in screen pixels
const TICKS_APART = 4 // the closest that ticks can be, too
export function Tape({ points: [from, to], offset = 0, upp, selected, onPointerDown }: { points: [Point, Point]; offset?: number; upp: number; selected?: boolean; onPointerDown?: (e: PointerEvent<SVGGElement>) => void }) {
  const long = distance(from, to)
  const angle = (angleOf([from, to]) + 360) % 360
  const turned = angle > 90 && angle <= 270 // as in DimLabel, so it is never upside down
  const [width, size] = [TAPE * upp, 11 * upp]
  const text = formatLength(long)
  const room = textWidth(text, size) * 1.06 + 8 * upp // a little over, as it is bolder
  const beside = room > long
  const y = beside ? (turned ? 1 : -1) * (width + 2 * upp) : 0
  const ticks = [{ every: INCH, height: 4 }, { every: FOOT, height: 8 }].filter(({ every }) => every >= TICKS_APART * upp).flatMap(({ every, height }) =>
    Array.from({ length: Math.floor(long / every) }, (_, i) => (i + 1) * every)
      .filter((x) => x < long && (beside || Math.abs(x - long / 2) > room / 2))
      .map((x) => `M ${x} ${-width / 2} v ${height * upp}`))
  return (
    <g transform={`translate(${from.x} ${from.y}) rotate(${angle}) translate(0 ${offset})`} onPointerDown={onPointerDown} className={`tape${selected ? ' selected' : ''}`}>
      {offset !== 0 && <path className="to-point" d={`M 0 0 V ${-offset} M ${long} 0 V ${-offset}`} strokeWidth={2 * upp} strokeDasharray={`${6 * upp} ${4 * upp}`} />}
      <rect y={-width / 2} width={long} height={width} />
      <path d={ticks.join(' ')} strokeWidth={upp} />
      {beside && <rect x={(long - room) / 2} y={y - width / 2} width={room} height={width} />}
      <text x={long / 2} y={y} transform={turned ? `rotate(180 ${long / 2} ${y})` : undefined} dominantBaseline="central" fontSize={size}>{text}</text>
    </g>
  )
}

const placing = (b: Box) => `translate(${b.position.x} ${b.position.y}) rotate(${b.angle})`

// A Cabinet, Appliance or Fixture's outline, with its front drawn heavier; a molding is a strip with no front, an End Panel is too thin for one, and a Faucet too small for it to mean anything.
function BoxOutline({ b }: { b: Box }) {
  if (isMolding(b.kind)) return <polygon points={moldingOutline(b as Cabinet).map((q) => `${q.x},${q.y}`).join(' ')} />
  return (
    <g transform={placing(b)}>
      <rect x={-b.width / 2} y={-b.depth / 2} width={b.width} height={b.depth} />
      {b.kind !== 'faucet' && !isEndPanel(b.kind) && <line x1={-b.width / 2} y1={b.depth / 2} x2={b.width / 2} y2={b.depth / 2} className="front" />}
    </g>
  )
}

const EndPanelGrip = ({ b, upp }: { b: Box; upp: number }) => (
  <path d={`M 0 ${-b.depth / 2} V ${b.depth / 2}`} transform={placing(b)} strokeWidth={Math.max(b.width, GRIP * upp)} className="grip" />
)

const MOLDING_REACH = 6 * 16 // a molding's grip is never wider than 6", so the shallowest Cabinet under it can still be pressed, however far out the view is zoomed
function MoldingGrip({ m, upp }: { m: Cabinet; upp: number }) {
  const width = Math.max(m.depth, Math.min(GRIP * upp, MOLDING_REACH))
  return <path d={`M ${moldingRun(m, width / m.depth / 2).map((p) => `${p.x} ${p.y}`).join(' L ')}${m.closed ? ' Z' : ''}`} strokeWidth={width} className="grip" />
}

// A Backsplash as a thin strip along the face of its Wall. Its `grip`, given how many plan units a screen pixel is, reaches out
// from that face, so that the Wall and what is in it can still be pressed.
function BacksplashStrip({ plan, b, grip }: { plan: Plan; b: Backsplash; grip?: number }) {
  const w = openingWall(plan, b)
  if (!w) return null
  const reach = Math.max(BACKSPLASH_DRAWN, Math.min(GRIP * (grip ?? 0), MOLDING_REACH))
  const [from, to] = [b.offset, b.offset + b.width].map((along) => wallPoint(w, along, (b.side * (w.thickness + reach)) / 2))
  return (
    <>
      <polygon points={backsplashOutline(w, b).map((q) => `${q.x},${q.y}`).join(' ')} />
      {grip && <path d={`M ${from.x} ${from.y} L ${to.x} ${to.y}`} strokeWidth={reach} className="grip" />}
    </>
  )
}

// The outline of a Corner, with an X in it where its Walls are square to each other: paths, as the Change Plan recolours the rest.
export function CornerShape({ corner: { points, square }, className }: { corner: Corner; className?: string }) {
  const [a, b, c, d] = points.map((p) => `${p.x} ${p.y}`)
  return (
    <path
      d={`M ${points.map((p) => `${p.x} ${p.y}`).join(' L ')} Z${square ? ` M ${a} L ${c} M ${b} L ${d}` : ''}`}
      className={`corner${className ? ` ${className}` : ''}`} strokeWidth={1.5} vectorEffect="non-scaling-stroke"
    />
  )
}

// An Opening drawn as a gap in its Wall: a door adds its leaf and swing, a window a glazing line.
// Its width, unless it was `moved`, is labelled on the side of the Wall away from the Wall's own length.
function OpeningShape({ o, w, upp, moved, className, selected, onPointerDown }: { o: Opening; w: Wall; upp: number; moved: boolean; className?: string; selected: boolean; onPointerDown?: (e: PointerEvent<SVGGElement>) => void }) {
  const a = wallPoint(w, o.offset)
  const b = wallPoint(w, o.offset + o.width)
  return (
    <g onPointerDown={onPointerDown} className={`opening ${o.kind}${o.kind === 'door' ? ` ${o.doorType}` : ''}${className ? ` ${className}` : ''}${selected ? ' selected' : ''}`}>
      <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={w.thickness + 2} strokeDashoffset={o.offset} className="gap" /> {/* a ghost's dashes fall on its ghost Wall's, not in the gaps */}
      {o.kind === 'window' && <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} strokeWidth={12} className="mark" />}
      {o.kind === 'door' && <DoorLeaves door={o} w={w} />}
      {!moved && <DimLabel from={b} to={a} angle={(w.angle + 180) % 360} thickness={w.thickness} upp={upp}>{formatLength(o.width)}</DimLabel>}
    </g>
  )
}

// A door's leaves and the arcs they swing through. A Swing or Double Swing door stands open; a Saloon door is shut, its
// leaves swinging to both sides; a Pocket or Barn door slides.
function DoorLeaves({ door: { doorType, offset, width, hinge, side }, w }: { door: Door; w: Wall }) {
  const end = offset + width
  const middle = offset + width / 2
  switch (doorType) {
    case 'swing':
      return hinge === 'start' ? <Leaf w={w} hung={offset} shut={end} sides={[side]} /> : <Leaf w={w} hung={end} shut={offset} sides={[side]} />
    case 'double-swing':
      return <><Leaf w={w} hung={offset} shut={middle} sides={[side]} /><Leaf w={w} hung={end} shut={middle} sides={[side]} /></>
    case 'saloon':
      return <><Leaf w={w} hung={offset} shut={middle} sides={[1, -1]} /><Leaf w={w} hung={end} shut={middle} sides={[1, -1]} /></>
    case 'pocket':
    case 'barn':
      return <SlidingLeaf w={w} edge={hinge === 'start' ? offset : end} by={hinge === 'start' ? -width : width} face={doorType === 'barn' ? side : 0} />
  }
}

// One hinged leaf, `hung` at one place along its Wall and reaching to `shut` when closed: drawn open to its side, or closed if it swings to both.
function Leaf({ w, hung, shut, sides }: { w: Wall; hung: number; shut: number; sides: Door['side'][] }) {
  const r = Math.abs(shut - hung)
  const from = wallPoint(w, hung)
  const closed = wallPoint(w, shut)
  const tips = sides.map((side) => ({ side, ...wallPoint(w, hung, side * r) }))
  const to = tips.length > 1 ? closed : tips[0]
  return (
    <>
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeWidth={12} className="mark" />
      {tips.map(({ side, x, y }) => (
        <path key={side} d={`M ${closed.x} ${closed.y} A ${r} ${r} 0 0 ${(shut - hung) * side > 0 ? 1 : 0} ${x} ${y}`} strokeWidth={6} className="mark swing" />
      ))}
    </>
  )
}

// A leaf that slides `by` its own width past an `edge` of its Opening, drawn half way across it, with its slide dashed:
// against a face of its Wall, or, with no face, in a pocket cut into the Wall so that the dashes show.
function SlidingLeaf({ w, edge, by, face }: { w: Wall; edge: number; by: number; face: Door['side'] | 0 }) {
  const at = (along: number) => wallPoint(w, along, face * (w.thickness / 2 + 24))
  const open = at(edge + by)
  const [from, to] = face ? [at(edge + by / 2), at(edge - by / 2)] : [at(edge), at(edge - by / 2)]
  const slideTo = face ? at(edge - by) : from
  return (
    <>
      {/* a path: the Change Plan recolours lines */}
      {!face && <path d={`M ${from.x} ${from.y} L ${open.x} ${open.y}`} strokeWidth={w.thickness / 2} className="pocket-slot" />}
      <line x1={slideTo.x} y1={slideTo.y} x2={open.x} y2={open.y} strokeWidth={6} className="mark slide" />
      <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} strokeWidth={24} className="mark" />
    </>
  )
}

// The lines across a Countertop, for the svg's defs.
function CountertopLines({ idPrefix }: { idPrefix: string }) {
  return (
    <pattern id={`${idPrefix}countertop-lines`} width={COUNTERTOP_LINES} height={COUNTERTOP_LINES} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d={`M ${COUNTERTOP_LINES / 2} 0 V ${COUNTERTOP_LINES}`} className="countertop-line" strokeWidth={6} />
    </pattern>
  )
}

// A Countertop's see-through grey and the lines across it, without its outline. Paths, so that the rules that colour an
// outline by its Change Kind or selection, which name polygons, leave them grey.
export function CountertopFill({ points, idPrefix = '' }: { points: Point[]; idPrefix?: string }) {
  const d = `M ${points.map((q) => `${q.x} ${q.y}`).join(' L ')} Z`
  return (
    <g className="countertop-fill">
      <path d={d} />
      <path d={d} fill={`url(#${idPrefix}countertop-lines)`} fillOpacity={1} />
    </g>
  )
}

// A Countertop, Flooring or Space: selected by its outline (and label, with any `detail` on a line below), so clicks inside reach what sits on it.
function AreaShape({ points, kind, idPrefix, className, label, detail, selected, onPointerDown }: { points: Point[]; kind: 'countertop' | 'flooring' | 'space'; idPrefix?: string; className?: string; label?: string; detail?: string; selected: boolean; onPointerDown?: (e: PointerEvent<SVGGElement>) => void }) {
  const mid = areaMiddle(points)
  return (
    <g onPointerDown={onPointerDown} className={`area ${kind}${className ? ` ${className}` : ''}${selected ? ' selected' : ''}`}>
      {kind === 'countertop' && <CountertopFill points={points} idPrefix={idPrefix} />}
      <polygon points={points.map((q) => `${q.x},${q.y}`).join(' ')} />
      {label && (
        <text x={mid.x} y={mid.y} dominantBaseline="middle" className="area-label">
          {detail ? (
            <>
              {/* both above the middle, where a Flooring with the same outline has its material; `areaLabels` in lettering.ts keeps names clear of them */}
              <tspan x={mid.x} dy="-2.3em">{label}</tspan>
              <tspan x={mid.x} dy="1.2em">{detail}</tspan>
            </>
          ) : label}
        </text>
      )}
    </g>
  )
}

// The line and arrows on both sides of a length's text, which is centred at `at`, to the ends of the `long` it measures; nothing if they
// don't fit. Paths, as the Change Plan recolours lines.
function DimensionLine({ at, angle, long, text, size, ticks, className }: { at: Point; angle: number; long: number; text: string; size: number; ticks?: boolean; className?: string }) {
  const paths = dimensionPaths(long, text, size)
  return paths && (
    <g transform={`translate(${at.x} ${at.y}) rotate(${angle})`} className={`dim-line${className ? ` ${className}` : ''}`} strokeWidth={size / 15}>
      <path d={paths.lines} />
      <path className="heads" d={paths.heads} />
      {ticks && <path className="ticks" d={paths.ticks} />}
    </g>
  )
}

// Thin lines from the ends of a moved length back to those of what it measures: the near face of a Wall, or the nearest edge of an item
// that the length is outside of.
function JoiningLines({ length: { middle, angle, long, depth, across }, size, className }: { length: DrawnLength; size: number; className?: string }) {
  if (Math.abs(across) <= depth / 2) return null
  const near = (Math.sign(across) * depth) / 2
  return (
    <g className={`dim-line joins${className ? ` ${className}` : ''}`} transform={`translate(${middle.x} ${middle.y}) rotate(${angle})`} strokeWidth={size / 15}>
      <path d={[-long / 2, long / 2].map((x) => `M ${x} ${near} V ${across}`).join(' ')} />
    </g>
  )
}

// What a length is dragged by: the room its number takes.
function LengthGrip({ length: l, upp, onPointerDown }: { length: DrawnLength; upp: number; onPointerDown: (e: PointerEvent<SVGGElement>) => void }) {
  const { x, y } = lengthAt(l, l.across)
  const size = l.beside ? DIM_SIZE * upp : SIZE
  const [width, height] = [textWidth(l.text, size), size * 1.2]
  return (
    <g onPointerDown={onPointerDown} className="length-grip">
      <path d={`M ${-width / 2} ${-height / 2} h ${width} v ${height} h ${-width} Z`} transform={`translate(${x} ${y}) rotate(${l.angle})`} />
    </g>
  )
}

const DIM_SIZE = 15 // the text of a length beside a Wall, in screen pixels
// A length centred at `at` and never upside down, with a line and arrows to the ends of the `long` it measures; a fixed on-screen size at any zoom.
function Dimension({ at, angle, long, upp, children }: { at: Point; angle: number; long: number; upp: number; children: string }) {
  const { x, y } = at
  const readable = angle > 90 && angle <= 270 ? angle - 180 : angle
  const size = DIM_SIZE * upp
  return (
    <>
      <DimensionLine at={at} angle={readable} long={long} text={children} size={size} ticks className="beside" />
      <text x={x} y={y} transform={`rotate(${readable} ${x} ${y})`} dominantBaseline="middle" className="dim" fontSize={size}>
        {children}
      </text>
    </>
  )
}

// Dimension label beside a Wall, offset along its normal.
export function DimLabel({ from, to, angle, thickness, upp, children }: { from: Point; to: Point; angle: number; thickness: number; upp: number; children: string }) {
  const rad = (angle * Math.PI) / 180
  const off = thickness / 2 + BESIDE * upp
  const x = (from.x + to.x) / 2 + Math.sin(rad) * off
  const y = (from.y + to.y) / 2 - Math.cos(rad) * off
  return <Dimension at={{ x, y }} angle={angle} long={distance(from, to)} upp={upp}>{children}</Dimension>
}

// How the drawing is marked, drawn with the plan's own classes so a swatch always looks like what it explains. The
// Change Kinds and ghosts are explained only on the Change Plan (the Proposed Plan has a ghost only in passing), a warning's marker on the Proposed Plan, and a tape where a
// Measurement is `measured`.
export function Legend({ screen, measured }: { screen: PlanScreen; measured?: boolean }) {
  const changePlan = screen === 'change-plan'
  const idPrefix = useId()
  const box = (className: string) => (
    <svg viewBox="0 0 240 160" aria-hidden className={changePlan ? 'change-plan' : undefined}>
      <g className={`box ${className}`}>
        <rect x={20} y={20} width={200} height={120} />
        <line x1={20} y1={140} x2={220} y2={140} className="front" />
      </g>
    </svg>
  )
  const molding = (kind: string) => (
    <svg viewBox="0 0 240 160" aria-hidden>
      <g className={`box cabinets molding ${kind}`}>
        <polygon points={kind === 'crown-molding' ? '20,60 220,60 220,108 20,108' : '20,74 220,74 220,86 20,86'} />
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
        <svg viewBox="0 0 240 160" aria-hidden>
          <g className="box cabinets end-panel">
            <rect x={110} y={20} width={20} height={120} />
          </g>
        </svg>
        Narrow strip: an End Panel, dashed if overhead
      </li>
      <li>{molding('riser-molding')} Dark strip along the fronts: Riser molding</li>
      <li>{molding('crown-molding')} Pale strip in front of them: Crown molding</li>
      <li>
        <svg viewBox="68 0 240 160" aria-hidden>
          <defs>
            <CountertopLines idPrefix={idPrefix} />
          </defs>
          <g className="countertop">
            <CountertopFill points={countertop} idPrefix={idPrefix} />
            <polygon points={countertop.map((q) => `${q.x},${q.y}`).join(' ')} strokeWidth={16} />
          </g>
        </svg>
        Diagonal lines: a Countertop
      </li>
      <li>
        <svg viewBox="0 0 240 160" aria-hidden>
          <line x1={20} y1={56} x2={220} y2={56} strokeWidth={72} className="wall" />
          <g className="backsplash">
            <polygon points="20,92 220,92 220,124 20,124" />
          </g>
        </svg>
        Thin strip along a Wall: a Backsplash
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
      {screen === 'proposed' && (
        <li>
          <svg viewBox="-21 -15 42 28" aria-hidden>
            <g className="clearance">{WARNING_SIGN}</g>
          </svg>
          Exclamation mark: a warning
        </li>
      )}
      {measured && (
        <li>
          <svg viewBox="0 0 48 32" aria-hidden>
            <g className="tape">
              <rect x={2} y={9} width={44} height={14} />
              <path d={[6, 10, 14, 18, 22, 26, 30, 34, 38, 42].map((x) => `M ${x} 9 v ${x === 22 ? 8 : 4}`).join(' ')} strokeWidth={1} />
            </g>
          </svg>
          Yellow tape: a Measurement
        </li>
      )}
      {changePlan && (
        <>
          {Object.entries(CHANGE_KINDS).map(([k, name]) => <li key={k}>{box(`cabinets ${k}`)} {name}</li>)}
          <li>{box('cabinets remove ghost')} Faded and dashed: where a removed, replaced or relocated item stood</li>
        </>
      )}
    </ul>
  )
}

const CHANGE_KINDS = { add: 'Add', remove: 'Remove', relocate: 'Relocate', replace: 'Replace', modify: 'Modify' } as const
const PROPERTY_LABELS: Record<string, string> = { elevation: 'height off floor', sillHeight: 'sill height', loadBearing: 'load-bearing', ceilingHeight: 'ceiling height', insideFinish: 'inside finish', finishedLeft: 'finished left side', finishedRight: 'finished right side', roomSide: 'room side', doorType: 'Door type', hinge: 'hinges', side: 'opens to', slide: 'slides', face: 'hangs on' }
const propertyValue = (v: Difference['before']) =>
  v === undefined ? 'none' : typeof v === 'number' ? formatLength(v) : typeof v === 'boolean' ? (v ? 'yes' : 'no') : v
// e.g. "finish: oak → painted white"
const differenceText = (d: Difference) => {
  const yesNo = [d.before, d.after].some((v) => typeof v === 'boolean')
  // only a Wall can be without a height
  const value = (v: Difference['before']) => (d.property === 'height' && v === undefined ? wallHeightText() : propertyValue(yesNo ? !!v : v))
  return `${PROPERTY_LABELS[d.property] ?? d.property}: ${value(d.before)} → ${value(d.after)}`
}

function RestoreButton({ id, restore }: { id: string; restore: Restore }) {
  return (
    <button className="restore" disabled={!!restore.refusal(id)} onClick={() => restore.run(id)}>
      Restore
    </button>
  )
}

// Every Change of a Project, grouped by Space: only to read, unless `onSelect`; then clicking one selects its Plan Element, or a ceiling's Space
// (a removed one is no longer on this plan, unless `ghosts`: then one is drawn, and the Change of the selected element
// (`active`) is highlighted). `point` hears which Remove's row is pointed at, but not by touch, and which has its button focused by keyboard. With `restore`, a Remove offers to Restore its Plan Element (the button first, so it
// floats right of the text), or says why it can't yet.
export type PointedBy = 'pointer' | 'focus'
type Restore = { refusal: (id: string) => string | undefined; run: (id: string) => void }
export function ChangeList({ project, heading = true, onSelect, ghosts, active, restore, point }: { project: ProjectDocument; heading?: boolean; onSelect?: (id: string) => void; ghosts?: boolean; active?: string; restore?: Restore; point?: (by: PointedBy, id?: string) => void }) {
  const all = changes(project)
  const group = (c: Change) => c.space ?? 'No Space'
  const spaces = [...new Set(all.map(group))]
  // A row that goes away with the list hears neither the pointer nor the focus leave it.
  const onGone = useEffectEvent(() => (point?.('pointer'), point?.('focus')))
  useEffect(() => () => void onGone(), [])
  const pointing = (c: Change) => c.kind === 'remove' && point && {
    onPointerEnter: (e: PointerEvent) => e.pointerType !== 'touch' && point('pointer', c.elementId),
    onPointerLeave: () => point('pointer'),
    onFocus: (e: FocusEvent) => e.target.matches(':focus-visible') && point('focus', c.elementId),
    onBlur: () => point('focus'),
  }
  return (
    <section className="changes">
      {heading && <h2>Changes</h2>}
      {!all.length && (onSelect ? <p className="hint">None yet: edit the Proposed Plan.</p> : <p>None yet.</p>)}
      {spaces.map((space) => (
        <section key={space}>
          <h3>{space}</h3>
          <ul>
            {all.filter((c) => group(c) === space).map((c) => (
              <li key={c.id} className={active && (c.elementId === active || c.replaces === active) ? 'active' : undefined} {...pointing(c)}>
                {c.kind === 'remove' && restore && <RestoreButton id={c.elementId} restore={restore} />}
                <b className={`change ${c.kind}`}>{CHANGE_KINDS[c.kind]}</b>{' '}
                {!onSelect || (c.kind === 'remove' && !ghosts) ? label(c.elementKind) : <button className="pick" onClick={() => onSelect(c.elementId)}>{label(c.elementKind)}</button>}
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
