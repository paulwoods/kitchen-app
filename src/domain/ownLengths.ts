import { frame, unframe, wallEnd, wholePoint, type Plan, type Point, type ProjectDocument, type Wall } from './project.ts'

// A Project saved when a Wall was measured between the points where Walls met, and drawn half its thickness past each: its Walls
// become the rectangles they are now (see `corners`), with every face and item where it was. It shares nothing with how Walls meet now,
// so that a change to that can't change what an old Project becomes.

type Trims = Map<string, { start: number; end: number }> // how much of each end goes; less than 0 lengthens it
type Which = 'start' | 'end'
type End = { w: Wall; which: Which; at: Point }

const rad = (deg: number) => (deg * Math.PI) / 180
const isParallel = (a: Wall, b: Wall) => Math.abs(Math.sin(rad(a.angle - b.angle))) < 0.02 // to about 1°
const SLACK = 2 // for places rounded to 1/16"

// How much to trim the ends of these Walls: back to where one meets another's end at an angle, or its side; two in line, to where they meet.
function trimsOf(walls: Wall[]): Trims {
  const trims: Trims = new Map(walls.map((w) => [w.id, { start: 0, end: 0 }]))
  const ends = walls.flatMap((w): End[] => [{ w, which: 'start', at: w.start }, { w, which: 'end', at: wallEnd(w) }])
  const joined: { ends: [End, End]; at: Point }[] = []
  const isJoined = (e: End) => joined.some((j) => j.ends.includes(e))
  // How far past an end a place is, on the way out of its Wall, and how far to a side.
  const past = (e: End, p: Point) => frame(e.at, e.which === 'end' ? e.w.angle : e.w.angle + 180, p)

  ends.forEach((a, i) => ends.slice(i + 1).forEach((b) => {
    if (a.w === b.w || isJoined(a) || isJoined(b) || !isParallel(a.w, b.w)) return
    const { along: gap, across } = past(a, b.at)
    const reach = (a.w.thickness + b.w.thickness) / 2
    const facing = Math.cos(rad(a.w.angle - b.w.angle)) * (a.which === b.which ? 1 : -1) < 0
    if (!facing || Math.abs(gap) > reach || Math.abs(across) > Math.min(a.w.thickness, b.w.thickness) / 2) return
    const at = { x: (a.at.x + b.at.x) / 2, y: (a.at.y + b.at.y) / 2 }
    // Not across a Wall that runs through there, nor two others that do.
    const crossed = walls.some((o) => {
      const { along, across } = frame(o.start, o.angle, at)
      return !isParallel(o, a.w) && Math.abs(across) <= o.thickness / 2 && along > reach / 2 && along < o.length - reach / 2
    })
    if (crossed || joined.some((j) => Math.hypot(j.at.x - at.x, j.at.y - at.y) <= reach)) return
    const half = Math.trunc(gap / 2)
    trims.get(a.w.id)![a.which] = -half
    trims.get(b.w.id)![b.which] = half - Math.round(gap)
    joined.push({ ends: [a, b], at })
  }))

  for (const e of ends) {
    if (isJoined(e)) continue
    const { w } = e
    const all = walls.flatMap((o) => {
      if (o === w || isParallel(o, w)) return []
      const turn = rad(o.angle - w.angle)
      const [sin, cos] = [Math.abs(Math.sin(turn)), Math.cos(turn)]
      // Where the two centerlines cross, from this end out, and along the other.
      const from = frame(o.start, o.angle, e.at)
      const out = e.which === 'end' ? w.angle : w.angle + 180
      const at = -from.across / Math.sin(rad(out - o.angle))
      const along = from.along + at * Math.cos(rad(out - o.angle))
      const [hw, ho] = [w.thickness / 2, o.thickness / 2]
      // As drawn, it comes to the near face, and not out past the far one.
      const [near, far] = [at - ho / sin, at + ho / sin]
      if (near > hw + SLACK || far < -SLACK || at < -w.length / 2 || along < -ho - hw || along > o.length + ho + hw) return []
      const other = ends.find((x) => x.w === o && x.which === (along < o.length / 2 ? 'start' : 'end'))!
      const beyond = other.which === 'start' ? along : o.length - along // of the other, past the crossing
      if (!isJoined(other) && Math.abs(beyond) <= hw / sin + SLACK) {
        const between = (e.which === 'end' ? -1 : 1) * (other.which === 'start' ? 1 : -1) * cos // the cosine of the angle between them
        return [(ho + hw * between) / sin - at] // to the inside of the turn
      }
      return [(ho - hw * Math.abs(cos)) / sin - at]
    })
    if (all.length) trims.get(w.id)![e.which] = Math.round(Math.max(...all)) || 0
  }
  return trims
}

