import { withOwnLengths } from './ownLengths.ts'
import { createProject, frame, type Plan, type Point, type Wall } from './project.ts'
import { DEFAULT_WALL_THICKNESS, measureWall } from './walls.ts'

// For tests: draws a Wall from point to point along its middle, trimmed where it meets the others drawn so, as is theirs. A room of these
// is laid out by the points where its Walls' middles cross, so its faces are half a thickness to either side.
const MIDDLE = Symbol('from middle to middle')
type Drawn = Wall & { [MIDDLE]?: Pick<Wall, 'start' | 'length'> }

export function centeredWall(plan: Plan, id: string, from: Point, to: Point, thickness = DEFAULT_WALL_THICKNESS): Plan {
  const walls: Drawn[] = [...plan.walls, { id, ...measureWall(from, to)!, thickness, loadBearing: false }]
  const whole = walls.map((w): Drawn => {
    const { start, length } = w[MIDDLE] ?? w
    return { ...w, start, length, [MIDDLE]: { start, length } }
  })
  const back = (wallId: string) => {
    const w = plan.walls.find((w) => w.id === wallId)!
    return Math.round(frame(whole.find((o) => o.id === wallId)!.start, w.angle, w.start).along)
  }
  const boxes = <B extends Plan['cabinets'][number] | Plan['appliances'][number]>(all: B[]) => all.map((b) => (b.wall ? { ...b, wall: { ...b.wall, along: b.wall.along + back(b.wall.wallId) } } : b))
  return withOwnLengths({
    ...createProject('p', 'k'), ownLengths: undefined,
    existingPlan: {
      ...plan, walls: whole, cabinets: boxes(plan.cabinets), appliances: boxes(plan.appliances),
      openings: plan.openings.map((o) => ({ ...o, offset: o.offset + back(o.wallId) })), backsplashes: plan.backsplashes.map((b) => ({ ...b, offset: b.offset + back(b.wallId) })),
    },
  }).existingPlan
}
