import { INCH } from './length.ts'

// All lengths and coordinates are whole sixteenths of an inch; y grows down the screen.
export type Point = { x: number; y: number }

// A Wall is stored as start + typed length + angle, so typed measurements stay authoritative.
export type Wall = { id: string; start: Point; length: number; angle: number; thickness: number }

export type Plan = { walls: Wall[] }

export type ProjectDocument = { id: string; name: string; existingPlan: Plan }

export const DEFAULT_WALL_THICKNESS = 72 // 4 1/2"

export function createProject(id: string, name: string): ProjectDocument {
  return { id, name, existingPlan: { walls: [] } }
}

export const snap = (v: number) => Math.round(v / INCH) * INCH || 0 // || 0 turns -0 into 0
const snapPoint = (p: Point): Point => ({ x: snap(p.x), y: snap(p.y) })

// The Wall that clicking `from` then `to` creates; null when both corners snap to the same point.
export function measureWall(from: Point, to: Point): Omit<Wall, 'id' | 'thickness'> | null {
  const a = snapPoint(from)
  const b = snapPoint(to)
  const dx = b.x - a.x
  const dy = b.y - a.y
  if (dx === 0 && dy === 0) return null
  return { start: a, length: Math.round(Math.hypot(dx, dy)), angle: ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360 }
}

export function drawWall(doc: ProjectDocument, id: string, from: Point, to: Point): ProjectDocument {
  const measured = measureWall(from, to)
  if (!measured) return doc
  const wall: Wall = { id, ...measured, thickness: DEFAULT_WALL_THICKNESS }
  return { ...doc, existingPlan: { ...doc.existingPlan, walls: [...doc.existingPlan.walls, wall] } }
}

export function wallEnd(w: Wall): Point {
  const rad = (w.angle * Math.PI) / 180
  return { x: Math.round(w.start.x + w.length * Math.cos(rad)), y: Math.round(w.start.y + w.length * Math.sin(rad)) }
}

const isPositive = (v: number) => Number.isFinite(v) && v > 0

function updateWall(doc: ProjectDocument, id: string, change: Partial<Wall>): ProjectDocument {
  const walls = doc.existingPlan.walls.map((w) => (w.id === id ? { ...w, ...change } : w))
  return { ...doc, existingPlan: { ...doc.existingPlan, walls } }
}

export function setWallLength(doc: ProjectDocument, id: string, length: number): ProjectDocument {
  return isPositive(length) ? updateWall(doc, id, { length }) : doc
}

export function setWallAngle(doc: ProjectDocument, id: string, angle: number): ProjectDocument {
  return Number.isFinite(angle) ? updateWall(doc, id, { angle: ((angle % 360) + 360) % 360 }) : doc
}

export function setWallThickness(doc: ProjectDocument, id: string, thickness: number): ProjectDocument {
  return isPositive(thickness) ? updateWall(doc, id, { thickness }) : doc
}

// Deleting from the Existing Plan corrects the record; it is not a Remove Change.
export function deleteWall(doc: ProjectDocument, id: string): ProjectDocument {
  const walls = doc.existingPlan.walls.filter((w) => w.id !== id)
  return walls.length === doc.existingPlan.walls.length ? doc : { ...doc, existingPlan: { ...doc.existingPlan, walls } }
}