// No more than what is on a Wall leaves clear, on any of the plans, nor so much that nothing is left of it. One of another length on
// a later plan ends elsewhere there, which says nothing of its end on the first.
function within(trims: Trims, plans: Plan[]): Trims {
  return new Map([...trims].map(([id, { start, end }]) => {
    let trim = { start, end }
    for (const p of plans) {
      const w = p.walls.find((w) => w.id === id)
      if (!w) continue
      const sameEnd = w.length === (plans[0].walls.find((f) => f.id === id) ?? w).length
      const on = [...p.openings, ...p.backsplashes].filter((o) => o.wallId === id)
      trim = { start: Math.min(trim.start, ...on.map((o) => Math.max(0, o.offset))), end: Math.min(trim.end, ...(sameEnd ? on.map((o) => Math.max(0, w.length - o.offset - o.width)) : [])) }
      if (w.length - trim.start - (sameEnd ? trim.end : 0) < 1) trim = { start: 0, end: 0 }
    }
    return [id, trim]
  }))
}

type OnWall = { wallId: string; offset: number }
type Attached = { wall?: { wallId: string; along: number } }
const shifted = <E extends object>(e: E, trims: Trims): E => {
  const { wallId, offset } = e as Partial<OnWall>
  const { wall } = e as Attached
  if (wallId !== undefined && offset !== undefined) return { ...e, offset: offset - (trims.get(wallId)?.start ?? 0) }
  return wall ? { ...e, wall: { ...wall, along: wall.along - (trims.get(wall.wallId)?.start ?? 0) } } : e
}
const trimmed = (w: Wall, trims: Trims): Wall => {
  const { start, end } = trims.get(w.id) ?? { start: 0, end: 0 }
  return { ...w, start: start ? wholePoint(unframe(w.start, w.angle, start, 0)) : w.start, length: w.length - start - end }
}
const onPlan = (plan: Plan, trims: Trims): Plan => ({
  ...plan,
  walls: plan.walls.map((w) => trimmed(w, trims)),
  openings: plan.openings.map((o) => shifted(o, trims)),
  backsplashes: plan.backsplashes.map((b) => shifted(b, trims)),
  cabinets: plan.cabinets.map((c) => shifted(c, trims)),
  appliances: plan.appliances.map((a) => shifted(a, trims)),
})

// The same for what a Change was when its work was done or it was ordered (see `changeSnapshots`), or it would look altered since.
function inRecords<R extends Record<string, object | null>>(records: R, field: 'doneFor' | 'orderedFor', trims: Trims): R {
  const convert = (snapshot: unknown) => {
    try {
      const [kind, e] = JSON.parse(snapshot as string)
      return JSON.stringify([kind, 'thickness' in e ? trimmed(e, trims) : shifted(e, trims)])
    } catch {
      return snapshot // none, or not one of an item
    }
  }
  return Object.fromEntries(Object.entries(records).map(([id, r]) => [id, r && field in r ? { ...r, [field]: convert((r as Record<string, unknown>)[field]) } : r])) as R
}

// The Project so converted, once: `ownLengths` says that it has been. A Wall on both plans is trimmed the same on both, though what it met
// may be gone from the Proposed Plan, so that none of this is a Change; only one of another length there has an end of its own.
export function withOwnLengths(doc: ProjectDocument): ProjectDocument {
  if (doc.ownLengths) return doc
  const { existingPlan, proposedPlan } = doc
  const plans = [existingPlan, ...(proposedPlan ? [proposedPlan] : [])]
  const existing = within(trimsOf(existingPlan.walls), plans)
  const own = proposedPlan ? trimsOf(proposedPlan.walls) : existing
  const proposed = proposedPlan ? within(new Map(proposedPlan.walls.map((w) => {
    const was = existingPlan.walls.find((e) => e.id === w.id)
    if (!was) return [w.id, own.get(w.id)!]
    const [both, { end }] = [existing.get(w.id)!, own.get(w.id)!]
    return [w.id, was.length === w.length || was.length - both.end === w.length - end ? both : { ...both, end }]
  })), [proposedPlan]) : existing
  const all = new Map([...existing, ...proposed])
  return {
    ...doc, ownLengths: true, existingPlan: onPlan(existingPlan, existing), ...(proposedPlan && { proposedPlan: onPlan(proposedPlan, proposed) }),
    ...(doc.taskOverrides && { taskOverrides: inRecords(doc.taskOverrides, 'doneFor', all) }), ...(doc.purchaseDetails && { purchaseDetails: inRecords(doc.purchaseDetails, 'orderedFor', all) }),
  }
}
